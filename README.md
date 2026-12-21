# Relic Run
### A local party game for 2–30 players · v0.4.0

![Fifteen players in round seven of a simulated Relic Hunt](RelicRun-Board.png)

## Try a game in a minute

Open **RelicRun.html** in a desktop browser. Click **Set up map**, then **Start game**. You are the fox, and five bots take the other seats. When your character glows, tap the highlighted board tile or the six-way control. The first turn is randomized. Striped gold bars mark walls. Green arrows show open steps. Red swords mark a duel. To try the team display, open **Setup** in the top menu and set **Teams** to **3 teams** before setting up the map. The six practice seats will split into three pairs.

This file runs by itself, including the editor and questions. Its Projector button previews the display in the same window. Use the back arrow to resume control. To connect actual phones use the Mac server below.

## Update an existing room

Finish the current game and export any custom maze and challenge bank you want to keep. Stop the old host with **Control+C**, open **Start.command** in the updated folder and reload the host, projector and player tabs. Scan the new QR code to rejoin. A server restart clears seats and scores. The new movement and answer rules need the updated server and browser files together.

## Host the room

1. Unzip the complete folder. Put the Mac and phones on the same trusted Wi-Fi. Connect the TV or projector as an extended display if possible.
2. Double-click **Start.command**. It finds Node.js on the Mac and opens the host window. Keep Terminal open. If launching the shortcut is unavailable, open Terminal in the extracted folder and run `node server.js --open`. Use a supported [Node.js LTS](https://nodejs.org/en/download) such as 24. No package install is needed.
3. In the host window choose **Projector**. Move that tab into its own window on the TV and use the full-screen button. The host can stay private on the Mac. The host is at [127.0.0.1:4173/host](http://127.0.0.1:4173/host) and the board at [127.0.0.1:4173/board](http://127.0.0.1:4173/board).
4. Players scan the QR code in the lobby with their cameras, or type the complete displayed address including `http://` and the port. Each picks a unique nickname and a character. **Take photo** and **Upload photo** also work at this step. The device may present a camera or a file picker. Only choose a picture you want the room to see. Leave the team on **Auto assign** for balanced groups. Teams are shown in columns and automatically resize as players join. Use **Manage → Auto-balance** to restore automatic sizing, or assign a team from **Manage** or the join form for a manual override. A fresh browser profile is one seat. After joining a team, look under **Your teammates** for their names and photos or avatars. The count excludes you. The list updates automatically when players join or the host changes assignments. During play, scroll below the controls to see it again.
5. The lobby hides the map while players join. Use the settings button beside the objective to change the rules. **Manage** assigns teams and removes seats. **Add bot** fills an empty seat. After everyone has joined, click **Set up map** to generate for the current roster, then click **Start game**. Two duels can run at once while other ready teammates continue their moves.
6. Stop the server with **Control+C** in Terminal when finished. Export maps before quitting. Saved quiz banks and switches persist on disk; the active game stays in memory.

## Choose a language and picture

Select **English** or **Magyar** at the top of the screen before joining or during play. Each phone remembers its choice in that browser at that address. The Mac host and projector have separate menus. Players sharing the Mac use the same menu. Switching keeps the same turn, timer, question, answer positions and typed guess.

All 88 built-in prompts have both versions, including 15 Charades words. Custom content appears as supplied. To provide both languages, see the CSV example below. Teams are named by color in both languages: Orange, Cyan, Purple, Yellow, Blue and Green.

Open **Edit profile** beside your name in the lobby or below your controls during a match. Choose **Take another photo**, upload an image or tap an available animal, including the hen. Use **Save profile** to update everyone’s view. Cancel keeps the old picture. On the Mac use **Manage** or **Manage match** for a local player. Finish your own duel before editing. The clock keeps running.

The host can enable **Setup → Require photos for human players (bots exempt)**.
Players must then take or upload a photo to join, and cannot switch back to an
illustrated avatar while the option is on. If enabled after players have joined,
the lobby marks missing photos and blocks starting until those players use
**Edit profile** to add one. This setting is off by default; bots are exempt.

## Generate a setup from joined players

After everyone joins, open **Setup → Generate from joined players**.
The preview shows the team split, board size and gems. **Apply player-count setup**
reassigns the joined players evenly and generates a new map. Run it again if the
roster changes. Select **Board → Open · no walls** before clicking Apply to generate a wallless board. The generator reads your current form selections directly; no separate Save step is needed. Manual settings remain available.

The planner chooses 2–6 teams, prefers equal groups near three players per team,
and avoids one-player teams whenever the roster allows it. Uneven groups differ
by at most one.
It rounds five tiles per joined player up to a complete hexagon, with a 37-tile minimum and 169-tile maximum. The preview updates as players join or leave.
Each team collects `ceil(1.4 × largest team size)` shared gems, up to seven:

| Joined players | Teams | Tiles | Gems per team |
| --- | --- | --- | --- |
| 4 | 2–2 | 37 | 3 |
| 5 | 3–2 | 37 | 5 |
| 9 | 3–3–3 | 61 | 5 |
| 15 | 3–3–3–3–3 | 91 | 5 |
| 20 | 4–4–4–4–4 | 127 | 6 |
| 30 | 5–5–5–5–5–5 | 169 | 7 |

Treasure Run keeps one shared chest. The lobby **Set up map** button applies the player-count plan directly; **Setup → Generate from joined players** previews the same plan and lets you adjust settings first. Generation calculates teams, tiles and gems from the joined players. It applies the current objective, wall mode, portal count, timer, item and photo settings, preserves duel settings, and replaces any hand-drawn map.
There are 30 distinct character slots, including numbered II variants; photos
are optional. Automated tests cover 30 simulated clients, not 30 physical phones
on Wi-Fi. Team sizing is a setup heuristic, not a guarantee of equal win rates.

## First session presets

| Players | Sides | Board | Relics | Turn clock |
| --- | --- | --- | --- | --- |
| 2 people testing | 2 teams | 61 tiles | 2 | Untimed |
| 5 | 2 teams of 2–3 | 37 tiles | 5 | 15 seconds |
| 10 | 2 teams of 5 | 91 tiles | 4 | 30 seconds |
| 15 | 3 teams of 5 | 91 tiles | 4 | 30 seconds |

For a first room game, explain the six arrows and run a practice duel. Try Treasure Run after everyone knows how to move. With an uneven group try **Treasure Run** with the shorter-route option turned on. The host can also add bots to equalize team sizes.

## What to tell players

- **Relic Hunt** awards the first complete set. Collect one of every displayed shape. Look for the diamond, star, heart, triangle, moon, cross and hexagon. The phone lists the shapes still needed, and collected ones get check marks. Everyone on a team contributes. Each side can collect each site once, and collected relics survive defeats.
- **Treasure Run** starts with a shared chest. Equal teams race to the center. Smaller teams get shorter routes when assistance is on, so the chest can move away from center. Bring it to your own starting flag. A defeated carrier drops the chest.
- During your side's turn, everyone on that side can act once. Walk, fire a bow or pass. Striped gold walls stop movement and arrows. **Edge** marks the board boundary. Teammates can travel together. All flags are safe. Follow the glowing ring to see who can act.
- **Team colors** match the flags, avatar rings, roster and controller. Avatars have no team-letter or player-count badges beneath them. Select a ready teammate on the scoreboard to isolate their exits. Select again to restore the team view.
- **Defend your tile.** Confirm a move marked with crossed swords to challenge a rival. The defender has 15 seconds to choose from the games the host enabled. The countdown shows which game will start automatically. The loser returns to base. A group on one tile defends one member at a time, starting with the chest carrier. Two separate duels can run at once; other ready teammates can keep moving while they resolve.
- **Portals** are hollow colored circles. End your move on one to jump to the matching circle for free. Walk off normally on your next turn. Passing over a portal during a boost skips it. Rivals can defend both ends, so you might face two duels on one move.
- **Win a duel.** A correct answer, closer estimate or winning hand wins. Every scored tie switches to rock-paper-scissors: both correct, both wrong, equally close estimates, a drawn tic-tac-toe board, or the host's **Tie** decision for a physical challenge. RPS is always available as a tiebreaker, even when its normal duel switch is off or a dedicated bank was selected. Matching RPS hands repeat only RPS until someone wins. Nobody moves or loses items before the tiebreaker is settled. Only one player responded before a question's timer expired? That player wins. If neither answers in time, both stay put.

- **Check the result.** The projector replaces the board with the duel, then shows the winner, reason and correct answer before returning to the map. Every phone shows who won and why. Contestants can compare their own response with the solution and see the difference for number guesses. Use **×** to dismiss the card. The game continues while the card is open.
- **Bow** fires up to five straight hexes. The first player blocks the arrow. A successful shot sends a rival home and leaves the bow on the target tile. A defeated archer drops their bow too.
- **Boosts** power the next walk. Pick a direction. When several landing spots are available, tap the number of steps directly on the map. Drag the map to see a long dash or tap **Change direction**. Red destinations ask you to confirm a duel. Only the landing tile pays out.
- Open **Map** on a phone to see the local board. Tap a legal tile or use the pad. The inventory shows the shared set.

## Customize

In **Setup**, choose **Open · no walls** for a clear field in either mode. Set **Portal pairs** to 0–6. Two pairs place four gates. **Treasure Run · shorter routes for smaller teams** is on by default. The same Setup page shows route estimates and includes the wall editor. The advantage is intentional. It can reduce a numerical disadvantage without guaranteeing equal win rates.

The map area in **Setup** lets you drag over interior edges. Start on a wall to erase. **Undo** reverses a stroke. **Clear** creates an open draft. **Save wall layout** validates connectivity and updates the estimated routes; **Save setup** applies game options and any same-size wall draft together. Apply wall edits before resizing the maze or switching to an open board to avoid losing them. **New maze** immediately regenerates the board. Export a favorite layout before replacing it. The route estimates show ideal turns for the saved map and current team sizes. Aim for a gap of zero or one when teams are equal.

### Choose the duel games

**Tic-tac-toe / Amőba (3×3)** has its own switch. The defender can choose it
for a duel. The first starter is random and uses X; the other player uses O.
Tap an empty cell on your turn. Three in a row, column or diagonal wins the duel.
Each move has a 25-second timer; running out of time forfeits to the opponent.
A full board without a winner switches immediately to rock-paper-scissors. The
tiebreaker settles the same duel without consuming another maze turn. Phones,
local laptop players, bots and the projector share the same board.


Open **Challenges → Duel games** in the host lobby. Switch individual games on or off, or start with **All**, **Knowledge only** or **Off**. Click **Save challenges** to apply your switches and questions together. The count excludes categories with no prompts. With no available contest, opponents can share a tile. Bows have their own switch under **Setup**.

The built-in bank starts with 88 bilingual prompts, including 15 words for Charades. The quiz folder also supplies two independently switchable 100-question banks. See [quiz/README.md](quiz/README.md) for the folder format, XLSX worksheets and saved library. Add a task under **Add challenge** or import a file. Each category uses every prompt before repeating. Mental math generates sums until you supply your own math questions. Rock, paper, scissors and 3×3 tic-tac-toe are built in and need no questions.

**In the room** is off by default. It requires two human participants. Keep tasks voluntary and accessible. The host judges the winner. Either player may switch to an enabled digital game or skip the contest if none is available.

**Charades · team race** is a timed team activity. Both contestants act out the same word without speaking, while phone teammates type guesses; the first correct team wins. The English and Hungarian word appear only on the host computer, never on phones or the projector, and guesses in either language are accepted. Charades is offered only when both contestants are human and each team has a phone teammate who can guess.

### Import a quiz

In the lobby open **Challenges → Import XLSX / CSV / JSON**. Import runs in the host browser. Keep the projector on its separate board window so the answer bank stays on the Mac.

- **Google Forms responses** — Download the responses as CSV and unzip the download if needed. Submit a complete correct response yourself if you need a key. Choose its response number, counting from 1 below the header. Check only the quiz columns. Choose short answer, mental math, history or closest guess per column. Auto treats numbers as estimates and words as short answers. Try `examples/forms-responses.csv`, response **2**, selecting both questions.
- **XLSX** — Use **XLSX template**. Supply `en` and `hu` worksheets with matching rows and answer letters, or one sheet with bilingual fields.
- **Multiple choice** — Use **Get CSV template** or `examples/quiz-template.csv`. Supply the correct option letter A–D or the exact correct text. Provide all four options for a quiz. The review puts the correct answer first. The game shuffles the options in play.
- **Other subjects** — Use `text` for short answers and `math`, `history` or `estimate` for number questions. For a host-judged activity, set the type to `physical` and leave the answer blank.
- **Charades** — Set the type to `charades` and put the word or phrase to act out in the Question field. Use `English || Magyar` for a bilingual prompt; either version is accepted as a guess. No answer key is needed.
- **Separate language files** — Select a matching pair such as `quiz-en.csv` and `quiz-hu.csv` together. You can select multiple pairs in the same import. Keep each pair in the same row order, with the same types, correct option letters and numeric keys. Review both translations before saving.
- **Apply** — Choose **Append** to skip existing prompts or **Replace** for a fresh draft. Check that the desired categories are on. Choose **Add as duel category** to let defenders choose that bank by name and draw only its questions, including mixed formats. Existing banks can enable **Selectable duel category** under **Edit**. **Add as new bank** keeps the original pooled question-type behavior. Click **Save challenges** to apply (500 prompts per bank). **Export** downloads the selected bank as XLSX. Saved banks and switches survive server restarts. The standalone practice file keeps its library in browser storage.

For a single bilingual file use `English || Magyar` in the prompt and each word answer. Numeric keys and names common to both languages need only one value. For example, enter `What is the capital of Portugal? || Mi Portugália fővárosa?` and `Lisbon || Lisszabon` for a short answer. Either spelling scores on either phone. For a four-choice question put both languages together in each option cell and mark the correct option with A, B, C or D. Both players get the same shuffled positions. The CSV template shows eight examples. Single-language files still work.

A maze JSON export includes settings and walls. Returning to the lobby keeps players seated. Map and challenge exports exclude photos, the roster and scores.

## First two-phone check

1. Set two teams, 61 tiles and untimed play. Choose Treasure Run. In Setup select **Open · no walls** and zero portal pairs for a short rehearsal. Join one phone per team.
2. Start the game. With opposite flags, each player can walk straight toward the other on the horizontal row. Step onto the first rival encountered. Set one phone to Magyar. The defender chooses Knowledge quiz or Műveltségi kvíz. Lock one answer and verify that no solution appears yet. Lock the other and compare the two cards. The losing player returns home.
3. Reload a phone using the same browser and address. Verify its character returns. Pause and resume. Try **Manage match** and switch a phone to auto-play and back.
4. Return the chest to its matching flag, check the win banner and return to the lobby. Restore **New maze** before playing a normal game.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The host opens but phones time out | Verify the same Wi-Fi and the exact LAN address. Guest networks often isolate clients. Use a private router. If macOS prompts for incoming connections, allow the intended Node process on this trusted network. Keep the firewall enabled. |
| The code points to a different interface | Choose **Change network** in the host lobby before opening the projector. Restart after changing networks. Phones must use the LAN address. The loopback address works only on the Mac. |
| A phone slept or disconnected | Reopen the same URL in the same browser. Use **Manage match** to enable auto-play temporarily. Switch it off when the person returns. A new browser cannot reclaim an existing seat mid-match. |
| A turn or duel is stuck | Use **Skip** to end a normal turn, or **Void** to cancel a duel. Check the game is resumed. |
| Port 4173 is busy | Run `PORT=4174 node server.js --open` and use the addresses printed by that instance. |
| The file preview is blank | Open the extracted standalone HTML directly in Safari or Chrome. A file previewer may prevent JavaScript from running. |

See **RelicRun-Technical.md** for the design decisions, commands, balance experiment and extension guide.
