# Nicktown Battlegrounds: plan

An online multiplayer 3D arena fighter that runs in the browser. You pick one of the seven Nicktown characters, each with their own perks. Isaac is the best one. It's hosted on Render, and the code goes to https://github.com/Cylinder7/nicktown-battlegrounds.

**Status:** built. The numbers below are the final ones, after balancing.

---

# Part 1: The game

## How a match works

1. Open the link, type a name and pick a character from a spinning 3D lineup.
2. Press **Play** for the public match, or **Private room** for a link to send to friends.
3. Up to 8 people fight at once, everyone for themselves. First to **10 KOs** wins.
4. When you're KO'd, you come back after 3 seconds. You can switch characters while you wait.
5. The winner does a victory animation, then a new match starts by itself after 10 seconds.

## Controls

| Action | Computer | Phone |
|---|---|---|
| Move / look | WASD / mouse | Left stick / drag on the right |
| Jump, then again in the air for a double jump | Space | Button |
| Punch combo (tap or hold) | Left click | Button |
| Block | Right click or F | Button |
| Dash | Q or Shift | Button |
| Special 1 / Special 2 | E / R | Buttons |
| Ultimate | G | Button |
| Scoreboard | Tab | Tap the score |

## Movement (top priority)

This gets built and tuned first, before any fighting.

- **No waiting on the internet:** your character moves the moment you press a key. The server checks the move afterwards, and small corrections are blended in so you don't see them.
- **Quick to start and stop:** full speed in about 0.1 seconds, with sharp turns and no ice-skating.
- **Forgiving jumps:** you can still jump 0.1 s after running off an edge. Pressing jump 0.12 s before landing counts. Tap for a short hop, hold for a full jump (about 1.8 m).
- **Dash:** 4 m in 0.2 s, in any direction, on the ground or in the air. Attacks miss you during it. It keeps some speed at the end, so you can chain it into a jump.
- **No snagging:** you slide along walls and walk straight up curbs and stairs.
- **Camera:** sits behind you, never goes through walls, and pulls back a little when you dash.
- **Smooth on any screen:** movement runs at a fixed 60 steps per second and is smoothed for 120 and 144 Hz screens.

## Fighting

- **Punch combo:** 4 hits (4, 4, 5, then 8 damage). The last one knocks people back.
- **Block:** stops 85% of damage from the front. Block too much and your guard breaks, which stuns you for 1.2 s.
- **Ultimate:** charges as you deal and take damage. Your character does their **jumpscare** on the closest person in front of you, within 6 m. It fills that person's screen, does 35 damage and can't be blocked, but a well-timed dash avoids it.
- **Aim help:** punches turn slightly toward someone close to where you're looking.
- **Fair hits:** the server decides every hit. It accounts for lag, so if you hit someone on your screen, it counts.

## The characters

| Character | Health | Speed | Perk | Special 1 | Special 2 |
|---|---|---|---|---|---|
| **Isaac** | 90 | **8.6** | Does 10% more damage and **heals 15% of the damage he deals** | **Sprint Slash:** dashes through people, 10 damage. Weave can't stop it | **Behind You:** teleports behind the person you're aiming at, 8 damage and a stun |
| Luke | **165** | 6.8 | Gets knocked back half as far | **Ground Pound:** hits everyone around him, 16 | **Charge:** can't be interrupted, 14 and a big knockback |
| Abe | 95 | 7.7 | Kicks do 35% more damage | **Soccer Shot:** fast ball, 14 | **Slide Tackle:** knocks people down, 12 |
| Nick | 108 | 7.2 | Reaches 0.6 m further | **Ball Throw:** bouncing football, 13 | **Slam Dunk:** leaps and slams down, 18 |
| Valentino | 127 | 8.1 | Dash recharges in 0.7 s (everyone else: 1.5 s) | **Weave:** dodges a hit from the front and strikes back for 16 | **Soda Spray:** 20 over time, and slows people |
| Elliot | 122 | 7.2 | Heals 2 health per second | **Violin Blast:** ring that pushes everyone away, 12 | **Bow Frenzy:** 6 fast hits, 21 total |
| Dele | 124 | 7.7 | Nearly invisible for 0.8 s after a dash | **Blink:** instantly moves 8 m | **Glitch:** stuns people in front of him for 1.1 s, 12 |

**Making Isaac the best:** he's the fastest, does more damage and heals from hitting. At the first draft's numbers he won about 90% of fights, so his health and specials came down. I'll check it by running hundreds of computer-controlled 1v1 fights. The goal is for Isaac to win **60–70%** against every other character, so he's clearly the best without being unbeatable. The other six should each win 40–60% against one another.

**Luke has no hat.** His 3D model already has the curly hair. Only an old picture in the zip still shows the hat, and I won't use it.

## The arena: Nicktown at night

A town square about 60 × 60 m, with a fountain in the middle and streets around it.

```
 +--------------------------------------------------+
 |  GARAGE (roof you    |        |  DINER (neon,    |
 |  can fight on)       | street |  roof, awning    |
 |  crates              |        |  to bounce off)  |
 |----------------------+        +------------------|
 |  street            ( FOUNTAIN )           street |
 |----------------------+        +------------------|
 |  BASKETBALL COURT    |        |  SOCCER PITCH    |
 |  (hoops, bleachers)  | street |  (goals, stands) |
 +--------------------------------------------------+
```

Jump pads lead to the roofs. Fences close off the edges, so nobody falls out.

## Animations

The zip already covers walking, standing, the jumpscares and seven special moves (Luke's pound, Abe's kick, Nick's throw, Valentino's weave, Elliot's frenzy, Dele's glitch, Isaac's run). I'll make the rest in headless Blender, the same way the characters were made:

- **16 shared moves for all seven characters:** run (Isaac keeps his own), jump, fall, land, dash, left punch, right punch, uppercut, finishing kick, block, hit, stunned, knocked down, get up, KO, win.
- **9 personal moves:** Isaac's slash and ambush, Luke's charge, Abe's slide, Nick's dunk, Valentino's spray and counter-hit, Elliot's violin blast, Dele's stun burst.
- Legs and upper body animate separately, so you can punch while running.
- Previews will be GIFs, not MP4s.

## Look and sound

- **Menus:** like a poster for a local fight night, using the town's own colours: night blue `#1B2340`, street-lamp amber `#FFB547`, diner teal `#2FB8A6`, brick red `#C8443A` and pale white `#E8EDF7`. Big slab lettering for names, plain readable text for everything else.
- **In a fight:** health and ultimate at the bottom, special-move recharge timers next to them, score at the top, KO messages in the corner.
- **Hits you can feel:** sparks, a tiny freeze on impact, camera shake and damage numbers. Settings turn the shake, flashes and blur off.
- **Sounds:** made in code (punches, dashes, violin, jumpscare screams), so there are no music or licensing problems.

## Not included

Accounts, saved stats, teams, voice or text chat, controller support, in-game music and extra maps.

## Practice bots

Practice puts you against 1 to 7 bots. Bots also fill the public match until four people are fighting, and private rooms can add them from the Esc menu.

## Good to know

- **Your GitHub repo is public.** Anyone can see and download the characters. If you'd rather they couldn't, make it private; Render works with private repos too.
- **Render's free plan sleeps** after about 15 minutes with nobody on, and then the first visit takes about a minute to load. Matches in progress are lost if the server restarts.
- **You'll do the Render step:** sign in, choose New → Blueprint and pick the repo. I'll include the settings file, so there's nothing to fill in.

---

# Part 2: How it gets built

**Setup:** one Node server runs the matches and serves the website. The movement and fighting rules live in one shared folder that both the browser and the server use, which is what makes instant movement possible.

**Tools:** Node 22+, `ws` (connections), `three` (3D), `vite` (website build), Node's built-in test runner. No database.

**I considered:**

| Option | Verdict |
|---|---|
| **Node + three.js, own netcode** | **Picked.** Full control over how movement feels, one free Render service |
| A multiplayer framework (Colyseus) | Handles rooms, but instant movement and lag-fair hits would still be custom work |
| Unity or Godot exported to web | Big downloads, slow loading and weak on phones |

## Files

```
shared/      constants.js  characters.js  moves.js  map.js  movement.js  protocol.js
server/      index.js (web + connections)  lobby.js (rooms)  room.js (one match)
             combat.js (hits, blocks, KOs)  projectiles.js  history.js (lag-fair hits)
client/      index.html  main.js  net.js  prediction.js  input.js  touch.js  camera.js
             world.js  fighter.js (model + animation)  effects.js  sound.js  hud.js  menu.js  style.css
             show.js (what each move looks like)  particles.js  surfaces.js  post.js (glow, blur, flashes)
             public/models/<name>.glb
tools/       blender/fight_anims.py  bots.js  balance.js  trailer/ (films the trailer)
tests/       one test file per shared and server file
render.yaml  package.json  README.md
```

## Rules for every step

- The server owns health, hits, KOs and recharge timers. The browser only sends button presses and aim.
- Speeds are in metres per second, times in seconds, 1 unit = 1 metre.
- Each step ends with its tests passing, then a commit and push to `main`.
- This folder gets its own git repo. Right now it falls inside one covering your whole user folder that points at `worst-game-ever`, and that one won't be touched.
- The 49 MB zip stays out of the repo. Only the finished `.glb` models go in.

## Steps

### [x] 1. Project and movement rules
- **Makes:** the project, `shared/constants.js`, `map.js` and `movement.js` with `createPlayer(id, character)` and `stepPlayer(player, command, world)`. A command is `{seq, mx, mz, yaw, pitch, buttons, viewTime}`.
- **Tests:** reaches full speed within 0.12 s; stops within 0.12 s; full jump is 1.7–1.9 m and a tap is lower; late and early jumps count; a dash covers 4 m (±0.3); slides along walls; climbs a 0.5 m step but not a 1 m wall; never passes through a wall, even dashing; the same commands always give the same result.

### [x] 2. Online movement you can play
- **Makes:** server, rooms, instant movement with corrections, smooth movement for other players, the camera, and keyboard and mouse. Plain grey arena, existing models.
- **Tests:** with fake 150 ms lag and 5% lost messages, your position matches the server within 1 cm after you stop; sending commands too fast doesn't make you faster; a frozen tab doesn't break the room.
- **Then:** I play it in a real browser with fake lag and tune the feel before moving on.

### [x] 3. Fight animations in Blender
- **Makes:** `tools/blender/fight_anims.py`, which adds the 25 new moves and exports the seven `.glb` files, plus GIF previews.
- **Tests:** every character has every move it needs; looping moves join up; feet stay above the floor; each file is under 1.5 MB; Luke has no hat.

### [x] 4. Punches, blocking and KOs
- **Makes:** `moves.js`, `combat.js` and `history.js`: the combo, block and guard break, stuns, knockback, KOs, respawns and score.
- **Tests:** exact combo damage; blocking works from the front and not from behind; a dash avoids hits; with 150 ms lag, a hit on your screen counts; KO credit goes to the last person who hit them within 8 s.

### [x] 5. Perks, specials and ultimates
- **Makes:** all 7 perks, 14 specials and 7 jumpscare ultimates.
- **Tests:** one for every perk and special using the numbers in the table above; teleports never land inside a wall; the ultimate needs a full charge and hits one person.

### [x] 6. Balance: Isaac the best
- **Makes:** `tools/bots.js` and `tools/balance.js`, which plays 800 fights for every pairing.
- **Passes when:** Isaac wins 60–70% against each character and the others stay within 40–60% of each other. If numbers in the table have to change, I'll update it here and tell you.

### [x] 7. Arena, effects and sound
- **Makes:** the real Nicktown map, lighting, hit effects, the full-screen jumpscare, and sounds.
- **Checks:** screenshots from every corner; what you see matches what you bump into; 60 fps on this computer with 8 fighters.

### [x] 8. Menus, fight display and phones
- **Makes:** character select, private room links, fight display, scoreboard, results screen, touch controls, settings (mouse speed, volume, shake).
- **Checks:** a full match from menu to results on computer and phone screen sizes; menus work by keyboard.

### [x] 9. Ready for Render
- **Makes:** `render.yaml`, a health check, a README with how to play and how to deploy.
- **Checks:** a clean copy installs, builds and starts the way Render does it; 8 bots play a full match without errors; memory stays under Render's free limit of 512 MB.
- **Then:** a final review of all the code, fixes, and the last push.

### [ ] 10. Bigger effects and a trailer
- **Makes:** new effects for every move, plus a one-minute trailer filmed in the game, with a real recorded song.
- **Checks:** every move has an effect; 60 fps with 8 fighters; joining a match doesn't freeze the first time; effects work on phones.

## Things likely to go wrong, and where they get tested

| What could happen | What should happen | Step |
|---|---|---|
| Someone's connection drops mid-fight | They leave the match cleanly; their browser rejoins the same room by itself | 2 |
| Someone sends junk or huge messages to the server | They're ignored or disconnected; nobody else notices | 2 |
| Two people KO each other at the same moment | Both KOs count | 4 |
| A room link is old, or the room is full | An old link opens a new room with that code; a full room says so and offers the public match | 8 |
| Someone uses a blank, very long or code-filled name | It's trimmed to 16 characters and shown as plain text; blank becomes "Player" | 8 |
