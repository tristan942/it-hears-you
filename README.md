# It Hears You

A short horror game about staying calm. You are stuck in a broken submarine at the bottom of the Mariana Trench. You have to fix five systems before the air runs out, and something outside can hear your work, your breath and your heart.

With a webcam, the heart and the breath are really yours. Without one, the game uses a simulated pulse and says so on screen.

[![The creature's eye at the window. Click to watch the demo](art/screenshot-eye.jpg)](https://youtu.be/XTQQJ_odBUc)

[Watch the 2-minute demo](https://youtu.be/XTQQJ_odBUc), played with a real pulse and real held breaths.

Made for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09) on DEV.

## Play

You need [Node.js](https://nodejs.org) 22.12 or newer. The game was built and tested on Windows 11. Other systems have not been tried.

**With a simulated pulse, in the browser**

```
npm install
npm start
```

Open http://127.0.0.1:8777.

**With your real heartbeat, in the desktop window**

1. Run `npm install`, then get a key from [Presage](https://physiology.presagetech.com/auth/register).
2. Save the key on its own in a file called `presage-key.txt` in this folder. Git ignores that file.
3. Run `npm run app`, or double-click `Play.cmd` on Windows.
4. Choose "Use my real heartbeat", read the notice and turn on the camera. It takes at least 20 seconds to learn your resting pulse.
5. Press "Tune it to my breathing" and follow the words for a minute, so it can tell when you hold your breath.

For a good reading, put a lamp in front of you, keep your face toward the webcam, and let it see your head and upper chest. While you play, the words next to your pulse say where it comes from ("from your webcam" or "simulated") and what is wrong if the camera loses you.

## Controls

| Key | What it does |
| --- | --- |
| Mouse or arrow keys | Look around |
| Click, or E | Start repairing what you are looking at |
| Right click, or Q | Let go of a repair. Your progress is kept |
| 1 to 4 | Press the engine buttons |
| Hold Space | Hold your breath (with a camera you can do it for real) |
| C | Restart the webcam if it stopped |
| Esc | Pause |

A controller works too: sticks to look and move, A to repair, B to let go, hold LT to hold your breath, Start to pause.

Settings has comfort options that turn off breath holding, reduce flashing and shaking, or replace the minigames with holding a button. There are three difficulty levels, and best times and badges are kept on your computer.

## The five repairs

Mistakes are loud, and loud brings the creature.

| Repair | What you do | What goes wrong |
| --- | --- | --- |
| Breaker panel | Drag each wire to its matching socket through two live bars with moving gaps | Touching a bar, or the wrong socket, sparks |
| Burst pipe | Grab the wheel and turn it clockwise | Too fast squeals. Turning while it shudders makes it kick back |
| Oxygen tank | Turn a knob until the needle is in the green, then hold it there, four times | Wrenching the knob grinds the metal |
| Ballast pump | Press as the ring closes, on every second heartbeat | Off the beat, nothing hides the clank |
| Engine | Repeat the starting order three times, then push the lever across | A wrong button backfires |

## How your body changes the game

| Signal | Effect |
| --- | --- |
| Pulse above your own resting pulse | The creature finds you sooner, and grows more suspicious at the window |
| Your pulse rate | Sets the speed of the ballast pump |
| A nearly still chest for about 2 seconds | Counts as holding your breath, which hides you while it looks in |
| Signal lost | You count as calm. Bad light never gets you caught |
| Camera fault | It reconnects by itself, up to three times. If the kit stops because the picture got too slow, press C to restart it |

**It learns what scares you.** While you work it tries four scares: banging on the hull, cutting the lights, breathing behind you, and putting its eye to the nearest window. After each one the game compares your pulse 4 to 14 seconds later with the 4 seconds before it, because the kit averages about 12 seconds. Being attacked is measured the same way. A rise under 3 beats is treated as ordinary wobble. Once it has tried them all it mostly uses the one that raised your heart the most, and the end screen tells you which that was. It only learns from live webcam readings, never from the simulated pulse, and forgets everything when you close the game. The logic is in `public/director.js`.

To record yourself with the game, turn on "Show my webcam in the corner" in the settings. "Hide my face" is on to begin with and blurs that picture, and the one on the camera screen, before it reaches the game window. The kit still reads the clear video.

The creature also sometimes comes straight back after pretending to leave, and hunts harder once four repairs are done. "Less flashing and shaking" in the settings softens the shaking and blackouts.

Only readings the kit marks as stable, with a confidence of 40 or more, are used. A sudden leap of more than 20% is ignored unless it lasts 15 seconds: in a real run the kit briefly read half the true pulse. The kit does not offer a breath-hold signal, so the game works it out from the chest or belly movement trace. That trace arrives a few seconds late, so the game waits before it counts breathing against you, and credits the time you were already holding. **Tune it to my breathing (1 minute)** on the webcam screen finds the best settings and the delay for you. Only those few numbers are remembered, and the minute's readings (no video) are saved to `heart-test.json` on your computer.

## Consent and data

- The camera stays off until you agree on the camera screen. You can turn it off from there at any time.
- Presage's SmartSpectra kit reads the video on your computer. The game never records or saves video. Pulse readings are not saved either, with one exception: the optional one-minute breathing check writes its numbers (pulse and chest movement) to `heart-test.json` in this folder. Delete it whenever you like. Git ignores it.
- The kit contacts Presage to check your key. Its usage reports are switched off (`enableTelemetry: false`).
- The page is blocked from contacting any server except the local one it came from.
- This is a game, not a medical device. Never hold your breath if that is unsafe for you.

## Code

| File | Job |
| --- | --- |
| `public/rules.js` | All game rules as plain numbers |
| `public/minigames.js`, `public/panel.js` | The five repairs: their rules, and the 3D panels that show them |
| `public/signals.js` | Turns kit readings into resting pulse, pulse and held breath |
| `public/main.js` | The world, the creature, controls and screens |
| `public/eye.js` | The eye and the camera effects |
| `public/audio.js`, `public/sounds/`, `tools/sounds.py` | Real recordings, cut and layered. Sources and licences are in `public/sounds/CREDITS.txt` |
| `desktop/`, `public/camera-page.js` | The desktop window, and a separate hidden window for the kit so the game cannot slow the camera down |
| `tools/` | Scripts that sculpted the creature and built the cabin in Blender |

`npm run package` builds a standalone Windows copy in `release/`, without the webcam kit or a key.

The camera needs to send 25 pictures a second. The game measures this and steps down from 1280x720 to 640x480 if it has to.

`npm test` plays whole games with scripted players and checks the signal code with made-up readings. To try the camera screen without a camera or key, open http://127.0.0.1:8777/?fakecam.

## Credits

- Props and surface textures: [Poly Haven](https://polyhaven.com), CC0
- 3D engine: [three.js](https://threejs.org), MIT
- Pulse and breathing: [Presage SmartSpectra](https://github.com/Presage-Security/SmartSpectra), under Presage's terms
- Code, creature, cabin and sound: written with Claude Code
