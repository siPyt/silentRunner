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
      // 3x3 Sobel operator for crisp industrial bevels, bolts, scratches & panel kerfs
      const tl = heights[ym + xm]!;
      const tc = heights[ym + x]!;
      const tr = heights[ym + xp]!;
      const ml = heights[y0 + xm]!;
      const mr = heights[y0 + xp]!;
      const bl = heights[yp + xm]!;
      const bc = heights[yp + x]!;
      const br = heights[yp + xp]!;

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 0.25 * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 0.25 * strength;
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
  tex.anisotropy = 8;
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
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x512 Gritty Modern SSN Anechoic Rubber Tile PBR Set:
 * - Staggered charcoal-black acoustic rubber tiles with recessed seam normals
 * - Occasional missing/patched tiles exposing anti-corrosion red-grey steel primer & bare steel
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

      let r = 0.088;
      let g = 0.098;
      let b = 0.112;
      if (patchedTile) {
        r = 0.145;
        g = 0.158;
        b = 0.175;
      } else if (missingTile) {
        r = 0.34;
        g = 0.18;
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

      const chineBand = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)) < 0.014;
      const slotCycle = (v * 44) % 1;
      const limberVentSlot = chineBand && v > 0.16 && v < 0.84 && slotCycle > 0.22 && slotCycle < 0.78;

      const dorsalStripe =
        Math.abs(Math.abs(u - 0.5) - 0.018) < 0.0035 &&
        v > 0.22 &&
        v < 0.82 &&
        (v * 64) % 1 < 0.62;

      const zincAnode = !seam && v > 0.11 && v < 0.19 && tileHash > 0.91 && tileHash <= 0.964;

      if (dorsalStripe) {
        const wear = 0.55 + grit * 0.3;
        r = r * (1 - wear) + 0.76 * wear;
        g = g * (1 - wear) + 0.79 * wear;
        b = b * (1 - wear) + 0.81 * wear;
      }
      if (zincAnode) {
        r = 0.64;
        g = 0.68;
        b = 0.73;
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
          ? 0.86
          : missingTile
            ? 0.16
            : seam
              ? 0.22
              : 0.64 + (tileHash - 0.5) * 0.08 + (grit - 0.5) * 0.12;

      const wetRough = limberVentSlot
        ? 0.92
        : zincAnode
          ? 0.22
          : clamp01(0.58 - clamp01(grit * 1.15 - scum * 0.6) * 0.42 + (seam ? 0.2 : 0));
      const metal = zincAnode ? 0.96 : missingTile ? 0.86 : 0.16;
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
    normal: buildNormalDataTexture(heights, w, h, 3.2, repeat),
    roughness: finalizeDataTex(roughData, w, h, false, repeat),
    metalness: finalizeDataTex(metalData, w, h, false, repeat),
  };
  pbrCache.set('sub_anechoic', set);
  return set;
}

/**
 * 2048x1024 Heavy Rolled Gunmetal Titanium-Tungsten & Battle-Scarred Aerospace Armor PBR Set:
 * - True bimodal PBR metalness: 0.90-0.99 bare/brushed cold-rolled titanium & gunmetal alloy plates
 *   contrasted against 0.04-0.10 dielectric carbon thruster soot & glossy hydraulic oil weep streaks
 * - High-frequency longitudinal brushed mill-grain striations + razor-sharp combat shrapnel gouges
 * - Chipped bare-silver titanium edge bevels, recessed hex-bolt fasteners, TIG-welded patch plates,
 *   and hypervelocity micrometeorite spall craters with molten metallic rims
 */
export function getSpaceStealthArmorPbrSet(): PbrTextureSet {
  const cached = pbrCache.get('space_stealth_2k');
  if (cached) return cached;

  const w = 1024;
  const h = 512;
  const cols = 32;
  const rows = 18;
  const repeat = new THREE.Vector2(3.4, 2.1);

  const albedoData = new Uint8Array(w * h * 4);
  const roughData = new Uint8Array(w * h * 4);
  const metalData = new Uint8Array(w * h * 4);
  const heights = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const row = Math.floor(v * rows);
    const stagger = (row % 3) * 0.37;
    const rowOff = y * w;

    // High-frequency longitudinal brushed titanium mill striations (anisotropic grain along hull!)
    const brushLineA = smoothNoise(0.5, y * 0.85);
    const brushLineB = smoothNoise(3.7, y * 2.1);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const pu = u * cols + stagger;
      const colIdx = Math.floor(pu);
      const cx = pu - colIdx;
      const cy = v * rows - row;

      // Crisp laser-cut armor kerf seams + chamfered panel lip
      const seam = cx < 0.028 || cy < 0.042;
      const edgeBevel = !seam && (cx < 0.072 || cx > 0.962 || cy < 0.095 || cy > 0.942);
      const panelRand = hash21(colIdx * 7 + 13, row * 11 + 5);
      const subHatch =
        !seam &&
        panelRand > 0.62 &&
        panelRand < 0.79 &&
        cx > 0.24 &&
        cx < 0.76 &&
        cy > 0.22 &&
        cy < 0.78 &&
        (Math.abs(cx - 0.24) < 0.016 ||
          Math.abs(cx - 0.76) < 0.016 ||
          Math.abs(cy - 0.22) < 0.024 ||
          Math.abs(cy - 0.78) < 0.024);

      // Directional brushed steel grain + coarse rolled-plate mottling
      const brushGrain =
        (smoothNoise(u * 28, v * 680) * 0.55 + brushLineA * 0.25 + brushLineB * 0.2) - 0.5;
      const plateMottle = fbm(u * 22, v * 18, 4);
      const edgeNoise = fbm(u * 135, v * 95, 3);

      // True metallic F0 reflectance base colors (cold gunmetal, dark forged tungsten, raw silver-titanium replacement plates!)
      let r: number;
      let g: number;
      let b: number;
      let baseMetal = 0.93;
      let baseRough = 0.31;

      if (panelRand > 0.86) {
        // Unpainted replacement raw brushed titanium-aluminum alloy plate!
        r = 0.62;
        g = 0.65;
        b = 0.70;
        baseMetal = 0.97;
        baseRough = 0.23;
      } else if (panelRand < 0.24) {
        // Dark carbon-carburized heavy tungsten-steel armor plate
        r = 0.26;
        g = 0.285;
        b = 0.32;
        baseMetal = 0.89;
        baseRough = 0.37;
      } else if (panelRand > 0.74 && panelRand <= 0.86) {
        // Slightly warm heat-cycled Inconel-titanium alloy plate
        r = 0.46;
        g = 0.45;
        b = 0.44;
        baseMetal = 0.95;
        baseRough = 0.27;
      } else {
        // Primary cold-rolled gunmetal stealth alloy (high metallic specular!)
        r = 0.39;
        g = 0.425;
        b = 0.47;
        baseMetal = 0.93;
        baseRough = 0.29;
      }

      // Apply brushed grain & Subtle forged plate variation
      const grainMod = 1.0 + brushGrain * 0.22 + (plateMottle - 0.5) * 0.18;
      r *= grainMod;
      g *= grainMod;
      b *= grainMod;
      baseRough = clamp01(baseRough - brushGrain * 0.1 + (plateMottle - 0.5) * 0.12);

      // Sharp diagonal orbital-debris / shrapnel micro-scratches exposing mirror-bright bare metal!
      const scrCoordA = smoothNoise(u * 190 + v * 65, v * 310 - u * 45);
      const scrGateA = smoothNoise(u * 24 + 9.2, v * 19 + 3.1);
      const scratchA = scrGateA > 0.66 && scrCoordA > 0.82 ? (scrCoordA - 0.82) * 5.5 : 0;

      const scrCoordB = smoothNoise(u * 340, v * 48 + 11.4);
      const scrGateB = smoothNoise(u * 16 + 2.7, v * 32 + 8.5);
      const scratchB = scrGateB > 0.62 && scrCoordB > 0.84 ? (scrCoordB - 0.84) * 6.0 : 0;
      const scratch = clamp01(scratchA + scratchB);

      // Bare silver-chrome titanium edge-chipping along stealth bevels!
      const edgeWear = edgeBevel ? clamp01((edgeNoise - 0.38) * 3.1) : 0;
      const brightMetalMix = clamp01(edgeWear * 0.9 + scratch);
      if (brightMetalMix > 0) {
        r = r * (1 - brightMetalMix) + 0.82 * brightMetalMix;
        g = g * (1 - brightMetalMix) + 0.85 * brightMetalMix;
        b = b * (1 - brightMetalMix) + 0.90 * brightMetalMix;
        baseMetal = baseMetal * (1 - brightMetalMix) + 0.99 * brightMetalMix;
        baseRough = baseRough * (1 - brightMetalMix) + 0.13 * brightMetalMix;
      }

      // Glossy dark hydraulic fluid / thruster oil weep streaks trailing aft from panel seams
      const oilNoise = fbm(u * 9.5 + row * 1.7, v * 58, 3);
      const oilWeep =
        cx > 0.03 && cx < 0.28 ? clamp01((oilNoise - 0.56) * 2.8) * (1 - cx / 0.28) * 0.72 : 0;
      if (oilWeep > 0) {
        r *= 1 - oilWeep * 0.68;
        g *= 1 - oilWeep * 0.70;
        b *= 1 - oilWeep * 0.74;
        // Wet oil film is glossy (low roughness, lower metalness)!
        baseRough = baseRough * (1 - oilWeep) + 0.14 * oilWeep;
        baseMetal = baseMetal * (1 - oilWeep * 0.65);
      }

      // Localized carbon RCS thruster soot & plasma scorch plumes (dielectric matte black ONLY in scorch zones!)
      const sootField = fbm(u * 11 + 4.3, v * 28 + 1.9, 4);
      const sootMask = clamp01((sootField - 0.64) * 3.2);
      const soot = sootMask * sootMask * 0.85;
      if (soot > 0) {
        r = r * (1 - soot) + 0.035 * soot;
        g = g * (1 - soot) + 0.036 * soot;
        b = b * (1 - soot) + 0.042 * soot;
        baseMetal = baseMetal * (1 - soot * 0.92) + 0.05 * soot;
        baseRough = baseRough * (1 - soot) + 0.91 * soot;
      }

      // Weathered tactical ochre/crimson hazard stencil on select service hatches
      if (panelRand > 0.93 && cy > 0.34 && cy < 0.60 && cx > 0.16 && cx < 0.84) {
        const chevron = (cx * 16 + cy * 7) % 1 < 0.54 ? 1 : 0;
        const paintChip = clamp01((edgeNoise - 0.25) * 1.4);
        const st = 0.78 * chevron * paintChip * (1 - soot);
        r = r * (1 - st) + 0.76 * st;
        g = g * (1 - st) + 0.42 * st;
        b = b * (1 - st) + 0.08 * st;
        baseMetal = baseMetal * (1 - st * 0.85);
        baseRough = baseRough * (1 - st) + 0.48 * st;
      }

      // Countersunk hex-bolt fasteners along panel borders + hypervelocity micrometeorite spall craters
      const boltX = Math.min(Math.abs(cx - 0.068), Math.abs(cx - 0.955));
      const boltCycleY = ((cy * 9) % 1) - 0.5;
      const boltDist = Math.hypot(boltX * 16, boltCycleY * 2.6);
      const boltRing = !seam && boltDist >= 0.18 && boltDist < 0.31;
      const boltHead = !seam && boltDist < 0.18;

      const pitCellX = Math.floor(u * 110);
      const pitCellY = Math.floor(v * 55);
      const pitSeed = hash21(pitCellX, pitCellY);
      const pitDist = Math.hypot((u * 110) % 1 - 0.5, (v * 55) % 1 - 0.5);
      const microPit = pitSeed > 0.986 && pitDist < 0.24;
      const pitRim = pitSeed > 0.986 && pitDist >= 0.24 && pitDist < 0.42;

      if (boltHead || pitRim) {
        r = 0.78;
        g = 0.81;
        b = 0.86;
        baseMetal = 0.99;
        baseRough = 0.15;
      } else if (boltRing || subHatch) {
        r *= 0.38;
        g *= 0.38;
        b *= 0.40;
        baseRough = 0.75;
      }

      if (microPit) {
        r = 0.04;
        g = 0.04;
        b = 0.05;
        baseMetal = 0.15;
        baseRough = 0.92;
      }

      if (seam) {
        r = 0.03;
        g = 0.035;
        b = 0.042;
        baseMetal = 0.18;
        baseRough = 0.88;
      }

      const idx = rowOff + x;
      const o = idx * 4;
      albedoData[o] = Math.round(clamp01(r) * 255);
      albedoData[o + 1] = Math.round(clamp01(g) * 255);
      albedoData[o + 2] = Math.round(clamp01(b) * 255);
      albedoData[o + 3] = 255;

      heights[idx] = microPit
        ? 0.02
        : seam
          ? 0.06
          : boltRing || subHatch
            ? 0.24
            : pitRim
              ? 0.94
              : boltHead
                ? 0.76
                : edgeBevel
                  ? 0.74
                  : 0.64 +
                    (panelRand - 0.5) * 0.14 +
                    brushGrain * 0.08 -
                    scratch * 0.22;

      const rv = Math.round(clamp01(baseRough) * 255);
      const mv = Math.round(clamp01(baseMetal) * 255);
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
    normal: buildNormalDataTexture(heights, w, h, 4.2, repeat),
    roughness: finalizeDataTex(roughData, w, h, false, repeat),
    metalness: finalizeDataTex(metalData, w, h, false, repeat),
  };
  pbrCache.set('space_stealth_2k', set);
  return set;
}

/**
 * 512x512 Brushed Aerospace Titanium & Machined Greeble Alloy PBR Set:
 * Used on railgun barrels, rotary PDC gunhouses, cryo-manifolds, hydraulic cylinders & structural ribs.
 */
export function getBrushedTitaniumGreeblePbrSet(): PbrTextureSet {
  const cached = pbrCache.get('space_titanium_greeble');
  if (cached) return cached;

  const size = 512;
  const repeat = new THREE.Vector2(3.0, 2.0);
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const metalData = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const latheGroove = smoothNoise(0.2, y * 1.4);
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fineBrush = smoothNoise(u * 22, v * 320) - 0.5;
      const ribSeam = (u * 12) % 1 < 0.045 || (v * 8) % 1 < 0.05;
      const grease = clamp01((fbm(u * 18, v * 18, 3) - 0.58) * 2.5) * 0.55;

      let r = 0.58 + fineBrush * 0.16 + (latheGroove - 0.5) * 0.1;
      let g = 0.61 + fineBrush * 0.16 + (latheGroove - 0.5) * 0.1;
      let b = 0.66 + fineBrush * 0.16 + (latheGroove - 0.5) * 0.1;

      r *= 1 - grease * 0.65;
      g *= 1 - grease * 0.68;
      b *= 1 - grease * 0.72;

      if (ribSeam) {
        r = 0.06;
        g = 0.07;
        b = 0.08;
      }

      const idx = rowOff + x;
      const o = idx * 4;
      albedoData[o] = Math.round(clamp01(r) * 255);
      albedoData[o + 1] = Math.round(clamp01(g) * 255);
      albedoData[o + 2] = Math.round(clamp01(b) * 255);
      albedoData[o + 3] = 255;

      heights[idx] = ribSeam ? 0.12 : 0.65 + fineBrush * 0.12 + (latheGroove - 0.5) * 0.1;
      const rough = ribSeam ? 0.85 : clamp01(0.22 - fineBrush * 0.08 - grease * 0.08);
      const metal = ribSeam ? 0.25 : clamp01(0.97 - grease * 0.35);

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
    normal: buildNormalDataTexture(heights, size, size, 3.4, repeat),
    roughness: finalizeDataTex(roughData, size, size, false, repeat),
    metalness: finalizeDataTex(metalData, size, size, false, repeat),
  };
  pbrCache.set('space_titanium_greeble', set);
  return set;
}

/**
 * 512x512 Regeneratively-Cooled Heat-Blued Inconel/Titanium Rocket Nozzle PBR Set:
 * - 64 axial cryogenic cooling-channel tubes with deep normal relief
 * - Authentic thermal temper oxidation gradient (straw-gold -> bronze -> violet -> cobalt blue -> carbon-soot nozzle lip)
 */
export function getHeatTemperedExhaustPbrSet(): PbrTextureSet {
  const cached = pbrCache.get('space_exhaust_nozzle');
  if (cached) return cached;

  const size = 512;
  const repeat = new THREE.Vector2(1.0, 1.0);
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const metalData = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    // v = 0 is aft nozzle lip, v = 1 is forward manifold throat
    const v = y / size;
    const hoopWeld = Math.abs(((v * 7) % 1) - 0.5) > 0.46;
    const rowOff = y * size;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      // 64 axial regenerative cooling channels around nozzle circumference
      const tubePhase = Math.abs(Math.sin(u * Math.PI * 64));
      const grit = fbm(u * 32, v * 24, 3);
      const tv = clamp01(v + (grit - 0.5) * 0.12);

      // Authentic titanium/Inconel heat-temper interference colors!
      let r: number;
      let g: number;
      let b: number;
      if (tv > 0.72) {
        // Straw-gold / bronze manifold throat
        r = 0.72;
        g = 0.58;
        b = 0.36;
      } else if (tv > 0.46) {
        // Heat-oxidized violet-purple temper band
        const m = (tv - 0.46) / 0.26;
        r = 0.46 * (1 - m) + 0.72 * m;
        g = 0.30 * (1 - m) + 0.58 * m;
        b = 0.58 * (1 - m) + 0.36 * m;
      } else if (tv > 0.20) {
        // Deep cobalt-blue titanium oxide band
        const m = (tv - 0.20) / 0.26;
        r = 0.24 * (1 - m) + 0.46 * m;
        g = 0.36 * (1 - m) + 0.30 * m;
        b = 0.66 * (1 - m) + 0.58 * m;
      } else {
        // Scorched gunmetal + carbon soot aft lip
        const m = tv / 0.20;
        r = 0.08 * (1 - m) + 0.24 * m;
        g = 0.09 * (1 - m) + 0.36 * m;
        b = 0.11 * (1 - m) + 0.66 * m;
      }

      const tubeShade = 0.72 + 0.34 * tubePhase;
      r *= tubeShade;
      g *= tubeShade;
      b *= tubeShade;

      if (hoopWeld) {
        r = 0.62;
        g = 0.64;
        b = 0.68;
      }

      const sootLip = clamp01((0.16 - tv) * 5.5);
      const idx = rowOff + x;
      const o = idx * 4;
      albedoData[o] = Math.round(clamp01(r) * 255);
      albedoData[o + 1] = Math.round(clamp01(g) * 255);
      albedoData[o + 2] = Math.round(clamp01(b) * 255);
      albedoData[o + 3] = 255;

      heights[idx] = hoopWeld ? 0.92 : 0.32 + tubePhase * 0.52;
      const metal = clamp01(0.96 * (1 - sootLip * 0.8));
      const rough = clamp01(0.21 + (1 - tubePhase) * 0.18 + sootLip * 0.62);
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
    normal: buildNormalDataTexture(heights, size, size, 3.8, repeat),
    roughness: finalizeDataTex(roughData, size, size, false, repeat),
    metalness: finalizeDataTex(metalData, size, size, false, repeat),
  };
  pbrCache.set('space_exhaust_nozzle', set);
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

      const metal = clamp01(0.72 * (1 - rust * 0.82));
      const rough = clamp01(0.38 + rust * 0.48 + (seam ? 0.15 : 0));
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
    normal: buildNormalDataTexture(heights, size, size, heavyRust ? 2.8 : 2.3, repeat),
    roughness: finalizeDataTex(roughData, size, size, false, repeat),
    metalness: finalizeDataTex(metalData, size, size, false, repeat),
  };
  pbrCache.set(key, set);
  return set;
}
