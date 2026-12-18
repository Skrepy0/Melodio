import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch


PYTHON_ROOT = Path(__file__).resolve().parents[2] / "android" / "app" / "src" / "main" / "python"
sys.path.insert(0, str(PYTHON_ROOT))

import embedded_fivesing  # noqa: E402
import embedded_migu  # noqa: E402
import embedded_musicdl  # noqa: E402
import musicdl  # noqa: E402
from musicdl.modules.sources.migu import Migu  # noqa: E402


class EmbeddedMusicdlTest(unittest.TestCase):
    def test_runtime_is_pinned_to_musicdl_230(self):
        self.assertEqual(embedded_musicdl.MUSICDL_VERSION, "2.3.0")
        self.assertEqual(
            embedded_musicdl.SUPPORTED_SOURCES,
            frozenset({"MiguMusicClient", "FiveSingMusicClient"}),
        )

    def test_migu_adapter_extends_pinned_musicdl_client(self):
        client = embedded_migu.EmbeddedMigu(limit=1, timeout=3)

        self.assertEqual(musicdl.__version__, "2.3.0")
        self.assertIsInstance(client, Migu)
        self.assertEqual(client.source, "migu")

    def test_migu_adapter_returns_musicdl_song_shape(self):
        online_song = {
            "source": "MiguMusicClient",
            "name": "Song",
            "identifier": "content-1",
            "singers": "Singer",
            "album": "Album",
            "ext": "mp3",
            "file_size_bytes": 0,
            "duration": 42,
            "lyric": None,
            "cover_url": "https://covers.example/cover.jpg",
            "download_url": "https://media.example/song.mp3",
            "download_url_status": {"ok": True, "status_code": 200, "reason": []},
        }
        client = embedded_migu.EmbeddedMigu(limit=1, timeout=3)
        with patch.object(embedded_migu, "_search_online", return_value=[online_song]):
            result = client.search(" song ")

        self.assertEqual(
            result,
            [
                {
                    "source": "migu",
                    "songid": "content-1",
                    "songname": "Song",
                    "singers": "Singer",
                    "album": "Album",
                    "download_url": "https://media.example/song.mp3",
                    "lyric": None,
                    "filesize": "",
                    "file_size_bytes": 0,
                    "ext": "mp3",
                    "duration": 42,
                    "cover_url": "https://covers.example/cover.jpg",
                    "download_url_status": {
                        "ok": True,
                        "status_code": 200,
                        "reason": [],
                    },
                }
            ],
        )

    def test_migu_goes_through_musicdl_runtime_and_normalizes(self):
        raw_song = {
            "source": "migu",
            "songid": "content-1",
            "songname": "Song",
            "singers": "Singer",
            "album": "Album",
            "download_url": "https://media.example/song.mp3",
            "lyric": None,
            "filesize": "",
            "file_size_bytes": 0,
            "ext": "mp3",
            "duration": 42,
            "cover_url": None,
            "download_url_status": {"ok": True, "status_code": 200, "reason": []},
        }
        with patch.object(embedded_migu.EmbeddedMigu, "search", return_value=[raw_song]) as search:
            result = embedded_musicdl.search("MiguMusicClient", "song", 1, 3)

        self.assertEqual(result[0]["source"], "MiguMusicClient")
        self.assertEqual(result[0]["identifier"], "content-1")
        self.assertEqual(result[0]["duration"], 42)
        search.assert_called_once_with("song", disable_print=True)

    def test_uses_adapted_musicdl_client_and_normalizes_result(self):
        raw_song = {
            "source": "fivesing",
            "songid": "42",
            "singers": "Jay",
            "album": "Album",
            "songname": "周杰伦",
            "savedir": "",
            "savename": "周杰伦",
            "download_url": "https://media.example/song.mp3",
            "lyric": "Lyric",
            "filesize": "1.0MB",
            "ext": "mp3",
            "duration": "-:-:-",
        }
        with patch.object(
            embedded_fivesing.EmbeddedFiveSing,
            "search",
            return_value=[raw_song],
        ) as search:
            result = embedded_musicdl.search(
                "FiveSingMusicClient",
                "周杰伦",
                limit=1,
                timeout=3,
            )

        self.assertEqual(
            result,
            [
                {
                    "source": "FiveSingMusicClient",
                    "name": "周杰伦",
                    "identifier": "42",
                    "singers": "Jay",
                    "album": "Album",
                    "ext": "mp3",
                    "file_size_bytes": 1048576,
                    "duration": 0,
                    "lyric": "Lyric",
                    "cover_url": None,
                    "download_url": "https://media.example/song.mp3",
                    "download_url_status": {
                        "ok": True,
                        "status_code": 200,
                        "reason": [],
                    },
                }
            ],
        )
        search.assert_called_once_with("周杰伦", disable_print=True)

    def test_rejects_sources_outside_allowlist(self):
        with self.assertRaises(embedded_musicdl.UnsupportedSourceError):
            embedded_musicdl.search("KuwoMusicClient", "周杰伦")

    def test_embedded_search_routes_fivesing_through_musicdl_runtime(self):
        import embedded_search

        item = {
            "source": "FiveSingMusicClient",
            "name": "周杰伦",
            "identifier": "42",
        }
        with patch("embedded_search.embedded_musicdl.search", return_value=[item]) as search:
            result = json.loads(embedded_search.search(["FiveSingMusicClient"], "周杰伦", 1, 3))

        self.assertEqual(result["items"], [item])
        self.assertEqual(
            result["sources"],
            [{"source": "FiveSingMusicClient", "state": "succeeded"}],
        )
        search.assert_called_once_with("FiveSingMusicClient", "周杰伦", 1, 3)


if __name__ == "__main__":
    unittest.main()
