#!/usr/bin/env python3
"""Local admin website for building bilingual Relic Run question banks."""

from __future__ import annotations

import argparse
import html
import io
import json
import math
import os
import re
import threading
import uuid
import zipfile
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from xml.sax.saxutils import escape


ROOT = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("RELIC_QUESTION_BANK_DATA", ROOT / "data"))
DATA_FILE = DATA_DIR / "games.json"
LOCK = threading.RLock()
MAX_GAMES = 100
MAX_QUESTIONS = 500
MAX_BODY = 128_000

CATEGORIES = {
    "quiz": ("Knowledge quiz", "Multiple choice · four options and one correct letter."),
    "text": ("Short answer", "A typed answer; spelling and case do not matter."),
    "math": ("Mental math", "A numeric answer."),
    "history": ("History", "A year or other numeric answer."),
    "estimate": ("Closest guess", "A numeric answer; the closest guess wins."),
    "physical": ("In the room", "A host-judged activity; no answer key is used."),
    "charades": ("Charades", "Use one word or short phrase to act out, not an instruction."),
}

STYLE = """
:root{color-scheme:dark;--bg:#071426;--panel:#10253a;--line:#29465e;--text:#eef6fa;--muted:#a9bfce;--accent:#78f0d1;--gold:#ffda80}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 10% 0,#163a50 0,transparent 45%),var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,sans-serif}
header,main{width:min(1120px,calc(100% - 32px));margin:auto}header{display:flex;align-items:center;justify-content:space-between;padding:24px 0;border-bottom:1px solid var(--line)}header a{color:inherit;text-decoration:none;font-weight:850;font-size:20px;letter-spacing:.04em}
main{padding:28px 0 64px}h1,h2,h3,p{margin-top:0}h1{font-size:clamp(28px,5vw,44px);line-height:1.12;margin-bottom:12px}h2{font-size:24px;margin-bottom:12px}h3{font-size:18px;margin-bottom:7px}.muted,small{color:var(--muted)}.lead{max-width:760px;color:var(--muted);font-size:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px;margin:24px 0}.card,.panel{background:linear-gradient(145deg,#142e43,#0c1d30);border:1px solid var(--line);border-radius:18px;padding:20px;box-shadow:0 12px 40px #0002}.card{display:flex;flex-direction:column;gap:12px}.card a{font-size:20px;color:var(--accent);font-weight:750}.spread{display:flex;align-items:center;justify-content:space-between;gap:12px}.stack{display:grid;gap:12px}.pill{display:inline-block;border:1px solid #78f0d144;background:#78f0d10d;color:var(--accent);border-radius:999px;padding:3px 10px;font-size:13px}
label{display:grid;gap:6px;font-weight:650}input,select,textarea{width:100%;border:1px solid #496579;border-radius:10px;background:#071a2b;color:var(--text);font:inherit;padding:11px 12px}textarea{min-height:84px;resize:vertical}input::placeholder,textarea::placeholder{color:#7891a4}.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
button,.button{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid #526b7f;border-radius:10px;background:#1a344a;color:var(--text);padding:10px 15px;font:inherit;font-weight:720;text-decoration:none;cursor:pointer}button.primary,.button.primary{background:linear-gradient(#ffe69d,#ffc855);color:#322608;border:0}.button:hover,button:hover{filter:brightness(1.08)}button.danger{border-color:#a95f5f;color:#ffd9d9}.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.note{border-left:3px solid var(--accent);padding:9px 13px;background:#78f0d10b;color:var(--muted);border-radius:5px}.notice{padding:12px 15px;border-radius:10px;background:#ffda8018;border:1px solid #ffda8050;margin:16px 0}
.question{border-top:1px solid var(--line);padding:15px 0}.question:first-child{border-top:0}.question p{margin:6px 0}.conditional[hidden]{display:none!important}.count{font-variant-numeric:tabular-nums;color:var(--gold)}.back{color:var(--accent);text-decoration:none;font-weight:700}.empty{padding:24px;text-align:center;border:1px dashed #496579;border-radius:14px;color:var(--muted)}
@media(max-width:620px){header{padding:16px 0}.two{grid-template-columns:1fr}.four{grid-template-columns:repeat(2,minmax(0,1fr))}.card,.panel{padding:16px}main{padding-top:22px}}
"""


def _escape(value: object) -> str:
    return html.escape(str(value), quote=True)


def _page(title: str, body: str) -> str:
    return (
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
        f"<title>{_escape(title)} · Relic Run Banks</title><style>{STYLE}</style></head>"
        f"<body><header><a href=\"/\">RELIC RUN · QUESTION BANKS</a>"
        "<span class=\"pill\">Local admin</span></header><main>"
        f"{body}</main></body></html>"
    )


def _load_store() -> dict:
    with LOCK:
        if not DATA_FILE.exists():
            return {"games": []}
        store = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    if not isinstance(store, dict) or not isinstance(store.get("games"), list):
        raise ValueError(f"Question bank data is invalid: {DATA_FILE}")
    return store


def _save_store(store: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    temporary = DATA_FILE.with_suffix(".tmp")
    with LOCK:
        temporary.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary.replace(DATA_FILE)


def _find_game(store: dict, game_id: str) -> dict:
    game = next((item for item in store["games"] if item.get("id") == game_id), None)
    if game is None:
        raise ValueError("That themed game was not found.")
    return game


def _required(data: dict[str, list[str]], key: str, label: str, limit: int) -> str:
    value = data.get(key, [""])[0].strip()
    if not value:
        raise ValueError(f"{label} is required.")
    if len(value) > limit:
        raise ValueError(f"{label} must be {limit} characters or fewer.")
    return value


def _optional(data: dict[str, list[str]], key: str, label: str, limit: int) -> str:
    value = data.get(key, [""])[0].strip()
    if len(value) > limit:
        raise ValueError(f"{label} must be {limit} characters or fewer.")
    return value


def create_game(name: str) -> dict:
    name = name.strip()
    if not name or len(name) > 80:
        raise ValueError("Give the themed game a name (up to 80 characters).")
    with LOCK:
        store = _load_store()
        if len(store["games"]) >= MAX_GAMES:
            raise ValueError(f"Keep the admin site to {MAX_GAMES} themed games.")
        if any(game["name"].casefold() == name.casefold() for game in store["games"]):
            raise ValueError("A themed game with that name already exists.")
        game = {"id": uuid.uuid4().hex, "name": name, "questions": []}
        store["games"].append(game)
        _save_store(store)
    return game


def _question_from_form(data: dict[str, list[str]]) -> dict:
    category = _required(data, "category", "Category", 20)
    if category not in CATEGORIES:
        raise ValueError("Choose one of the supported question categories.")
    english = _required(data, "en_question", "English question or prompt", 364)
    hungarian = _optional(data, "hu_question", "Hungarian question or prompt", 364)
    question = {
        "id": uuid.uuid4().hex,
        "category": category,
        "english": {"question": english},
        "hungarian": {"question": hungarian},
    }

    if category == "quiz":
        letter = _required(data, "correct", "Correct option", 1).upper()
        if letter not in "ABCD":
            raise ValueError("Choose A, B, C or D as the correct option.")
        options_en, options_hu = [], []
        for letter_name in "ABCD":
            options_en.append(_required(data, f"en_{letter_name}", f"English option {letter_name}", 244))
            options_hu.append(_optional(data, f"hu_{letter_name}", f"Hungarian option {letter_name}", 244))
        question["correct"] = letter
        question["english"]["options"] = options_en
        question["hungarian"]["options"] = options_hu
    elif category == "text":
        question["english"]["answer"] = _required(data, "en_answer", "English correct answer", 180)
        question["hungarian"]["answer"] = _optional(data, "hu_answer", "Hungarian correct answer", 180)
    elif category in {"math", "history", "estimate"}:
        raw_number = _required(data, "number", "Numeric answer", 40).replace(",", ".")
        if not re.fullmatch(r"[+-]?\d+(?:\.\d+)?", raw_number):
            raise ValueError("Enter a number using digits and an optional decimal point.")
        try:
            answer = Decimal(raw_number)
        except InvalidOperation as error:
            raise ValueError("Enter a valid numeric answer.") from error
        if not answer.is_finite() or not math.isfinite(float(answer)):
            raise ValueError("Enter a finite numeric answer.")
        question["number"] = format(answer, "f")
    elif category == "charades":
        if len(english.split()) > 5:
            raise ValueError("Charades prompts should be one word or a short phrase, not an instruction.")

    return question


def add_question(game_id: str, data: dict[str, list[str]]) -> dict:
    with LOCK:
        store = _load_store()
        game = _find_game(store, game_id)
        if len(game["questions"]) >= MAX_QUESTIONS:
            raise ValueError(f"Each themed game can contain up to {MAX_QUESTIONS} questions.")
        question = _question_from_form(data)
        game["questions"].append(question)
        _save_store(store)
    return question


def delete_question(game_id: str, question_id: str) -> None:
    with LOCK:
        store = _load_store()
        game = _find_game(store, game_id)
        remaining = [q for q in game["questions"] if q["id"] != question_id]
        if len(remaining) == len(game["questions"]):
            raise ValueError("That question was not found.")
        game["questions"] = remaining
        _save_store(store)


def _workbook_rows(game: dict, language: str) -> list[list[str]]:
    other_language = "hungarian" if language == "english" else "english"
    rows = [["Type", "Question", "Correct answer", "Option A", "Option B", "Option C", "Option D"]]
    for question in game["questions"]:
        category = question["category"]
        current = question[language]
        fallback = question[other_language]
        prompt = current.get("question") or fallback["question"]
        answer = ""
        options = ["", "", "", ""]
        if category == "quiz":
            answer = question["correct"]
            options = [
                current["options"][i] or fallback["options"][i]
                for i in range(4)
            ]
        elif category == "text":
            answer = current.get("answer") or fallback["answer"]
        elif category in {"math", "history", "estimate"}:
            answer = question["number"]
        rows.append([category, prompt, answer, *options])
    return rows


def _column_name(index: int) -> str:
    result = ""
    while index:
        index, remainder = divmod(index - 1, 26)
        result = chr(65 + remainder) + result
    return result


def _xlsx_cell(reference: str, value: str) -> str:
    if value == "":
        return ""
    if re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", value):
        return f'<c r="{reference}" t="n"><v>{value}</v></c>'
    return (
        f'<c r="{reference}" t="inlineStr"><is><t xml:space="preserve">'
        f"{escape(value)}</t></is></c>"
    )


def make_xlsx(game: dict) -> bytes:
    if not game["questions"]:
        raise ValueError("Add at least one question before downloading the workbook.")
    files = {
        "[Content_Types].xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>"
        ),
        "xl/workbook.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<sheets><sheet name="en" sheetId="1" r:id="rId1"/>'
            '<sheet name="hu" sheetId="2" r:id="rId2"/></sheets></workbook>'
        ),
        "xl/_rels/workbook.xml.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'
            "</Relationships>"
        ),
    }
    for sheet_index, language in enumerate(("english", "hungarian"), 1):
        rows = _workbook_rows(game, language)
        row_xml = []
        for row_index, row in enumerate(rows, 1):
            cells = "".join(
                _xlsx_cell(f"{_column_name(column_index)}{row_index}", value)
                for column_index, value in enumerate(row, 1)
            )
            row_xml.append(f'<row r="{row_index}">{cells}</row>')
        files[f"xl/worksheets/sheet{sheet_index}.xml"] = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f'<sheetData>{"".join(row_xml)}</sheetData></worksheet>'
        )

    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as workbook:
        for name, content in files.items():
            workbook.writestr(name, content)
    return output.getvalue()


def _category_counts(game: dict) -> dict[str, int]:
    counts = {category: 0 for category in CATEGORIES}
    for question in game["questions"]:
        counts[question["category"]] += 1
    return counts


def render_index(message: str = "") -> str:
    store = _load_store()
    cards = []
    for game in store["games"]:
        counts = _category_counts(game)
        cards.append(
            '<article class="card">'
            f'<div class="spread"><a href="/games/{game["id"]}">{_escape(game["name"])}</a>'
            f'<span class="count">{len(game["questions"])} questions</span></div>'
            f'<p class="muted">{len([n for n in counts.values() if n])} categories in use</p>'
            f'<div class="actions"><a class="button" href="/games/{game["id"]}">Open question bank</a>'
            f'<a class="button" href="/games/{game["id"]}/download.xlsx">Download XLSX</a></div></article>'
        )
    notice = f'<div class="notice">{_escape(message)}</div>' if message else ""
    empty = '<div class="empty">No themed games yet. Create one below to start collecting questions.</div>'
    body = (
        '<h1>Build a question bank for your group</h1>'
        '<p class="lead">Create a separate bank for each themed game night or group, such as '
        '<b>Regnum csapat</b> or <b>Plébániai közösség</b>. Add questions by category, then '
        'download a bilingual workbook for Relic Run.</p>'
        f"{notice}<section class=\"panel\"><h2>Create a themed game</h2>"
        '<form method="post" action="/games" class="actions">'
        '<label style="flex:1;min-width:220px">Game or group name'
        '<input name="name" maxlength="80" placeholder="e.g. Regnum csapat" required></label>'
        '<button class="primary" type="submit">Create game</button></form></section>'
        f'<section><div class="spread" style="margin:26px 0 12px"><h2>Your games</h2>'
        f'<span class="count">{len(cards)} / {MAX_GAMES}</span></div>'
        f'{"".join(cards) if cards else empty}</section>'
        '<p class="note">RPS and Tic-tac-toe are built-in duels and do not use questions. '
        'All seven prompt categories used by the game are available inside every themed bank.</p>'
    )
    return _page("Themed question banks", body)


def render_game(game: dict, message: str = "") -> str:
    counts = _category_counts(game)
    notice = f'<div class="notice">{_escape(message)}</div>' if message else ""
    category_options = "".join(
        f'<option value="{category}">{_escape(label)}</option>'
        for category, (label, _) in CATEGORIES.items()
    )
    options_en = "".join(
        f'<label>Option {letter} (English)<input name="en_{letter}" maxlength="244" '
        f'placeholder="English option {letter}" {"required" if letter == "A" else ""}></label>'
        for letter in "ABCD"
    )
    options_hu = "".join(
        f'<label>Option {letter} (Magyar, optional)<input name="hu_{letter}" maxlength="244" '
        f'placeholder="Magyar válasz {letter}"></label>'
        for letter in "ABCD"
    )
    conditionals = (
        '<div class="conditional stack" data-for="quiz">'
        '<label>Correct option<select name="correct"><option>A</option><option>B</option><option>C</option><option>D</option></select></label>'
        '<h3>Answer choices</h3><div class="four">'
        f"{options_en}</div><div class=\"four\">{options_hu}</div></div>"
        '<div class="conditional stack" data-for="text">'
        '<div class="two"><label>Correct answer (English)<input name="en_answer" maxlength="180"></label>'
        '<label>Correct answer (Magyar, optional)<input name="hu_answer" maxlength="180"></label></div></div>'
        '<div class="conditional" data-for="math history estimate">'
        '<label>Numeric answer<input name="number" inputmode="decimal" maxlength="40" placeholder="e.g. 42"></label></div>'
        '<p class="conditional note" data-for="physical">The host judges this challenge; leave the answer blank.</p>'
        '<p class="conditional note" data-for="charades">Enter one guessable word or short phrase, such as “penguin” — not an instruction like “act like a penguin”.</p>'
    )
    questions = []
    for question in game["questions"]:
        category = question["category"]
        en = question["english"]
        hu = question["hungarian"]
        answer_hint = ""
        if category == "quiz":
            answer_hint = f'<small>Correct option: {question["correct"]}</small>'
        elif category == "text":
            answer_hint = f'<small>Answer: {_escape(en["answer"])}</small>'
        elif category in {"math", "history", "estimate"}:
            answer_hint = f'<small>Numeric answer: {_escape(question["number"])}</small>'
        question_line = (
            '<article class="question"><div class="spread">'
            f'<span class="pill">{_escape(CATEGORIES[category][0])}</span>'
            f'<form method="post" action="/games/{game["id"]}/questions/{question["id"]}/delete">'
            '<button class="danger" type="submit" aria-label="Delete question">Delete</button></form></div>'
            f'<p><b>EN:</b> {_escape(en["question"])}</p>'
            f'<p><b>HU:</b> {_escape(hu.get("question") or en["question"])}</p>'
            f'{answer_hint}</article>'
        )
        questions.append(question_line)
    category_summary = " · ".join(
        f'{_escape(CATEGORIES[category][0])} {count}'
        for category, count in counts.items()
    )
    question_list = "".join(questions) or '<div class="empty">No questions yet. Add the first prompt above.</div>'
    body = (
        '<p><a class="back" href="/">← All themed games</a></p>'
        f'<div class="spread"><div><h1>{_escape(game["name"])}</h1>'
        f'<p class="lead">{len(game["questions"])} / {MAX_QUESTIONS} questions</p></div>'
        f'<a class="button primary" href="/games/{game["id"]}/download.xlsx">Download final XLSX</a></div>'
        f"{notice}<p class=\"muted\">{category_summary}</p>"
        '<section class="panel"><h2>Add a question</h2>'
        f'<form method="post" action="/games/{game["id"]}/questions" class="stack">'
        '<label>Category<select name="category" id="category">'
        f"{category_options}</select></label>"
        '<p class="muted" id="category-help"></p>'
        '<div class="two"><label>Question or prompt (English)<textarea name="en_question" maxlength="364" required></textarea></label>'
        '<label>Magyar kérdés vagy feladat (optional)<textarea name="hu_question" maxlength="364"></textarea></label></div>'
        f"{conditionals}"
        '<button class="primary" type="submit">Add to question bank</button></form></section>'
        '<section style="margin-top:28px"><div class="spread"><h2>Question bank</h2>'
        f'<span class="count">{len(game["questions"])} questions</span></div>'
        f'<div class="panel">{question_list}</div></section>'
        '<script>'
        'const details={'
        + ",".join(
            f'"{category}":["{_escape(label)}","{_escape(description)}"]'
            for category, (label, description) in CATEGORIES.items()
        )
        + '};'
        'const select=document.querySelector("#category");'
        'function updateCategory(){'
        'const type=select.value;'
        'document.querySelectorAll(".conditional").forEach(el=>{'
        'const show=el.dataset.for.split(" ").includes(type);'
        'el.hidden=!show;el.querySelectorAll("input,select,textarea").forEach(field=>{'
        'field.disabled=!show;field.required=show&&field.dataset.alwaysRequired==="true";});});'
        'document.querySelectorAll("[data-for=quiz] input[name^=en_]").forEach((el,i)=>el.required=type==="quiz"&&i<4);'
        'document.querySelector("[name=correct]").required=type==="quiz";'
        'document.querySelector("[name=en_answer]").required=type==="text";'
        'document.querySelector("[name=number]").required=["math","history","estimate"].includes(type);'
        'document.querySelector("#category-help").textContent=details[type][1];}'
        'select.addEventListener("change",updateCategory);updateCategory();'
        '</script>'
    )
    return _page(game["name"], body)


def render_error(message: str) -> str:
    return _page(
        "Question bank error",
        f'<h1>Could not save that change</h1><p class="notice">{_escape(message)}</p>'
        '<p><a class="back" href="/">Return to your themed games</a></p>',
    )


class Handler(BaseHTTPRequestHandler):
    server_version = "RelicQuestionBanks/1.0"

    def _send_html(self, content: str, status: int = 200) -> None:
        payload = content.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(payload)

    def _redirect(self, location: str) -> None:
        self.send_response(303)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _form(self) -> dict[str, list[str]]:
        length = int(self.headers.get("Content-Length", "0"))
        if length < 0 or length > MAX_BODY:
            raise ValueError("Form is too large.")
        raw = self.rfile.read(length).decode("utf-8", errors="strict")
        return parse_qs(raw, keep_blank_values=True, max_num_fields=100)

    def do_GET(self) -> None:
        parts = [unquote(part) for part in urlsplit(self.path).path.strip("/").split("/") if part]
        query = parse_qs(urlsplit(self.path).query)
        try:
            if not parts:
                self._send_html(render_index(query.get("message", [""])[0]))
                return
            if len(parts) == 2 and parts[0] == "games":
                store = _load_store()
                game = _find_game(store, parts[1])
                self._send_html(render_game(game, query.get("message", [""])[0]))
                return
            if len(parts) == 3 and parts[0] == "games" and parts[2] == "download.xlsx":
                store = _load_store()
                game = _find_game(store, parts[1])
                payload = make_xlsx(game)
                safe_name = re.sub(r"[^a-z0-9]+", "-", game["name"].casefold()).strip("-") or "question-bank"
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                self.send_header("Content-Disposition", f'attachment; filename="{safe_name}.xlsx"')
                self.send_header("Content-Length", str(len(payload)))
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(payload)
                return
            self._send_html(render_error("Page not found."), 404)
        except ValueError as error:
            self._send_html(render_error(str(error)), 404)

    def do_POST(self) -> None:
        parts = [unquote(part) for part in urlsplit(self.path).path.strip("/").split("/") if part]
        try:
            data = self._form()
            if parts == ["games"]:
                game = create_game(_required(data, "name", "Game or group name", 80))
                self._redirect(f"/games/{game['id']}")
                return
            if len(parts) == 3 and parts[0] == "games" and parts[2] == "questions":
                add_question(parts[1], data)
                self._redirect(f"/games/{parts[1]}?message=Question+added")
                return
            if len(parts) == 5 and parts[0] == "games" and parts[2] == "questions" and parts[4] == "delete":
                delete_question(parts[1], parts[3])
                self._redirect(f"/games/{parts[1]}?message=Question+deleted")
                return
            self._send_html(render_error("Page not found."), 404)
        except (UnicodeDecodeError, ValueError) as error:
            self._send_html(render_error(str(error)), 400)

    def log_message(self, format_string: str, *args: object) -> None:
        print(f"[{self.log_date_time_string()}] {format_string % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the local Relic Run question-bank admin site.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (defaults to localhost only).")
    parser.add_argument("--port", type=int, default=8765, help="HTTP port (default: 8765).")
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Question-bank admin: http://{args.host}:{args.port}/")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping question-bank admin.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
