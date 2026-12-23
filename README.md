# surf_belfast — Browser 3D Counter-Strike Surf

A zero-build, 128-tick browser-based 3D Counter-Strike surf game set across a stylized **Belfast skyline**.

## Belfast Landmarks & 6-Stage Downhill Descent
Start high atop **Cave Hill (152m)** and build natural downhill momentum all the way down to sea level at **Titanic Quarter (4m)**:
1. **Stage 1 — Cave Hill & Napoleon's Nose**: Launch from the summit plateau overlooking the entire Belfast valley and sweep past **Belfast Castle**.
2. **Stage 2 — Victoria Square & Belfast Mural**: Carve past the illuminated glass **Victoria Square Dome**, **Europa Hotel**, and the Belfast cultural mural wall.
3. **Stage 3 — Belfast City Hall & Donegall Square**: Glide alongside the Portland limestone colonnade and verdigris green copper dome of **Belfast City Hall**.
4. **Stage 4 — Albert Clock & Cathedral Quarter**: Fly beneath warm Cathedral Quarter festoon string lights past the leaning **Albert Memorial Clock Tower**.
5. **Stage 5 — River Lagan & The Big Fish**: Skim down toward the Lagan past the ceramic mosaic **Salmon of Knowledge (The Big Fish)**, **Lagan Weir**, and **Obel Tower**.
6. **Stage 6 — Samson & Goliath → Titanic Quarter Finish**: Final sprint under the iconic yellow Harland & Wolff cranes onto the waterfront **Titanic Belfast** finish slipway.

## Controls
### Desktop (PC)
- **Mouse**: Steer / look smoothly along ramps
- **A / D**: Strafe into ramps (**A** on right-facing slopes, **D** on left-facing slopes)
- **W**: Move forward (also glides cleanly on ramps in default *Smooth Surf* mode!)
- **SPACE**: Jump / auto-bhop on flat decks
- **V**: Toggle physics mode (*Smooth Surf* vs *Classic CS Hardcore*)
- **R**: Restart full timed run (Stage 1)
- **B** or **Backspace**: Respawn at current stage
- **1 – 6**: Practice any stage directly
- **F**: Karambit knife inspect spin
- **N**: Toggle Noclip spectator fly mode
- **T**: Cycle weather (*Golden Hour*, *Belfast Drizzle*, *Harbour Night*)
- **G**: Toggle Personal Best Ghost runner
- **M**: Mute / unmute Web Audio
- **[ / ]**: Adjust mouse sensitivity

### Mobile / Phone Touch Controls
- Automatically enabled on touch devices (or switchable in Menu → **Controls**).
- **Left Thumb (`W` / `◀ A` / `D ▶`)**: Press or smoothly slide your thumb between `A`, `D`, and `W`.
- **Right Side Drag**: Swipe anywhere on the open screen to aim smoothly.
- **Right Thumb (`JUMP`)**: Tap or hold for auto-bhop.
- **Top-Left Buttons**: Pause/Settings (`☰`), Stage Reset (`↺ Stage`), Full Restart (`⟳ R`), and Knife Inspect (`✦`).

## Run Locally (PC or Phone on Wi-Fi)
Serve the directory with any static HTTP server (required for ES modules):

```bash
cd belfast-surf
python3 -m http.server 8080 --bind 0.0.0.0
```

- **On PC**: open `http://localhost:8080`
- **On a phone (same Wi-Fi)**: open `http://<your-pc-ip>:8080` (landscape orientation recommended!)
# belfast-surf
