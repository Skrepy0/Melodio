import re
from urllib.parse import urlparse

import musicdl

from embedded_fivesing import EmbeddedFiveSing
from embedded_migu import EmbeddedMigu


MUSICDL_VERSION = musicdl.__version__
if MUSICDL_VERSION != "2.3.0":
    raise RuntimeError("Embedded search requires musicdl 2.3.0")

SUPPORTED_SOURCES = frozenset({"MiguMusicClient", "FiveSingMusicClient"})
_LIBRARY_SOURCE_NAMES = {
    "MiguMusicClient": "migu",
    "FiveSingMusicClient": "fivesing",
}
_FILESIZE_PATTERN = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?\s*$", re.IGNORECASE)
_FILESIZE_MULTIPLIERS = {
    "": 1,
    "B": 1,
    "KB": 1024,
    "MB": 1024 * 1024,
    "GB": 1024 * 1024 * 1024,
}


class UnsupportedSourceError(ValueError):
    pass


def _text(value: object) -> str:
    return value.strip() if isinstance(value, str) else ""


def _bounded_limit(value: object) -> int:
    try:
        return max(1, min(int(value), 50))
    except (TypeError, ValueError):
        return 5


def _bounded_timeout(value: object) -> float:
    try:
        return max(0.1, float(value))
    except (TypeError, ValueError):
        return 15.0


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


def _parse_duration(value: object) -> int:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return max(0, int(value))
    if not isinstance(value, str):
        return 0
    text = value.strip()
    if not text or ":" not in text:
        return 0
    parts = text.split(":")
    if not all(part.isdigit() for part in parts):
        return 0
    seconds = 0
    for part in parts:
        seconds = seconds * 60 + int(part)
    return seconds


def _create_client(source: str, limit: int, timeout: float):
    if source == "MiguMusicClient":
        return EmbeddedMigu(limit=limit, timeout=timeout)
    if source == "FiveSingMusicClient":
        return EmbeddedFiveSing(limit=limit, timeout=timeout)
    raise UnsupportedSourceError(source)


def normalize_library_song(
    raw: object,
    source_name: str,
) -> dict[str, object] | None:
    if not isinstance(raw, dict):
        return None
    library_source = _LIBRARY_SOURCE_NAMES.get(source_name)
    raw_source = _text(raw.get("source"))
    if not library_source or (raw_source and raw_source != library_source):
        return None

    song_id = _text(raw.get("songid")) or _text(raw.get("identifier"))
    name = _text(raw.get("songname")) or _text(raw.get("name"))
    if not song_id or not name:
        return None

    url = _media_url(raw.get("download_url"))
    status = raw.get("download_url_status")
    if isinstance(status, dict):
        ok = bool(url and status.get("ok") is True)
        status_code = _as_nonnegative_int(status.get("status_code"))
        reason = [
            entry
            for entry in status.get("reason", [])
            if isinstance(entry, str)
        ] if isinstance(status.get("reason"), list) else []
    else:
        ok = url is not None
        status_code = 200 if ok else 0
        reason = []

    lyric = raw.get("lyric")
    return {
        "source": source_name,
        "name": name,
        "identifier": song_id,
        "singers": _text(raw.get("singers")),
        "album": _text(raw.get("album")),
        "ext": _text(raw.get("ext")),
        "file_size_bytes": _as_nonnegative_int(raw.get("file_size_bytes"))
        if "file_size_bytes" in raw
        else _parse_filesize(raw.get("filesize")),
        "duration": _parse_duration(raw.get("duration")),
        "lyric": lyric if isinstance(lyric, str) else None,
        "cover_url": _media_url(raw.get("cover_url")),
        "download_url": url,
        "download_url_status": {
            "ok": ok,
            "status_code": status_code,
            "reason": reason,
        },
    }


def search(
    source: str,
    keyword: str,
    limit: int = 5,
    timeout: float = 15.0,
) -> list[dict[str, object]]:
    if source not in SUPPORTED_SOURCES:
        raise UnsupportedSourceError(source)
    bounded_keyword = str(keyword or "").strip()
    if not bounded_keyword:
        return []

    bounded_limit = _bounded_limit(limit)
    client = _create_client(source, bounded_limit, _bounded_timeout(timeout))
    raw_items = client.search(bounded_keyword, disable_print=True)
    if not isinstance(raw_items, list):
        return []

    songs: list[dict[str, object]] = []
    for raw in raw_items:
        song = normalize_library_song(raw, source)
        if song:
            songs.append(song)
        if len(songs) >= bounded_limit:
            break
    return songs
