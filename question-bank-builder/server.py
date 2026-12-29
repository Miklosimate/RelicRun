#!/usr/bin/env python3
"""Website for building bilingual Relic Run question banks.

Run it directly to use it on the local network, or host it on cPanel through
passenger_wsgi.py. Both go through respond(). Needs Python 3.8+, no packages.
"""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import hmac
import html
import http
import ipaddress
import io
import json
import math
import os
import re
import secrets
import socket
import threading
import time
import uuid
import webbrowser
import zipfile
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from xml.sax.saxutils import escape

try:
    import fcntl
except ImportError:  # Windows: the local server is a single process, so the thread lock is enough.
    fcntl = None


ROOT = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("RELIC_QUESTION_BANK_DATA", ROOT / "data"))
DATA_FILE = DATA_DIR / "games.json"
THREAD_LOCK = threading.RLock()
LOCK_DEPTH = 0
MAX_GAMES = 100
MAX_QUESTIONS = 500
MAX_BODY = 128_000
PASSWORD_ENV = "RELIC_QUESTION_BANK_ADMIN_PASSWORD"
MIN_PASSWORD = 10
COOKIE = "relic_banks"
SESSION_SECONDS = 30 * 24 * 3600
LOGIN_ATTEMPTS = 10
LOGIN_WINDOW = 300
FAILED_LOGINS: list[float] = []
HEADERS = ("origin", "referer", "host", "cookie", "content-type", "content-length")

# Relic Run plays in these two languages. The first item is the key used in games.json.
LANGUAGES = {"english": ("English", "en"), "hungarian": ("Magyar (Hungarian)", "hu")}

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
.language{border:1px solid var(--line);border-radius:14px;padding:16px;margin:0;min-width:0}.language legend{padding:0 8px;font-weight:750;color:var(--accent)}[hidden]{display:none!important}.missing{color:var(--gold)}.share{display:flex;flex-wrap:wrap;gap:20px;align-items:center}.share svg{width:150px;height:150px;border-radius:10px}.share code{font-size:20px;color:var(--gold);overflow-wrap:anywhere}
@media(max-width:620px){header{padding:16px 0}.two{grid-template-columns:1fr}.four{grid-template-columns:repeat(2,minmax(0,1fr))}.card,.panel{padding:16px}main{padding-top:22px}}
"""


def _escape(value: object) -> str:
    return html.escape(str(value), quote=True)


LOGOUT = '<form method="post" action="logout"><button type="submit">Log out</button></form>'


def _page(title: str, body: str, base_path: str = "", signed_in: bool = True) -> str:
    logout = LOGOUT if signed_in else ""
    return (
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
        f'<base href="{_escape(base_path.rstrip("/") + "/")}">'
        f"<title>{_escape(title)} · Relic Run Banks</title><style>{STYLE}</style></head>"
        f"<body><header><a href=\"./\">RELIC RUN · QUESTION BANKS</a>"
        f"{logout}</header><main>"
        f"{body}</main></body></html>"
    )


@contextlib.contextmanager
def _locked():
    """Serialize changes across threads and, on hosting, across worker processes."""
    global LOCK_DEPTH
    with THREAD_LOCK:
        handle = None
        if fcntl and LOCK_DEPTH == 0:
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            handle = open(DATA_DIR / ".lock", "w")
            fcntl.flock(handle, fcntl.LOCK_EX)
        LOCK_DEPTH += 1
        try:
            yield
        finally:
            LOCK_DEPTH -= 1
            if handle:
                handle.close()


def _load_store() -> dict:
    with _locked():
        if not DATA_FILE.exists():
            return {"games": []}
        store = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    if not isinstance(store, dict) or not isinstance(store.get("games"), list):
        raise ValueError(f"Question bank data is invalid: {DATA_FILE}")
    return store


def _save_store(store: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    temporary = DATA_FILE.with_suffix(".tmp")
    with _locked():
        descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as data_file:
            data_file.write(json.dumps(store, ensure_ascii=False, indent=2) + "\n")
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
    with _locked():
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
    """Read a question. Its own language must be complete; the other is optional."""
    language = data.get("language", ["english"])[0]
    if language not in LANGUAGES:
        raise ValueError("Choose the language of this question.")
    category = _required(data, "category", "Category", 20)
    if category not in CATEGORIES:
        raise ValueError("Choose one of the supported question categories.")
    question = {"id": uuid.uuid4().hex, "category": category, "language": language}
    if category == "quiz":
        question["correct"] = _required(data, "correct", "Correct option", 1).upper()
        if question["correct"] not in "ABCD":
            raise ValueError("Choose A, B, C or D as the correct option.")
    for key, (name, code) in LANGUAGES.items():
        read = _required if key == language else _optional
        side = {"question": read(data, f"{code}_question", f"{name} question or prompt", 364)}
        if category == "quiz":
            side["options"] = [
                read(data, f"{code}_{letter}", f"{name} option {letter}", 244) for letter in "ABCD"
            ]
        elif category == "text":
            side["answer"] = read(data, f"{code}_answer", f"{name} correct answer", 180)
        elif category == "charades" and len(side["question"].split()) > 5:
            raise ValueError("Charades prompts should be one word or a short phrase, not an instruction.")
        question[key] = side

    if category in {"math", "history", "estimate"}:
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

    return question


def add_question(game_id: str, data: dict[str, list[str]]) -> dict:
    with _locked():
        store = _load_store()
        game = _find_game(store, game_id)
        if len(game["questions"]) >= MAX_QUESTIONS:
            raise ValueError(f"Each themed game can contain up to {MAX_QUESTIONS} questions.")
        question = _question_from_form(data)
        game["questions"].append(question)
        _save_store(store)
    return question


def update_question(game_id: str, question_id: str, data: dict[str, list[str]]) -> dict:
    with _locked():
        store = _load_store()
        questions = _find_game(store, game_id)["questions"]
        index = questions.index(_find_question(questions, question_id))
        question = {**_question_from_form(data), "id": question_id}
        questions[index] = question
        _save_store(store)
    return question


def _find_question(questions: list[dict], question_id: str) -> dict:
    question = next((item for item in questions if item["id"] == question_id), None)
    if question is None:
        raise ValueError("That question was not found.")
    return question


def _own_language(question: dict) -> str:
    return question.get("language", "english")


def _other_language(language: str) -> str:
    return "hungarian" if language == "english" else "english"


def _is_translated(question: dict) -> bool:
    """Whether every field of the second language is filled in."""
    side = question[_other_language(_own_language(question))]
    return bool(side.get("question")) and all(side.get("options", [])) and side.get("answer") != ""


def delete_question(game_id: str, question_id: str) -> None:
    with _locked():
        store = _load_store()
        game = _find_game(store, game_id)
        remaining = [q for q in game["questions"] if q["id"] != question_id]
        if len(remaining) == len(game["questions"]):
            raise ValueError("That question was not found.")
        game["questions"] = remaining
        _save_store(store)


def _workbook_rows(game: dict, language: str) -> list[list[str]]:
    other_language = _other_language(language)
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


def _translation_summary(game: dict) -> str:
    missing = sum(not _is_translated(question) for question in game["questions"])
    if not game["questions"]:
        return "Empty"
    return f"{missing} in one language only" if missing else "Complete in both languages"


def render_index(message: str = "", base_path: str = "", share: str = "") -> str:
    store = _load_store()
    cards = []
    for game in store["games"]:
        counts = _category_counts(game)
        cards.append(
            '<article class="card">'
            f'<div class="spread"><a href="games/{game["id"]}">{_escape(game["name"])}</a>'
            f'<span class="count">{len(game["questions"])} questions</span></div>'
            f'<p class="muted">{_translation_summary(game)} · '
            f'{len([n for n in counts.values() if n])} categories in use</p>'
            f'<div class="actions"><a class="button" href="games/{game["id"]}">Open question bank</a>'
            f'<a class="button" href="games/{game["id"]}/download.xlsx">Download XLSX</a></div></article>'
        )
    notice = f'<div class="notice">{_escape(message)}</div>' if message else ""
    empty = '<div class="empty">No themed games yet. Create one above to start collecting questions.</div>'
    body = (
        '<h1>Build a question bank for your group</h1>'
        '<p class="lead">Create a separate bank for each themed game night or group, such as '
        '<b>Regnum csapat</b> or <b>Plébániai közösség</b>. Add questions by category, then '
        'download a bilingual workbook for Relic Run.</p>'
        f"{notice}{share}<section class=\"panel\"><h2>Create a themed game</h2>"
        '<form method="post" action="games" class="actions">'
        '<label style="flex:1;min-width:220px">Game or group name'
        '<input name="name" maxlength="80" placeholder="e.g. Regnum csapat" required></label>'
        '<button class="primary" type="submit">Create game</button></form></section>'
        f'<section><div class="spread" style="margin:26px 0 12px"><h2>Your games</h2>'
        f'<span class="count">{len(cards)} / {MAX_GAMES}</span></div>'
        f'{"".join(cards) if cards else empty}</section>'
        '<p class="note">RPS and Tic-tac-toe are built-in duels and do not use questions. '
        'All seven prompt categories used by the game are available inside every themed bank.</p>'
    )
    return _page("Themed question banks", body, base_path)


def _language_fields(key: str, values: dict) -> str:
    name, code = LANGUAGES[key]
    options = values.get("options") or ["", "", "", ""]
    option_fields = "".join(
        f'<label>Option {letter}<input name="{code}_{letter}" maxlength="244" data-need '
        f'value="{_escape(options[index])}"></label>'
        for index, letter in enumerate("ABCD")
    )
    return (
        f'<fieldset class="language stack" data-language="{key}" lang="{code}"><legend>{_escape(name)}</legend>'
        f'<label>Question or prompt<textarea name="{code}_question" maxlength="364" data-need>'
        f'{_escape(values.get("question", ""))}</textarea></label>'
        f'<div class="four" data-for="quiz">{option_fields}</div>'
        f'<div data-for="text"><label>Correct answer<input name="{code}_answer" maxlength="180" data-need '
        f'value="{_escape(values.get("answer", ""))}"></label></div>'
        "</fieldset>"
    )


FORM_SCRIPT = """
const form=document.querySelector('#question'),category=form.category,language=form.language
const names=JSON.parse(form.dataset.names),help=JSON.parse(form.dataset.help)
const panels=[...form.querySelectorAll('[data-language]')],add=document.querySelector('#add-language'),remove=document.querySelector('#remove-language')
const fields=panel=>[...panel.querySelectorAll('input,textarea')]
let both=form.dataset.both==='true'
function update(){
  const own=panels.find(p=>p.dataset.language===language.value),other=panels.find(p=>p!==own)
  own.after(other)
  own.hidden=false;other.hidden=!both
  form.querySelectorAll('[data-for]').forEach(el=>el.hidden=!el.dataset.for.split(' ').includes(category.value))
  form.querySelectorAll('input,textarea,select').forEach(field=>{
    field.disabled=!!field.closest('[hidden]')
    if('need' in field.dataset)field.required=!field.disabled&&!other.contains(field)
  })
  add.hidden=both;remove.hidden=!both
  add.textContent='+ Add other language: '+names[other.dataset.language]
  remove.textContent='Remove '+names[other.dataset.language]
  document.querySelector('#category-help').textContent=help[category.value]
  return other
}
category.addEventListener('change',update)
language.addEventListener('change',()=>{
  // With one language shown, what is typed so far belongs to the newly selected language.
  if(!both){
    const [first,second]=panels.map(fields)
    first.forEach((field,i)=>{[field.value,second[i].value]=[second[i].value,field.value]})
  }
  update()
})
add.addEventListener('click',()=>{both=true;update().querySelector('textarea').focus()})
remove.addEventListener('click',()=>{both=false;update()})
update()
"""


def _question_form(action: str, submit: str, question: dict | None = None, language: str = "english",
                   add_other: bool = False) -> str:
    question = question or {"category": "quiz", "language": language}
    language = _own_language(question)
    other = question.get(_other_language(language), {})
    both = add_other or any([other.get("question"), other.get("answer"), *other.get("options", [])])

    def choices(items: list[tuple[str, str]], selected: str) -> str:
        return "".join(
            f'<option value="{value}"{" selected" if value == selected else ""}>{_escape(label)}</option>'
            for value, label in items
        )

    names = json.dumps({key: name for key, (name, _) in LANGUAGES.items()})
    descriptions = json.dumps({key: description for key, (_, description) in CATEGORIES.items()})
    return (
        f'<form id="question" method="post" action="{action}" class="stack" data-both="{str(both).lower()}" '
        f'data-names="{_escape(names)}" data-help="{_escape(descriptions)}">'
        '<div class="two"><label>Language of this question<select name="language">'
        f"{choices([(key, name) for key, (name, _) in LANGUAGES.items()], language)}</select></label>"
        '<label>Category<select name="category">'
        f"{choices([(key, label) for key, (label, _) in CATEGORIES.items()], question['category'])}</select></label></div>"
        '<p class="muted" id="category-help"></p>'
        f'{"".join(_language_fields(key, question.get(key, {})) for key in LANGUAGES)}'
        '<div class="actions"><button type="button" id="add-language">+ Add other language</button>'
        '<button type="button" id="remove-language">Remove other language</button></div>'
        '<label data-for="quiz">Correct option<select name="correct">'
        f"{choices([(letter, letter) for letter in 'ABCD'], question.get('correct', 'A'))}</select></label>"
        '<label data-for="math history estimate">Numeric answer<input name="number" inputmode="decimal" '
        f'maxlength="40" placeholder="e.g. 42" data-need value="{_escape(question.get("number", ""))}"></label>'
        '<p class="note" data-for="physical">The host judges this challenge, so it has no answer.</p>'
        '<p class="note" data-for="charades">Enter one guessable word or short phrase, such as “penguin”, '
        "not an instruction like “act like a penguin”.</p>"
        '<p class="muted">Anything left blank in the other language is filled from the question’s own language.</p>'
        f'<button class="primary" type="submit">{submit}</button></form><script>{FORM_SCRIPT}</script>'
    )


def render_question(game: dict, question: dict, add_other: bool = False, base_path: str = "") -> str:
    url = f'games/{game["id"]}'
    form = _question_form(f'{url}/questions/{question["id"]}', "Save question", question, add_other=add_other)
    return _page(
        "Edit question",
        f'<p><a class="back" href="{url}">← {_escape(game["name"])}</a></p><h1>Edit question</h1>'
        f'<section class="panel">{form}</section>',
        base_path,
    )


def render_game(game: dict, message: str = "", base_path: str = "", language: str = "english") -> str:
    counts = _category_counts(game)
    notice = f'<div class="notice">{_escape(message)}</div>' if message else ""
    url = f'games/{game["id"]}'
    questions = []
    for question in game["questions"]:
        category = question["category"]
        own = _own_language(question)
        lines = ""
        for key in (own, _other_language(own)):
            side = question[key]
            detail = side.get("answer") or " · ".join(
                f"{letter}: {option}" for letter, option in zip("ABCD", side.get("options", [])) if option
            )
            if side.get("question") or detail:
                lines += f'<p lang="{LANGUAGES[key][1]}"><b>{LANGUAGES[key][1].upper()}:</b> {_escape(side.get("question") or "—")}'
                lines += f"<br><small>{_escape(detail)}</small></p>" if detail else "</p>"
        hint = ""
        if category == "quiz":
            hint = f'<p><small>Correct option: {question["correct"]}</small></p>'
        elif "number" in question:
            hint = f'<p><small>Numeric answer: {_escape(question["number"])}</small></p>'
        edit = f'{url}/questions/{question["id"]}'
        add_other = "" if _is_translated(question) else (
            f'<a class="button missing" href="{edit}?add=1">+ Add {LANGUAGES[_other_language(own)][0]}</a>'
        )
        questions.append(
            '<article class="question"><div class="spread">'
            f'<span class="pill">{_escape(CATEGORIES[category][0])}</span><div class="actions">{add_other}'
            f'<a class="button" href="{edit}">Edit</a>'
            f'<form method="post" action="{edit}/delete">'
            '<button class="danger" type="submit" aria-label="Delete question">Delete</button></form></div></div>'
            f"{lines}{hint}</article>"
        )
    category_summary = " · ".join(
        f"{_escape(CATEGORIES[category][0])} {count}" for category, count in counts.items() if count
    )
    question_list = "".join(questions) or '<div class="empty">No questions yet. Add the first prompt above.</div>'
    download = f'<a class="button primary" href="{url}/download.xlsx">Download final XLSX</a>' if questions else ""
    body = (
        '<p><a class="back" href="./">← All themed games</a></p>'
        f'<div class="spread"><div><h1>{_escape(game["name"])}</h1>'
        f'<p class="lead">{len(game["questions"])} / {MAX_QUESTIONS} questions · {_translation_summary(game)}</p></div>'
        f"{download}</div>"
        f'{notice}<p class="muted">{category_summary}</p>'
        '<section class="panel"><h2>Add a question</h2>'
        f'{_question_form(f"{url}/questions", "Add to question bank", language=language)}</section>'
        '<section style="margin-top:28px"><div class="spread"><h2>Question bank</h2>'
        f'<span class="count">{len(game["questions"])} questions</span></div>'
        f'<div class="panel">{question_list}</div></section>'
    )
    return _page(game["name"], body, base_path)


def render_login(message: str = "", base_path: str = "") -> str:
    notice = f'<div class="notice">{_escape(message)}</div>' if message else ""
    return _page(
        "Log in",
        f'<section class="panel" style="max-width:420px;margin:auto"><h1>Log in</h1>{notice}'
        '<form method="post" action="login" class="stack"><label>Password or access code'
        '<input name="password" type="password" autocomplete="current-password" required autofocus></label>'
        '<button class="primary" type="submit">Log in</button></form></section>',
        base_path,
        signed_in=False,
    )


def render_error(message: str, base_path: str = "") -> str:
    return _page(
        "Question bank error",
        f'<h1>Could not save that change</h1><p class="notice">{_escape(message)}</p>'
        '<p><a class="back" href="./">Return to your themed games</a></p>',
        base_path,
    )


def _response(
    status: int,
    body: bytes,
    content_type: str = "text/html; charset=utf-8",
    headers: list[tuple[str, str]] | None = None,
) -> tuple[int, list[tuple[str, str]], bytes]:
    response_headers = [
        ("Content-Type", content_type),
        ("Content-Length", str(len(body))),
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "DENY"),
        ("Referrer-Policy", "same-origin"),
        ("Cache-Control", "no-store"),
    ]
    if headers:
        response_headers.extend(headers)
    return status, response_headers, body


def _html_response(
    status: int, message: str, base_path: str = ""
) -> tuple[int, list[tuple[str, str]], bytes]:
    return _response(status, render_error(message, base_path).encode("utf-8"))


def _dispatch_request(
    method: str,
    request_path: str,
    query_string: str = "",
    data: dict[str, list[str]] | None = None,
    base_path: str = "",
    share: str = "",
) -> tuple[int, list[tuple[str, str]], bytes]:
    parts = [unquote(part) for part in urlsplit(request_path).path.strip("/").split("/") if part]
    query = parse_qs(query_string)
    try:
        if method == "GET":
            if not parts:
                body = render_index(query.get("message", [""])[0], base_path, share).encode("utf-8")
                return _response(200, body)
            if len(parts) == 2 and parts[0] == "games":
                game = _find_game(_load_store(), parts[1])
                language = query.get("language", ["english"])[0]
                body = render_game(
                    game, query.get("message", [""])[0], base_path, language if language in LANGUAGES else "english"
                ).encode("utf-8")
                return _response(200, body)
            if len(parts) == 4 and parts[0] == "games" and parts[2] == "questions":
                game = _find_game(_load_store(), parts[1])
                question = _find_question(game["questions"], parts[3])
                return _response(200, render_question(game, question, "add" in query, base_path).encode("utf-8"))
            if len(parts) == 3 and parts[0] == "games" and parts[2] == "download.xlsx":
                game = _find_game(_load_store(), parts[1])
                payload = make_xlsx(game)
                safe_name = re.sub(r"[^a-z0-9]+", "-", game["name"].casefold()).strip("-") or "question-bank"
                return _response(
                    200,
                    payload,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    [("Content-Disposition", f'attachment; filename="{safe_name}.xlsx"')],
                )
            return _html_response(404, "Page not found.", base_path)

        if method == "POST":
            form_data = data or {}
            if parts == ["games"]:
                game = create_game(_required(form_data, "name", "Game or group name", 80))
                return _response(303, b"", headers=[("Location", f"{base_path}/games/{game['id']}")])
            if len(parts) == 3 and parts[0] == "games" and parts[2] == "questions":
                question = add_question(parts[1], form_data)
                return _response(303, b"", headers=[(
                    "Location",
                    f"{base_path}/games/{parts[1]}?message=Question+added&language={question['language']}",
                )])
            if len(parts) == 4 and parts[0] == "games" and parts[2] == "questions":
                update_question(parts[1], parts[3], form_data)
                return _response(
                    303, b"", headers=[("Location", f"{base_path}/games/{parts[1]}?message=Question+saved")]
                )
            if len(parts) == 5 and parts[0] == "games" and parts[2] == "questions" and parts[4] == "delete":
                delete_question(parts[1], parts[3])
                return _response(
                    303, b"", headers=[("Location", f"{base_path}/games/{parts[1]}?message=Question+deleted")]
                )
            return _html_response(404, "Page not found.", base_path)
    except ValueError as error:
        return _html_response(400 if method == "POST" else 404, str(error), base_path)
    return _html_response(405, "Method not allowed.", base_path)


def _private_file(name: str, create) -> str:
    """Read a small secret from the data folder, creating it the first time."""
    path = DATA_DIR / name
    with _locked():
        if not path.exists():
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT, 0o600)
            with os.fdopen(descriptor, "w", encoding="utf-8") as secret_file:
                secret_file.write(create())
        return path.read_text(encoding="utf-8").strip()


def _sign(expires: str, password: str) -> str:
    # The password is part of the key, so changing it logs everyone out.
    key = _private_file("session-secret", lambda: secrets.token_hex(32)) + password
    return hmac.new(key.encode("utf-8"), expires.encode("utf-8"), hashlib.sha256).hexdigest()


def _session_valid(cookies: str, password: str) -> bool:
    for cookie in cookies.split(";"):
        name, _, value = cookie.strip().partition("=")
        expires, _, signature = value.partition(".")
        if name == COOKIE and re.fullmatch(r"[0-9]{1,12}", expires) and int(expires) > time.time():
            if hmac.compare_digest(signature.encode("utf-8"), _sign(expires, password).encode("utf-8")):
                return True
    return False


def _cookie(value: str, seconds: int, base_path: str, https: bool) -> tuple[str, str]:
    secure = "; Secure" if https else ""
    return (
        "Set-Cookie",
        f"{COOKIE}={value}; Path={base_path or '/'}; Max-Age={seconds}; HttpOnly; SameSite=Lax{secure}",
    )


def _log_in(form_data: dict[str, list[str]], password: str, base_path: str, https: bool):
    now = time.time()
    with THREAD_LOCK:
        FAILED_LOGINS[:] = [moment for moment in FAILED_LOGINS if moment > now - LOGIN_WINDOW]
        if len(FAILED_LOGINS) >= LOGIN_ATTEMPTS:
            return _response(
                429, render_login("Too many wrong passwords. Try again in five minutes.", base_path).encode("utf-8")
            )
        given = form_data.get("password", [""])[0].strip()
        if not hmac.compare_digest(given.encode("utf-8"), password.encode("utf-8")):
            FAILED_LOGINS.append(now)
            return _response(403, render_login("That password is not right.", base_path).encode("utf-8"))
    expires = str(int(now) + SESSION_SECONDS)
    cookie = _cookie(f"{expires}.{_sign(expires, password)}", SESSION_SECONDS, base_path, https)
    return _response(303, b"", headers=[("Location", f"{base_path}/"), cookie])


def _same_origin(headers: dict[str, str]) -> bool:
    origin = headers.get("origin") or headers.get("referer") or ""
    return bool(origin) and urlsplit(origin).netloc.casefold() == headers.get("host", "").casefold()


def respond(
    method: str,
    path: str,
    query: str,
    headers: dict[str, str],
    read_body,
    password: str,
    base_path: str = "",
    https: bool = False,
    trusted: bool = False,
    share: str = "",
) -> tuple[int, list[tuple[str, str]], bytes]:
    """Answer one request. Trusted means a browser on the computer running the server."""
    if method not in {"GET", "POST"}:
        return _html_response(405, "Method not allowed.", base_path)
    form_data: dict[str, list[str]] = {}
    if method == "POST":
        try:
            length = int(headers.get("content-length") or 0)
            if length < 0 or length > MAX_BODY:
                raise ValueError("Form is too large.")
            # Read before any refusal, so the browser gets the answer instead of a broken connection.
            raw = read_body(length)
            has_origin = headers.get("origin") or headers.get("referer")
            if not _same_origin(headers) and (has_origin or not trusted):
                return _html_response(403, "The form origin could not be verified.", base_path)
            if headers.get("content-type", "").split(";", 1)[0].strip().casefold() != "application/x-www-form-urlencoded":
                return _html_response(415, "Unsupported form content type.", base_path)
            form_data = parse_qs(raw.decode("utf-8"), keep_blank_values=True, max_num_fields=100)
        except (UnicodeDecodeError, ValueError) as error:
            return _html_response(400, str(error), base_path)
    page = path.strip("/")
    if method == "POST" and page == "login":
        return _log_in(form_data, password, base_path, https)
    if method == "POST" and page == "logout":
        return _response(303, b"", headers=[("Location", f"{base_path}/"), _cookie("", 0, base_path, https)])
    if not trusted and not _session_valid(headers.get("cookie", ""), password):
        return _response(401, render_login(base_path=base_path).encode("utf-8"))
    status, response_headers, body = _dispatch_request(method, path, query, form_data, base_path, share)
    if trusted:  # This computer never logs in, so it has nothing to log out of.
        body = body.replace(LOGOUT.encode("utf-8"), b"")
        response_headers = [
            (name, str(len(body)) if name == "Content-Length" else value) for name, value in response_headers
        ]
    return status, response_headers, body


def wsgi_app(environ: dict, start_response) -> list[bytes]:
    """Entry point for hosting. Always asks for the configured password."""
    base_path = environ.get("SCRIPT_NAME", "").rstrip("/")
    password = os.environ.get(PASSWORD_ENV, "").strip()
    if len(password) < MIN_PASSWORD:
        message = (
            f"Set {PASSWORD_ENV} to a password of at least {MIN_PASSWORD} characters "
            "in the hosting control panel, then restart the app."
        )
        page = _page("Setup needed", f'<h1>Almost ready</h1><p class="notice">{message}</p>', base_path, signed_in=False)
        status, response_headers, body = _response(503, page.encode("utf-8"))
    else:
        headers = {
            name: environ.get(name.replace("-", "_").upper() if name.startswith("content-")
                              else "HTTP_" + name.upper()) or ""
            for name in HEADERS
        }
        https = environ.get("wsgi.url_scheme") == "https" or environ.get("HTTPS", "").casefold() in {"on", "1"}
        status, response_headers, body = respond(
            environ.get("REQUEST_METHOD", "GET").upper(), environ.get("PATH_INFO", "/"),
            environ.get("QUERY_STRING", ""), headers, environ["wsgi.input"].read, password, base_path, https,
        )
    start_response(f"{status} {http.HTTPStatus(status).phrase}", response_headers)
    return [body]


def lan_addresses() -> list[str]:
    """Addresses other devices can use. Connecting a UDP socket sends nothing."""
    found = []
    for target in ("192.168.0.1", "10.0.0.1", "172.16.0.1", "192.0.2.1"):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            try:
                probe.connect((target, 9))
                address = probe.getsockname()[0]
            except OSError:
                continue
        if address not in found and not address.startswith(("127.", "169.254.", "0.")):
            found.append(address)
    # Home and office networks first; a VPN address is usually no use to a phone.
    return sorted(found, key=lambda address: not address.startswith("192.168."))


def _qr_script(url: str) -> str:
    """Draw a QR code with the game's own library, when this folder is inside the game."""
    folder = ROOT.parent / "vendor" / "QRCode"
    if not (folder / "index.js").is_file():
        return ""
    modules = ",".join(
        f"{json.dumps(file.stem)}(module,require){{{file.read_text(encoding='utf-8')}\n}}"
        for file in sorted(folder.glob("*.js"))
    )
    return (
        f"<script>(()=>{{const sources={{{modules}}},loaded={{}};"
        "const require=name=>{name=name.replace('./','');if(!loaded[name]){"
        "loaded[name]={exports:{}};sources[name](loaded[name],require)}return loaded[name].exports};"
        f"const QR=require('index'),code=new QR(-1,0);code.addData({json.dumps(url)});code.make();"
        "const n=code.getModuleCount();let d='';"
        "for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(code.isDark(r,c))d+=`M${c} ${r}h1v1h-1z`;"
        "document.querySelector('#qr').innerHTML=`<svg viewBox=\"-4 -4 ${n+8} ${n+8}\" shape-rendering=\"crispEdges\" "
        "role=\"img\" aria-label=\"QR code for the address\"><path fill=\"white\" d=\"M-4 -4h${n+8}v${n+8}h-${n+8}z\"/>"
        "<path fill=\"#071829\" d=\"${d}\"/></svg>`})()</script>"
    )


def render_share(port: int, password: str) -> str:
    urls = [f"http://{address}:{port}/" for address in lan_addresses()]
    if not urls:
        return '<p class="note">Connect this computer to Wi-Fi and reload to use other devices.</p>'
    others = f'<p class="muted">Or try: {" · ".join(urls[1:])}</p>' if urls[1:] else ""
    code = "the password you set" if os.environ.get(PASSWORD_ENV) else f"<code>{_escape(password)}</code>"
    return (
        '<section class="panel share" style="margin-bottom:16px"><div id="qr"></div><div><h2>Use on other devices</h2>'
        f"<p>On the same Wi-Fi, open <code>{urls[0]}</code></p><p>Access code: {code}</p>{others}</div></section>"
        f"{_qr_script(urls[0])}"
    )


def local_password() -> str:
    return os.environ.get(PASSWORD_ENV, "").strip() or _private_file(
        "access-code", lambda: f"{secrets.randbelow(10**6):06d}"
    )


def _is_loopback(address: str) -> bool:
    if address.casefold() == "localhost":
        return True
    try:
        return ipaddress.ip_address(address).is_loopback
    except ValueError:
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "RelicQuestionBanks/2.0"
    timeout = 30

    def _handle_request(self) -> None:
        headers = {name: self.headers.get(name, "") for name in HEADERS}
        # Checking the host name too keeps tunnels and rebound domains behind the access code.
        try:
            host = urlsplit(f"//{headers['host']}").hostname or ""
        except ValueError:
            host = ""
        trusted = _is_loopback(self.client_address[0]) and _is_loopback(host)
        password = local_password()
        parsed = urlsplit(self.path)
        share = ""
        if trusted and self.command == "GET" and parsed.path == "/" and not _is_loopback(self.server.server_address[0]):
            share = render_share(self.server.server_address[1], password)
        status, response_headers, body = respond(
            self.command, parsed.path, parsed.query, headers, self.rfile.read, password, trusted=trusted, share=share
        )
        self.send_response(status)
        for name, value in response_headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST = _handle_request

    def log_message(self, format_string: str, *args: object) -> None:
        print(f"[{self.log_date_time_string()}] {format_string % args}")


def make_package(target: Path) -> Path:
    """Zip only the app itself, so uploading it never replaces questions on the host."""
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as package:
        for name in ("passenger_wsgi.py", "server.py"):
            package.write(ROOT / name, name)
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Relic Run question bank builder.")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: every network).")
    parser.add_argument("--local-only", action="store_true", help="Only allow this computer to connect.")
    parser.add_argument("--port", type=int, default=8765, help="HTTP port (default: 8765).")
    parser.add_argument("--open", action="store_true", help="Open the site in a browser.")
    parser.add_argument("--package", action="store_true", help="Create the zip to upload to cPanel, then exit.")
    args = parser.parse_args()
    if args.package:
        print(f"Created {make_package(ROOT / 'dist' / 'question-bank-builder-cpanel.zip')}")
        return
    host = "127.0.0.1" if args.local_only else args.host
    try:
        server = ThreadingHTTPServer((host, args.port), Handler)
    except OSError as error:
        parser.exit(1, f"Could not start on port {args.port}: {error.strerror}. "
                       f"It may already be running; otherwise try --port {args.port + 1}.\n")
    print(f"On this computer: http://localhost:{args.port}/")
    if not _is_loopback(host):
        for address in lan_addresses():
            print(f"Other devices on the same Wi-Fi: http://{address}:{args.port}/")
        print(f"Access code: {'the password you set' if os.environ.get(PASSWORD_ENV) else local_password()}")
    print("Press Ctrl+C to stop.", flush=True)
    if args.open:
        webbrowser.open(f"http://localhost:{args.port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping the question bank builder.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
