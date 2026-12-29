# Penalty

A penalty shootout for one room. The projector shows the match, and two phones play:
one kicks, one keeps goal, then they swap.

This folder is both a small game of its own, handy for trying things out, and the source of the
**Penalty shootout** duel in Relic Run. Relic Run uses `penalty.js`, `pitch.js`, `swipe.js` and
`scene.js` straight from here, so run its tests too after changing them, and `node practice.js`.

## Start

```
node server.js
```

Or double-click `Start.command`. It needs Node 16.17 or newer, and nothing to install.
Swiping needs no motion sensors, so there is no certificate and no warning on phones.

| Who | Address |
| --- | --- |
| Projector | `http://localhost:4180/board` |
| Phones | Scan the code on the projector |
| No phone at hand | `http://localhost:4180/`, swipe with the mouse |

`KICKS=3 node server.js` sets the kicks for each player (1 to 10, normally 5).
`PORT=4181 node server.js` changes the port.

## Play

Both players choose in secret, within 10 seconds. When both have chosen, the kick and the
dive happen at the same time. Only the places count, not how fast anybody was: if the
goalkeeper dived close enough to where the ball goes, it is saved. The right side matters more
than the right height: guess the side and most shots are saved.

- **Kick:** swipe up from the ball to where you want it. Swipe in a curve and the ball
  bends on its way there. Past the post or over the bar is a miss.
- **Keep goal:** swipe to where you think the ball will go. The longer the swipe, the
  longer the dive. Tap to stay in the middle.
- Everybody sees the goal from behind the ball, the goalkeeper too: left on the phone is
  left on the projector.
- Most goals wins, and it stops early when one player cannot catch up. If it is level,
  sudden death decides. Too slow to shoot is a miss, and three of those lose.
  Too slow to dive and the goalkeeper stays in the middle.
- Alone? Play the practice bot. With more than two people the others wait in line, and
  the loser goes to the back.

## Files

| File | What it does |
| --- | --- |
| `penalty.js` | One shootout: turns, score, winner, and the bot |
| `public/pitch.js` | Sizes, ball flight, dives, and whether it is a goal |
| `public/swipe.js` | Finger path to shot or dive |
| `public/scene.js` | Draws the match on any canvas |
| `room.js`, `server.js` | Players, waiting line, web server |
| `public/phone.*`, `public/board.*`, `public/hud.js`, `public/sound.js` | The two screens |

The server decides everything. Tests: `npm test`

## In another game

`penalty.js`, `pitch.js`, `swipe.js` and `scene.js` know nothing about rooms, names or
the network:

```js
const game=new Penalty({kicks:3,extra:2})    // extra: rounds of sudden death at most
game.act(slot,{op:'shoot',x,y,power,curl})   // or {op:'dive',x,y}; slot is 0 or 1
game.tick()                                  // moves on when it is time, true if something changed
game.view()                                  // what the phones and the projector draw
game.phase==='done'                          // then winner is 0 or 1, or level is true
```

The QR code generator in `vendor/QRCode` is by Kazuhiko Arase, MIT license.
