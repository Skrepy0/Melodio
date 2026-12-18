import ast
import re
from urllib.parse import quote

import musicdl
from musicdl.modules.sources.fivesing import FiveSing


SOURCE = "FiveSingMusicClient"
_DATA_LIST = re.compile(r"dataList\s*=\s*'(.*?)';", re.DOTALL)
_UNICODE_ESCAPE = re.compile(r"\\u([0-9a-fA-F]{4})")

if musicdl.__version__ != "2.3.0":
    raise RuntimeError("Embedded FiveSing requires musicdl 2.3.0")


def _decode_legacy_text(value: object) -> str:
    if not isinstance(value, str):
        return ""
    return _UNICODE_ESCAPE.sub(lambda match: chr(int(match.group(1), 16)), value)


def _parse_search_items(html: object) -> list[dict[str, object]]:
    if not isinstance(html, str):
        return []
    match = _DATA_LIST.search(html)
    if not match:
        return []
    payload = match.group(1)
    payload = payload.replace(r"<em class=\\\"keyword\\\">", "")
    payload = payload.replace(r"<\\/em>", "")
    payload = payload.replace(r"\"", '"')
    try:
        parsed = ast.literal_eval(payload)
    except (SyntaxError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    return [item for item in parsed if isinstance(item, dict)]


def _as_url(value: object) -> str | None:
    if not isinstance(value, str) or not value.startswith(("http://", "https://")):
        return None
    return value


def _as_size_bytes(value: object) -> int:
    try:
        return max(0, int(float(value or 0)))
    except (TypeError, ValueError):
        return 0


def _song_type(item: dict[str, object]) -> str:
    return "yc" if "yc" in str(item.get("downloadurl") or "") else "fc"


class EmbeddedFiveSing(FiveSing):
    """musicdl 2.3.0 FiveSing client with bounded requests and safe parsing."""

    def __init__(self, limit: int = 5, timeout: float = 15.0, **kwargs):
        bounded_limit = max(1, min(int(limit), 50))
        self._timeout = max(0.1, float(timeout))
        config = {
            "logfilepath": "",
            "proxies": {},
            "savedir": "",
            "search_size_per_source": bounded_limit,
        }
        super().__init__(config, None, **kwargs)

    @property
    def _request_timeout(self) -> tuple[float, float]:
        return (min(self._timeout, 5.0), self._timeout)

    def _get_text(self, url: str) -> str:
        response = self.session.get(
            url,
            headers=self.headers,
            timeout=self._request_timeout,
        )
        response.raise_for_status()
        response.encoding = "utf-8"
        return response.text

    def _get_json(self, url: str, params: dict[str, str]) -> object:
        response = self.session.get(
            url,
            headers=self.headers,
            params=params,
            timeout=self._request_timeout,
        )
        response.raise_for_status()
        return response.json()

    def _media(self, item: dict[str, object]) -> tuple[str, int, str] | None:
        song_id = str(item.get("songId") or "").strip()
        if not song_id:
            return None
        payload = self._get_json(
            self.songinfo_url,
            {"songid": song_id, "songtype": _song_type(item)},
        )
        if not isinstance(payload, dict) or payload.get("code") != 1000:
            return None
        data = payload.get("data")
        if not isinstance(data, dict):
            return None
        for quality in ("sq", "hq", "lq"):
            url = _as_url(data.get(f"{quality}url"))
            if url:
                return (
                    url,
                    _as_size_bytes(data.get(f"{quality}size")),
                    str(data.get(f"{quality}ext") or "mp3"),
                )
        return None

    def _lyric(self, item: dict[str, object]) -> tuple[str, str]:
        song_id = str(item.get("songId") or "").strip()
        payload = self._get_json(
            self.lyric_url,
            {
                "songtype": _song_type(item),
                "songid": song_id,
                "songfields": "",
                "userfields": "",
            },
        )
        if not isinstance(payload, dict) or not isinstance(payload.get("data"), dict):
            return "", ""
        data = payload["data"]
        return (
            str(data.get("dynamicWords") or ""),
            str(data.get("albumName") or ""),
        )

    def _song(self, item: dict[str, object]) -> dict[str, object] | None:
        media = self._media(item)
        if media is None:
            return None
        url, size_bytes, ext = media
        lyric, album = self._lyric(item)
        song_id = str(item.get("songId") or "").strip()
        name = _decode_legacy_text(item.get("songName")).strip()
        singers = _decode_legacy_text(item.get("singer")).strip()
        if not song_id or not name:
            return None
        return {
            "source": "fivesing",
            "songid": song_id,
            "singers": singers,
            "album": album,
            "songname": name,
            "savedir": self.config.get("savedir", ""),
            "savename": name,
            "download_url": url,
            "lyric": lyric,
            "filesize": f"{round(size_bytes / 1024 / 1024, 2)}MB",
            "ext": ext,
            "duration": "-:-:-",
        }

    def search(self, keyword, disable_print=True):
        del disable_print
        bounded_keyword = str(keyword or "").strip()
        if not bounded_keyword:
            return []
        html = self._get_text(f"{self.search_url}{quote(bounded_keyword)}")
        limit = int(self.config.get("search_size_per_source", 5))
        songs: list[dict[str, object]] = []
        for item in _parse_search_items(html):
            if len(songs) >= limit:
                break
            try:
                song = self._song(item)
            except Exception:
                song = None
            if song:
                songs.append(song)
        return songs
