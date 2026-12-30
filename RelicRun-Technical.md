# Relic Run | Technical design and playtest report

**Prototype 0.4.0 · 19 December 2026 · Single-room LAN game**

![Simulated 15-player Relic Hunt with two portal pairs](RelicRun-Board.png)

## 1. Architecture decision

Use **Node.js 24 LTS, the built-in HTTP server, browser JavaScript and SVG**. One process on the host owns a single room. A phone submits an intent, the server validates it, and every connected view receives a fresh snapshot through Server-Sent Events (SSE). The projector is a read-only browser. There are no cloud accounts, paid services, databases, runtime downloads or player app installs.

| Option | Strength | Cost for this project |
| --- | --- | --- |
| Node.js + HTTP/SSE, implemented | Same rules run on the server and inside a standalone practice file. Reconnection is native to EventSource. | Two transport paths and full snapshots. HTTP/1.1 browsers limit simultaneous streams per origin. |
| Node.js + Socket.IO | Bidirectional events, rooms and acknowledgments are convenient for many concurrent matches. | Extra client and server packages, versioning and protocol overhead. Revisit for multiple rooms or continuous action. |
| Python + FastAPI | Good fit for simulation, analytics and Python-first teams. | An ASGI stack on the host and a separate strategy for executing the rules in an offline browser. |
| Canvas or a game engine | Efficient for continuous animation and large worlds. | More custom code for hit testing, screen scaling and form controls on this 61–169 tile board. |

The most important performance variable to verify is the wireless network. The Mac calculates expensive route scores at setup time. During play it validates one intent at a time and sends event-driven updates. The simulation tests below run on Node.js 24.12.0. They provide no measured Wi-Fi latency or guarantee about a particular access point.

### Run and inspect

The supplied Mac launcher selects an installed Node version, preferring recent LTS releases. The host can also run the following in the extracted project directory.

```sh
node server.js --open
```

The default listener uses IPv4 port 4173. Set the PORT environment variable to use another. The QR image is generated locally by the included JavaScript QR encoder. Browser assets, avatars, map drawing, sound synthesis and questions all run locally. Use an extended desktop so the audience sees the board while the organizer keeps the host interface.

| Endpoint | Scope | Purpose |
| --- | --- | --- |
| /host | Mac loopback | Setup, seats, rule settings, map and question editors, match controls |
| /board | Read-only display | Lobby QR and roster while waiting; board, active side, clocks, duels and progress during play |
| / | Phone | Join or resume, movement pad, inventory, map and private answer controls |
| /host-key | Loopback only | Issues the current process's random organizer credential |
| /qr.svg?i=0 | Lobby | Encodes one address discovered when the server starts |
| /events | Persistent GET | Anonymous projector snapshot, or role-filtered snapshot with a session token |
| /api | JSON POST | Join, play and admin commands |
 
The server checks the Host header, the Origin header when present, and the remote socket for organizer access. It only serves an explicit list of browser files. A separate random seat token is kept in local storage on each phone. Local players use the organizer session, so only seats of kind `local` can act through its `as` field. The phone's seat comes from the token. The public state includes player names, positions, teams, optional cropped portraits and progress. Unrevealed answers, individual votes, session keys and the host's question bank are excluded from spectator and phone snapshots. The first submitted answer only reveals that its author has locked in.

**Trust boundary.** Use a private, trusted network. Traffic uses cleartext HTTP and stream tokens travel in the request URL. Anyone with LAN access can watch or claim an open seat. This prototype has no invite PIN, TLS, distributed rate limiter, durable recovery or Internet-facing deployment configuration. Do not expose it through port forwarding. Keep real names and sensitive content out of the question bank. Closing Terminal ends the session. A tab reload can recover while the same process, browser storage and address are available.

## 2. Source map

| File | Responsibility |
| --- | --- |
| server.js | HTTP entry point, interface discovery, QR, session tokens, SSE fan-out, heartbeat and clock |
| game.js | Authoritative room, turn order, action checks, combat, scoring, bot policy, private projections |
| sums.js | Generated mental math: kinds, difficulty and settings check |
| penalty/ | The penalty shootout: rules (`penalty.js`), goal and ball geometry, swipes, drawing and sounds (`public/`). Relic Run loads these files directly; the folder also runs alone as a two-phone test game |
| map.js | Connected maze generator, BFS, route optimizer, placement and power-ups |
| public/hex.js | Axial coordinates, geometry, seedable random generator, neighbor and edge utilities |
| public/art.js | Forest, animal portraits, item glyphs, board layers, wall hit areas and step animation |
| public/csv.js | Local CSV parser, explicit key selection, question conversion and downloadable example |
| public/locale.js | Hungarian interface strings indexed by the English label, including help and validation messages |
| public/app.js | Role selection, controls, dialogs, event delegation, reconnects and practice adapter |
| public/style.css | Phone, host and projector layouts, focus and reduced-motion behavior |
| practice.js | Inlines the same rule engine and UI into RelicRun.html for local practice |
| test/ | Rules, views, transport, 15-seat integration, loopback and balance experiments |
| examples/ | Two CSV workflows, the bilingual 73-prompt JSON bank and a maze with explicit wall edges |
| vendor/QRCode/ | Kazuhiko Arase's QR encoder distributed with qrcode-terminal. See vendor/NOTICE. |

There is no build step for LAN play. After changing shared sources, run `node practice.js` before testing. The practice bundle contains all questions and answers by design. It has no network role and is unsuitable for secret competitive answers on separate devices.

## 3. State, timing and protocol

The lobby accepts 2–15 unique names and avatars or photos, with either free-for-all seats or 2–6 teams. It hides the board while people join. In team mode, auto-assigned joins recalculate the player-count plan and evenly reassign the roster; the lobby displays current groups in team columns. A manual team selection or team-count change disables automatic sizing. Auto-balance and map generation restore the automatic plan. The host can set up the player-count map after the roster is ready, then start. Each active side needs a player before start.

**Join codes.** `/qr.svg` encodes the room address and `/wifi.svg` the standard `WIFI:` text that phone cameras understand (WPA/WPA2/WPA3 personal or open). The host sets the network with `{"op":"wifi","name","password","show"}`; an empty name deletes it. It is stored in `quiz/wifi.json` (owner-readable, ignored by git) and sent only to the host and, while `show` is on, to `/board` streams, never to phones. While `show` is on, any device on the network can open `/board` or `/wifi.svg`.

**Late joining.** `cfg.lateJoin` is `ask` (default), `open` or `no` and applies to team games in progress. With `ask`, a `join` returns a key with `"pending":true` and creates an entry in `Room.requests`, sent only to the host. The host answers with `{"op":"admit","id":n,"team":t}` or `{"op":"decline","id":n}`. The applicant can send `{"op":"withdraw"}`. On admission the same key opens the seat. The end of the match clears open requests.

**Turn model.** Initial order is shuffled. The `turnOrder` setting controls later rounds with at least three sides: `rotate` (default) moves the first side to the end of the sequence after every complete round, `fixed` repeats the same sequence, and `shuffle` draws a new sequence without giving one side consecutive turns. Two sides alternate in the initial order to avoid consecutive turns. Every teammate can send a command during the same window. Commands commit in arrival order. The server checks the current turn ID, remaining action, current path, target identity, item state and challenge category. An accepted move consumes one action. A stale or changed target requires a new selection. The first completed objective immediately wins.

**Combat.** Up to two duels can run simultaneously. Their participant reservations, prompts, votes and deadlines are independent; players in a duel cannot move, while other ready teammates can continue their actions. The side’s remaining clock freezes until both duels finish and resumes with a three-second minimum when timed. The defender has 15 seconds to pick an eligible game. Choosing starts a new duel ID, so a delayed choice cannot double as an answer. Digital contests allow 25 seconds. In-room contests allow 60 seconds and a host decision. A penalty shootout keeps one duel ID from the first kick to the last and runs its own 10-second clock for each kick; the host pause stops it too. The only digital respondent wins on timeout. With no responses both players stay put. An encounter spends one action, including when both portal ends need defending. A host void has the same cost.

**Penalty shootout.** `penalty/penalty.js` holds the rules (`kicks:3, extra:0`), and the duel holds one `Penalty` and two stand-in bots. A player sends `{"op":"answer","duel":id,"value":{"op":"shoot","x":2.4,"y":0.6,"power":0.5,"curl":0}}` or a value of `{"op":"dive","x":-2,"y":1}`, in metres from the middle of the goal line. Snapshots carry `duel.shootout`; it says who has chosen (`locked`) and shows the choices only once both are in. Level after three kicks each opens the usual tie-break. Two automated players avoid this game unless it is the only one, because it takes up to a minute. The browser keeps one canvas per duel and moves it into each redrawn page.

**Team play.** `Room.role()` gives each phone a part in a question or Charades duel: `fighter`, `mate`, `crowd` or `judge`. Mates see the question read-only and discuss it in person (in Charades they guess). Crowd phones send `{"op":"tip","duel":id,"value":v}`. Tips are visible only within a team. The team answer is the most common tip (earliest on a tie), or the middle one for estimates. `settle()` ends every question. If a crowd team strictly beats both fighters, a `verdict` duel opens and that team sends `{"op":"pick","duel":id,"value":playerId}`; an even split goes to rock, paper, scissors. When both fighters lock without a correct answer, crowd teams that can still matter get up to 10 seconds. The server groups tip broadcasts on its 100 ms clock.

**Tactic time.** With `cfg.tacticSeconds` above 0, `start` opens `room.tactics` instead of the first turn. `{"op":"ready"}` from any seat marks its team. Teams without a present phone do not hold up the start, and the host `skip` command starts at once.

**Starting rows.** `map.camps[team]` lists up to five rim tiles around `map.bases[team]`, the same number for every team and fewer on crowded rims. All of them are safe and accept the chest. Route costs are still measured from the base tile.

**Setup preview.** `{"op":"preview","cfg":{},"walls":[]}` returns the board a `config` command with the same values would build, without changing the room. The setup dialog sends it after each edit and saves the same values with `"lock":true`.

**Presence.** Phones send `{"op":"ping"}` every 10 seconds. Replies carry the latest `rev`; if that update has not arrived 1.5 seconds later, the phone opens a new stream. Phones also abandon a request after 8 seconds and reconnect when the browser reports a network or closes the stream. A stream silent for 25 seconds is closed. A phone offline for 8 seconds is `away`, and one that misses two timed turns is `idle`; with `cfg.autoPass` both are skipped. Nobody is marked away if every phone drops at once. `{"op":"rejoin","id":n}` reissues the session for a seat no phone is using. In a trusted room, anyone can tap an offline name.

**Ties.** The server records the first valid submission in `duel.first` after checking the seat, duel ID and answer format. Correctness, numerical accuracy or cyclic hand dominance decides first. Equal scores go to this seat, including two incorrect submissions, identical hands and equal absolute errors. A small relative tolerance handles decimal roundoff. Commands run serially even within the same millisecond. The host ignores device clocks. Network delays and taking turns on one shared Mac can affect close calls. When both bots are ready, the engine chooses the first respondent randomly.

**Host settings.** A lobby command such as `{"op":"bank","enabled":["math","quiz"],"bank":[["math","9 × 4",36]]}` saves the deck and switches together. Omit `enabled` to keep current switches. Optional `sums`, such as `{"kinds":["brackets","square"],"level":"easy"}`, sets the generated mental math and lives in `cfg.sums`. Kinds are `add`, `sub`, `mul`, `div`, `mixed`, `brackets`, `square`, `power`, `root` and `percent`; levels are `easy`, `medium` and `hard`. Each question uses one of the chosen kinds. The LAN server saves the choice in `quiz/saved-banks.json`. The seven Boolean settings live in `cfg`. A maze export includes them. A bank export contains questions only. `available` excludes disabled games and empty decks, with exceptions for generated math and built-in hands. Physical challenges require two human participants. On choice timeout the engine picks the first eligible game in this order — hands, math, history, estimate, quiz, text, physical. Either participant may opt out of an in-room task. Opt-out or physical timeout selects the first eligible digital game or ends the encounter with both players in place. If no game is available for a pair, the two players can share a tile. The bow setting is independent.

**State recovery.** EventSource opens a fresh snapshot on connection. The app reconnects on visibility changes. A new revision supersedes an older one in the same process. Snapshot fields include `turn`, `round`, `active`, `order`, `p`, `map`, `bags`, `actions`, `available`, `duels`, the viewer-scoped `duel`, `outcome`, `result`, `carrier`, `chest`, `drops`, `ms`, `log` and `winner`. Clients count down locally from `ms`. The server ticks approximately every 180 ms and checks deadlines before commands. A comment every 12 seconds keeps idle streams active. Disconnection does not release a seat mid-match. The host can temporarily turn on bot control. A restart loses the match.

Examples of POST bodies follow. The turn, destination and defender must come from the current player's legal actions. The requests below illustrate one sequence. The defender uses their own token. Use the actual IDs issued in each snapshot.

```json
{"m":{"op":"join","name":"Mira","avatar":4,"team":-1}}
```

```json
{"key":"SEAT_TOKEN","m":{"op":"move","turn":24,"to":"0,2","target":7}}
```

```json
{"key":"DEFENDER_TOKEN","m":{"op":"choose","duel":25,"type":"quiz"}}
```

```json
{"key":"SEAT_TOKEN","m":{"op":"answer","duel":26,"value":2}}
```

A successful join returns a key and seat ID. Subsequent requests return an acknowledgment or error, with the current views delivered over SSE. A subset of organizer configuration commands also returns its snapshot for prompt editor feedback. The server rejects malformed requests, invalid team values, stale turns, wrong answers outside valid ranges, nonmembers attempting votes and disconnected map drafts.

### Reading the projected board

The renderer draws terrain and pickups first, then occupants and finally the dark wall outlines and yellow striped bars. A crowd cannot cover a blocked edge. The public display derives adjacent exits for ready players from the same edge IDs as the engine. A green arrow shows one legal step. Opposing arrows allow travel in either direction between ready allies. Red swords indicate a defended destination. Selecting a ready name on the scoreboard isolates one player. The phone uses the engine’s action list, including any longer moves and shots, and reports blocked directions as Wall, Edge or No shot.

Team A–F labels repeat on flags, tokens, the scoreboard and controllers. A·3 represents a party of three. Up to four different sides are illustrated separately on a shared safe flag. A count indicates any others. The six gem silhouettes match the shared inventory, including a check for each claim. The phone spells out the remaining shapes. A board preview uses the same SVG artwork with a compact illustrative scoreboard.

**Boosts.** The phone filters the current player’s legal moves by direction. If there are multiple choices, the board shows step counts on the legal hexes. The controller opens a cropped, scrollable map at the player’s end of the lane. Each target has a localized accessible name and accepts tap, Enter or Space. A guarded destination requires confirmation. The server validates the chosen destination and defender again when the action arrives.

**Projector.** The duel takes over the map during choice and play. The view shows both portraits, team labels, countdown, lock status and current prompt. Multiple-choice letters agree with each phone. If the content exceeds the available height, the layout tightens to fit longer questions. After a question or Charades, the answer scene shows the prompt, the correct answer and the winner or next step for six seconds. Other duels end with a five-second result scene. If a second guard challenges at a portal exit, the entrance result appears during the next defender’s choice.

### Phone team list

After joining a team, the player sees their own profile, then the team letter, team name and a list of the other members. Each entry shows the player’s nickname and portrait or animal avatar. The view marks offline seats and distinguishes bots, host-controlled players and automatic play. The roster follows the controls during play. Free-for-all games and unassigned visitors omit it.

The client derives the list from each incoming room snapshot, matching the current team and excluding the viewer’s seat ID. Portrait references resolve before filtering, so changing teams does not require another upload. Tests cover new joins, reassignment, removal, reconnection, escaping player names, solo mode and the ordering of controls. A browser check at 375 pixels wide showed all four teammates of a five-person team in one row.

### Language choice and answer review

Each browser uses one of four preference keys, `rr:language-phone`, `rr:language-host`, `rr:language-board` and `rr:language-practice`. The English default works without storage. Selecting Magyar changes the local document language, controls, directions, team names, event text and question rendering. It sends no game command. Shared local seats use the language of their screen. Player names stay unchanged. The selector keeps name, team and answer drafts. The gate colors and team letters are independent of language.

The server reads `examples/challenges.json`. The build script embeds the same data in offline practice. The LAN server excludes the JSON, the standalone bundle and the game engine from the static file list. Only the organizer can read the complete room bank in the lobby. During play a single server-side shuffle permutes both option arrays. The client chooses `prompt` or `promptHU` and `options` or `optionsHU`, then submits one option index. Generated arithmetic is identical. Both short-answer keys are accepted after normalization.

After the second lock or a deadline, the engine publishes `outcome` with the seats, winner, loser, contest, reason and English and Hungarian explanations. Both hand choices are public once both are locked. Knowledge games also produce `result`, the question, solution and any authorized response details. Unanswered questions show a missing submission. A numerical answer includes the absolute error. Voiding a live question reveals no new answer.

| View | Contents of the result card |
| --- | --- |
| Phone | Latest public winner and reason, plus that seat’s last completed question, solution and own response |
| Projector | Winner, reason, return to base and correct answer or both hand choices |
| Host | Same public solution, plus responses from seats sharing the Mac |
| Practice | Same as the host, with all game data available locally |

**Timed answer.** When a question or Charades ends, `Room.reveal()` adds an entry to `reveals` with the prompt, the solution and the winner or next step (`rps`, `verdict`). Every snapshot carries it for `revealMs` (6000 ms, so at least five seconds after network delay). It never contains anybody's submission. Phones show it in place of the controls, except for a player with a part in another running duel, who gets it below that duel. The next duel, vote or turn gets its full time after the answer closes, bots wait, and a pause stops the countdown. Skipped duels reveal nothing. The simulations set `revealMs` to 0.

The server suppresses cards during a new unanswered question. It holds each seat’s latest review in memory through respawn and reconnection. Dismissal is local to the open page. Returning to the lobby clears all reviews. The turn clock continues independently.

### Optional portraits

The controller offers a camera file input with `capture="user"` and a regular image picker. The OS decides how to present these choices. The client decodes a raster image up to 25 MiB, center-crops it and encodes a 96 × 96 JPEG in a canvas. Only this derivative is submitted. The browser needs local blob images enabled for decoding. The server checks the data URL, a length limit of 18,000 characters, JPEG frame dimensions and final marker. These are basic checks for a trusted room. Every spectator can see the portrait. Each stream receives the image at connection and whenever the portrait revision changes. Later snapshots use a boolean reference to that revision. Host configuration responses may include a fresh copy. The room holds photos in memory and excludes them from exports.

The profile action accepts only an animal index and a portrait. For example, `{"op":"profile","avatar":15,"photo":null}` selects the original hen. The session identifies the owner. A local seat uses the organizer’s `as` field. The operation retains team, seat, turn, position, gear and score. Animal selections are exclusive among players using animal faces, and a photo releases its previous animal. The client checks the player ID and `photoRev` before reusing a cached portrait.

## 4. Hex geometry and map fairness

A pointy-top hex is indexed by axial coordinates `q,r`. Its third cube coordinate is `-q-r`. The board contains points satisfying `max(abs(q),abs(r),abs(q+r)) <= R`. The choices R = 4, 5, 6, 7 give 61, 91, 127 and 169 tiles. Screen coordinates at unit size are `x = sqrt(3) × (q + r/2)` and `y = 1.5 × r`. The six controller directions match the board in the order E, SE, SW, W, NW, NE.

Each interior wall is the two sorted tile IDs joined by a vertical bar. The same edge blocks both directions. `cfg.density` (10–55, default 33) is the target percentage of blocked edges. Generated layouts attempt wall placements in six rotated copies, so the result can differ by a few edges. A proposed set is rejected if the board disconnects or a tile has fewer than two exits. Generated Treasure Run mazes start with three blocked center edges to form three gates. Assisted placement may move the actual chest away from that intersection. An open board has zero interior walls in either mode. Manually drawn layouts may have dead ends. Saving requires one connected component. With 2, 3 or 6 sides the bases occupy symmetric corners. Other counts space starts around the rim, including 15 distinct solo positions.

### Exact route costs under a simplified model

1. Breadth-first search from every cell calculates shortest travel distances through openings, redirecting a step onto a gate to its paired exit. At most 169 vertices makes the full distance table small.
2. Relic Hunt samples 144 candidate sets of 1–6 distinct sites. The generator includes rotational layouts for compatible site counts, plus scattered and center-anchored candidates.
3. For each side, compute the shortest open walk over every subset of sites. Let `D` denote graph distance. A path ending at site `j` begins at `F({j}, j) = D(base,j)`. For a larger set take the smallest `F(S without j, i) + D(i,j)` over preceding sites `i`. The minimum over terminal sites is `C1(S)`. An empty set costs zero.
4. Split sites among simultaneous teammates using `Ck(S) = min over A subset S of max(C(k−1)(S without A), C1(A))`. The least number of full team turns to finish is the longest assigned route under the best partition. Teammates may share tiles. More runners than sites add no capacity in this model.
5. For each candidate, compute each side's completion cost `C` and nearest relic distance `N`. Select the smallest loss below. A gap means maximum minus minimum across sides.

```text
loss = 10 × gap(C) + 3 × gap(N)
     + 2 × sum over unordered relic pairs of max(0, 3 − D(i,j))
     + 4 × max(0, 2 − minimum(N))
     + 0.12 × abs(mean(C) − (R + number of sites))
```

The weights are playtest choices. The first two terms penalize unequal finishing and opening distances. The others discourage clumps, adjacent giveaways and unusually short or long routes. The dynamic programs are exact for the stated assumptions. Candidate selection is a limited search. Every team may collect the same relic once, so an opponent cannot remove a required objective.

### Number of bows, chariots and speed tiles

`bowCount` is `null` for the automatic number (one ring: one bow per side for two, three or six sides, otherwise three) or 1–20. Zero switches `bows` off. Above the automatic number the builder adds whole rotational rings. For the rest it compares 240 random layouts that keep bows apart, and takes the one with the most equal trip to the nearest bow and the most equal share of bows near each base. Fewer bows than a ring, and all bows for four, five or more than six sides, are placed that way. If a small board has no free tile left, it holds fewer, and Setup shows the number that fits.

`chariotCount` follows the same rules as `bowCount`: `null` for one ring, 1–20, or zero to switch `chariots` off.

`boostCount` works the same way for speed tiles: `null` for three rings (×2, ×3 and dash), 1–40 for a chosen number, zero to switch `boosts` off. Rings take turns between the three types and use the widest gap that fits. Speed tiles are placed last, so they never take the room of the bows and chariots. Above 20 the builder compares 60 random layouts instead of 240. They stay on the board after a pickup.

### Portals and the vault handicap

`portals` is `null` by default, which places as many pairs as the board's radius (3–7). The host can set 0 to 12 pairs, capped at 6 on radius 3 and 9 on radius 4. Candidate pairs use distinct cells away from bases and the center. Placement prefers endpoints at least four walking steps apart. The builder samples 36 layouts and penalizes differences in nearest portal access, actual center distance with automatic travel, and gates too close to home. For the selected layout it recomputes the full distance table, including combinations of portals. The generator excludes endpoints from ordinary item and objective placement. A dropped item can still land on a gate.

The first six portal pairs color their whole tile, with a wide edge and a paler floor, in white, pink, red, gray, brown and black, chosen to stay clear of the six team colors. Pairs 7–12 repeat those colors with a dashed edge. The edge is left out on sides that have a wall, where the floor color runs straight up to the wall. The tile keeps its color under an occupant or drop; highlighted moves are drawn inside the edge, and the white glow for the active player is left out there (the pulsing ring around the avatar remains). The treasure adds one translucent radial light that follows the carrier and fades out inside the tile, so the floor, a portal and highlights stay visible under it. The projected exit markers include defenders at the far end. The phone names portal colors for screen readers. A player who has difficulty distinguishing the colors can use the labels on the controller.

The server issues a normal `move` with `to` for the landing hex and `exit` for its partner. Entering a gate resolves both landings in the same action. Arrival at the partner never retriggers the jump. If both endpoints have opponents, the entrance defender chooses first. Clearing the entrance can start a second defender choice at the exit. A remaining defender blocks travel. The actor advances and can recover drops from both ends only after clearing the path. Boosts trigger a gate only at the end of the move. Arrows always follow physical neighbors.

The routing graph redirects each physical edge ending on a gate to the partner. The generator checks reachability in both directions and rejects a disconnected candidate. Bot paths to a target use breadth-first search on the reversed edges. If no sampled layout works, the editor asks for fewer pairs or more openings. The step animation uses the previous position, entrance and exit with a short fade. Devices requesting reduced motion skip the movement animation.

The editor shows `D(home, chest) + D(chest, home)` in Treasure Run. For equal rosters, solo games or `assist: false`, the chest stays in the center. When team sizes differ and assistance is on, the builder searches eligible chest tiles and assigns the shortest paths to the smallest teams. For teams of sizes s and t with s ≤ t, the target one-way difference is `min(2, t − s)`. The penalty is three times the squared deviation from that target, plus 45 for a tied route across unequal sizes. Additional penalties discourage off-center placements, dead ends and an opening distance under three. Lobby changes recalculate home assignment and the chest. Empty configured teams count as one runner until filled. No team can start empty.

This is a soft target. The shortest paths can tie on constrained boards. The engine retains one action per player. Additional runners, boosts, combat and coordination can change the outcome. Rotational item sets are placed after scoring where possible. These scores describe movement costs and do not estimate a human win probability.

## 5. Duel design and incentives

| Contest | Decision | Trade-off |
| --- | --- | --- |
| Rock, paper, scissors | Both privately choose 0, 1 or 2. Cyclic dominance resolves different hands. | Identical hands favor the first accepted move, so response time affects the value of each strategy. |
| Mental math | Both solve a numeric question from the imported deck or a generated expression of the kinds and difficulty the host picked. | If both are exactly right, the first answer to reach the server wins. If both are wrong, rock, paper, scissors decides. A bot facing a person waits 6–14 seconds, or until that person answers. |
| Closest guess | Both submit a number. The smaller error wins. | Two exact answers go to the faster player. Equally close misses go to rock, paper, scissors. |
| History | Both submit a year or other numerical fact. | Two right or two wrong answers go to rock, paper, scissors. |
| Knowledge quiz | Four options in the same shuffled order on both devices. | One correct answer wins. If both are right or both are wrong the faster player wins. |
| Short answer | Both submit text. The comparison normalizes Unicode, case and whitespace. | Accents and punctuation still matter. Give clear language instructions. |
| In the room | A human host judges a voluntary short task. | Requires a referee. Off by default. Either player may opt out. |
| Charades | Both human contestants act out the same word; phone teammates submit guesses, and the first correct team wins. Either language is accepted. | Requires a phone guesser on each team. The bilingual secret is included only in host snapshots, not phone or projector views. |

Defender choice gives the defender a decision after the attacker chooses when and where to engage. A specialist can still favor one subject. Each bank has a question order. `cycle` (default, omitted from saved data) draws at random from the questions not asked yet and starts over once all have been asked; `"order":"random"` gives every question an equal chance on every draw. When several `cycle` banks feed one category, they finish the round together. The default bank contains 25 four-choice questions, 18 historical dates, 19 estimates, five text answers, six in-room tasks and 15 bilingual Charades words. A supplied math deck replaces generated arithmetic until its final question is removed from the bank. The asked list survives new matches, bank edits and restarts. The LAN server keeps it in `quiz/asked-questions.json`, offline practice in browser storage. Private choices stay hidden while the duel is open. Local seats share one screen, so phones are preferable for secrecy.

A bow consumes an action and stops at walls or the first occupant within five cells. Safe flags block attacks. A shot leaves the weapon at the target. A defeated player drops carried equipment and the chest, loses a speed charge and respawns at home. If the attacker enters the vacated tile they can immediately recover the dropped items. A normal attack against stacked defenders targets the carrier first, then the earliest remaining seat. The attacker advances only when the tile is clear. A boost is consumed by a walk, including a walking attack. A walk ending on a portal uses the boost. A shot or pass preserves it. A chariot adds one step to every walk, on top of a boost, and is not used up. It leaves its tile when picked up, one per player, and drops where its owner is defeated (`chariotDrops`), like a bow.

### Bilingual bank format

Single-language rows work unchanged. A fourth JSON field may hold the Hungarian version. For example, the following two entries form a valid bank.

```json
[
  ["text", "Continent?", "Asia", {"prompt":"Földrész?", "answer":"Ázsia"}],
  ["quiz", "Select the fruit.", ["Apple","Oak","Birch","Pine"], {"prompt":"Válaszd ki a gyümölcsöt!", "answer":["Alma","Tölgy","Nyír","Fenyő"]}]
]
```

For CSV, Forms headings or the host editor, use `English || Magyar` in one field. An answer cell can be `Apple || Alma`. For an option-based key use the letter of the correct column. Both languages must have four distinct options in the same order. Numbers share a single key. A missing translation falls back to the original. Each language allows 180 characters for the prompt, 120 for each option or 120 for a short answer. Limits apply after splitting. The first option is correct in saved JSON. The deck shuffles at play time. No external translation service receives player data.

### Google Forms and CSV

Use the [Google Forms response download](https://support.google.com/docs/answer/139706) and extract the CSV if the download is zipped. The importer runs locally with a 2 MiB limit across the selected files, UTF-8 input, optional BOM, commas, semicolons or tabs and quoted fields. It treats values as data. The review screen removes duplicate prompt text within an import. Append skips prompts already present. Replace resets the draft. The authoritative bank changes only after **Save challenges** passes validation. The server allows 2 MiB for loopback requests to accommodate large bilingual saves. LAN requests retain the 512 KiB limit.

Select files ending in `-en.csv` and `-hu.csv` together to pair by filename stem and original row position. Each pair requires equal row counts, matching types, matching numeric keys and the same correct option column for multiple choice. The host should verify that translations and distractors align, since matching keys alone cannot verify meaning. The parser also accepts paired TSV files. Google Forms response tables use the single-file path.

| Layout | How to provide correct answers | Conversion |
| --- | --- | --- |
| Responses, one column per question | Pick a known-correct response, starting at 1 below the header. Check each intended question. Nothing is selected initially. | Select short answer, mental math, history or closest guess per column. Auto maps plain decimals to estimates and other nonempty fields to short answers. Common English and Hungarian metadata fields are excluded. Review other possible identifying fields yourself. |
| Question bank, one question per row | Use `Question` and `Correct answer`. The optional `Type` is quiz, text, math, history, estimate or physical. | Use four columns `Option A` to `Option D`, with a key matching the answer text or its letter. Alternatively supply three `Wrong 1` to `Wrong 3` values. Leave the key cell empty for physical tasks. |
| JSON | Export and reimport the game’s array format. | Preserves categories, distractors and correct values. |

A response file may lack the answer key and unchosen alternatives. The game never infers these from a score or a vote. Use the question-bank layout for a four-option game. Only selected questions and answers enter the draft. Save and export only data suitable for a public party game.

## 6. Reproducible validation

Run in the unzipped folder with Node.js 24.

```sh
node practice.js
npm test
node test/live.js 5
node test/live.js 10
node test/live.js 15
node test/balance.js 100
node test/balance.js 100 --fixed
node test/vault.js 100
```

**Checks on Node.js 24.12.0.** All 60 automated tests passed, including a 500-question bilingual save over the host request handler. They cover connectivity, route costs, walls, movement, stale commands, team behavior, duels, bank imports, automatic portal travel, updated portraits, language selection, translated options, review timing, private submissions, recovery and host scope. One test compares every focused exit on a sample board with the actual move list. The 15-seat handler test exercises five simultaneous requests per side, checks every stream for synchronization and simulates a reconnect.

The loopback checks opened real HTTP streams from Node for 5, 10 and 15 simulated phones, plus the host and projector. With two portal pairs configured, each test ran 12 team turns, totaling 30, 60 and 60 passes respectively. All streams advanced. An in-browser test checked the running host board and a separate player join using a synthetic JPEG. A 375-pixel browser test retained the selected hen, team and nickname across a language change. A wrong Hungarian choice showed the correct answer and the player’s response after respawn. Switching to English and refreshing preserved both. A separate browser rehearsal tested saving the knowledge-only preset, choosing the third numbered hex on a 375-pixel phone layout, confirming the duel, reading the projector question and resolving two correct responses in favor of the first accepted one. The board returned automatically and the phone retained the result. A real Wi-Fi router, camera capture on a phone, projection from the back row and live human play remain field tests. Use the two-phone rehearsal in the README.

### Simulation findings

Each row below represents 100 bot games. The complete raw output of both four-configuration runs is included under test/results. Seeds 90–189 generate the boards. The bot random stream starts at 427 for each configuration. Timeouts are disabled. The experiment stops a match at 1,200 engine ticks and counts an unfinished match separately. These are engineering experiments on a simple bot policy. They do not predict the behavior of a room of humans.

| Mode and order | Players | Wins by original turn position | Median finishing round | Largest route gap | Unfinished |
| --- | ---: | --- | ---: | ---: | ---: |
| Hunt, rotating | 3 × 5 | 31 / 35 / 30 | 10 | 0 | 4 |
| Hunt, fixed | 3 × 5 | 37 / 26 / 36 | 10 | 0 | 1 |
| Treasure, rotating | 3 × 5 | 29 / 46 / 25 | 14 | 0 | 0 |
| Treasure, fixed | 3 × 5 | 14 / 16 / 70 | 12 | 0 | 0 |
| Hunt, alternating | 2 × 5 | 55 / 45 | 10 | 0 | 0 |
| Hunt, rotating | 5 solo | 28 / 15 / 19 / 27 / 11 | 17 | 2 | 0 |

With a fixed sequence the last of three teams won 70 treasure matches. With rotation the same initial position won 25. The second starting position still won 46 games under rotation. A zero route gap can coexist with large differences in winning frequency. Four rotating three-team hunts reached the simulation cap. The host can end a stalled match. The simulation cutoff has no effect on a live game.

### Unequal-team experiment

The separate vault experiment matches seeds 90–189 across settings, alternating which side has two bots against three. Both play on radius-five mazes with two portal pairs, bows and boosts. Each match resets the bot random stream to 1700 plus its zero-based index. All 200 matches finished within the same simulation cap.

| Shorter-route option | Boards with a shorter route for two | Mean round trip saved by two | Wins for two | Wins for three |
| --- | ---: | ---: | ---: | ---: |
| Off | 3 / 100 | 0 turns | 38 | 62 |
| On | 100 / 100 | 2 turns | 47 | 53 |

For the smaller team, approximate individual 95% Wilson intervals span 29–48% without assistance and 38–57% with it. These descriptive intervals summarize two simulated proportions. Human play may have different odds. Before tuning the default, repeat with more seeds, additional roster ratios and distinct skill and play styles.

The bots favor short routes, spread some teammates over unclaimed sites, shoot visible opponents, and introduce occasional random moves after round 18. Numerical bots generate imperfect guesses around the true answer, so they are suitable for rehearsing flows, not a human skill benchmark. The fixed-order experiment changes the order rule in the test harness only. A shared random stream means different in-game decisions can consume different later draws. The comparisons are descriptive.

## 7. Extension points and playtest plan

- **Question bank.** Up to 500 rows with a prompt of up to 180 characters. Short answers use `["text","Question","Answer"]` with a 120-character key. Number categories are `["math","6 × 7",42]`, `["estimate","Question",42]` and `["history","Question",1989]`. Four-option quizzes use `["quiz","Question",["Correct","Other A","Other B","Other C"]]`. Inputs are shuffled for play. Physical tasks use `["physical","Prompt"]`; Charades uses `["charades","English word || Magyar szó"]` and privately stores both accepted forms. For a new category, update validation, availability, generation, private view, scoring, bots, the controller and tests as one change.
- **Map exchange.** A JSON object has `cfg` and `walls`. Geometry is validated on import. The seed and team sizes determine the regenerated item pattern. Export exact sites separately if a future tournament requires them to survive changes in roster size or algorithm version.
- **Room telemetry.** For the first session, count time between turns, contested moves, skipped turns, forced returns and abandoned duels. Ask each player whether they could identify their token and tell which way to move. A reasonable initial acceptance target is that every phone can join, refresh and recover without losing a seat, and every TV update is readable at the back of the room.
- **Next experiments.** Test an equal-turn final round in two-side hunts. Compare a bow range of three and five. Compare full defender choice against a rotating subset of categories. Measure the effect of stacking and the number of long games before adding any automatic tiebreak. Preserve the current immediate-win rules as a selectable baseline.
- **Scale and resilience.** Add a room manager, persistent event history, snapshot recovery, stronger join controls and encrypted transport before considering public hosting. For frequent continuous inputs, profile incremental updates and a bidirectional transport. The room currently caps simultaneous duels at two and reserves their participants.

### Applied guidance from the earlier game research

The supplied **Best_Practices_for_Game_Development.md** informed the host-owned rules, private response locks, visible and bounded challenges, accessible alternatives, shape and letter cues, safe bases, fixed portal endpoints, route scoring and experiments using the actual engine. Team turns and first completion remain the requested format. Each player gets one action on their team’s turn and the optional vault handicap handles roster differences. The implementation uses a turn timer. A guaranteed total duration, simultaneous planning and automatic sizing from a target duration remain future experiments requiring measured human turn and duel times.

## 8. Research and design references

- [Node.js 24 release line](https://nodejs.org/en/download/archive/v24) and [MDN on server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) informed the runtime and reconnecting stream choice. Test controller concurrency across actual devices, since tabs in a single browser share connection limits.
- [Red Blob Games on hexagonal grids](https://www.redblobgames.com/grids/hexagons/) and [breadth-first search](https://www.redblobgames.com/pathfinding/a-star/introduction.html) describe axial geometry and graph traversal.
- [A constructive approach to strategy game map generation](https://www.sciencedirect.com/science/article/abs/pii/S1875952124002544), Entertainment Computing, 2025, and [PSMAGE](https://www.starcraftai.com/files/PSMAGE_Balanced_Map_Generation_Starcraft.pdf) motivated explicit evaluation of resources and starts. The placement objective, weights and cooperative route model here are specific to Relic Run.
- [University of Maryland, optimal strategy for rock, paper, scissors](https://www.math.umd.edu/~petersd/401/html/game_ex.html) gives the mixed-strategy result for the hand contest.
- [Games Precipice on downtime](https://www.gamesprecipice.com/downtime/) discusses concurrent actions. [Jackbox support](https://support.jackboxgames.com/hc/en-us/articles/15794759479959-How-do-I-join-a-game) illustrates the familiar phone-controller pattern. [A numerical party-game rules example](https://upload.snakesandlattes.com/rules/w/WitsWagersFamily.pdf) informed consideration of estimation as a low-barrier contest. This prototype scores absolute error on either side.
- [Apple firewall settings](https://support.apple.com/en-gb/guide/mac-help/-mh11783/mac) explains application-level incoming connections on macOS.
