# Exploded chronograph

An interactive 3D racing chronograph in the browser, built with [three.js](https://threejs.org/).
Its look and complications follow the classic steel-and-ceramic racing chronograph (tachymeter bezel,
30-minute and 12-hour counters, running small seconds). It is unbranded.

## What it does

- **Live local time.** Hour and minute hands follow your clock. The small seconds at 9 o'clock sweeps in
  eight steps a second, matching a 28,800 vph movement.
- **Working chronograph.** Click the top pusher (2 o'clock) to start and stop, and the bottom pusher
  (4 o'clock) to reset. Reset only works when stopped, as on the real watch. The 30-minute counter jumps
  each minute, the 12-hour counter creeps, and the hands fly back to zero on reset.
- **Tachymeter.** Stop between 9 and 60 seconds and the panel shows the speed reading on the bezel.
- **Crown.** Click to unscrew and pull it: the balance stops ("hacking"). Click again to restart on live time.
- **Full movement.** Barrel, centre, third and fourth wheels, escape wheel, pallet fork, a 4 Hz balance with a
  breathing blue hairspring, column wheel, vertical clutch, counter wheels with heart cams, reset hammers,
  bridges with Côtes de Genève, perlage mainplate, jewels and a rotor that swings under gravity as you
  turn the watch and winds the ratchet.
- **Click any part** for its name and what it does. Hover shows the name.
- **Three looks:** Panda (steel, white dial, black ceramic bezel, the default), Rainbow (rose gold, 36 baguette gems graded through the spectrum on the bezel, gem hour markers and diamond-set lugs and crown guards, with refraction and dispersion), and Gold green.
- **Realistic** (B) swaps the open teaching view for full striped bridges and silver wheels, like a real integrated chronograph movement.
- **Face on** and **Reset view** buttons above the watch (F and 0 keys).
- **Three-link bracelet** that closes in a full loop, with solid end links and a folding safety clasp.
- **Remove parts** (T): while it's on, every part you click lifts out into a parts tray along the bottom, with a picture of it. Click it in the tray to put it back, or use Put all back.
- **See-through mode** (X) fades the case, dial and caseback so you can watch the movement run inside.
- **Lume mode** darkens the room so the hands and markers glow.

## Controls

| Action | Mouse / trackpad | Touch | Keyboard |
| --- | --- | --- | --- |
| Rotate | Drag | One-finger drag | Arrow keys |
| Explode / collapse | Scroll wheel | Pinch | E |
| Zoom toward the cursor | Ctrl, Alt or ⌘ + scroll, or the +/− buttons | Slider and +/− buttons | + and − |
| Fly in to a part | Double-click | Double-tap | – |
| Pan (move) | Turn on Move in the panel (M), or right-drag or Shift-drag | Two-finger drag | M, then arrows |
| Start / stop | Click top pusher | Tap | Space |
| Reset | Click bottom pusher | Tap | R |

## Run it

It is a static site with no build step. three.js 0.170.0 is vendored in `vendor/three` (MIT licence).

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

To host it, enable GitHub Pages on the `main` branch (root folder), or drop the folder on Netlify or Vercel.

## Code map

- `src/watch.js` builds every part and poses the moving ones each frame (`poseWatch`).
- `src/textures.js` draws the dial, subdials, tachymeter bezel and movement finishes on canvases.
- `src/geo.js` has the geometry helpers: gears, heart cams, hulls for bridges, the hairspring spiral.
- `src/parts.js` holds the three variants and the part descriptions.
- `src/main.js` runs the scene, input, chronograph state and rotor physics.
