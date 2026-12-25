# Food Hall Tycoon

A 3D top-down restaurant tycoon for phones. Plain HTML, CSS and JavaScript modules on Three.js. No build step.

## Run it

Serve this folder over HTTP and open `index.html`:

    python3 -m http.server 8000

Hosted on any static HTTPS host (GitHub Pages, Netlify, Cloudflare Pages), it installs as an app: open the address in Safari, tap Share, then Add to Home Screen. `sw.js` then keeps it playable offline. When you publish changed files, bump `VERSION` in `sw.js`.

## Files

| File | What it holds |
| --- | --- |
| `js/config.js` | Prices, speeds, layout, goals, model slots and their Tripo prompts. Tune the game here. |
| `js/game.js` | What each purchase costs and does. |
| `js/sim.js` | Customers, queues, chefs, cooking, tips. |
| `js/world.js` | Renderer, camera, lights, the hall and shops. |
| `js/models.js` | Built-in stand-in models and the GLB loader. |
| `js/ui.js` | HUD, price tags, sheets. |
| `js/state.js` | The save game (localStorage). |
| `models/` | GLB files shipped with the game, listed in `models/index.json`. |

## Tripo models

Every model is a slot: `chef`, `customer1`, `customer2`, `counter`, `table`, `plant`, `burger`, `taco`, `pizza`, `ramen`, `sushi`, `dessert`. A slot shows a built-in stand-in until it has a GLB.

Two ways to fill a slot:

1. **On one device:** in the game, open Models, pick a slot and load a GLB. It is stored in that browser only.
2. **For everyone:** put the GLB in `models/` and name it in `models/index.json`:

       { "chef": "chef.glb", "burger": "burger.glb" }

Loaded models are centred, set on the floor and scaled to the slot's `fit` box from `config.js`, so Tripo's units do not matter. Textures above 1024 px are scaled down on load. A model that faces the wrong way can be turned in quarter turns from the Models sheet.

Export from Tripo as GLB without Draco or Meshopt compression. For phones, use Smart Low Poly and stay under about 10,000 faces a model. If a character GLB has an animation clip with "walk" or "run" in its name it plays while the character moves; a clip with "idle" in its name plays while it stands.

## Credits

Three.js (MIT, see `vendor/THREE-LICENSE.txt`). Fonts: Bungee and Barlow Semi Condensed (OFL, see `fonts/LICENSE.txt`).
