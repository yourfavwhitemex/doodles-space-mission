# Doodles Space Mission

A pastel cartoon flying game. Pick one of five Doodles spacecraft and fly a small round planet of meadows, lavender mountains, canyons, beaches and rivers. Race through rings, land at outposts, deliver cargo, explore villages and camps, and blast the grumpy Gloomlings that throw goo at you.

It plays in any modern browser, on desktop or phone (hold it sideways), with no account and no install.

## Play

Open `index.html` through a web server (the game loads its models and sounds as separate files, so double-clicking the file won't work in most browsers). For example:

```
python3 -m http.server 8000
```

then visit `http://localhost:8000`.

Online it is published with GitHub Pages; see below. The press kit is in `press/` (online at `/press`).

## Controls

| Action | Keyboard / mouse | Phone |
| --- | --- | --- |
| Steer, climb, dive | Mouse, or A / D and W / S | Thumbstick |
| Loop | Hold full climb or dive | Hold the stick fully up or down |
| Throttle | R / F or mouse wheel | Throttle slider |
| Boost | Hold left mouse button or Shift | BOOST |
| Shoot | X, J, Enter, or hold right mouse button | FIRE (hold) |
| Barrel roll | Click | ROLL |
| Change camera | Space / C | CAM |
| Land / take off | E | LAND |
| Map | M | Map button (top right) |
| Pause | Esc | Pause button (top right) |

## Modes

- **Tutorial** to learn the controls.
- **Ring races** and **time trials** on five routes, with gold, silver and bronze times.
- **Deliveries** between landing pads.
- **Free flight**: find landmarks, collect orbs and pop Gloomlings. Shot scenery blows up and grows back about 75 seconds later.

## What's inside

- `index.html`: page, menus and styles.
- `js/`: the game. `game.js` (game loop, modes, input, HUD, sound), `sim.js` (flight model), `gfx.js` (WebGL renderer with cel shading, ink outlines and real-time shadows), `models.js` (places the 3D scenery), plus model, terrain and sound data files.
- `maps/`, `ships/`, `title/`, `ui/`: images for the world map, ship picker, title screen and crosshair.

No game engine or outside libraries; the only thing loaded from the internet is the Fredoka font from Google Fonts.

## Credits

- Spacecraft, nature, beach and title artwork: Doodles.
- Forest, town and survival models, crosshairs and sound effects: [Kenney](https://kenney.nl) (CC0): Mini Forest, Fantasy Town Kit, Survival Kit, Crosshair Pack, Interface Sounds and Digital Audio.
- Font: Fredoka (Google Fonts, SIL Open Font License).

## Publish with GitHub Pages

1. In the repository, go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then choose **main** and **/ (root)**, and save.
3. The `CNAME` file sets the custom address to `doodlessm.victorianuestra.com`. In the domain's DNS, add a `CNAME` record named `doodlessm` pointing to `yourfavwhitemex.github.io`.
4. Once GitHub's DNS check passes, tick **Enforce HTTPS**.

Every push to `main` updates the live game.
