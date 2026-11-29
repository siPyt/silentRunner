# Silent Running — Unity 2022.3 HDRP Edition (`/unity`)

Gritty, physically based 3D Cold-War Nuclear Attack Submarine & Hard-Sci-Fi Orbital Stealth Cruiser action-sim built in **Unity `2022.3.26f1` LTS (High Definition Render Pipeline `14.0.11`)**.

## HDRP Graphical Architecture

- **GPU FFT Ocean System (`WaterSurface`)**: Real-time 3D North Atlantic & Arctic storm swells (`largeWindSpeed = 38–54 km/h`), churning whitecap surface foam, underwater meniscus transition, dark North Atlantic light absorption/scattering, caustics, and CPU/GPU wave buoyancy queries (`FindWaterSurfaceHeight`).
- **Physically Based Sky + Volumetric Clouds + Volumetric Fog**: Raymarched 3D overcast/storm clouds (`VolumetricClouds`), sea-level volumetric mist (`Fog`), `GlobalIllumination` (`SSGI`), `ScreenSpaceReflection` (`SSR`), `ScreenSpaceAmbientOcclusion` (`SSAO`), and `ContactShadows`.
- **Cold-War Cinema Post-Processing**: `R16G16B16A16` HDR color buffer, ACES Filmic Tonemapping, desaturated cold slate/gunmetal contrast grading (*Das Boot* / *Cold Waters* / *The Expanse*), 35mm `FilmGrain`, progressive histogram auto-exposure, and **AN/BVS-1 FLIR Thermal Vision**.
- **Hero Hard-Surface & Hydrodynamic 3D Rigs (`NavalAndSpaceRigFactory.cs` + `PbrMaterialVault.cs`)**:
  - **Modern Attack Submarines** (*USS Virginia SSN-774*, *USS Seawolf SSN-21*, *HMS Astute S119*): 64-station hull with Hermite-faired VPM dorsal turtleback, 12 recessed VLS hatches, 4 bow 533mm torpedo shutters, DSRV escape collars, conformal flank WAA sonar panels, swept-fillet sail, 5 nested masts, NACA-0015 stabilizers, TB-29 towed-array pod, 6-strut scimitar pump-jet propulsor, volumetric underwater bow searchlight, and `2048x1024` weathered anechoic rubber tile PBR (recessed ballast limber vent slots, dashed dorsal walkway stripes, zinc anodes, missing/patched primer tiles, and salt/bio-scum waterline).
  - **Space Stealth Cruisers** (*UNSS Eidolon*, *UNSS Reaper*, *HMSS Specter*): 56-station razor-chined diamond stealth fuselage, conformal hexagonal Fresnel Phase-Cloak shader (`HdrpPhaseCloakField.shader`), twin forward spinal railgun mandibles + 5 electromagnetic accelerator coils, armored CIC tungsten-amber LIDAR visor, 10 flush MIRV bay doors, 4 rotary PDC gatling turrets, 8 RCS vernier quads with 4 reactive cold-gas attitude plumes, 4 cherry-orange graphene radiator vanes, twin ribbed Epstein torch-drive bells, and `2048x1024` chipped gunmetal/RCS-soot/micrometeorite-pitted armor PBR.
- **Thermonuclear SLBM & Orbital Planet-Cracker MIRVs (`VolumetricVfxDirector.cs` + `HdrpVolumetricParticle.shader`)**:
  - Custom HDRP `ForwardOnly` 4-octave GPU FBM volumetric particle shader (`SilentRunning/HdrpVolumetricParticle`).
  - Launch **UGM-133 Trident II D5 SLBMs** against sculpted 3D Mainland Fjord Naval Bases & ICBM Silos, or **Planet-Cracker W88-X MIRVs** against **Moon Colonies** (*Luna*, *Phobos*, *Deimos*, *Europa*, *Ganymede*, *Titan*, *Enceladus*, *Triton*) and **Earth**, producing an `8,500,000-lumen` HDRP ground-zero flash, an **850m rising 3D Mushroom Cloud**, dual Wilson condensation rings, a 2,500m supersonic blast wave, and permanent glowing molten craters.

## How to Launch & Build in Unity `2022.3.26f1`

1. **Activate License in Unity Hub** (one-time if not already active): Open **Unity Hub** → **Preferences (⚙) → Licenses → Add** and activate a free **Unity Personal** license.
2. **Open the `/unity` Project**: In **Unity Hub** → **Projects → Add → Add project from disk** → select `c:\Users\cfree\OneDrive\Desktop\silentRunning\unity` and open it.
   - `HdrpBootstrapBuilder` (`[InitializeOnLoad]`) automatically generates `Assets/Settings/SilentRunningHDRPAsset.asset` and `Assets/Scenes/MainScene.unity` on first open!
3. **Play or Export `.exe`**:
   - Press **Play (▶)** in the Unity Editor to launch immediately, OR
   - Click **Silent Running → Build Windows Executable** in the top menu bar to compile standalone DirectX 11/12 `unity/Builds/SilentRunning.exe`.
