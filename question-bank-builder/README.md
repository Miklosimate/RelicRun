# Relic Run Question Bank Builder

A small Python website for collecting questions for themed game nights, groups
or communities. Create one named game bank per group (for example, **Regnum
csapat** or **Plébániai közösség**), add questions in English, Hungarian or
both, then download an `.xlsx` workbook to import from **Challenges** in Relic
Run. It needs Python 3.8 or later and no other packages.

## Run it on your own network

1. On a Mac, open **Start.command**. Elsewhere, run `python3 server.py` in this
   folder. Keep the terminal window open.
2. The site opens at <http://localhost:8765>. It shows an address, a QR code
   and an **access code** for other devices.
3. On a phone, tablet or another computer on the same Wi-Fi, open the address
   and enter the access code. Each device stays logged in for 30 days.
4. Press **Ctrl+C** in the terminal to stop.

If another device cannot connect:

- If macOS asks whether Python may accept incoming connections, choose
  **Allow**. The setting is under **System Settings → Network → Firewall →
  Options**. Starting with **Start.command** normally avoids the question.
- Guest Wi-Fi often blocks devices from reaching each other. Use the main one.

The connection is not encrypted, so use a network you trust. To choose your own
password, set `RELIC_QUESTION_BANK_ADMIN_PASSWORD`. To allow only this computer,
run `python3 server.py --local-only`. Use `--port 8766` if the port is taken.

## Put it online with cPanel (EUTarhely and others)

The hosting plan needs **Setup Python App** in cPanel, under **Software**. If
the icon is missing, ask the provider to enable it for your plan.

1. In this folder, run `python3 server.py --package`. It creates
   `dist/question-bank-builder-cpanel.zip`, without any of your questions.
2. In cPanel, open **Setup Python App → Create Application** and set:
   - **Python version:** the newest offered, 3.8 or later
   - **Application root:** `question-banks` (not inside `public_html`)
   - **Application URL:** a subdomain, or a folder such as `kerdesek`
   - **Application startup file:** `passenger_wsgi.py`
   - **Application Entry point:** `application`
3. Under **Environment variables**, add `RELIC_QUESTION_BANK_ADMIN_PASSWORD`
   with a password of at least 10 characters. Create or save the application.
4. In **File Manager**, upload the zip to the `question-banks` folder and
   **Extract** it there, replacing the sample `passenger_wsgi.py`.
5. Back in **Setup Python App**, press **Restart** and open the URL.
6. In **Domains**, turn on **Force HTTPS Redirect** so the password is always
   encrypted.

To update later, extract a new zip over the old files and restart. Questions
are kept in `question-banks/data`, which the zip never contains. If you see
**Almost ready**, the password is missing or too short. If the sample “It
works” page stays, the zip was not extracted over it or the app was not
restarted.

## Add questions

1. Choose the **language of this question**, English or Hungarian. The next
   question starts in the same language.
2. Choose the category and fill in the question and answer.
3. To enter the translation now, press **+ Add other language**. To do it
   later, press **+ Add English** or **+ Add Magyar** beside the saved question.
4. **Edit** changes a saved question, including its language.

If you picked the wrong language, change it: while only one language is shown,
the text moves with it. The translation may be partly or fully blank; the
workbook then uses the text from the question's own language. Numeric answers
and the correct A–D letter are shared by both.

Finally, press **Download final XLSX**. In Relic Run's host lobby, open
**Challenges → Import XLSX / CSV / JSON** and select the workbook. Keep **Own
challenge type** selected to make the bank its own duel.

## Back up or move your questions

Everything is in `data/games.json`. Copy that file to back it up. To move local
questions online, upload it to `question-banks/data` in File Manager; this
replaces the questions already there. Do not share the other files in `data`,
which hold the access code and login key.

## Supported categories

- **Knowledge quiz** — four options and one correct A–D letter.
- **Short answer** — a typed text answer.
- **Mental math**, **History**, and **Closest guess** — numeric answers.
- **In the room** — a host-judged activity without an answer key.
- **Charades** — one guessable word or short phrase to act out, not an
  instruction.

Rock-paper-scissors
and tic-tac-toe are built-in duels and do not take questions.

The downloaded workbook has matching `en` and `hu` worksheets and the column
format expected by Relic Run. Each themed game supports up to 500 questions.

## Tests

Run `python3 -m unittest -v test_server.py` in this folder.
