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
Restart the server to discover new folder banks. Run `npm run practice` to update
the standalone HTML after changing bundled content.

In **Challenges**, import an XLSX workbook and choose **Add as duel category**,
then **Save challenges** to offer the bank by name during a duel. The defender
can choose that bank; all questions come only from it. Tied results (including
two wrong answers) use the universal rock-paper-scissors tiebreaker instead of
drawing more questions, even if RPS is disabled as a normal duel choice.
A category can mix multiple choice, short answer, math, history, closest guess
and physical tasks. Each drawn question uses its original scoring and controls.
Physical tasks require two human players; skipping one stays in the same bank
or ends the duel without a winner if no alternative is available.

For an existing bank, select **Edit** and enable **Selectable duel category**.
Category banks have their own switch under **Duel games** and are not mixed into
the standard question-type decks. Those format switches affect ordinary banks;
a category can use all of its own formats independently. Turn off other duel
games and categories to play with only one group's bank. The category setting
and bank switches are included in the saved library.

**Add as new bank** keeps the original behavior: questions join the enabled
standard game types. Both import options keep the bank independently switchable. Use **XLSX template** for a working example. A workbook uses
two worksheets named `en` and `hu`, with the same columns and paired rows as CSV.
Alternatively use one worksheet with `English || Magyar` fields. Missing
translations fall back to the supplied text; translations are not automatic.
Each bank has its own switch and editable name, independent of the duel game
switches. **Append** and **Replace** affect only the selected bank. **Export**
downloads that bank as a bilingual XLSX workbook. Formulas are rejected.

Limits: 500 questions per bank, 50 banks, 5000 questions total, 2 MB per import.
Only enabled banks feed the challenge decks. Built-in RPS and generated mental
math retain their own game switches; disabling all banks does not disable those.

The LAN server saves the library and game switches in `saved-banks.json` when the
host saves challenges. This snapshot takes precedence over existing folder banks
on restart; new folder banks are added. To apply edits to an existing CSV bank,
import its pair and Replace that bank, then save. Back up `saved-banks.json` to
preserve imported banks. Active games, seats and scores are not persisted.
Standalone practice saves its library in browser storage separately.
