import sys
import unittest
from pathlib import Path
from unittest.mock import patch


PYTHON_ROOT = Path(__file__).resolve().parents[2] / "android" / "app" / "src" / "main" / "python"
sys.path.insert(0, str(PYTHON_ROOT))

import musicdl  # noqa: E402
from musicdl.modules.sources.fivesing import FiveSing  # noqa: E402

import embedded_fivesing  # noqa: E402


class EmbeddedFiveSingTest(unittest.TestCase):
    def test_uses_pinned_musicdl_client_as_base(self):
        self.assertEqual(musicdl.__version__, "2.3.0")
        client = embedded_fivesing.EmbeddedFiveSing(limit=1, timeout=3)

        self.assertIsInstance(client, FiveSing)
        self.assertEqual(client.source, "fivesing")
        self.assertIsNone(client.logger_handle)

    def test_parses_escaped_search_payload_without_executing_code(self):
        html = r'''dataList = '[{\"songId\":\"42\",\"songName\":\"周杰伦\",\"singer\":\"Jay\",\"downloadurl\":\"/song/42\"}]';'''

        items = embedded_fivesing._parse_search_items(html)

        self.assertEqual(items, [
            {
                "songId": "42",
                "songName": "周杰伦",
                "singer": "Jay",
                "downloadurl": "/song/42",
            }
        ])

    def test_rejects_non_data_list_payload(self):
        self.assertEqual(
            embedded_fivesing._parse_search_items(
                "dataList = '__import__(\"os\").system(\"touch /tmp/unsafe\")';"
            ),
            [],
        )

    @patch.object(
        embedded_fivesing.EmbeddedFiveSing,
        "_get_text",
        return_value=r'''dataList = '[{\"songId\":\"42\",\"songName\":\"周杰伦\",\"singer\":\"Jay\",\"downloadurl\":\"/song/42\"}]';''',
    )
    @patch.object(
        embedded_fivesing.EmbeddedFiveSing,
        "_get_json",
        side_effect=[
            {
                "code": 1000,
                "data": {
                    "squrl": "https://media.example/song.mp3",
                    "sqsize": "1048576",
                    "sqext": "mp3",
                },
            },
            {"data": {"albumName": "Album", "dynamicWords": "Lyric"}},
        ],
    )
    def test_resolves_media_into_musicdl_song_shape(self, get_json, get_text):
        client = embedded_fivesing.EmbeddedFiveSing(limit=1, timeout=3)

        result = client.search("周杰伦")

        self.assertEqual(result, [
            {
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
        ])
        get_text.assert_called_once()
        self.assertEqual(get_json.call_count, 2)


if __name__ == "__main__":
    unittest.main()
