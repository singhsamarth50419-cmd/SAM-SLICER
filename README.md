# Dojo Slice

A fast, juicy, portal-ready HTML5 arcade fruit-slicing game built with pure HTML5 Canvas, CSS, vanilla JavaScript, and procedural Web Audio — zero external assets, zero build step, tiny download size (< 100 KB total).

> **Portal-safe original branding:** This project uses 100% original procedural artwork, audio, and the title **Dojo Slice** so it can be uploaded to portals like CrazyGames, Poki, and itch.io without trademark/copyright rejections. To rename it, edit `TITLE_TOP` and `TITLE_BOTTOM` in `js/config.js`.

## Features

- **Classic Mode** (default): 3 X lives, miss a fruit to lose an X, hit a bomb for radiating white light rays + screen shake + white flash + `GAME OVER`!
- **Zen Mode**: 90-second timer, zero bombs, chill combo slicing.
- **Arcade Mode**: 60-second timer with special power bananas (**Freeze**, **Frenzy**, **2X Score**) and bomb point deductions.
- **10 Distinct Hand-Crafted Fruits**: Watermelon, Pineapple, Orange, Lemon, Lime, Green Apple, Peach, Banana, Kiwi, and Coconut — each with dynamic cut-angle cross-sections, wood juice splats, and droplets.
- **Combos & Critical Hits**: Multi-fruit swipe combos (`3 FRUIT COMBO! +3`, etc.) and `CRITICAL +10` cyan lightning strikes with star bursts and hit-stop.
- **Settings**: SFX toggle, volume slider, and 4 unlock-free blade trails (**Steel Mist**, **Sakura Wind**, **Jade Leaf**, **Sunfire Gold**).
- **Responsive**: Scales cleanly across desktop landscape, iframe embeds (`960×540` / `1280×720`), and mobile portrait touchscreens.
- **Controls**: Click & drag (mouse), swipe (single or multi-touch), direct click/tap on circular menu rings, `P`/`Esc` to Pause, `M` to Mute, `Space`/`Enter` to Start or Retry.

## Project Structure

```
fruit_ninja/
├── index.html      # Minimal full-viewport shell (optional CrazyGames SDK v3 tag)
├── styles.css      # Responsive viewport lock + carved wood modals
├── js/
│   ├── config.js   # Title, modes, blade trails, fruit specs, scoring tuning
│   ├── portal.js   # CrazyGames SDK v3 adapter (graceful no-op standalone/offline)
│   ├── audio.js    # Procedural Web Audio synthesizer (no MP3 downloads)
│   ├── sprites.js  # Procedural wood dojo, 10 fruits + cut halves, bomb, mascot
│   ├── ui.js       # Title/Summary canvas layouts, HUD, settings/pause DOM wiring
│   └── game.js     # Fixed-clamp game loop, swept slicing, combos, bomb FX
└── README.md
```

## Run Locally

You can double-click `index.html` directly, **or** serve it over HTTP:

```powershell
python -m http.server 8000 --directory .
```

Then open `http://localhost:8000` in your browser.

## Upload to CrazyGames

A ready-to-upload zip (`dojo-slice-crazygames.zip`) is included right beside this folder (`c:\Users\samar\projects\dojo-slice-crazygames.zip`).

### Basic Launch (fast soft launch)
1. Go to the [CrazyGames Developer Portal](https://developer.crazygames.com/) and create a new HTML5 game.
2. Upload `dojo-slice-crazygames.zip` (it contains `index.html` at the zip root, relative paths only, and is well under CrazyGames' 50 MB initial / 20 MB mobile limit).
3. Add cover images required by CrazyGames:
   - Landscape: `16:9` (e.g., `1280×720` or `1920×1080`)
   - Portrait: `2:3` (e.g., `800×1200`)
   - Square: `1:1` (e.g., `800×800`)

### Full Launch (SDK v3 + ads + happytime)
1. Open `index.html` and uncomment:
   ```html
   <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>
   ```
2. Re-zip the contents of `fruit_ninja/` (with `index.html` at the root of the zip) and upload.
3. `js/portal.js` automatically wires:
   - `SDK.init()`
   - `loadingStart()` / `loadingStop()`
   - `gameplayStart()` / `gameplayStop()` (deduplicated across start, pause, resume, bomb, game over, and quit)
   - `happytime()` on new best score
   - `muteAudio` settings change listener
   - `SDK.data` cloud/local persistence wrapper with `localStorage` fallback
   - Optional midgame ad hook (`DojoSlice.Portal.requestMidgameAd(onPause, onResume)`)
