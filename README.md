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
4. Keep the game open on your phone. The host starts the match when everyone is
   ready.

![Phone view: joining a game and choosing a character](docs/screenshots/phone-join.png)

*Joining screen on a phone. Choose a nickname and character; your host may also
require a photo.*

## How a round works

The board shows the maze, team flags, players, relics and the shared chest (in
Treasure Run). The glowing highlight shows whose team can act. During your
team's turn, each teammate can take one action:

- **Move** to a neighboring open hex. Tap a highlighted destination or use the
  six-way controls. Walls block movement.
- **Use a bow** to fire in a straight line, up to five hexes. The first player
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

Bring the shared chest from the middle of the maze to your own team's flag.
The host can enable shorter routes for smaller teams. If the chest carrier is
defeated, the chest is dropped where the duel happened. The first team to
deliver the chest wins.

![Phone view: player controls during a match](docs/screenshots/phone-turn.png)

*During a match, follow the highlighted turn, check your team's items and choose
an action from your phone.*

## Duels and special tiles

- **Challenge an opponent:** Move onto a rival's tile. If the host has enabled
  a duel, the defender chooses an available game. Both players submit an answer
  or move before the result is revealed. The loser returns to their base; the
  winner stays. Collected relics are not lost.
- **Ties:** A tie—including matching answers, equally close estimates, a drawn
  tic-tac-toe board or the host's tie decision for a physical challenge—is
  settled with rock-paper-scissors. If both hands match, play again until
  there is a winner. A duel with only one response before time runs out goes
  to that player; if neither responds, both stay where they are.
- **Two duels at once:** Separate encounters can resolve in parallel, so other
  ready teammates do not have to wait for them.
- **Portals:** Finish your move on a portal to jump to its matching portal.
  Moving past a portal during a boost does not activate it. An opponent may
  defend the exit.
- **Boosts:** A boost powers your next walk. Pick a direction and then choose
  how many steps to travel. You can change direction before confirming.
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
   The map stays hidden while players join. When everyone is ready, select
   **Set up map**, then **Start game**.
5. To use a themed question bank, import its bilingual XLSX under
   **Challenges** before starting. The separate
   [Question Bank Builder](question-bank-builder/README.md) can create one.
6. When the game ends, press **Control+C** in Terminal to stop the server.

The host may change the objective, turn timer, duel games, walls, portals and
other options in **Setup** and **Challenges**. The map can be regenerated after
the roster is final. See [RelicRun-Technical.md](RelicRun-Technical.md) for
developer and troubleshooting details.
