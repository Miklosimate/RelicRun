import http.client
import json
import multiprocessing
import os
import re
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from wsgiref.util import setup_testing_defaults
from wsgiref.validate import validator
from zipfile import ZipFile
from io import BytesIO

import server


def form(**values):
    return {key: [value] for key, value in values.items()}


def add_many(folder, game_id, label):
    server.DATA_DIR = Path(folder)
    server.DATA_FILE = server.DATA_DIR / "games.json"
    for number in range(15):
        server.add_question(game_id, form(category="physical", en_question=f"{label} {number}"))


class QuestionBankTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.data_dir = Path(self.temporary.name)
        self.data_file = self.data_dir / "games.json"
        self.patch_dir = patch.object(server, "DATA_DIR", self.data_dir)
        self.patch_file = patch.object(server, "DATA_FILE", self.data_file)
        self.patch_dir.start()
        self.patch_file.start()
        server.FAILED_LOGINS.clear()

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

    def test_question_can_start_in_hungarian_and_gain_english_later(self):
        game = server.create_game("Hungarian first")
        with self.assertRaisesRegex(ValueError, "Magyar"):
            server.add_question(game["id"], form(category="text", language="hungarian", en_question="City?", en_answer="x"))
        with self.assertRaisesRegex(ValueError, "language"):
            server.add_question(game["id"], form(category="physical", language="german", en_question="x"))
        question = server.add_question(
            game["id"], form(category="text", language="hungarian", hu_question="Város?", hu_answer="Bécs")
        )
        self.assertFalse(server._is_translated(question))
        self.assertEqual(server._workbook_rows({"questions": [question]}, "english")[1][:3], ["text", "Város?", "Bécs"])
        page = server.render_game(server._load_store()["games"][0])
        self.assertIn("+ Add English", page)
        saved = server.update_question(game["id"], question["id"], form(
            category="text", language="hungarian", hu_question="Város?", hu_answer="Bécs",
            en_question="City?", en_answer="Vienna"))
        self.assertEqual(saved["id"], question["id"])
        self.assertTrue(server._is_translated(saved))
        stored = server._load_store()["games"][0]
        self.assertEqual(len(stored["questions"]), 1)
        self.assertEqual(server._workbook_rows(stored, "english")[1][:3], ["text", "City?", "Vienna"])
        self.assertNotIn("+ Add English", server.render_game(stored))

    def test_banks_saved_before_the_language_choice_still_work(self):
        old = {"id": "g", "name": "Old", "questions": [{
            "id": "q", "category": "quiz", "correct": "A",
            "english": {"question": "One?", "options": ["1", "2", "3", "4"]},
            "hungarian": {"question": "", "options": ["", "", "", ""]}}]}
        self.data_file.write_text(json.dumps({"games": [old]}), encoding="utf-8")
        game = server._load_store()["games"][0]
        self.assertIn("+ Add Magyar", server.render_game(game))
        self.assertIn('data-both="false"', server.render_question(game, game["questions"][0]))
        self.assertIn('data-both="true"', server.render_question(game, game["questions"][0], add_other=True))
        self.assertEqual(server._workbook_rows(game, "hungarian")[1], ["quiz", "One?", "A", "1", "2", "3", "4"])

    @unittest.skipUnless(server.fcntl, "needs file locks")
    def test_hosting_worker_processes_do_not_lose_each_others_questions(self):
        game = server.create_game("Busy")
        context = multiprocessing.get_context("spawn")
        workers = [context.Process(target=add_many, args=(str(self.data_dir), game["id"], name)) for name in "abc"]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join()
        self.assertEqual(len(server._load_store()["games"][0]["questions"]), 45)

    def wsgi(self, method="GET", path="/", data=None, password="long enough password", **extra):
        body = urlencode(data or {}).encode()
        environ = {"REQUEST_METHOD": method, "PATH_INFO": path, "SCRIPT_NAME": "/banks", "HTTP_HOST": "example.hu",
                   "wsgi.url_scheme": "https", "wsgi.input": BytesIO(body), "CONTENT_LENGTH": str(len(body)),
                   "QUERY_STRING": "", **extra}
        if method == "POST":
            environ["CONTENT_TYPE"] = "application/x-www-form-urlencoded"
            environ.setdefault("HTTP_ORIGIN", "https://example.hu")
        setup_testing_defaults(environ)
        result = {}

        def start_response(status, headers, exc_info=None):
            result.update(status=int(status[:3]), headers=dict(headers))
            return lambda chunk: None

        with patch.dict(os.environ, {server.PASSWORD_ENV: password}):
            chunks = validator(server.wsgi_app)(environ, start_response)
            result["body"] = b"".join(chunks).decode("utf-8", "replace")
            chunks.close()
        return result

    def test_hosted_site_needs_a_password_and_works_below_a_folder(self):
        self.assertEqual(self.wsgi(password="")["status"], 503)
        self.assertEqual(self.wsgi(password="short")["status"], 503)
        self.assertEqual(self.wsgi()["status"], 401)
        self.assertEqual(self.wsgi("POST", "/games", {"name": "Sneaky"})["status"], 401)
        self.assertEqual(self.wsgi("POST", "/login", {"password": "wrong"})["status"], 403)
        login = self.wsgi("POST", "/login", {"password": "long enough password"})
        self.assertEqual((login["status"], login["headers"]["Location"]), (303, "/banks/"))
        self.assertIn("Path=/banks;", login["headers"]["Set-Cookie"])
        self.assertIn("Secure", login["headers"]["Set-Cookie"])
        cookie = {"HTTP_COOKIE": "other=1; " + login["headers"]["Set-Cookie"].split(";")[0]}
        self.assertIn('<base href="/banks/">', self.wsgi(**cookie)["body"])
        created = self.wsgi("POST", "/games", {"name": "Hosted"}, **cookie)
        self.assertRegex(created["headers"]["Location"], r"^/banks/games/[0-9a-f]{32}$")
        self.assertEqual(self.wsgi("POST", "/games", {"name": "x"}, HTTP_ORIGIN="https://evil.example", **cookie)["status"], 403)
        self.assertEqual(self.wsgi(password="a different password", **cookie)["status"], 401)
        forged = re.sub(r"=(\d+)", lambda found: f"={int(found[1]) + 1}", cookie["HTTP_COOKIE"].split("; ")[1])
        self.assertEqual(self.wsgi(HTTP_COOKIE=forged)["status"], 401)

    def test_repeated_wrong_passwords_are_paused(self):
        for _ in range(server.LOGIN_ATTEMPTS):
            self.assertEqual(self.wsgi("POST", "/login", {"password": "nope"})["status"], 403)
        self.assertEqual(self.wsgi("POST", "/login", {"password": "long enough password"})["status"], 429)

    def test_other_devices_need_the_access_code_but_this_computer_does_not(self):
        http_server = ThreadingHTTPServer(("0.0.0.0", 0), server.Handler)
        thread = threading.Thread(target=http_server.serve_forever, daemon=True)
        thread.start()

        def request(host, method="GET", path="/", data=None, cookie=""):
            connection = http.client.HTTPConnection("127.0.0.1", http_server.server_port, timeout=5)
            headers = {"Host": host, "Cookie": cookie}
            if data:
                headers.update({"Content-Type": "application/x-www-form-urlencoded", "Origin": f"http://{host}"})
            connection.request(method, path, urlencode(data) if data else None, headers)
            response = connection.getresponse()
            result = response.status, response.read().decode(), response.getheader("Set-Cookie") or ""
            connection.close()
            return result

        try:
            with patch.dict(os.environ), patch.object(server.Handler, "log_message", lambda *args: None):
                os.environ.pop(server.PASSWORD_ENV, None)
                status, page, _ = request("localhost:8765")
                self.assertEqual(status, 200)
                self.assertIn(server.local_password(), page)
                self.assertNotIn("Log out", page)
                status, page, _ = request("192.168.1.20:8765")
                self.assertEqual(status, 401)
                self.assertNotIn(server.local_password(), page)
                status, _, cookie = request("192.168.1.20:8765", "POST", "/login", {"password": server.local_password()})
                self.assertEqual(status, 303)
                status, page, _ = request("192.168.1.20:8765", cookie=cookie.split(";")[0])
                self.assertEqual(status, 200)
                self.assertIn("Log out", page)
                self.assertNotIn(server.local_password(), page)
        finally:
            http_server.shutdown()
            http_server.server_close()
            thread.join(timeout=2)

    def test_hosting_package_contains_the_app_but_no_questions(self):
        server.create_game("Private")
        package = server.make_package(self.data_dir / "out" / "app.zip")
        with ZipFile(package) as archive:
            self.assertEqual(sorted(archive.namelist()), ["passenger_wsgi.py", "server.py"])


if __name__ == "__main__":
    unittest.main()
