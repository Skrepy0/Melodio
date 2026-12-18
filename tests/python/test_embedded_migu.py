import importlib.util
import json
from pathlib import Path


MODULE_PATH = (
    Path(__file__).parents[2]
    / 'android'
    / 'app'
    / 'src'
    / 'main'
    / 'python'
    / 'embedded_migu.py'
)
SPEC = importlib.util.spec_from_file_location('embedded_migu', MODULE_PATH)
embedded_migu = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(embedded_migu)


def test_decode_plain_json():
    assert embedded_migu._decode_response(b'{"ok": true}', {}) == {'ok': True}


def test_decode_migu_payload():
    seed = 7
    plain = b'{"ok": true}'
    encrypted = bytes(
        [
            *embedded_migu.MAGIC,
            seed,
            *(
                (byte - seed + embedded_migu.MIGU_KEY[index % len(embedded_migu.MIGU_KEY)])
                & 0xFF
                for index, byte in enumerate(plain)
            ),
        ]
    )
    assert embedded_migu._decode_response(encrypted, {}) == {'ok': True}


def test_song_mapping_does_not_require_musicdl():
    result = {
        'contentId': 'song-1',
        'name': 'Test song',
        'singers': [{'name': 'Singer'}],
        'album': 'Album',
        'img1': 'https://example.com/cover.jpg',
    }
    original = embedded_migu._listen_url
    embedded_migu._listen_url = lambda *_args: ('https://example.com/song.mp3', 123)
    embedded_migu._probe_url = lambda *_args: {
        'ok': True,
        'status_code': 200,
        'reason': [],
    }
    try:
        song = embedded_migu._song(result, 1)
    finally:
        embedded_migu._listen_url = original
    assert song is not None
    assert json.loads(json.dumps(song))['identifier'] == 'song-1'
    assert song['duration'] == 123


if __name__ == '__main__':
    test_decode_plain_json()
    test_decode_migu_payload()
    test_song_mapping_does_not_require_musicdl()
    print('embedded_migu tests passed')
