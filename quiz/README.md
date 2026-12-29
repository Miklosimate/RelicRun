# Quiz banks

Each matching `*-en.csv` / `*-hu.csv` pair in this folder (including subfolders)
becomes a separate named bank. Match row order, question types and correct option
letters between the two languages. Columns:

`Type,Question,Correct answer,Option A,Option B,Option C,Option D`

Types: `quiz`, `text`, `math`, `history`, `estimate`, `physical`. A quiz needs four
options and a correct A–D letter (or exact option text). Numeric types need a
number; physical tasks leave the answer blank. Save CSV as UTF-8.

The 73 original questions have moved to `builtin/builtin-{en,hu}.csv`.
`examples/challenges.json` remains a legacy example, not the live source.
The two supplied 100-question banks are available but off by default.
`clc-charter` (CLC Charter) and `bible-guess` (Bible Guess) are on, each as its own
duel. A file such as `geo.json` beside `geo-en.csv` and `geo-hu.csv` sets this:
`{"name": "Geography", "category": true, "enabled": true}`.
`clc-charter` asks about the Charter text itself: its quotes, saints and finer details.
Two other sets do not load by themselves, use **Import** to add them: the simpler first
set in `clc-charter/basics/` and everyday-rule questions in `clc-charter/directives/`.
Restart the server to discover new folder banks. Run `npm run practice` to update
the standalone HTML after changing bundled content.

In **Challenges**, use **Import XLSX / CSV / JSON** (select one or more files) or
**Import folder**. The review screen has a switch:

- **Own challenge type** — give it a name; the defender can pick it in a duel and
  all questions come only from it.
- **Add to existing categories** — mix the questions into the standard game types
  by their `Type` column, or pick an existing bank to append to or replace.
  Game types used by the new questions are switched on.

Press **Add questions**, then **Save challenges**. Tied results (including
two wrong answers) use the universal rock-paper-scissors tiebreaker instead of
drawing more questions, even if RPS is disabled as a normal duel choice.
A category can mix multiple choice, short answer, math, history, closest guess
and physical tasks. Each drawn question uses its original scoring and controls.
Physical tasks require two human players; skipping one stays in the same bank
or ends the duel without a winner if no alternative is available.

For an existing bank, select **Edit** and use the same switch.
Category banks have their own switch under **Duel games** and are not mixed into
the standard question-type decks. Those format switches affect ordinary banks;
a category can use all of its own formats independently. Turn off other duel
games and categories to play with only one group's bank. The category setting
and bank switches are included in the saved library.

Languages: English and Hungarian can share a workbook (worksheets `en` and `hu`),
use `English || Magyar` fields in one worksheet, or come as separate files.
Separate files are paired by name (`geo-en.xlsx` + `geo-hu.xlsx`, also `_magyar`
or `(hu)`) or by folder (`en/geo.xlsx` + `hu/geo.xlsx`). One language is enough to
start: add the other on the review screen, or later with **Edit** and
**Import English version** / **Import Hungarian version**. Rows are matched by
order, so both files need the same rows and answer letters. A missing translation
falls back to the supplied text; translations are not automatic.
Use **XLSX template** for a working example.
Each bank has its own switch and editable name, independent of the duel game
switches. **Export**
downloads the selected bank as a bilingual XLSX workbook. Formulas are rejected.

**Question order** is set per bank under **Edit**, then **Save challenges**:

- **Go through all questions** (default) - random order, but a question does not
  return until every question that can be drawn has been asked. This carries over
  to new games and server restarts. The editor shows how many have been asked.
- **True random** - every question has an equal chance each time, so repeats can
  happen.

Banks mixed into the same standard game type finish their round together. The
server notes asked questions in `asked-questions.json`; stop the server and
delete that file to start over.

Limits: 500 questions per bank, 50 banks, 5000 questions total, 2 MB per import.
Only enabled banks feed the challenge decks. Built-in RPS and generated mental
math retain their own game switches; disabling all banks does not disable those.

The LAN server saves the library and game switches in `saved-banks.json` when the
host saves challenges. This snapshot takes precedence over existing folder banks
on restart; new folder banks are added. To apply edits to an existing CSV bank,
import its pair, choose **Add to existing categories**, pick that bank with
**Replace the questions already in it**, then save. Back up `saved-banks.json` to
preserve imported banks. Active games, seats and scores are not persisted.
Standalone practice saves its library in browser storage separately.
