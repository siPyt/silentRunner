import * as THREE from 'three';

export interface PbrTextureSet {
  albedo: THREE.DataTexture;
  normal: THREE.DataTexture;
  roughness: THREE.DataTexture;
  metalness: THREE.DataTexture;
}

const pbrCache = new Map<string, PbrTextureSet>();

function hash21(x: number, y: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(x * freq, y * freq) * amp;
    norm += amp;
    freq *= 2.07;
    amp *= 0.5;
  }
  return sum / Math.max(0.0001, norm);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function buildNormalDataTexture(
  heights: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeat: THREE.Vector2,
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w;
    const yp = ((y + 1) % h) * w;
    const y0 = y * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (heights[y0 + xp]! - heights[y0 + xm]!) * strength;
      const dy = (heights[yp + x]! - heights[ym + x]!) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const o = (y0 + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.copy(repeat);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTex(
  data: Uint8Array,
  w: number,
  h: number,
  srgb: boolean,
  repeat: THREE.Vector2,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.copy(repeat);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x512 Gritty Modern SSN Anechoic Rubber Tile PBR Set:
 * - Staggered charcoal-black acoustic rubber tiles with recessed seam normals
 * - Occasional missing/patched tiles exposing anti-corrosion red-grey steel primer
 * - Waterline salt crust, olive-brown marine bio-fouling scum & limber-hole runoff streaks
 * - Spatially varying wet-film roughness & metalness maps
 */
export function getSubmarineAnechoicPbrSet(): PbrTextureSet {
  const cached = pbrCache.get('sub_anechoic');
  if (cached) return cached;

  const w = 1024;
  const h = 512;
  const cols = 72;
  const rows = 30;
  const repeat = new THREE.Vector2(2.4, 1.4);

  const albedoData = new Uint8Array(w * h * 4);
  const roughData = new Uint8Array(w * h * 4);
  const metalData = new Uint8Array(w * h * 4);
  const heights = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const row = Math.floor(v * rows);
    const stagger = (row % 2) * 0.5;
    const rowOff = y * w;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const tileU = u * cols + stagger;
      const colIdx = Math.floor(tileU);
      const cx = tileU - colIdx;
      const cy = v * rows - row;

      const seam = cx < 0.058 || cy < 0.078;
      const tileHash = hash21(colIdx, row);
      const missingTile = tileHash > 0.964;
      const patchedTile = !missingTile && tileHash < 0.048;

      const grit = fbm(u * 40, v * 24, 3);
      const runoff = fbm(u * 54 + 4.1, v * 5.5, 3);

      let r = 0.082;
      let g = 0.092;
      let b = 0.105;
      if (patchedTile) {
        r = 0.135;
        g = 0.148;
        b = 0.165;
      } else if (missingTile) {
        // Exposed red-brown anti-corrosion primer under torn rubber acoustic tile!
        r = 0.31;
        g = 0.17;
        b = 0.15;
      }

      const shade = 0.88 + tileHash * 0.16 + (grit - 0.5) * 0.16;
      r *= shade;
      g *= shade;
      b *= shade;

      // Waterline salt crust & olive marine bio-fouling band
      const wlDist = Math.min(Math.abs(v - 0.5), Math.min(v, 1 - v));
      const scum = Math.exp(-wlDist * 18) * grit;
      const algaeMix = clamp01(scum * 0.58);
      r = r * (1 - algaeMix) + 0.18 * algaeMix;
      g = g * (1 - algaeMix) + 0.22 * algaeMix;
      b = b * (1 - algaeMix) + 0.15 * algaeMix;

      const saltMix = clamp01((scum - 0.35) * 0.55);
      r = r * (1 - saltMix) + 0.58 * saltMix;
      g = g * (1 - saltMix) + 0.61 * saltMix;
      b = b * (1 - saltMix) + 0.62 * saltMix;

      // Limber-hole vertical rust/salt streaks
      const limber = Math.pow(Math.max(0, Math.sin(u * Math.PI * 26)), 18) * runoff * 0.45;
      r = r * (1 - limber) + 0.33 * limber;
      g = g * (1 - limber) + 0.24 * limber;
      b = b * (1 - limber) + 0.18 * limber;

      // Recessed free-flooding ballast limber vent slots along mid-hull chine (u near 0.25 & 0.75)
      const chineBand = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)) < 0.014;
      const slotCycle = (v * 44) % 1;
      const limberVentSlot = chineBand && v > 0.16 && v < 0.84 && slotCycle > 0.22 && slotCycle < 0.78;

      // Dashed weathered-white dorsal non-skid casing walkway lines (u near 0.485 & 0.515 on Lathe)
      const dorsalStripe =
        Math.abs(Math.abs(u - 0.5) - 0.018) < 0.0035 &&
        v > 0.22 &&
        v < 0.82 &&
        (v * 64) % 1 < 0.62;

      // Sacrificial silver-zinc anodes near stern (v < 0.22)
      const zincAnode = !seam && v > 0.11 && v < 0.19 && tileHash > 0.91 && tileHash <= 0.964;

      if (dorsalStripe) {
        const wear = 0.55 + grit * 0.3;
        r = r * (1 - wear) + 0.76 * wear;
        g = g * (1 - wear) + 0.79 * wear;
        b = b * (1 - wear) + 0.81 * wear;
      }
      if (zincAnode) {
        r = 0.52;
        g = 0.56;
        b = 0.60;
      }
      if (limberVentSlot) {
        r = 0.015;
        g = 0.018;
        b = 0.022;
      } else if (seam && !missingTile) {
        r *= 0.45;
        g *= 0.45;
        b *= 0.45;
      }

      const idx = rowOff + x;
      const o = idx * 4;
      albedoData[o] = Math.round(clamp01(r) * 255);
      albedoData[o + 1] = Math.round(clamp01(g) * 255);
      albedoData[o + 2] = Math.round(clamp01(b) * 255);
      albedoData[o + 3] = 255;

      heights[idx] = limberVentSlot
        ? 0.04
        : zincAnode
          ? 0.82
          : missingTile
            ? 0.16
            : seam
              ? 0.22
              : 0.64 + (tileHash - 0.5) * 0.08 + (grit - 0.5) * 0.12;

      const wetRough = limberVentSlot
        ? 0.92
        : clamp01(0.68 - clamp01(grit * 1.15 - scum * 0.6) * 0.46 + (seam ? 0.2 : 0));
      const metal = zincAnode ? 0.92 : missingTile ? 0.76 : 0.14;
      const rv = Math.round(wetRough * 255);
      const mv = Math.round(metal * 255);
      roughData[o] = rv;
      roughData[o + 1] = rv;
      roughData[o + 2] = rv;
      roughData[o + 3] = 255;
      metalData[o] = mv;
      metalData[o + 1] = mv;
      metalData[o + 2] = mv;
      metalData[o + 3] = 255;
    }
  }

  const set: PbrTextureSet = {
    albedo: finalizeDataTex(albedoData, w, h, true, repeat),
    normal: buildNormalDataTexture(heights, w, h, 3.0, repeat),
    roughness: finalizeDataTex(roughData, w, h, false, repeat),
    metalness: finalizeDataTex(metalData, w, h, false, repeat),
  };
  pbrCache.set('sub_anechoic', set);
  return set;
}

/**
 * 1024x512 Sleek, Gritty Hard-Sci-Fi Space Stealth Cruiser Armor PBR Set:
 * - Interlocking carbon-tungsten & gunmetal stealth thermal tiles
 * - Chipped bare-silver titanium edge-wear along bevels (high metalness, low roughness)
 * - Black RCS thruster carbon soot plumes & subtle ochre tactical maintenance stencils
 */
export function getSpaceStealthArmorPbrSet(): PbrTextureSet {
  const cached = pbrCache.get('space_stealth');
  if (cached) return cached;

  const w = 1024;
  const h = 512;
  const cols = 30;
  const rows = 16;
  const repeat = new THREE.Vector2(2.2, 1.4);

  const albedoData = new Uint8Array(w * h * 4);
  const roughData = new Uint8Array(w * h * 4);
  const metalData = new Uint8Array(w * h * 4);
  const heights = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const row = Math.floor(v * rows);
    const stagger = (row % 3) * 0.33;
    const rowOff = y * w;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const pu = u * cols + stagger;
      const colIdx = Math.floor(pu);
      const cx = pu - colIdx;
      const cy = v * rows - row;

      const seam = cx < 0.038 || cy < 0.055;
      const edgeBevel = !seam && (cx < 0.085 || cx > 0.955 || cy < 0.11 || cy > 0.93);
      const panelRand = hash21(colIdx * 3 + 7, row * 5 + 11);

      const scratch = fbm(u * 98, v * 44, 3);
      const sootStreak = fbm(u * 14 + 2.2, v * 36, 4);

      let r = panelRand > 0.72 ? 0.21 : panelRand < 0.22 ? 0.105 : 0.145;
      let g = panelRand > 0.72 ? 0.235 : panelRand < 0.22 ? 0.12 : 0.168;
      let b = panelRand > 0.72 ? 0.27 : panelRand < 0.22 ? 0.145 : 0.198;

      const micro = 0.92 + (scratch - 0.5) * 0.2;
      r *= micro;
      g *= micro;
      b *= micro;

      // Bare silver-titanium edge-chipping along stealth bevels!
      const edgeWear = edgeBevel ? clamp01((scratch - 0.45) * 2.8) : 0;
      r = r * (1 - edgeWear) + 0.62 * edgeWear;
      g = g * (1 - edgeWear) + 0.65 * edgeWear;
      b = b * (1 - edgeWear) + 0.70 * edgeWear;

      // Longitudinal black RCS thruster carbon soot & plasma re-entry scorch streaks
      const soot = clamp01((sootStreak - 0.55) * 2.3) * 0.74;
      r = r * (1 - soot) + 0.04 * soot;
      g = g * (1 - soot) + 0.04 * soot;
      b = b * (1 - soot) + 0.048 * soot;

      // Subtle ochre/amber MCRN hazard chevron stencil on maintenance panels
      if (panelRand > 0.93 && cy > 0.36 && cy < 0.58 && cx > 0.18 && cx < 0.82) {
        const chevron = ((cx * 14 + cy * 6) % 1) < 0.55 ? 1 : 0.15;
        const st = 0.68 * chevron * (1 - soot);
        r = r * (1 - st) + 0.72 * st;
        g = g * (1 - st) + 0.44 * st;
        b = b * (1 - st) + 0.09 * st;
      }

      // Flush titanium rivet fasteners along panel borders + micrometeorite pitting
      const rivetRow =
        !seam &&
        (Math.abs(cx - 0.07) < 0.012 || Math.abs(cx - 0.965) < 0.012) &&
        (cy * 8) % 1 < 0.28;
      const pitSeed = hash21(Math.floor(u * 96), Math.floor(v * 48));
      const pitDist = Math.hypot((u * 96) % 1 - 0.5, (v * 48) % 1 - 0.5);
      const microPit = pitSeed > 0.985 && pitDist < 0.28;
      const pitRim = pitSeed > 0.985 && pitDist >= 0.28 && pitDist < 0.42;

      if (rivetRow || pitRim) {
        r = r * 0.45 + 0.38;
        g = g * 0.45 + 0.40;
        b = b * 0.45 + 0.44;
      }
      if (microPit) {
        r *= 0.25;
        g *= 0.25;
        b *= 0.28;
      }

      if (seam) {
        r *= 0.34;
        g *= 0.34;
        b *= 0.34;
      }

      const idx = rowOff + x;
      const o = idx * 4;
      albedoData[o] = Math.round(clamp01(r) * 255);
      albedoData[o + 1] = Math.round(clamp01(g) * 255);
      albedoData[o + 2] = Math.round(clamp01(b) * 255);
      albedoData[o + 3] = 255;

      heights[idx] = microPit
        ? 0.08
        : pitRim || rivetRow
          ? 0.84
          : seam
            ? 0.14
            : 0.66 + (panelRand - 0.5) * 0.12 + (scratch - 0.5) * 0.11;

      const metal = clamp01(
        (rivetRow || pitRim ? 0.96 : 0.78 + edgeWear * 0.19) * (1 - soot * 0.65),
      );
      const rough = clamp01(
        (microPit ? 0.88 : 0.58 - (edgeWear * 0.36 + scratch * 0.12)) + soot * 0.32,
      );
      const rv = Math.round(rough * 255);
      const mv = Math.round(metal * 255);
      roughData[o] = rv;
      roughData[o + 1] = rv;
      roughData[o + 2] = rv;
      roughData[o + 3] = 255;
      metalData[o] = mv;
      metalData[o + 1] = mv;
      metalData[o + 2] = mv;
      metalData[o + 3] = 255;
    }
  }

  const set: PbrTextureSet = {
    albedo: finalizeDataTex(albedoData, w, h, true, repeat),
    normal: buildNormalDataTexture(heights, w, h, 3.2, repeat),
    roughness: finalizeDataTex(roughData, w, h, false, repeat),
    metalness: finalizeDataTex(metalData, w, h, false, repeat),
  };
  pbrCache.set('space_stealth', set);
  return set;
}

/**
 * 512x512 Weathered Naval Steel Hull PBR Set (welded steel plates, rust streaks & salt grime).
 */
export function getWeatheredShipHullPbrSet(heavyRust: boolean): PbrTextureSet {
  const key = heavyRust ? 'ship_rust_heavy' : 'ship_warship_steel';
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const size = 512;
  const cols = heavyRust ? 22 : 28;
  const rows = 12;
  const repeat = new THREE.Vector2(3.5, 1.4);

  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const metalData = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  const rustAmount = heavyRust ? 0.62 : 0.38;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const stagger = (row % 2) * 0.5;
    const rowOff = y * size;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cellX = (u * cols + stagger) % 1;
      const cellY = (v * rows) % 1;
      const seam = cellX < 0.045 || cellY < 0.065;
      const plateVar = hash21(Math.floor(u * cols + stagger), row) * 0.1 - 0.05;
      const streak = fbm(u * 26 + 2.1, v * 5.5 + 7.4, 3);
      const grit = fbm(u * 72, v * 72, 2);
      const wl = Math.exp(-Math.pow((v - 0.34) * 6.0, 2));
      const rust = clamp01((streak * 0.85 + wl * 0.55 - (1 - rustAmount)) * 1.6);

      // Neutral light-grey steel multiplier so `material.color` tints hull class while keeping rust!
      let r = 0.82 + plateVar + (grit - 0.5) * 0.14;
      let g = 0.84 + plateVar + (grit - 0.5) * 0.14;
      let b = 0.86 + plateVar + (grit - 0.5) * 0.14;
      if (seam) {
        r *= 0.58;
        g *= 0.58;
        b *= 0.58;
      }

      r = r * (1 - rust) + 0.54 * rust;
      g = g * (1 - rust) + 0.22 * rust;
      b = b * (1 - rust) + 0.10 * rust;

      const idx = rowOff + x;
      const o = idx * 4;
      albedoData[o] = Math.round(clamp01(r) * 255);
      albedoData[o + 1] = Math.round(clamp01(g) * 255);
      albedoData[o + 2] = Math.round(clamp01(b) * 255);
      albedoData[o + 3] = 255;

      heights[idx] = 0.5 + plateVar * 1.4 + (grit - 0.5) * 0.18 - (seam ? 0.36 : 0) - rust * 0.15;

      const metal = clamp01(0.62 * (1 - rust * 0.78));
      const rough = clamp01(0.46 + rust * 0.42 + (seam ? 0.15 : 0));
      const rv = Math.round(rough * 255);
      const mv = Math.round(metal * 255);
      roughData[o] = rv;
      roughData[o + 1] = rv;
      roughData[o + 2] = rv;
      roughData[o + 3] = 255;
      metalData[o] = mv;
      metalData[o + 1] = mv;
      metalData[o + 2] = mv;
      metalData[o + 3] = 255;
    }
  }

  const set: PbrTextureSet = {
    albedo: finalizeDataTex(albedoData, size, size, true, repeat),
    normal: buildNormalDataTexture(heights, size, size, heavyRust ? 2.6 : 2.1, repeat),
    roughness: finalizeDataTex(roughData, size, size, false, repeat),
    metalness: finalizeDataTex(metalData, size, size, false, repeat),
  };
  pbrCache.set(key, set);
  return set;
}
