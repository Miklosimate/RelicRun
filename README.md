# Relic Run — játékszabály

Relic Run is a team maze game played on phones, with the shared board shown on
a TV or projector. Join a team, move through the maze, and win duels when you
meet an opponent. You can play in English or Magyar.

## Join the game

1. Connect your phone to the same Wi-Fi as the host.
2. Scan the QR code shown on the host screen, or open the address displayed
   beside it.
3. Enter a nickname, choose an animal character and join. Choose **Auto assign**
   to let the host balance the teams. If the host requires a photo, take or
   upload one before joining.
   Arriving late? In a team game you can ask to join, and the host lets you in.
   Keep the page open while you wait. If your phone lost its place, tap your name to get
   your seat back.
4. Keep the game open on your phone. The host starts the match when everyone is
   ready.

![Phone view: joining a game and choosing a character](docs/screenshots/phone-join.png)

*Joining screen on a phone. Choose a nickname and character; your host may also
require a photo.*

## Tactic time

When the host starts the game, everyone sees the board but nobody can move yet. Plan
with your team. The game begins when one player from every team presses **Our team is
ready**, or when the time runs out (one minute unless the host changes it).

Each team starts side by side on a colored row of up to five tiles. The whole row is
your home: nobody can be challenged there, and the chest can be delivered to any of it.

## How a round works

The board shows the maze, team flags, players, relics and the shared chest (in
Treasure Run). The glowing highlight shows whose team can act. During your
team's turn, each teammate can take one action:

- **Move** to a neighboring open hex. Tap a highlighted destination or use the
  six-way controls. Walls block movement.
- **Use a bow** to fire in a straight line, up to five hexes (the host can change the range). The first player
  in the way blocks the shot. A hit sends the opponent to their base; the bow
  is left on the target tile.
- **Pass** if you do not want to move or use an item.

Your phone shows your controls and teammates. The TV or projector shows the
shared board and game events.

![Phone view: team and match information in the lobby](docs/screenshots/phone-lobby.png)

*After joining, your phone shows your team, profile and objective while you
wait for the host to start.*

## Pick a way to win

The host chooses one objective before the match:

### Relic Hunt

Collect one of every relic shape shown on your phone. A team shares its
collection: any teammate can pick up a shape for everyone. Each relic site can
be collected once by each team. Relics stay collected even if a player loses a
duel and returns to base. The first team to complete its set wins.

### Treasure Run

Bring the shared chest from the middle of the maze to your own team's home row.
A soft golden light marks the chest, also while a player carries it.
The host can enable shorter routes for smaller teams. If the chest carrier is
defeated, the chest is dropped where the duel happened. The first team to
deliver the chest wins.

![Phone view: player controls during a match](docs/screenshots/phone-turn.png)

*During a match, follow the highlighted turn, check your team's items and choose
an action from your phone.*

## Duels are for everyone

- **Teammates of the two players** see the question on their phones. Sit together
  and talk it over; the player in the duel locks the answer for the team. The map
  stays open below the question, so if it is your team's turn you can keep moving.
- **Every other team** can answer too. If a team beats both players (both were
  wrong, or the team's guess is closer), that team votes on who wins the duel.
- In Charades, any team may guess. If another team gets it first, they decide.
- Rock-paper-scissors is only the tiebreaker. It is offered as a game only when
  no other game is available.

Players who are offline or miss two turns in a row are skipped until they return.

## Duels and special tiles

- **Challenge an opponent:** Move onto a rival's tile. If the host has enabled
  a duel, the defender chooses an available game. Both players submit an answer
  or move before the result is revealed. The loser returns to their base; the
  winner stays. Collected relics are not lost.
- **Correct answer:** After a question, the projector and every phone show the
  correct answer for six seconds. The next step starts when it closes.
- **Speed:** In Mental math and Closest guess, if both answers are exactly right,
  the player who locked theirs in first wins.
- **Mental math:** In **Challenges**, under Mental math, the host ticks the kinds of
  sums to use (the four operations, multiply then add, brackets, squares, higher
  powers, square roots, percentages) and a difficulty. Every answer is a whole
  number. Imported math questions replace the generated ones.
- **Penalty shootout:** Three penalties each, taken in turns. One player swipes up on the
  phone to shoot while the other swipes to dive. Both choose in secret, then the kick
  and the dive happen together on every screen. The goalkeeper saves the ball by going
  to the right place, however fast or curved the shot was. Each choice has 10 seconds:
  no shot counts as a miss, no dive leaves the goalkeeper in the middle. The shootout
  stops early once one player can no longer be caught.
- **Ties:** Any other tie—including matching answers, equally close estimates, a drawn
  tic-tac-toe board, a level penalty shootout or the host's tie decision for a physical challenge—is
  settled with rock-paper-scissors. If both hands match, play again until
  there is a winner. A duel with only one response before time runs out goes
  to that player; if neither responds, both stay where they are.
- **Two duels at once:** Separate encounters can resolve in parallel, so other
  ready teammates do not have to wait for them.
- **Portals:** Tiles filled and edged in one color. Finish your move on a portal
  to jump to its match: same color, solid or dashed edge.
  Moving past a portal during a boost does not activate it. An opponent may
  defend the exit.
- **Boosts:** A boost powers your next walk. Pick a direction and then choose
  how many steps to travel. You can change direction before confirming.
- **Chariot of fire:** Elijah's ride (2 Kings 2:11). Yours until you are defeated. Every move can go one step
  further, and it adds to a boost: ×2 becomes 3 steps. It drops where you fall,
  so whoever beats you can take it.
- **Charades:** When enabled, the contestant acts out one word or short phrase
  without speaking. Teammates type guesses on their phones. The first team to
  guess correctly wins. The word is shown only on the host's computer, never on
  contestant phones or the projector. The host supplies matching English and
  Hungarian prompts.

## Start a room (host)

1. Unzip the complete game folder on a Mac. Connect the host computer, phones
   and projector to the same trusted Wi-Fi.
2. Start the server by opening **Start.command**. If needed, run
   `node server.js --open` from Terminal in the game folder. Keep Terminal
   open while you play.
3. Open **Projector** on the host and move that window to the TV or projector.
   The host controls stay on the computer.
4. Players join using the QR code. In the lobby, adjust teams or game settings.
   Select **Show Wi-Fi password** under the code to add your network's name and
   password. Players then scan one code for the Wi-Fi and a second for the game.
   Anyone who can see the lobby can read the password, so a guest network is best.
   It is saved only on this Mac, in `quiz/wifi.json`.
   The map stays hidden while players join. When everyone is ready, select
   **Set up map**, then **Start game**.
5. To use a themed question bank, import its bilingual XLSX under
   **Challenges** before starting. The separate
   [Question Bank Builder](question-bank-builder/README.md) can create one.
6. When the game ends, press **Control+C** in Terminal to stop the server.

The host may change the objective, turn timer, turn order, duel games, walls, portals and
other options in **Setup** and **Challenges**. The map can be regenerated after
the roster is final. See [RelicRun-Technical.md](RelicRun-Technical.md) for
developer and troubleshooting details.

When only robots are playing, they make one move a second, so there is time to watch and
join. As soon as a person is in the game they play at full speed.

**Latecomers:** The host page keeps the QR code (and the Wi-Fi, if you added it) on
screen during the match. **Hide** folds it away; the projector shows only the game.
In a running team game, a request to join appears at the top of the host
panel. Tap a team to let the player in, or **Decline**. In **Setup**, *Joining after the
game has started* can instead let anyone in or close the game to newcomers. Players who
already have a seat can always take it back.

**Setup** always shows the board your settings give. Nothing changes in the room until
you press **Save this board**; closing the window discards the changes. **Fit to
players** fills in teams, board size and gems for everyone who joined.

**Setup** also has the tactic time, the turn timer, the time to discuss a question, the number of
bows (0–20, empty = automatic), the number of chariots of fire (0–20, empty = automatic), the number of speed tiles (0–40, empty = automatic), the arrow range (1–15, about 10 suits the largest board), the number of portal pairs
(empty = by map size, 3 on the smallest board to 7 on the largest; at most 12, or 6 on 37 tiles and 9 on 61), and switches for other teams answering and for skipping absent players. The two
timers can also be changed during a match with the gear button.

In **Setup**, the **Amount of walls** slider sets how many tile edges are blocked,
from 10% to 55% (normally 33%). The map preview updates when you release it. Every
tile stays reachable, so the fullest mazes can end up slightly below the number shown.
Choose **Open · no walls** for no walls at all.
