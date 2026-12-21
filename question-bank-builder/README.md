# Relic Run Question Bank Builder

A small, local-only Python website for collecting questions for themed game
nights, groups or communities. Create one named game bank per group (for
example, **Regnum csapat** or **Plébániai közösség**), add prompts in any of
Relic Run's question categories, then download a bilingual `.xlsx` workbook.
The workbook can be imported from **Challenges** in Relic Run.

## Run it

1. Make sure Python 3.10 or later is installed.
2. Open a terminal in this folder and run:

   ```sh
   python3 server.py
   ```

3. Open [http://127.0.0.1:8765](http://127.0.0.1:8765) in a browser.
4. Create a themed game, add questions and click **Download final XLSX**.
5. In Relic Run's host lobby, open **Challenges → Import XLSX / CSV / JSON**,
   select the downloaded workbook, and choose **Add as duel category** to keep
   the themed bank as its own selectable duel.

The site binds to localhost and requires no account or package installation.
Question banks are stored in `data/games.json` beside the app. Back up that file
to keep your collections. Press **Ctrl+C** in the terminal to stop the server.
Run the app tests from this folder with `python3 -m unittest -v test_server.py`.

## Supported categories

- **Knowledge quiz** — four options and one correct A–D letter.
- **Short answer** — a typed text answer.
- **Mental math**, **History**, and **Closest guess** — numeric answers.
- **In the room** — a host-judged activity without an answer key.
- **Charades** — one guessable word or short phrase to act out, not an
  instruction.

English prompts are required. Hungarian translations and text/quiz answer
translations are optional; missing translations fall back to English in the
workbook. Numeric answer keys stay the same in both sheets. Rock-paper-scissors
and tic-tac-toe are built-in duels and do not take questions.

The downloaded workbook has matching `en` and `hu` worksheets and the column
format expected by Relic Run. Each themed game supports up to 500 questions.
