# Silent Running — Modern 3D Submarine & Space Stealth Combat

**Silent Running** includes two complete 3D editions in one repository:
1. **Native Desktop High-End 3D Engine ([`unity/`](./unity/README.md))**: Built in **Unity `2022.3.26f1` LTS (High Definition Render Pipeline `14.0.11`)** with GPU FFT Ocean swells, Volumetric Clouds/Fog, SSGI/SSR/SSAO, custom HLSL volumetric FBM particles, and `2048x1024` gritty PBR submarines & razor-chined space stealth cruisers.
2. **Cross-Platform Web & Mobile Edition (`src/`, `ios/`, `android/`)**: Built with **Ionic React**, **Capacitor**, **Three.js**, and **`pmndrs/postprocessing` + `n8ao`** for **Apple iOS**, **Google Android**, and **Vercel Web / PWA**.

---

## Key Features

- **Modern Nuclear Submarines**: Command **USS Virginia (Block V SSN-774)**, **USS Seawolf (SSN-21)**, and **HMS Astute (S119)** with persistent Drydock upgrades (Anechoic Hull Tiles, Shrouded Pump-Jet Rotor, Conformal Sonar Array, Automated Weapons Rack).
- **Realistic 3D Ocean & Underwater Renderer**:
  - Dual-sided custom GLSL Gerstner wave ocean shader (sky reflection, sun glints & foam crests above water; **Snell's Window** total internal reflection & refraction when looking up from underwater).
  - Depth-attenuated underwater volumetric fog, marine snow particles, visible **Thermocline Shimmer Layer**, seabed bathymetry, cavitation bubble streams, VLS underwater missile broaching, towering torpedo water plumes, and sinking ship physics.
- **Full Hybrid Camera Views**:
  1. **3D External Orbit Cam**: 360° touch/mouse orbit & pinch/wheel zoom seamlessly crossing above and below the waterline.
  2. **AN/BVS-1 Photonic Periscope Mast**: Daylight Optical + **FLIR Thermal Night-Vision** modes, `1x` / `4x` / `12x` zoom, stadia reticle, and target bearing slew.
  3. **AN/BQQ-10 Tactical Sonar Map**: Interactive NTDS digital plot—tap any sonar contact to lock or tap open water to set helm course.
  4. **Weapon Chase Cam**: Ride behind your wire-guided Mk-48 torpedo or sea-skimming Sub-Harpoon / Tactical Tomahawk missile to impact.
- **Three Complete Game Modes**:
  - **Open World Career Patrol**: Roam 5 global naval choke points (GIUK Gap, Taiwan Approaches, Strait of Hormuz, Barents Arctic, Eastern Med) packed with ULCS Container Ships, VLCC Crude Supertankers, LNG Carriers, Oligarch Superyachts, and naval patrols. Sinking vessels awards salvage credits while escalating regional alert from **DEFCON 5 → DEFCON 1**, dispatching ASW Frigates, Destroyers, and Hunter-Killer Submarines!
  - **Free-Roam Sandbox Spawner**: Open ocean proving grounds with live `[+ SPAWN SHIPS]` drawer—drop *any* civilian ship, warship, enemy submarine, or an entire **Carrier Strike Group** right off your bow, change weather/time-of-day, and toggle infinite ammo.
  - **World War 3 Campaign**: Five structured WW3 operations (*Op Polar Spear*, *Op Black Oil*, *Op Iron Strait*, *Op Red Sunburst*, and *Op Silent Apocalypse*).

---

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

Run automated Unit, Integration & Performance tests:

```bash
npm test
npm run test:coverage
```

---

## Deploying to Vercel

This project includes a pre-configured [`vercel.json`](./vercel.json) with SPA history rewrites, immutable `/assets/*` cache headers, security headers, and PWA manifest support.

1. **Via Git Integration**: Push this repository to GitHub/GitLab/Bitbucket and import it in Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
2. **Via Vercel CLI**:
   ```bash
   npx vercel --prod
   ```

---

## Building for Apple iOS & Google Android (Capacitor)

Native Capacitor projects are pre-generated in [`ios/`](./ios) and [`android/`](./android).

```bash
# Build production web assets and sync to iOS & Android native projects
npm run cap:sync

# Open in Xcode (macOS) for iPhone / iPad Simulator & App Store builds
npm run cap:ios

# Open in Android Studio for Android Emulator & Google Play APK/AAB builds
npm run cap:android
```

---

## Controls Reference

| Action | Mobile Touch HUD | Desktop / Tablet Keyboard |
| :--- | :--- | :--- |
| **Throttle Up / Down** | `SPD +` / `SPD -` | `W` / `S` |
| **Rudder Port / Starboard** | Hold `◄ PORT` / `STBD ►` (or tap Sonar Map) | `A` / `D` |
| **Ascend / Dive Depth** | `16m PD`, `DEEP LYR`, `UP 20m`, `DIVE 20m` | `Q` / `E` |
| **Fire Mk-48 ADCAP Torpedo** | `FIRE MK-48` (+ `WIRE ◄ / ►` while wire intact) | `Space` |
| **Fire VLS Sub-Harpoon / Tomahawk** | `HARPOON` / `TOMAHAWK` (≤ 55m depth) | `H` / `T` |
| **Active Sonar Ping** | `PING` | `P` |
| **Deploy Acoustic Decoy** | `DECOY` | `C` |
| **Rig for Silent Running** | `SILENT` | `Z` |
| **Cycle Locked Target** | `NEXT TGT` (or tap Contact on Sonar Map) | `Tab` |
| **Switch Camera View** | `3D SUB` / `PERISCOPE` / `SONAR MAP` / `WEAPON CAM` | `1` / `2` / `3` / `4` |
