import http.client
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from zipfile import ZipFile
from io import BytesIO

import server


def form(**values):
    return {key: [value] for key, value in values.items()}


class QuestionBankTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.data_dir = Path(self.temporary.name)
        self.data_file = self.data_dir / "games.json"
        self.patch_dir = patch.object(server, "DATA_DIR", self.data_dir)
        self.patch_file = patch.object(server, "DATA_FILE", self.data_file)
        self.patch_dir.start()
        self.patch_file.start()

    def tearDown(self):
        self.patch_file.stop()
        self.patch_dir.stop()
        self.temporary.cleanup()

    def test_create_persist_and_remove_questions(self):
        game = server.create_game("Regnum csapat")
        question = server.add_question(
            game["id"],
            form(category="charades", en_question="penguin", hu_question="pingvin"),
        )
        loaded = server._find_game(server._load_store(), game["id"])
        self.assertEqual(loaded["name"], "Regnum csapat")
        self.assertEqual(loaded["questions"][0]["id"], question["id"])
        server.delete_question(game["id"], question["id"])
        self.assertEqual(server._find_game(server._load_store(), game["id"])["questions"], [])

    def test_reject_duplicate_games_invalid_categories_and_long_charades(self):
        game = server.create_game("Community")
        with self.assertRaisesRegex(ValueError, "already exists"):
            server.create_game("community")
        with self.assertRaisesRegex(ValueError, "supported"):
            server.add_question(game["id"], form(category="rps", en_question="Rock?"))
        with self.assertRaisesRegex(ValueError, "short phrase"):
            server.add_question(
                game["id"],
                form(category="charades", en_question="act like a penguin right now please"),
            )
        with self.assertRaisesRegex(ValueError, "optional decimal point"):
            server.add_question(
                game["id"],
                form(category="estimate", en_question="A number?", number="1e3"),
            )

    def test_xlsx_contains_bilingual_sheets_and_all_prompt_types(self):
        game = server.create_game("Parish night")
        questions = [
            form(category="quiz", en_question="Capital?", hu_question="Főváros?",
                 correct="B", en_A="Rome", en_B="Paris", en_C="Oslo", en_D="Bern",
                 hu_A="Róma", hu_B="Párizs", hu_C="Oslo", hu_D="Bern"),
            form(category="text", en_question="City?", en_answer="Budapest", hu_question="Város?",
                 hu_answer="Budapest"),
            form(category="math", en_question="2+2?", hu_question="2+2?", number="4"),
            form(category="history", en_question="Year?", hu_question="Év?", number="1989"),
            form(category="estimate", en_question="Minutes in a week?", number="10080"),
            form(category="physical", en_question="Mime an animal", hu_question="Utánozz egy állatot"),
            form(category="charades", en_question="penguin", hu_question="pingvin"),
        ]
        for question in questions:
            server.add_question(game["id"], question)
        payload = server.make_xlsx(server._find_game(server._load_store(), game["id"]))
        with ZipFile(BytesIO(payload)) as workbook:
            self.assertIn("xl/worksheets/sheet1.xml", workbook.namelist())
            english = workbook.read("xl/worksheets/sheet1.xml").decode()
            hungarian = workbook.read("xl/worksheets/sheet2.xml").decode()
            self.assertIn('name="en"', workbook.read("xl/workbook.xml").decode())
            self.assertIn('name="hu"', workbook.read("xl/workbook.xml").decode())
            for category in server.CATEGORIES:
                self.assertIn(f">{category}<", english)
                self.assertIn(f">{category}<", hungarian)
            self.assertIn(">Párizs<", hungarian)
            self.assertIn(">pingvin<", hungarian)

    def test_empty_bank_cannot_be_downloaded(self):
        game = server.create_game("Empty")
        with self.assertRaisesRegex(ValueError, "at least one question"):
            server.make_xlsx(game)

    def test_admin_http_flow_downloads_an_importable_workbook(self):
        http_server = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        thread = threading.Thread(target=http_server.serve_forever, daemon=True)
        thread.start()
        connection = http.client.HTTPConnection("127.0.0.1", http_server.server_port)
        try:
            connection.request(
                "POST",
                "/games",
                urlencode({"name": "Regnum csapat"}),
                {"Content-Type": "application/x-www-form-urlencoded"},
            )
            response = connection.getresponse()
            self.assertEqual(response.status, 303)
            game_path = response.getheader("Location")
            connection.request(
                "POST",
                f"{game_path}/questions",
                urlencode({
                    "category": "charades",
                    "en_question": "penguin",
                    "hu_question": "pingvin",
                }),
                {"Content-Type": "application/x-www-form-urlencoded"},
            )
            self.assertEqual(connection.getresponse().status, 303)
            connection.request("GET", f"{game_path}/download.xlsx")
            workbook_response = connection.getresponse()
            payload = workbook_response.read()
            self.assertEqual(workbook_response.status, 200)
            self.assertIn("spreadsheetml", workbook_response.getheader("Content-Type"))
            with ZipFile(BytesIO(payload)) as workbook:
                sheet = workbook.read("xl/worksheets/sheet2.xml").decode()
                self.assertIn(">pingvin<", sheet)
        finally:
            connection.close()
            http_server.shutdown()
            http_server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
