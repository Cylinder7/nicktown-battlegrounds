# Nicktown Battlegrounds

An online 3D arena fighter that runs in the browser. Pick one of seven Nicktown fighters, share a room link and be the first to 10 KOs.

[![Watch the trailer](docs/trailer/poster.jpg)](docs/trailer/nicktown-trailer.mp4)

[Watch the trailer](docs/trailer/nicktown-trailer.mp4) (about a minute, with sound).

## Play on your own computer

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run build
npm start
```

Then open http://localhost:3000.

## Put it online with Render

1. Sign in at [render.com](https://render.com) with the GitHub account that owns this repo.
2. Choose **New → Blueprint** and pick this repo. `render.yaml` has every setting already.
3. When the deploy finishes, Render shows the game's web address. Share it.

Each push to `main` updates the game. On Render's free plan the server sleeps when nobody is on, so the first visit can take about a minute. A restart ends any match in progress.

## Controls

| Action | Computer | Phone |
|---|---|---|
| Move and look | WASD and mouse | Left thumb and right thumb |
| Jump, and again in the air | Space | Jump |
| Punch (hold for the combo) | Left click | Punch |
| Block | Right click or F | Block |
| Dash (attacks miss you) | Q or Shift | Dash |
| Special moves | E and R | 1 and 2 |
| Jumpscare, once charged | G | Ult |
| Scoreboard | Tab | Tap the score |
| Menu | Esc | Menu |

## Ways to play

- **Play online:** the public match. Bots fill in until four people are fighting.
- **Private room:** press Esc to copy the link, or to add bots.
- **Practice with bots:** just you and up to seven bots.

If the flashing is too much, press Esc and turn off **Flashes and blur**.

## Changing things

| What | Where |
|---|---|
| Health, speed and perks | `shared/characters.js` |
| Damage, timing and reach of every move | `shared/moves.js` |
| How movement feels | `MOVE` in `shared/constants.js` |
| The map | `shared/map.js` (collisions) and `client/world.js` (looks) |
| Animations | `tools/blender/fight_anims.py` |
| What each move's effects look like | `client/show.js` |
| The trailer's shots | `tools/trailer/shots.js` |

- `npm test` checks movement, combat, networking and the models.
- `npm run balance` plays bot fights for every pairing and shows who wins. The goal is for Isaac to win 60–70% and everyone else 40–60%.
- `npm run bots` sends 8 bot players to a running server to test the load.

The `.glb` models are built from the Nicktown Animatronics pack in headless Blender 4.2. The command is at the top of `tools/blender/fight_anims.py`.

## Remaking the trailer

The trailer is filmed inside the game, one frame at a time. You need Microsoft Edge, ffmpeg, and Python with numpy.

1. `npm install --no-save playwright-core`
2. `node tools/trailer/record.js trailer <frames folder>` films every shot.
3. `python tools/trailer/mix.py <frames folder> <Rocket.mp3> <sound packs folder> <out.wav>` mixes the sound.
4. Join the frames (60 per second, in shot order) and the sound with ffmpeg.

## Credits

- **Trailer music:** "Rocket" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened, with sound effects added. Keep this credit wherever you post the trailer.
- **Trailer sound effects:** "100 CC0 SFX" by rubberduck and "Impact" by qubodup, from [OpenGameArt](https://opengameart.org), both CC0.
