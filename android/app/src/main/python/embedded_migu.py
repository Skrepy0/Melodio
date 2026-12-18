import json
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urljoin
from urllib.request import Request, urlopen

import musicdl
from musicdl.modules.sources.migu import Migu


if musicdl.__version__ != "2.3.0":
    raise RuntimeError("Embedded Migu requires musicdl 2.3.0")


SOURCE = 'MiguMusicClient'
SEARCH_URL = 'https://c.musicapp.migu.cn/v1.0/content/search_all.do?'
LISTEN_URL = 'https://c.musicapp.migu.cn/strategy/listen-url/h5/v2.4'
MAGIC = b'\xab\xcd\x01'
MIGU_KEY = b'Jk8qzuePiJ1qE3mDYhLQ3T73DtDoAhLP'
USER_AGENT = (
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
)
HEADERS = {
    'Accept': 'application/json, text/plain, */*',
    'Origin': 'https://h5.nf.migu.cn',
    'Referer': 'https://h5.nf.migu.cn/',
    'User-Agent': USER_AGENT,
    'ua': 'Android_migu',
    'version': '6.8.8',
    'channel': '014021I',
    'subchannel': '014021I',
}


def _request_json(url: str, headers: dict[str, str], timeout: float) -> tuple[object, dict[str, str]]:
    request = Request(url, headers=headers)
    with urlopen(request, timeout=timeout) as response:
        response_headers = {
            key.lower(): value for key, value in response.headers.items()
        }
        return _decode_response(response.read(), response_headers), response_headers


def _decode_response(raw: bytes, headers: dict[str, str]) -> object:
    if headers.get('signature') == '1' or raw.startswith(MAGIC):
        seed = raw[3]
        raw = bytes(
            (byte + seed - MIGU_KEY[index % len(MIGU_KEY)]) & 0xFF
            for index, byte in enumerate(raw[4:])
        )
    return json.loads(raw.decode('utf-8'))


def _as_number(value: object) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _as_url(value: object) -> str | None:
    if not isinstance(value, str) or not value.startswith(('http://', 'https://')):
        return None
    return value


def _search_url(keyword: str, limit: int) -> str:
    rule = {
        'text': keyword,
        'pageNo': 1,
        'pageSize': max(1, min(limit, 20)),
        'isCopyright': 1,
        'sort': 1,
        'searchSwitch': {
            'song': 1,
            'album': 0,
            'singer': 0,
            'tagSong': 1,
            'mvSong': 0,
            'bestShow': 1,
        },
    }
    return SEARCH_URL + urlencode(rule)


def _listen_url(result: dict[str, object], timeout: float) -> tuple[str | None, int]:
    content_id = result.get('contentId')
    copyright_id = result.get('copyrightId')
    if not content_id or not copyright_id:
        return None, 0

    formats = []
    for key in ('rateFormats', 'newRateFormats', 'audioFormats'):
        values = result.get(key)
        if isinstance(values, list):
            formats.extend(item for item in values if isinstance(item, dict))
    formats.sort(key=lambda item: _as_number(item.get('size')), reverse=True)

    for item in formats:
        format_type = item.get('formatType')
        resource_type = item.get('resourceType')
        if not format_type or not resource_type or format_type == 'Z3D':
            continue
        params = {
            'contentId': content_id,
            'copyrightId': copyright_id,
            'resourceType': resource_type,
            'netType': '01',
            'toneFlag': format_type,
            'scene': '',
            'lowerQualityContentId': content_id,
        }
        headers = {
            **HEADERS,
            'Content-Type': 'application/json;charset=UTF-8',
            'birth': 'h5page',
            'signature': '1',
        }
        try:
            payload, _ = _request_json(
                LISTEN_URL + '?' + urlencode(params),
                headers,
                timeout,
            )
        except (HTTPError, URLError, TimeoutError, ValueError):
            continue
        if not isinstance(payload, dict):
            continue
        data = payload.get('data')
        if not isinstance(data, dict):
            continue
        url = _as_url(data.get('url'))
        if not url:
            continue
        url = re.sub(r'(?<=/)MP3_128_16_Stero(?=/)', 'MP3_320_16_Stero', url)
        song = data.get('song')
        duration = int(_as_number(song.get('duration'))) if isinstance(song, dict) else 0
        return url, duration
    return None, 0


def _probe_url(url: str, timeout: float) -> dict[str, object]:
    request = Request(url, headers={'User-Agent': USER_AGENT}, method='HEAD')
    try:
        with urlopen(request, timeout=timeout) as response:
            return {'ok': True, 'status_code': response.status, 'reason': []}
    except HTTPError as error:
        if error.code not in (403, 405, 501):
            return {'ok': False, 'status_code': error.code, 'reason': [str(error)]}
    except (URLError, TimeoutError) as error:
        return {'ok': False, 'status_code': 0, 'reason': [str(error)]}

    try:
        request = Request(
            url,
            headers={'Range': 'bytes=0-0', 'User-Agent': USER_AGENT},
        )
        with urlopen(request, timeout=timeout) as response:
            return {'ok': True, 'status_code': response.status, 'reason': []}
    except (HTTPError, URLError, TimeoutError) as error:
        return {'ok': False, 'status_code': getattr(error, 'code', 0), 'reason': [str(error)]}


def _song(result: dict[str, object], timeout: float) -> dict[str, object] | None:
    url, duration = _listen_url(result, timeout)
    if not url:
        return None
    status = _probe_url(url, min(timeout, 3.0))
    singers = result.get('singers') or result.get('singerList') or []
    singers_text = ', '.join(
        item.get('name', '')
        for item in singers
        if isinstance(item, dict) and item.get('name')
    )
    cover = None
    image_items = result.get('imgItems')
    if isinstance(image_items, list) and image_items:
        last = image_items[-1]
        cover = last.get('img') if isinstance(last, dict) else None
    cover = cover or result.get('img3') or result.get('img2') or result.get('img1')
    if isinstance(cover, str) and not cover.startswith(('http://', 'https://')):
        cover = urljoin('https://d.musicapp.migu.cn', cover)

    return {
        'source': SOURCE,
        'name': str(result.get('name') or result.get('songName') or ''),
        'singers': singers_text,
        'album': str(result.get('album') or ''),
        'ext': 'flac' if 'FLAC' in url.upper() else 'mp3',
        'file_size_bytes': 0,
        'duration': duration,
        'lyric': None,
        'cover_url': cover if isinstance(cover, str) else None,
        'download_url': url,
        'download_url_status': status,
        'identifier': str(result.get('contentId') or ''),
    }


def _search_online(keyword: str, limit: int = 5, timeout: float = 15.0) -> list[dict[str, object]]:
    payload, _ = _request_json(_search_url(keyword.strip(), limit), HEADERS, timeout)
    if not isinstance(payload, dict):
        return []
    song_data = payload.get('songResultData')
    results = song_data.get('result') if isinstance(song_data, dict) else []
    if not isinstance(results, list):
        return []

    songs = []
    for result in results[: max(1, min(limit, 50))]:
        if not isinstance(result, dict):
            continue
        try:
            parsed = _song(result, timeout)
        except Exception:
            parsed = None
        if parsed and parsed['name'] and parsed['identifier']:
            songs.append(parsed)
    return songs


def _to_library_song(item: dict[str, object]) -> dict[str, object]:
    return {
        'source': 'migu',
        'songid': item.get('identifier', ''),
        'songname': item.get('name', ''),
        'singers': item.get('singers', ''),
        'album': item.get('album', ''),
        'download_url': item.get('download_url'),
        'lyric': item.get('lyric'),
        'filesize': '',
        'file_size_bytes': item.get('file_size_bytes', 0),
        'ext': item.get('ext', 'mp3'),
        'duration': item.get('duration', 0),
        'cover_url': item.get('cover_url'),
        'download_url_status': item.get('download_url_status'),
    }


class EmbeddedMigu(Migu):
    """musicdl 2.3.0 Migu client with compatibility overrides for its current API."""

    def __init__(self, limit: int = 5, timeout: float = 15.0, **kwargs):
        bounded_limit = max(1, min(int(limit), 50))
        self._timeout = max(0.1, float(timeout))
        config = {
            'logfilepath': '',
            'proxies': {},
            'savedir': '',
            'search_size_per_source': bounded_limit,
        }
        super().__init__(config, None, **kwargs)

    def search(self, keyword, disable_print=True):
        del disable_print
        limit = int(self.config.get('search_size_per_source', 5))
        return [
            _to_library_song(item)
            for item in _search_online(str(keyword or ''), limit, self._timeout)
        ]


def search(keyword: str, limit: int = 5, timeout: float = 15.0) -> str:
    return json.dumps(_search_online(keyword, limit, timeout), ensure_ascii=False)
