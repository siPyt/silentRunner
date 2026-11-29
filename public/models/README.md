# Silent Running — Draco `.GLB` / `.GLTF` 3D Model Overrides

Drop any `.glb` or `.gltf` submarine, warship, merchant ship, or sci-fi starship models into `public/models/` and map their IDs in [`manifest.json`](./manifest.json).

`ModelAssetLoader.ts` (`GLTFLoader` + `DRACOLoader`) automatically normalizes each loaded `.glb` to match the vessel's physical hull length in meters (`+Z` = Bow), enables `PCFSoftShadowMap` shadows, and hot-swaps it in place of the procedural multi-station lofted hull.

## Example `manifest.json`

```json
{
  "dracoDecoderPath": "/models/draco/",
  "submarines": {
    "virginia": { "url": "/models/uss_virginia_ssn774.glb", "yawOffsetDeg": 0 },
    "astute": "/models/hms_astute_s119.glb",
    "seawolf": "/models/uss_seawolf_ssn21.glb"
  },
  "spaceSubmarines": {
    "virginia": "/models/eidolon_stealth_cruiser.glb"
  },
  "vessels": {
    "ddg_destroyer": "/models/arleigh_burke_ddg.glb",
    "cvn_carrier": "/models/ford_class_cvn.glb",
    "space_dreadnought": "/models/plasma_dreadnought.glb"
  }
}
```
