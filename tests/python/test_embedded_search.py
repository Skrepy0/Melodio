import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch


PYTHON_ROOT = Path(__file__).resolve().parents[2] / "android" / "app" / "src" / "main" / "python"
sys.path.insert(0, str(PYTHON_ROOT))

import embedded_search  # noqa: E402


class EmbeddedSearchTest(unittest.TestCase):
    def test_rejects_implicit_or_unknown_sources(self):
        result = json.loads(embedded_search.search([], "song"))
        self.assertEqual(result["status"], "done")
        self.assertEqual(result["items"], [])
        self.assertEqual(result["sources"], [])

        result = json.loads(embedded_search.search(["KuwoMusicClient"], "song"))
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
        search.assert_called_once_with("MiguMusicClient", "song", 3, 9)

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


if __name__ == "__main__":
    unittest.main()
