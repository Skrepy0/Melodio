import json
import sys
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import ANY, patch


PYTHON_ROOT = Path(__file__).resolve().parents[2] / "android" / "app" / "src" / "main" / "python"
sys.path.insert(0, str(PYTHON_ROOT))

import embedded_search  # noqa: E402


class EmbeddedSearchTest(unittest.TestCase):
    def test_rejects_implicit_or_unknown_sources(self):
        result = json.loads(embedded_search.search([], "song"))
        self.assertEqual(result["status"], "done")
        self.assertEqual(result["items"], [])
        self.assertEqual(result["sources"], [])

        result = json.loads(embedded_search.search(["UnknownMusicClient"], "song"))
        self.assertEqual(result["items"], [])
        self.assertEqual(result["sources"][0]["state"], "skipped")

    @patch(
        "embedded_search.embedded_musicdl.search",
        return_value=[{"source": "MiguMusicClient", "name": "Song", "identifier": "1"}],
    )
    def test_normalizes_supported_source_results(self, search):
        result = json.loads(embedded_search.search(["MiguMusicClient"], "song", 3, 9))
        self.assertEqual(result["status"], "done")
        self.assertEqual(result["items"][0]["source"], "MiguMusicClient")
        self.assertEqual(result["sources"], [{"source": "MiguMusicClient", "state": "succeeded"}])
        search.assert_called_once_with("MiguMusicClient", "song", 3, 9.0, on_song=ANY)

    @patch("embedded_search.embedded_musicdl.search", return_value=[])
    def test_deduplicates_source_names_without_mutating_input(self, search):
        clients = ["MiguMusicClient", "MiguMusicClient"]
        embedded_search.search(clients, "song")
        self.assertEqual(clients, ["MiguMusicClient", "MiguMusicClient"])
        search.assert_called_once()

    @patch("embedded_search.embedded_musicdl.search", side_effect=RuntimeError("network"))
    def test_isolates_source_failure_in_terminal_payload(self, search):
        result = json.loads(embedded_search.search(["MiguMusicClient"], "song"))
        self.assertEqual(result["items"], [])
        self.assertEqual(result["sources"], [{"source": "MiguMusicClient", "state": "failed"}])
        search.assert_called_once()

    @patch("embedded_search.embedded_musicdl.search")
    def test_skips_failed_source_without_dropping_other_results(self, search):
        def route(source, keyword, limit, timeout, on_song=None):
            if source == "KuwoMusicClient":
                raise RuntimeError("upstream unavailable")
            return [{"source": source, "name": "Song", "identifier": "1"}]

        search.side_effect = route
        result = json.loads(
            embedded_search.search(["KuwoMusicClient", "BilibiliMusicClient"], "song")
        )

        self.assertEqual(result["status"], "done")
        self.assertEqual(
            [item["source"] for item in result["items"]], ["BilibiliMusicClient"]
        )
        self.assertEqual(
            result["sources"],
            [
                {"source": "KuwoMusicClient", "state": "failed"},
                {"source": "BilibiliMusicClient", "state": "succeeded"},
            ],
        )
        self.assertEqual(search.call_count, 2)

    @patch("embedded_search.embedded_musicdl.configure")
    @patch("embedded_search.embedded_musicdl.search", return_value=[])
    def test_configures_runtime_directory_before_supported_source(
        self, search, configure
    ):
        result = json.loads(
            embedded_search.search(
                ["MiguMusicClient"], "song", 3, 9, directory="/app/files"
            )
        )

        configure.assert_called_once_with("/app/files")
        search.assert_called_once_with("MiguMusicClient", "song", 3, 9.0, on_song=ANY)
        self.assertEqual(result["status"], "done")

    def test_streams_each_song_while_other_sources_are_still_running(self):
        release_slow = threading.Event()
        callbacks = []

        def route(source, keyword, limit, timeout, on_song=None):
            if source == "MiguMusicClient":
                self.assertTrue(release_slow.wait(1.0))
            song = {"source": source, "name": "Song", "identifier": f"{source}-1"}
            on_song(song)
            return [song]

        def on_item(source, payload):
            callbacks.append((source, json.loads(payload)))
            if source == "FiveSingMusicClient":
                release_slow.set()

        with patch("embedded_search.embedded_musicdl.search", side_effect=route) as search:
            result = json.loads(
                embedded_search.search_stream(
                    ["MiguMusicClient", "FiveSingMusicClient"],
                    "song",
                    limit=2,
                    each_song_timeout=3,
                    total_timeout=10,
                    on_item=on_item,
                )
            )

        self.assertEqual(
            [(source, len(batch), batch[0]["identifier"]) for source, batch in callbacks],
            [
                ("FiveSingMusicClient", 1, "FiveSingMusicClient-1"),
                ("MiguMusicClient", 1, "MiguMusicClient-1"),
            ],
        )
        self.assertEqual(
            [item["source"] for item in result["items"]],
            ["FiveSingMusicClient", "MiguMusicClient"],
        )
        self.assertEqual(
            result["sources"],
            [
                {"source": "MiguMusicClient", "state": "succeeded"},
                {"source": "FiveSingMusicClient", "state": "succeeded"},
            ],
        )
        self.assertEqual(search.call_count, 2)

    def test_total_budget_keeps_emitted_source_successful_and_marks_silent_source_timed_out(self):
        release_slow = threading.Event()
        callbacks = []

        def route(source, keyword, limit, timeout, on_song=None):
            if source == "MiguMusicClient":
                release_slow.wait(1.0)
            song = {"source": source, "name": "Song", "identifier": "1"}
            on_song(song)
            return [song]

        started = time.monotonic()
        try:
            with patch("embedded_search.embedded_musicdl.search", side_effect=route):
                result = json.loads(
                    embedded_search.search_stream(
                        ["MiguMusicClient", "FiveSingMusicClient"],
                        "song",
                        each_song_timeout=5,
                        total_timeout=0.15,
                        on_item=lambda source, payload: callbacks.append(
                            (time.monotonic() - started, source)
                        ),
                    )
                )
            elapsed = time.monotonic() - started
        finally:
            release_slow.set()

        self.assertLess(elapsed, 0.8)
        self.assertEqual([item["source"] for item in result["items"]], ["FiveSingMusicClient"])
        self.assertEqual(
            [source for _, source in callbacks], ["FiveSingMusicClient"]
        )
        self.assertLess(callbacks[0][0], 0.15 + 0.1)
        self.assertEqual(
            result["sources"],
            [
                {"source": "MiguMusicClient", "state": "timed-out"},
                {"source": "FiveSingMusicClient", "state": "succeeded"},
            ],
        )

    def test_deadline_stops_source_after_it_emitted_songs_without_timeout(self):
        release_after_emit = threading.Event()

        def route(source, keyword, limit, timeout, on_song=None):
            song = {"source": source, "name": "Song", "identifier": "early"}
            on_song(song)
            release_after_emit.wait(1.0)
            return [song]

        started = time.monotonic()
        try:
            with patch("embedded_search.embedded_musicdl.search", side_effect=route):
                result = json.loads(
                    embedded_search.search_stream(
                        ["MiguMusicClient"],
                        "song",
                        total_timeout=0.15,
                    )
                )
            elapsed = time.monotonic() - started
        finally:
            release_after_emit.set()

        self.assertLess(elapsed, 0.8)
        self.assertEqual([item["identifier"] for item in result["items"]], ["early"])
        self.assertEqual(
            result["sources"], [{"source": "MiguMusicClient", "state": "succeeded"}]
        )

    def test_late_upstream_timeout_does_not_relabel_emitted_source_as_failed(self):
        def route(source, keyword, limit, timeout, on_song=None):
            song = {"source": source, "name": "Song", "identifier": "early"}
            on_song(song)
            raise TimeoutError("upstream read timed out")

        with patch("embedded_search.embedded_musicdl.search", side_effect=route):
            result = json.loads(
                embedded_search.search_stream(
                    ["MiguMusicClient"],
                    "song",
                    total_timeout=5,
                )
            )

        self.assertEqual([item["identifier"] for item in result["items"]], ["early"])
        self.assertEqual(
            result["sources"], [{"source": "MiguMusicClient", "state": "succeeded"}]
        )

    def test_total_budget_marks_every_silent_source_timed_out(self):
        release_silent = threading.Event()

        def route(source, keyword, limit, timeout, on_song=None):
            release_silent.wait(1.0)
            return []

        started = time.monotonic()
        try:
            with patch("embedded_search.embedded_musicdl.search", side_effect=route):
                result = json.loads(
                    embedded_search.search_stream(
                        ["MiguMusicClient", "FiveSingMusicClient"],
                        "song",
                        total_timeout=0.15,
                    )
                )
            elapsed = time.monotonic() - started
        finally:
            release_silent.set()

        self.assertLess(elapsed, 0.8)
        self.assertEqual(result["items"], [])
        self.assertEqual(
            result["sources"],
            [
                {"source": "MiguMusicClient", "state": "timed-out"},
                {"source": "FiveSingMusicClient", "state": "timed-out"},
            ],
        )

    @patch("embedded_search.embedded_musicdl.search", return_value=[])
    def test_applies_per_source_limit_and_each_song_transport_budget(self, search):
        result = json.loads(
            embedded_search.search_stream(
                ["MiguMusicClient", "FiveSingMusicClient"],
                "song",
                limit=3,
                each_song_timeout=4,
                total_timeout=100,
            )
        )

        self.assertEqual(search.call_count, 2)
        for call in search.call_args_list:
            source, keyword, limit, timeout = call.args
            self.assertIn(source, embedded_search.SUPPORTED_SOURCES)
            self.assertEqual(keyword, "song")
            self.assertEqual(limit, 3)
            # Same allowance formula as official/custom: each * sources * limit.
            self.assertEqual(timeout, 24.0)
            self.assertTrue(callable(call.kwargs["on_song"]))
        self.assertEqual(result["status"], "done")

    @patch("embedded_search.embedded_musicdl.configure")
    @patch("embedded_search.embedded_musicdl.search")
    def test_runtime_configuration_failure_marks_supported_source_failed(
        self, search, configure
    ):
        configure.side_effect = OSError("private directory unavailable")

        result = json.loads(embedded_search.search(["MiguMusicClient"], "song"))

        search.assert_not_called()
        self.assertEqual(result["items"], [])
        self.assertEqual(
            result["sources"], [{"source": "MiguMusicClient", "state": "failed"}]
        )


if __name__ == "__main__":
    unittest.main()
