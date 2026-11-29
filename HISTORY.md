# Project Version History — Silent Running

## `2026.11.29-00007` — 2026-11-29
- **Summary**: Replaced Naval "Cloak" with *Hunt for Red October*-style MHD Caterpillar Drive (keeping optical Phase-Cloak exclusive to Space Mode); built the Crash Dive-style Real-World Global Ocean Navigation Chart (`WorldOceanGlobeMap.tsx` & `worldGlobeData.ts`) spanning the Atlantic, Great Britain, English Channel, France (Brest/Cherbourg/Bay of Biscay), GIUK, Norway, Med, Gulf & Pacific for both `real_world` and `open_world` modes; boosted 3D submarine night/storm/underwater visibility with a 3-point camera-relative rim/key/fill rig & NATO formation strips; fixed all 8 Space Mode nuclear missile rendering/guidance/camera issues; and configured the full **Vercel Edge CDN + Capacitor 64-Bit + 64-Bit RGBA16F (`HalfFloatType`) 8x MSAA + Logarithmic Depth + 4K Shadows + Optical Lensflare + CAS Sharpening** pipeline.
- **Deliverables**:
  - `vercel.json`, `vite.config.ts`, `android/app/build.gradle`, `public/assets/draco/*`, `public/assets/env/*`, `src/game/renderer/ModelAssetLoader.ts`.
  - `src/game/data/worldGlobeData.ts`, `src/components/WorldOceanGlobeMap.tsx`, `src/game/data/theatersAndMissions.ts`, `src/game/GameWorldEngine.ts`, `src/components/CommandCenterPage.tsx`, `src/components/CombatArenaPage.tsx`, `src/components/ModernCrashDiveControls.tsx`, `src/components/HeroShowroom3D.tsx`.
  - `src/game/renderer/SubmarineSceneController.ts`, `OceanEnvironment.ts`, `SpaceEnvironment.ts`, `NavalModels.ts`, `SpaceModels.ts`, `EffectsManager.ts`, `GrittyPbrTextureVault.ts`.
  - `unity/Assets/Scripts/Core/GameTypesAndData.cs`, `SilentRunningSimEngine.cs`, `HdrpEnvironmentDirector.cs`, `SilentRunningMasterController.cs`.

## `2026.11.29-00006` — 2026-11-29
- **Summary**: Overhauled 3D graphics to heavy-metallic PBR photorealism (anisotropic brushed gunmetal-titanium armor, heat-blued iridescent Epstein nozzles, gold-Kapton cryo-trench, GPU-baked HDR orbital reflection probe, opaque-first N8AO crevice occlusion, 135k-tri 3D Gerstner ocean, raymarched volumetric cloud sky, Earth day/night terminator, shadowed Saturn rings, Airy-disk stars, and live 3D Command Center showroom) AND implemented permanent Stealth Cloak (auto-decloaks on weapons fire; re-cloaking in time breaks incoming missile/torpedo locks) + realistic Classified VLF EAM / Tightbeam Orders (named contraband cargo interdiction & 2.65 km close-approach nuclear city/colony strikes) across Naval & Space modes.
- **Deliverables**:
  - `src/game/renderer/GrittyPbrTextureVault.ts`, `SpaceModels.ts`, `SpaceEnvironment.ts`, `OceanEnvironment.ts`, `NavalModels.ts`, `SubmarineSceneController.ts`, `src/components/HeroShowroom3D.tsx`.
  - `src/game/physics.ts`, `src/game/ai.ts`, `src/game/weapons.ts`, `src/game/GameWorldEngine.ts`, `src/components/CombatArenaPage.tsx`, `src/components/CommandCenterPage.tsx`, `src/components/ModernCrashDiveControls.tsx`.
  - `unity/Assets/Scripts/Rendering/PbrMaterialVault.cs`, `NavalAndSpaceRigFactory.cs`, `unity/Assets/Scripts/Simulation/SilentRunningSimEngine.cs`, `unity/Assets/Scripts/UI/SilentRunningMasterController.cs`.
  - Verified with `22/22` Vitest tests, `npm run cap:sync`, `0` C# compiler warnings/errors (`UnityVerify.csproj`), and C# runtime simulation test (`UnitySimRuntimeTest.csproj`).

## `2026.11.28-00005` — 2026-11-28
- **Summary**: Added conformal hexagonal Fresnel Phase-Cloak shaders (GLSL + HDRP HLSL), reactive cold-gas RCS vernier jets, recessed SSN ballast limber slots & dorsal walkway markings, underwater bow spotlight, GPU FLIR thermal post-processing, storm sheet-lightning, burning warship deck fires, rotating 2K HDRP Earth clouds, and radial UV-mapped Saturn rings; double-checked via Roslyn C# compile, C# runtime combat simulation execution, `20/20` Vitest tests, and `npm run cap:sync`.
- **Deliverables**:
  - `unity/Assets/Resources/Shaders/HdrpPhaseCloakField.shader`, `PbrMaterialVault.cs`, `HdrpEnvironmentDirector.cs`, `NavalAndSpaceRigFactory.cs`, `SilentRunningMasterController.cs`, `HdrpBootstrapBuilder.cs`.
  - `src/game/renderer/GrittyPbrTextureVault.ts`, `SpaceModels.ts`, `NavalModels.ts`, `OceanEnvironment.ts`, `SubmarineSceneController.ts`, `CombatArenaPage.tsx`, `tests/integration/uiFlow.test.tsx`.

## `2026.11.28-00004` — 2026-11-28
- **Summary**: Authored the native **Unity `2022.3.26f1` HDRP (`14.0.11`)** 3D edition in `/unity` (GPU FFT ocean, volumetric clouds/fog, SSGI/SSR/SSAO, custom HDRP volumetric FBM particle HLSL shader, 2K weathered anechoic SSN & battle-scarred razor-chined space stealth cruiser) AND upgraded the Web/Capacitor renderer with matching 2K normal/roughness/metalness PBR maps and Cold-War 35mm cinema post-processing.
- **Deliverables**:
  - Complete Unity `2022.3.26f1` HDRP project in `/unity` (`GameTypesAndData.cs`, `PbrMaterialVault.cs`, `HdrpVolumetricParticle.shader`, `HdrpEnvironmentDirector.cs`, `NavalAndSpaceRigFactory.cs`, `VolumetricVfxDirector.cs`, `SilentRunningSimEngine.cs`, `NavalAudioSynth.cs`, `SilentRunningMasterController.cs`, `HdrpBootstrapBuilder.cs`), verified at `0` C# warnings / `0` errors via Roslyn `dotnet build`.
  - Gritty 2K procedural PBR (`src/game/renderer/GrittyPbrTextureVault.ts`), 56-station chined space stealth cruiser (`SpaceModels.ts`), realistic weathered SSN & welded-plate hulls (`NavalModels.ts`), and 35mm film-grain Cold-War grading (`SubmarineSceneController.ts`, `OceanEnvironment.ts`), verified with `20/20` Vitest tests + `npm run cap:sync`.

## `2026.11.28-00003` — 2026-11-28
- **Summary**: Added Strategic Nuclear SLBM & Orbital Planet-Cracker MIRV Bombardment across Mainland coastal cities/bases, Moon colonies, and Earth with full 3D mushroom clouds, blinding thermal flashes, shockwaves, and molten craters.
- **Deliverables**:
  - Multi-stage Trident II D5 SLBM & Orbital MIRV ballistic weapons + 850m AoE shockwave damage (`src/game/weapons.ts`, `src/game/GameWorldEngine.ts`, `NavalModels.ts`, `SpaceModels.ts`).
  - 3D Mainland mountainous coastline, illuminated coastal cities, and molten nuclear craters (`src/game/renderer/OceanEnvironment.ts`, `theatersAndMissions.ts`).
  - 3D Moon Colony, Planet Capital, and Earth nuclear strike targets + glowing molten planetary impact scars (`src/game/renderer/SpaceEnvironment.ts`, `solarSystem.ts`).
  - 850m 3D thermonuclear mushroom cloud, Wilson vapor rings, thermal flash, seismic shake, 6.5s Blast Witness Cam, HUD target picker, and shockwave audio (`EffectsManager.ts`, `SubmarineSceneController.ts`, `CombatArenaPage.tsx`, `TacticalSonarMap.tsx`, `soundEngine.ts`).
  - 20/20 passing Vitest tests + synced iOS/Android Capacitor bundles.

## `2026.11.28-00002` — 2026-11-28
- **Summary**: Fixed Space Mode 3D missile & Quantum Torpedo homing/collision across orbital altitudes and completed the `pmndrs/postprocessing` + `n8ao` SSAO, NASA 2K texture, Poly Haven HDRI, volumetric GLSL VFX, and Draco `.glb` asset override upgrade.
- **Deliverables**:
  - Full 3D vector homing, active seeker auto-acquisition, and swept anti-tunneling segment collision in `src/game/weapons.ts`, `src/game/ai.ts`, and `src/game/GameWorldEngine.ts`.
  - `pmndrs/postprocessing` + `n8ao` (`N8AOPostPass` SSAO, `SMAAEffect`, mipmap `BloomEffect`, ACES Filmic) in `src/game/renderer/SubmarineSceneController.ts`.
  - Real 2K NASA planetary maps, Saturn radial alpha rings, `waternormals.jpg`, and Poly Haven `.hdr` PBR lighting in `OceanEnvironment.ts` and `SpaceEnvironment.ts`.
  - GPU volumetric FBM GLSL billboard shaders in `EffectsManager.ts` and Draco `.glb`/`.gltf` model override pipeline in `ModelAssetLoader.ts`.
  - 18/18 passing Vitest unit, integration, UI, and performance tests + synced iOS/Android Capacitor projects.

## `2026.11.28-00001` — 2026-11-28
- **Summary**: Initial end-to-end architecture, implementation, testing, Capacitor iOS/Android generation, and Vercel cloud configuration for **Silent Running**.
- **Deliverables**:
  - Cross-platform Ionic React + TypeScript + Vite + Capacitor (`ios/` & `android/`) + Vercel (`vercel.json` + PWA) scaffold.
  - Three.js 3D naval combat renderer (`OceanEnvironment.ts`, `NavalModels.ts`, `EffectsManager.ts`, `SubmarineSceneController.ts`) with GLSL Gerstner waves, underwater Snell's Window, PBR modern submarines, 11 ship/sub classes, and hybrid Orbit/Periscope/Sonar/Weapon cameras.
  - Cold Waters-style hydrodynamics, cavitation, thermocline sonar shadowing, wire-guided Mk-48 torpedoes, submerged VLS Sub-Harpoon/Tomahawk cruise missiles, and acoustic decoy countermeasures.
  - Open World Career Patrol with DEFCON 5→1 escalation, Free-Roam Sandbox live spawner, 5 WW3 Campaign Missions, Web Audio synthesizer, and Drydock upgrade store.
  - Automated Vitest unit, integration, and performance suites achieving **91.35% line coverage**.
- **Instructions Applied**:
  - `.ai-ley/shared/global-instructions.md`
  - `.ai-ley/shared/instructions/languages/typescript.instructions.md`
  - `.ai-ley/shared/instructions/frameworks/nodejs-typescript/react.instructions.md`
  - `.ai-ley/shared/instructions/web-design/3d-immersive.instructions.md`
  - `.ai-ley/shared/instructions/web-design/game-dashboard.instructions.md`
- **Personas Applied**:
  - `engineer/expert-prompt-engineer.md`
  - `developer/mobile-game-developer.md`
  - `developer/javascript-game-developer.md`
  - `developer/typescript-developer.md`
