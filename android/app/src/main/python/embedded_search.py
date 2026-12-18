import json
from collections.abc import Iterable

import embedded_musicdl


SUPPORTED_SOURCES = embedded_musicdl.SUPPORTED_SOURCES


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
) -> str:
    items: list[dict[str, object]] = []
    source_states: list[dict[str, str]] = []
    for source in _source_names(clients):
        if source not in SUPPORTED_SOURCES:
            source_states.append({"source": source, "state": "skipped"})
            continue

        try:
            source_items = embedded_musicdl.search(source, keyword, limit, timeout)
        except Exception:
            source_states.append({"source": source, "state": "failed"})
            continue

        items.extend(item for item in source_items if item.get("source") == source)
        source_states.append(
            {
                "source": source,
                "state": "succeeded" if source_items else "empty",
            }
        )

    return json.dumps(
        {
            "status": "done",
            "items": items,
            "sources": source_states,
        },
        ensure_ascii=False,
    )
