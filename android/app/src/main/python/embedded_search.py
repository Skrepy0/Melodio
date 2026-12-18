import json
import queue
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from collections.abc import Iterable

import embedded_musicdl


SUPPORTED_SOURCES = embedded_musicdl.SUPPORTED_SOURCES
MAX_TRANSPORT_TIMEOUT = 300.0


def _bounded_number(value: object, default: float, minimum: float, maximum: float) -> float:
    try:
        return max(minimum, min(float(value), maximum))
    except (TypeError, ValueError):
        return default


def _source_names(clients: object) -> list[str]:
    if not isinstance(clients, Iterable) or isinstance(clients, (str, bytes, dict)):
        return []

    names: list[str] = []
    seen: set[str] = set()
    for client in clients:
        if not isinstance(client, str):
            continue
        name = client.strip()
        if name and name not in seen:
            names.append(name)
            seen.add(name)
    return names


def search(
    clients: object,
    keyword: str,
    limit: int = 5,
    timeout: float = 15.0,
    directory: object = None,
) -> str:
    """Collect the complete result as one JSON document (batch API)."""
    return search_stream(
        clients,
        keyword,
        limit,
        total_timeout=timeout,
        directory=directory,
        on_item=None,
    )


def search_stream(
    clients: object,
    keyword: str,
    limit: int = 5,
    each_song_timeout: float = 10.0,
    total_timeout: float = 30.0,
    directory: object = None,
    on_item=None,
) -> str:
    """Search sources concurrently and emit each normalized song as it arrives.

    `on_item(source, items_json)` receives a one-element JSON array so native
    callers can forward the same partial shape as backend SSE. `limit` is per
    source, `each_song_timeout` sets the upstream transport allowance, and
    `total_timeout` is the shared wall-clock budget. A source becomes
    successful as soon as it produces a song; reaching the shared deadline
    then stops further delivery without turning that source into a timeout.
    Only sources which produced no songs at all are reported as `timed-out`.
    """
    items: list[dict[str, object]] = []
    source_names = _source_names(clients)
    bounded_limit = max(1, min(int(_bounded_number(limit, 5.0, 1.0, 50.0)), 50))
    bounded_each = _bounded_number(each_song_timeout, 10.0, 0.1, 60.0)
    bounded_total = _bounded_number(total_timeout, 30.0, 0.1, 600.0)
    keyword_text = str(keyword or "").strip()
    state_by_source: dict[str, str] = {
        source: "skipped" for source in source_names if source not in SUPPORTED_SOURCES
    }

    def result_json() -> str:
        return json.dumps(
            {
                "status": "done",
                "items": items,
                "sources": [
                    {"source": source, "state": state_by_source.get(source, "skipped")}
                    for source in source_names
                ],
            },
            ensure_ascii=False,
        )

    configure_error: Exception | None = None
    supported_names = [source for source in source_names if source in SUPPORTED_SOURCES]
    if supported_names:
        try:
            embedded_musicdl.configure(directory)
            # Importing the library lazily from several first-use workers can
            # race; do the one-time warm-up before starting the executor.
            embedded_musicdl.prepare()
        except Exception as error:
            configure_error = error

    if configure_error is not None:
        for source in supported_names:
            state_by_source[source] = "failed"
        return result_json()
    if not supported_names or not keyword_text:
        for source in supported_names:
            state_by_source[source] = "empty"
        return result_json()

    active = True
    lock = threading.Lock()
    events: queue.Queue = queue.Queue()
    emitted_sources: set[str] = set()
    counted_items: set[tuple[str, str]] = set()

    def emit(source: str, song: dict[str, object]) -> None:
        nonlocal active
        with lock:
            if not active:
                return
            key = (source, str(song.get("identifier", "")))
            if key in counted_items:
                return
            counted_items.add(key)
            items.append(song)
            emitted_sources.add(source)
            if callable(on_item):
                try:
                    payload = json.dumps([song], ensure_ascii=False)
                    # Chaquopy Java objects expose methods explicitly; calling
                    # one directly only works for functional interfaces.
                    method = getattr(on_item, "onPartial", None)
                    if method is not None:
                        method(source, payload)
                    else:
                        on_item(source, payload)
                except Exception:
                    # A broken observer must not abort an upstream search.
                    pass

    # Mirror the official transport allowance on each embedded worker. The
    # overall deadline still bounds the complete search, including this worker.
    source_count = max(1, len(supported_names))
    transport_timeout = min(
        bounded_each * source_count * bounded_limit,
        MAX_TRANSPORT_TIMEOUT,
        bounded_total,
    )

    def run_source(source: str) -> None:
        try:
            completed = embedded_musicdl.search(
                source,
                keyword_text,
                bounded_limit,
                transport_timeout,
                on_song=lambda song: emit(source, song),
            )
            if isinstance(completed, list):
                for song in completed:
                    if isinstance(song, dict):
                        emit(source, song)
            with lock:
                state = "succeeded" if source in emitted_sources else "empty"
        except Exception:
            with lock:
                # Results already delivered are useful. A later upstream
                # read timeout or transport error must not erase or relabel
                # them as a failed/timed-out source.
                state = "succeeded" if source in emitted_sources else "failed"
        finally:
            events.put((source, state))

    executor = ThreadPoolExecutor(max_workers=len(supported_names), thread_name_prefix="embedded-search")
    futures = []
    pending = set(supported_names)
    deadline = time.monotonic() + bounded_total
    try:
        for source in supported_names:
            futures.append(executor.submit(run_source, source))
        while pending:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            try:
                source, state = events.get(timeout=remaining)
            except queue.Empty:
                break
            if source in pending:
                pending.remove(source)
                state_by_source[source] = state
    finally:
        with lock:
            active = False
            for source in pending:
                state_by_source[source] = (
                    "succeeded" if source in emitted_sources else "timed-out"
                )
        for future in futures:
            future.cancel()
        # Do not join workers which may still be inside a slow HTTP call.
        executor.shutdown(wait=False, cancel_futures=True)
    return result_json()
