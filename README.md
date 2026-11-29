# 🥚 Pixel Pet — a 3D Tamagotchi

<p align="center">
  <a href="https://github.com/fractal-solutions/runemaxx">
    <img src="https://raw.githubusercontent.com/fractal-solutions/runemaxx/main/app/assets/maxx-icon.png" width="72" alt="Maxx logo" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/fractal-solutions/runemaxx">
    <strong>Created by Maxx</strong>
  </a>
  <br />
  <sub>A native desktop coding agent — <a href="https://github.com/fractal-solutions/runemaxx">runemaxx</a></sub>
</p>

<p align="center">
  <code>npm install -g maxxcode</code>
</p>

---

A tiny virtual pet that lives in your browser, built with **Three.js**. No build step, no
dependencies to install — just open `index.html` (or serve the folder) and start caring.

![status](https://img.shields.io/badge/no--build-single--page-ff7bb0)

## ✨ Features

- **Real 3D pet** — a chunky blob with blinking eyes, wiggling antennae, breathing,
  squashing, hopping and a sleep cycle, all procedurally animated in Three.js.
- **Six life stages** — 🥚 Egg → 🐣 Baby → 🐥 Child → 🐤 Teen → 🐔 Adult → 🦉 Elder.
  Progression needs **both** XP (earned by caring) *and* age, so you can't idle your way up.
  The body actually morphs at each stage.
- **Living stats** — hunger, happiness, energy, hygiene and health, each decaying at its own
  rate with knock-on effects (starving hurts health, filth causes sickness…).
- **Personality** — every pet is born with a trait (Greedy, Playful, Sleepy, Brave, Lazy)
  plus a favourite and a hated food that change how it reacts.
- **Food shop** — 7 foods with different stat trade-offs. Junk food is fun but can make
  your pet poorly; broccoli is healthy but hated.
- **Illness & medicine** — pets get sick from filth, starvation or bad food. Cure them
  with medicine before their health runs out.
- **Catch mini-game** — a 20-second reflex game for coins, happiness and XP.
- **Coins economy** — earn coins by petting and playing, spend them on food and medicine.
- **Saves automatically** — including offline decay (capped at 8h so you don't come back
  to a corpse) and poop piles you neglected.
- **Sound effects** — generated with the WebAudio API, zero audio assets.
- **Responsive** — works on desktop and mobile, tap the pet to pet it.

## 🚀 Run it

**Easiest:** just open the hosted version — <https://fractal-solutions.github.io/tamagotchi/>

Every push to `main` deploys automatically via GitHub Actions (see `.github/workflows/pages.yml`),
so the live site always tracks the repository.

### Run it locally

Because it uses ES modules and an import map, it needs to be served over HTTP
(opening the file directly won't work in most browsers).

```bash
# any static server works
python -m http.server 8123
```

Then open <http://127.0.0.1:8123>.

## 🎮 Controls

| Action | Key | |
|---|---|---|
| Feed | `F` / `1` | opens the food shop |
| Pet | `2` | or just tap/click the pet itself |
| Play | `3` | opens the catch mini-game |
| Sleep | `4` | toggles day/night |
| Clean | `5` | clears poop |
| Medicine | `6` | only when sick |
| Close | `Esc` | closes any panel |

Drag to orbit the camera, scroll to zoom.

## 🗂 Project layout

```
index.html    markup + import map (Three.js from CDN)
styles.css    all styling and animation keyframes
config.js     tuning + static data: stages, foods, traits, balance
state.js      pure game logic: simulation, actions, save/load, migration
world.js      Three.js scene, pet rig, particles, stage morphing
ui.js         DOM layer: stat bars, shop, naming, mini-game
audio.js      WebAudio sound effects
main.js       orchestration: game loop, input, animation glue
```

The layers are deliberately separated: `state.js` has no DOM or Three.js knowledge, so the
simulation is testable and the view is replaceable.

### Balance

Nearly all tuning lives in `config.js` under `BALANCE` — decay rates, health pressure,
sickness chances, XP rewards, coin prices. Change numbers there rather than in the logic.

### Saves

Saved to `localStorage` under `pixelpet.save.v2`. A v1 save (the earlier 5-stat version)
is migrated automatically on first load. Delete that key to start fresh.

## ⚠️ Notes

- Three.js is loaded from unpkg via an import map — needs an internet connection on first load.
- The WebAudio context is created on your first interaction to satisfy browser autoplay rules
  (you may see a benign "AudioContext was not allowed to start" warning before that).

## 📄 License

MIT — do whatever you like with it.

---

**Created by [Maxx](https://github.com/fractal-solutions/runemaxx)** — built with [Three.js](https://threejs.org/).
