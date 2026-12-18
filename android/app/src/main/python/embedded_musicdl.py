import os
import re
import tempfile
import threading
from collections.abc import Mapping
from urllib.parse import urlparse


MUSICDL_VERSION = "2.13.4"
# Every musicdl source declared in src/config.ts. Search isolates each source,
# so an upstream error or an unavailable platform does not stop the others.
SUPPORTED_SOURCES = frozenset(
    {
        "BilibiliMusicClient",
        "BodianMusicClient",
        "KugouMusicClient",
        "KuwoMusicClient",
        "MiguMusicClient",
        "FiveSingMusicClient",
        "NeteaseMusicClient",
        "QQMusicClient",
        "AppleMusicClient",
        "JooxMusicClient",
        "QobuzMusicClient",
        "SunoMusicClient",
        "MyFreeMP3MusicClient",
        "TuneHubMusicClient",
        "XiaoBaiMusicClient",
        "FangpiMusicClient",
        "GequbaoMusicClient",
        "GequhaiMusicClient",
        "MituMusicClient",
        "TwoT58MusicClient",
        "ZhuolinMusicClient",
    }
)
_FILESIZE_PATTERN = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?\s*$", re.IGNORECASE)
_FILESIZE_MULTIPLIERS = {
    "": 1,
    "B": 1,
    "KB": 1024,
    "MB": 1024 * 1024,
    "GB": 1024 * 1024 * 1024,
}
_DEFAULT_REQUEST_TIMEOUT = 15.0
_RUNTIME_ROOT: str | None = None
_REQUEST_LOCAL = threading.local()
_ORIGINAL_REQUEST = None
_BOOTSTRAP_LOCK = threading.RLock()


class UnsupportedSourceError(ValueError):
    pass


class _NullProgress:
    def add_task(self, *args, **kwargs):
        return 0

    def update(self, *args, **kwargs):
        pass

    def advance(self, *args, **kwargs):
        pass

    def __getattr__(self, name):
        return lambda *args, **kwargs: None


def _text(value: object) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return str(value)
    return ""


def _identifier(value: object) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, int) and not isinstance(value, bool):
        return str(value)
    return ""


def _bounded_limit(value: object) -> int:
    try:
        return max(1, min(int(value), 50))
    except (TypeError, ValueError):
        return 5


def _bounded_timeout(value: object) -> float:
    try:
        return max(0.1, float(value))
    except (TypeError, ValueError):
        return _DEFAULT_REQUEST_TIMEOUT


def _runtime_root(directory: object = None) -> str:
    if directory is not None:
        candidate = os.fspath(directory)
        if isinstance(candidate, bytes):
            candidate = os.fsdecode(candidate)
        candidate = candidate.strip()
        if not candidate:
            raise ValueError("Embedded runtime directory is required")
        return os.path.abspath(candidate)
    return os.path.join(tempfile.gettempdir(), "melodio-musicdl")


def _private_user_log_dir(*args, **kwargs) -> str:
    root = _RUNTIME_ROOT or _runtime_root()
    log_dir = os.path.join(root, "musicdl_logs")
    os.makedirs(log_dir, exist_ok=True)
    return log_dir


def configure(directory: object = None) -> str:
    global _RUNTIME_ROOT
    root = _runtime_root(directory)
    os.makedirs(root, exist_ok=True)
    _RUNTIME_ROOT = root
    os.makedirs(_private_user_log_dir(), exist_ok=True)
    return root


def _bounded_request(self, method, url, **kwargs):
    # Each source runs in its own worker thread. Never share a request budget
    # across searches: upstream sources sometimes pass their own timeout=10.
    read_timeout = getattr(_REQUEST_LOCAL, "timeout", None)
    if read_timeout is not None:
        existing = kwargs.get("timeout")
        if isinstance(existing, tuple):
            connect_limit = existing[0] if existing and existing[0] is not None else read_timeout
            existing_read = existing[1] if len(existing) > 1 and existing[1] is not None else read_timeout
            read_timeout = min(read_timeout, existing_read)
        elif isinstance(existing, (int, float)):
            read_timeout = min(read_timeout, existing)
        connect_timeout = read_timeout
        if isinstance(existing, tuple):
            connect_timeout = min(read_timeout, existing[0] if existing and existing[0] is not None else read_timeout)
        kwargs["timeout"] = (min(3.0, connect_timeout), read_timeout)
    return _ORIGINAL_REQUEST(self, method, url, **kwargs)


class _NotifySongList(list):
    """A song_infos list which hands each upstream result to the caller immediately."""

    def __init__(self, on_add):
        super().__init__()
        self._on_add = on_add

    def append(self, item):
        super().append(item)
        self._on_add(item)

    def extend(self, items):
        for item in items:
            self.append(item)


def _bootstrap_library() -> None:
    global _ORIGINAL_REQUEST
    with _BOOTSTRAP_LOCK:
        if _ORIGINAL_REQUEST is not None:
            return
        if _RUNTIME_ROOT is None:
            configure()

        import platformdirs
        import requests

        platformdirs.user_log_dir = _private_user_log_dir
        _ORIGINAL_REQUEST = requests.sessions.Session.request
        requests.sessions.Session.request = _bounded_request


def _get_music_client_class():
    _bootstrap_library()
    import musicdl

    if getattr(musicdl, "__version__", None) != MUSICDL_VERSION:
        raise RuntimeError(f"Embedded search requires musicdl {MUSICDL_VERSION}")
    from musicdl.musicdl import MusicClient

    return MusicClient


def prepare():
    """Warm up the library once on the caller thread before parallel searches."""
    return _get_music_client_class()


def _media_url(value: object) -> str | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = urlparse(value)
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    if parsed.username is not None or parsed.password is not None:
        return None
    return value


def _as_nonnegative_int(value: object) -> int:
    try:
        return max(0, int(value))
    except (TypeError, ValueError):
        return 0


def _parse_filesize(value: object) -> int:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return max(0, int(value))
    if not isinstance(value, str):
        return 0
    match = _FILESIZE_PATTERN.match(value)
    if not match:
        return 0
    multiplier = _FILESIZE_MULTIPLIERS[match.group(2).upper()]
    return max(0, int(round(float(match.group(1)) * multiplier)))


def _parse_duration(value: object) -> float:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(max(0, value))
    if not isinstance(value, str):
        return 0.0
    text = value.strip()
    if not text:
        return 0.0
    try:
        return float(max(0, float(text)))
    except ValueError:
        pass
    if ":" not in text:
        return 0.0
    parts = text.split(":")
    if not all(part.isdigit() for part in parts):
        return 0.0
    seconds = 0
    for part in parts:
        seconds = seconds * 60 + int(part)
    return float(seconds)


def _as_mapping(raw: object) -> Mapping | None:
    if isinstance(raw, Mapping):
        return raw
    to_dict = getattr(raw, "todict", None)
    if callable(to_dict):
        converted = to_dict()
        if isinstance(converted, Mapping):
            return converted
    return None


def normalize_library_song(
    raw: object,
    source_name: str,
) -> dict[str, object] | None:
    song = _as_mapping(raw)
    if song is None:
        return None
    raw_source = _text(song.get("source"))
    if raw_source and raw_source != source_name:
        return None

    song_id = _identifier(song.get("identifier")) or _identifier(song.get("songid"))
    name = (
        _text(song.get("song_name"))
        or _text(song.get("songname"))
        or _text(song.get("name"))
    )
    if not song_id or not name:
        return None

    url = _media_url(song.get("download_url"))
    status = song.get("download_url_status")
    if isinstance(status, Mapping):
        if url is None:
            url = _media_url(status.get("download_url"))
        ok = bool(url and status.get("ok") is True)
        status_code = _as_nonnegative_int(status.get("status_code"))
        reason = (
            [entry for entry in status.get("reason", []) if isinstance(entry, str)]
            if isinstance(status.get("reason"), list)
            else []
        )
    else:
        ok = url is not None
        status_code = 200 if ok else 0
        reason = []

    size = _as_nonnegative_int(song.get("file_size_bytes"))
    if size == 0:
        size = _parse_filesize(
            song.get("file_size") if song.get("file_size") is not None else song.get("filesize")
        )
    duration_value = song.get("duration_s")
    if duration_value is None:
        duration_value = song.get("duration")

    lyric = song.get("lyric")
    return {
        "source": source_name,
        "name": name,
        "identifier": song_id,
        "singers": _text(song.get("singers")),
        "album": _text(song.get("album")),
        "ext": _text(song.get("ext")),
        "file_size_bytes": size,
        "duration": _parse_duration(duration_value),
        "lyric": lyric if isinstance(lyric, str) else None,
        "cover_url": _media_url(song.get("cover_url")),
        "download_url": url,
        "download_url_status": {
            "ok": ok,
            "status_code": status_code,
            "reason": reason,
        },
    }


def _dispatch_search(
    source: str,
    keyword: str,
    limit: int,
    song_infos: list[object] | None = None,
) -> list[object]:
    root = _RUNTIME_ROOT or configure()
    music_client_class = _get_music_client_class()
    work_dir = os.path.join(root, "musicdl_outputs", source)
    cfg = {
        source: {
            "search_size_per_source": limit,
            "work_dir": work_dir,
            "disable_print": True,
            "max_retries": 1,
            "auto_set_proxies": False,
            "random_update_ua": False,
        }
    }
    client = music_client_class(
        music_sources=[source],
        init_music_clients_cfg=cfg,
    )
    real_client = client.music_clients[source]
    progress = _NullProgress()
    search_urls = real_client._constructsearchurls(
        keyword=keyword,
        rule={},
        request_overrides={},
    )
    if not search_urls:
        return []
    if song_infos is None:
        song_infos = []
    for url in search_urls:
        real_client._search(
            keyword=keyword,
            search_url=url,
            request_overrides={},
            song_infos=song_infos,
            progress=progress,
        )
    return song_infos


def search(
    source: str,
    keyword: str,
    limit: int = 5,
    timeout: float = 15.0,
    on_song=None,
) -> list[dict[str, object]]:
    if source not in SUPPORTED_SOURCES:
        raise UnsupportedSourceError(source)
    bounded_keyword = str(keyword or "").strip()
    if not bounded_keyword:
        return []

    bounded_limit = _bounded_limit(limit)
    bounded_timeout = _bounded_timeout(timeout)
    songs: list[dict[str, object]] = []
    seen: set[str] = set()

    def accept(raw):
        if len(songs) >= bounded_limit:
            return
        song = normalize_library_song(raw, source)
        if song is None or song["identifier"] in seen:
            return
        seen.add(song["identifier"])
        songs.append(song)
        if on_song is not None:
            on_song(song)

    song_infos = _NotifySongList(accept)
    previous_timeout = getattr(_REQUEST_LOCAL, "timeout", None)
    _REQUEST_LOCAL.timeout = bounded_timeout
    try:
        raw_items = _dispatch_search(source, bounded_keyword, bounded_limit, song_infos)
    finally:
        if previous_timeout is None:
            del _REQUEST_LOCAL.timeout
        else:
            _REQUEST_LOCAL.timeout = previous_timeout
    # Some sources assign the final list instead of appending to `song_infos`.
    # Pick those results up too; `seen` prevents emitting them twice.
    if isinstance(raw_items, list):
        for raw in raw_items:
            accept(raw)
    return songs
