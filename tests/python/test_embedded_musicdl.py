import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


PYTHON_ROOT = Path(__file__).resolve().parents[2] / "android" / "app" / "src" / "main" / "python"
CONFIG_PATH = Path(__file__).resolve().parents[2] / "src" / "config.ts"
sys.path.insert(0, str(PYTHON_ROOT))

import embedded_musicdl  # noqa: E402


class FakeRealClient:
    def __init__(self, results=None):
        self.results = list(results or [])
        self.construct_calls = []
        self.search_calls = []

    def _constructsearchurls(self, **kwargs):
        self.construct_calls.append(kwargs)
        return [f"https://search.example/{index}" for index in range(len(self.results))]

    def _search(self, **kwargs):
        self.search_calls.append(kwargs)
        index = len(self.search_calls) - 1
        if index < len(self.results):
            result = self.results[index]
            if isinstance(result, list):
                kwargs["song_infos"].extend(result)
            else:
                kwargs["song_infos"].append(result)


class FakeMusicClient:
    instances = []
    results = []

    def __init__(self, music_sources, init_music_clients_cfg):
        self.music_sources = music_sources
        self.init_music_clients_cfg = init_music_clients_cfg
        self.music_clients = {
            source: FakeRealClient(self.results) for source in music_sources
        }
        self.__class__.instances.append(self)


def modern_song(**overrides):
    song = {
        "source": "FiveSingMusicClient",
        "song_name": "周杰伦",
        "singers": "傲艺",
        "album": "NULL",
        "ext": "mp3",
        "duration_s": 184.73,
        "file_size_bytes": 8162871,
        "lyric": "Lyric",
        "cover_url": "https://covers.example/cover.jpg",
        "download_url": "https://media.example/song.mp3",
        "download_url_status": {
            "ok": True,
            "status_code": 200,
            "reason": ["HEAD success: status=200"],
        },
        "identifier": "42",
    }
    song.update(overrides)
    return song


class EmbeddedMusicdlTest(unittest.TestCase):
    def setUp(self):
        FakeMusicClient.instances = []
        FakeMusicClient.results = []
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)

    def test_runtime_is_pinned_to_musicdl_2134(self):
        self.assertEqual(embedded_musicdl.MUSICDL_VERSION, "2.13.4")
        configured_sources = frozenset(
            line.split("'")[1]
            for line in CONFIG_PATH.read_text(encoding="utf-8").splitlines()
            if line.strip().startswith("name: '")
        )
        self.assertEqual(
            embedded_musicdl.SUPPORTED_SOURCES,
            configured_sources,
        )
        self.assertEqual(len(configured_sources), 21)

    def test_configure_creates_app_private_log_directory(self):
        embedded_musicdl.configure(self.temp_dir.name)
        log_dir = Path(embedded_musicdl._private_user_log_dir())

        self.assertTrue(log_dir.is_dir())
        self.assertEqual(log_dir.name, "musicdl_logs")

    def test_normalizes_modern_musicdl_song_shape(self):
        result = embedded_musicdl.normalize_library_song(
            modern_song(), "FiveSingMusicClient"
        )

        self.assertEqual(
            result,
            {
                "source": "FiveSingMusicClient",
                "name": "周杰伦",
                "identifier": "42",
                "singers": "傲艺",
                "album": "NULL",
                "ext": "mp3",
                "file_size_bytes": 8162871,
                "duration": 184.73,
                "lyric": "Lyric",
                "cover_url": "https://covers.example/cover.jpg",
                "download_url": "https://media.example/song.mp3",
                "download_url_status": {
                    "ok": True,
                    "status_code": 200,
                    "reason": ["HEAD success: status=200"],
                },
            },
        )

    def test_normalization_accepts_identifier_fallback_and_legacy_size_fields(self):
        raw = {
            "source": "MiguMusicClient",
            "name": "Song",
            "songid": "content-1",
            "singers": "Singer",
            "filesize": "1.0MB",
            "duration": "02:03",
            "download_url": "https://media.example/song.mp3",
        }

        result = embedded_musicdl.normalize_library_song(raw, "MiguMusicClient")

        self.assertEqual(result["identifier"], "content-1")
        self.assertEqual(result["name"], "Song")
        self.assertEqual(result["file_size_bytes"], 1048576)
        self.assertEqual(result["duration"], 123)
        self.assertEqual(
            result["download_url_status"],
            {"ok": True, "status_code": 200, "reason": []},
        )

    def test_normalization_drops_source_mismatch_and_unsafe_media_urls(self):
        self.assertIsNone(
            embedded_musicdl.normalize_library_song(
                modern_song(source="MiguMusicClient"), "FiveSingMusicClient"
            )
        )
        unsafe = embedded_musicdl.normalize_library_song(
            modern_song(download_url="file:///data/song.mp3"),
            "FiveSingMusicClient",
        )
        self.assertIsNone(unsafe["download_url"])
        self.assertFalse(unsafe["download_url_status"]["ok"])

    def test_generic_dispatch_mirrors_backend_pipeline_and_normalizes(self):
        FakeMusicClient.results = [
            [modern_song(identifier="first")],
            [modern_song(identifier="second")],
        ]

        with patch.object(
            embedded_musicdl,
            "_get_music_client_class",
            return_value=FakeMusicClient,
        ):
            result = embedded_musicdl.search(
                "FiveSingMusicClient", " 周杰伦 ", limit=1, timeout=3
            )

        self.assertEqual(len(FakeMusicClient.instances), 1)
        client = FakeMusicClient.instances[0]
        self.assertEqual(client.music_sources, ["FiveSingMusicClient"])
        cfg = client.init_music_clients_cfg["FiveSingMusicClient"]
        self.assertEqual(cfg["search_size_per_source"], 1)
        self.assertTrue(cfg["disable_print"])
        self.assertEqual(cfg["max_retries"], 1)
        self.assertFalse(cfg["auto_set_proxies"])
        self.assertFalse(cfg["random_update_ua"])
        self.assertTrue(cfg["work_dir"].replace("\\", "/").endswith(
            "/musicdl_outputs/FiveSingMusicClient"
        ))

        real_client = client.music_clients["FiveSingMusicClient"]
        self.assertEqual(
            real_client.construct_calls,
            [{"keyword": "周杰伦", "rule": {}, "request_overrides": {}}],
        )
        self.assertEqual(len(real_client.search_calls), 2)
        for call in real_client.search_calls:
            self.assertEqual(call["keyword"], "周杰伦")
            self.assertEqual(call["request_overrides"], {})
            self.assertIn("song_infos", call)
            self.assertIn("progress", call)

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["identifier"], "first")
        self.assertEqual(result[0]["source"], "FiveSingMusicClient")

    def test_notifies_each_normalized_song_before_the_next_search_url_runs(self):
        FakeMusicClient.results = [
            [modern_song(identifier="first"), modern_song(identifier="first")],
            [modern_song(identifier="second"), modern_song(identifier="third")],
        ]
        observed = []
        original_search = FakeRealClient._search

        def recording_search(client, **kwargs):
            observed.append(("start", len(client.search_calls)))
            return original_search(client, **kwargs)

        with patch.object(embedded_musicdl, "_get_music_client_class", return_value=FakeMusicClient), patch.object(
            FakeRealClient, "_search", recording_search
        ):
            result = embedded_musicdl.search(
                "FiveSingMusicClient",
                "周杰伦",
                limit=2,
                timeout=3,
                on_song=lambda song: observed.append(("song", song["identifier"])),
            )

        self.assertEqual(
            observed,
            [
                ("start", 0),
                ("song", "first"),
                ("start", 1),
                ("song", "second"),
            ],
        )
        self.assertEqual([song["identifier"] for song in result], ["first", "second"])

    def test_request_timeout_is_thread_local_and_overrides_upstream_defaults(self):
        FakeMusicClient.results = [[modern_song(identifier="first")]]
        observed = []
        original_search = FakeRealClient._search

        def capturing_request(self, method, url, **kwargs):
            observed.append(kwargs)
            return None

        def requesting_search(client, **kwargs):
            embedded_musicdl._bounded_request(
                None, "GET", "https://media.example/song.mp3", timeout=10
            )
            return original_search(client, **kwargs)

        with patch.object(embedded_musicdl, "_get_music_client_class", return_value=FakeMusicClient), patch.object(
            FakeRealClient, "_search", requesting_search
        ), patch.object(embedded_musicdl, "_ORIGINAL_REQUEST", capturing_request):
            embedded_musicdl.search("FiveSingMusicClient", "song", limit=2, timeout=2.5)
            self.assertFalse(hasattr(embedded_musicdl._REQUEST_LOCAL, "timeout"))
            embedded_musicdl._bounded_request(
                None, "GET", "https://media.example/outside-search.mp3", timeout=10
            )

        self.assertEqual(observed[0]["timeout"], (2.5, 2.5))
        # Work outside an embedded search keeps a caller-provided timeout.
        self.assertEqual(observed[1]["timeout"], 10)

    def test_rejects_sources_outside_allowlist_without_loading_musicdl(self):
        with patch.object(embedded_musicdl, "_get_music_client_class") as factory:
            with self.assertRaises(embedded_musicdl.UnsupportedSourceError):
                embedded_musicdl.search("UnknownMusicClient", "周杰伦")

        factory.assert_not_called()


if __name__ == "__main__":
    unittest.main()
