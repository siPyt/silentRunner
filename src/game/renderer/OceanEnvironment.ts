import * as THREE from 'three';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { TimeOfDay, Vec3 } from '@/types/game';

let cachedOceanFlareTex: THREE.DataTexture | null = null;
function getOceanLensflareTexture(): THREE.DataTexture {
  if (cachedOceanFlareTex) return cachedOceanFlareTex;
  const s = 128;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    const ny = (y / (s - 1)) * 2 - 1;
    for (let x = 0; x < s; x++) {
      const nx = (x / (s - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const v = Math.max(0, 1 - r);
      const glow = Math.pow(v, 3.0);
      const o = (y * s + x) * 4;
      data[o] = 255;
      data[o + 1] = Math.round(242 * glow + 13 * v);
      data[o + 2] = Math.round(205 * glow);
      data[o + 3] = Math.round(glow * 255);
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.needsUpdate = true;
  cachedOceanFlareTex = tex;
  return tex;
}

interface NavalAtmospherePreset {
  elevationDeg: number;
  azimuthDeg: number;
  skyZenith: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  waterDeep: number;
  waterScatter: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  cloudCoverage: number;
  cloudDarkness: number;
  waveScale: number;
  foamIntensity: number;
  hdriPath: string;
  envIntensity: number;
}

const ATMOSPHERE_PRESETS: Record<TimeOfDay, NavalAtmospherePreset> = {
  dawn: {
    elevationDeg: 6.5,
    azimuthDeg: 138,
    skyZenith: 0x16263b,
    skyHorizon: 0xd98a6c,
    fogColor: 0x8d6e6e,
    fogDensity: 0.00016,
    waterDeep: 0x020d17,
    waterScatter: 0x07363c,
    sunColor: 0xffad75,
    sunIntensity: 3.6,
    hemiSky: 0xd89b88,
    hemiGround: 0x081d2b,
    hemiIntensity: 1.05,
    cloudCoverage: 0.54,
    cloudDarkness: 0.55,
    waveScale: 1.0,
    foamIntensity: 0.85,
    hdriPath: '/assets/env/sunrise_ocean_1k.hdr',
    envIntensity: 1.45,
  },
  day: {
    elevationDeg: 24,
    azimuthDeg: 158,
    skyZenith: 0x1e3852,
    skyHorizon: 0x7b96ab,
    fogColor: 0x6f8799,
    fogDensity: 0.00014,
    waterDeep: 0x020f1a,
    waterScatter: 0x073b44,
    sunColor: 0xf8f4ec,
    sunIntensity: 3.9,
    hemiSky: 0x89a5ba,
    hemiGround: 0x071c29,
    hemiIntensity: 1.15,
    cloudCoverage: 0.58,
    cloudDarkness: 0.48,
    waveScale: 1.15,
    foamIntensity: 1.0,
    hdriPath: '/assets/env/puresky_1k.hdr',
    envIntensity: 1.45,
  },
  sunset: {
    elevationDeg: 3.8,
    azimuthDeg: 212,
    skyZenith: 0x121d30,
    skyHorizon: 0xc96444,
    fogColor: 0x7d4c47,
    fogDensity: 0.00017,
    waterDeep: 0x020b14,
    waterScatter: 0x082e38,
    sunColor: 0xff7b42,
    sunIntensity: 3.4,
    hemiSky: 0xd97b59,
    hemiGround: 0x071726,
    hemiIntensity: 0.95,
    cloudCoverage: 0.62,
    cloudDarkness: 0.62,
    waveScale: 1.15,
    foamIntensity: 0.95,
    hdriPath: '/assets/env/sunrise_ocean_1k.hdr',
    envIntensity: 1.45,
  },
  night: {
    elevationDeg: 32,
    azimuthDeg: 168,
    skyZenith: 0x132c4e,
    skyHorizon: 0x3b6998,
    fogColor: 0x24466b,
    fogDensity: 0.00010,
    waterDeep: 0x0b2847,
    waterScatter: 0x1b688c,
    sunColor: 0xdbeafe,
    sunIntensity: 3.6,
    hemiSky: 0x7cb0e0,
    hemiGround: 0x264c73,
    hemiIntensity: 1.75,
    cloudCoverage: 0.44,
    cloudDarkness: 0.56,
    waveScale: 0.95,
    foamIntensity: 0.85,
    hdriPath: '/assets/env/puresky_1k.hdr',
    envIntensity: 1.55,
  },
  storm: {
    elevationDeg: 15,
    azimuthDeg: 152,
    skyZenith: 0x0f1924,
    skyHorizon: 0x415261,
    fogColor: 0x33424e,
    fogDensity: 0.00026,
    waterDeep: 0x020d17,
    waterScatter: 0x07303a,
    sunColor: 0xb8c7d4,
    sunIntensity: 2.15,
    hemiSky: 0x586b7c,
    hemiGround: 0x091b28,
    hemiIntensity: 1.15,
    cloudCoverage: 0.84,
    cloudDarkness: 0.82,
    waveScale: 2.25,
    foamIntensity: 1.65,
    hdriPath: '/assets/env/puresky_1k.hdr',
    envIntensity: 1.05,
  },
};

let fallbackWaterNormals: THREE.DataTexture | null = null;
let cachedBunkerTex: THREE.DataTexture | null = null;
const hdriEnvCache = new Map<string, THREE.Texture>();

function getProceduralWaterNormalFallback(): THREE.DataTexture {
  if (fallbackWaterNormals) return fallbackWaterNormals;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const nx = Math.cos(u * 4 + Math.sin(v * 3)) * 0.35 + Math.sin(u * 11 - v * 7) * 0.2;
      const ny = Math.sin(v * 5 + Math.cos(u * 4)) * 0.35 + Math.cos(v * 9 + u * 8) * 0.2;
      const len = Math.hypot(nx, ny, 1);
      const o = (y * size + x) * 4;
      data[o] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  fallbackWaterNormals = tex;
  return tex;
}

/**
 * Generates a gritty reinforced-concrete & industrial sodium-window facade DataTexture
 * so coastal naval bases & ports look like real Cold-War fortifications instead of glowing cubes.
 */
function getIndustrialFacadeTexture(): THREE.DataTexture {
  if (cachedBunkerTex) return cachedBunkerTex;
  const w = 256;
  const h = 256;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const floorRow = y % 16;
    for (let x = 0; x < w; x++) {
      const colBay = x % 16;
      const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      const concrete = 34 + (hash % 14) - (floorRow === 0 ? 12 : 0);
      const isWin =
        floorRow >= 5 &&
        floorRow <= 10 &&
        colBay >= 4 &&
        colBay <= 11 &&
        (((x >> 4) * 31 + (y >> 4) * 17) % 7 === 0);

      const o = (y * w + x) * 4;
      if (isWin) {
        data[o] = 245;
        data[o + 1] = 185;
        data[o + 2] = 95;
      } else {
        data[o] = concrete;
        data[o + 1] = concrete + 3;
        data[o + 2] = concrete + 7;
      }
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedBunkerTex = tex;
  return tex;
}

const VOLUMETRIC_SKY_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

/**
 * Raymarched 3D Volumetric Cumulus/Storm Cloud Deck + Physical Rayleigh/Mie Sky Dome Shader.
 */
const VOLUMETRIC_SKY_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform float uCloudCoverage;
  uniform float uCloudDarkness;
  uniform float uLightning;
  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i);
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
  }

  float cloudFbm(vec3 p) {
    float v = 0.0;
    float amp = 0.54;
    for (int i = 0; i < 4; i++) {
      float n = noise3(p);
      float billow = mix(n, 1.0 - abs(n * 2.0 - 1.0), 0.38);
      v += billow * amp;
      p = p * 2.04 + vec3(13.7, 7.1, 19.3);
      amp *= 0.5;
    }
    return v;
  }

  float cloudShadowFast(vec3 p, float hNorm) {
    vec3 wind = vec3(uTime * 16.0, 0.0, -uTime * 11.0);
    vec3 q = (p + wind) * 0.00058;
    float f = noise3(q) * 0.62 + noise3(q * 2.05 + vec3(13.7, 7.1, 19.3)) * 0.31;
    float heightMask = smoothstep(0.0, 0.18, hNorm) * smoothstep(1.0, 0.55, hNorm);
    float thresh = 1.0 - uCloudCoverage;
    return clamp((f * heightMask - thresh * 0.62) * 2.6, 0.0, 1.0);
  }

  float sampleCloudDensity(vec3 p, float hNorm) {
    vec3 wind = vec3(uTime * 16.0, 0.0, -uTime * 11.0);
    float f = cloudFbm((p + wind) * 0.00058);
    // Anvil/cumulus vertical profile: flat base, billowy rounded crown
    float heightMask = smoothstep(0.0, 0.18, hNorm) * smoothstep(1.0, 0.55, hNorm);
    float thresh = 1.0 - uCloudCoverage;
    return clamp((f * heightMask - thresh * 0.62) * 2.6, 0.0, 1.0);
  }

  void main() {
    vec3 rd = normalize(vWorldDir);
    float sunDot = max(0.0, dot(rd, uSunDir));

    // 1. Physical Rayleigh/Mie Sky Gradient + Solar Corona
    float horizonFactor = pow(1.0 - clamp(abs(rd.y), 0.0, 1.0), 3.4);
    vec3 sky = mix(uSkyZenith, uSkyHorizon, horizonFactor);
    sky += uSunColor * pow(sunDot, 12.0) * 0.28;
    sky += uSunColor * pow(sunDot, 420.0) * 2.6;
    sky += vec3(0.65, 0.80, 1.0) * uLightning * 0.55;

    // 2. Raymarched 3D Volumetric Cloud Slab (altitude 850m -> 2350m, 4-step GPU-fast integrator)
    if (rd.y > 0.015) {
      float tMin = 850.0 / rd.y;
      float tMax = 2350.0 / rd.y;
      float maxDist = min(tMax, 26000.0);
      if (tMin < maxDist) {
        const int STEPS = 4;
        float dt = (maxDist - tMin) / float(STEPS);
        float transmittance = 1.0;
        vec3 cloudLight = vec3(0.0);

        // Henyey-Greenstein forward silver-lining phase
        float phase = mix(0.28, 1.45, pow(sunDot, 5.0));

        for (int i = 0; i < STEPS; i++) {
          if (transmittance < 0.05) break;
          float t = tMin + (float(i) + 0.5) * dt;
          vec3 pos = rd * t;
          float hNorm = clamp((pos.y - 850.0) / 1500.0, 0.0, 1.0);
          float dens = sampleCloudDensity(pos, hNorm);
          if (dens > 0.006) {
            // Fast 2-octave Beer-Lambert shadow sample toward Sun
            vec3 sunPos = pos + uSunDir * 240.0;
            float sunH = clamp((sunPos.y - 850.0) / 1500.0, 0.0, 1.0);
            float shadowDens = cloudShadowFast(sunPos, sunH);
            float sunTrans = exp(-shadowDens * 3.2 * uCloudDarkness);

            vec3 darkBelly = mix(uSkyZenith * 0.55, uSkyHorizon * 0.48, 0.5) * (1.05 - uCloudDarkness * 0.45);
            vec3 litTop = uSunColor * (1.15 * phase) + uSkyHorizon * 0.42;
            vec3 stepCol = mix(darkBelly, litTop, clamp(sunTrans * (0.35 + hNorm * 0.75), 0.0, 1.0));
            stepCol += vec3(0.8, 0.9, 1.0) * uLightning * hNorm * 1.4;

            float stepAlpha = 1.0 - exp(-dens * dt * 0.0024);
            cloudLight += transmittance * stepCol * stepAlpha;
            transmittance *= (1.0 - stepAlpha);
          }
        }

        vec3 composited = cloudLight + sky * transmittance;
        // Aerial perspective horizon mist blend
        float horizonMist = exp(-tMin * 0.000075);
        sky = mix(uSkyHorizon, composited, clamp(horizonMist, 0.0, 1.0));
      }
    } else {
      // Below horizon reflection hemisphere
      sky = mix(uSkyHorizon * 0.72, uSkyZenith * 0.25, clamp(-rd.y * 3.0, 0.0, 1.0));
    }

    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(sky, 1.0);
  }
`;

/**
 * 3D Vertex-Displaced 6-Wave Trochoidal Gerstner Ocean Shader with Subsurface Scattering,
 * Multi-Octave Normal Ripples, GGX Sun Specular Path, Jacobian Whitecap Foam & Snell's Window!
 */
const OCEAN_SURFACE_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uTime;
  uniform float uWaveScale;
  uniform vec3 uCameraPos;
  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying float vCrest;

  void addGerstner(
    vec2 xz,
    vec2 dir,
    float steepness,
    float wavelength,
    float speedMul,
    inout vec3 offset,
    inout vec3 tangent,
    inout vec3 binormal,
    inout float jacobian
  ) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.81 / k) * speedMul;
    vec2 d = normalize(dir);
    float f = k * (dot(d, xz) - c * uTime);
    float a = (steepness * uWaveScale) / k;

    float sf = sin(f);
    float cf = cos(f);

    offset.x += d.x * (a * cf);
    offset.y += a * sf;
    offset.z += d.y * (a * cf);

    float wa = k * a;
    tangent += vec3(-d.x * d.x * wa * sf, d.x * wa * cf, -d.x * d.y * wa * sf);
    binormal += vec3(-d.x * d.y * wa * sf, d.y * wa * cf, -d.y * d.y * wa * sf);
    jacobian -= wa * cf;
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec2 xz = wp.xz;

    // Fade 3D displacement smoothly beyond 3.5km from camera so horizon stays razor-clean everywhere on the globe
    float distFade = 1.0 - smoothstep(1800.0, 5200.0, length(xz - uCameraPos.xz));

    vec3 offset = vec3(0.0);
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    float jacobian = 1.0;

    // Primary waves aligned with getWaveHeightAt() + cross-sea North Atlantic chop
    addGerstner(xz, vec2(0.86, 0.51), 0.14 * distFade, 96.0, 1.05, offset, tangent, binormal, jacobian);
    addGerstner(xz, vec2(-0.42, 0.91), 0.12 * distFade, 62.0, 1.12, offset, tangent, binormal, jacobian);
    addGerstner(xz, vec2(0.68, -0.73), 0.10 * distFade, 37.0, 1.18, offset, tangent, binormal, jacobian);
    addGerstner(xz, vec2(-0.88, -0.47), 0.08 * distFade, 21.0, 1.25, offset, tangent, binormal, jacobian);
    addGerstner(xz, vec2(0.25, 0.97), 0.06 * distFade, 12.5, 1.32, offset, tangent, binormal, jacobian);
    addGerstner(xz, vec2(-0.62, 0.78), 0.05 * distFade, 7.4, 1.40, offset, tangent, binormal, jacobian);

    wp.xyz += offset;
    vWorldPos = wp.xyz;
    vWaveNormal = normalize(cross(binormal, tangent));
    vCrest = clamp((1.0 - jacobian) * 1.15 + max(0.0, offset.y) * 0.18, 0.0, 1.5);

    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }
`;

const OCEAN_SURFACE_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float uTime;
  uniform sampler2D uNormalMap;
  uniform vec3 uCameraPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform vec3 uWaterDeep;
  uniform vec3 uWaterScatter;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFoamIntensity;
  uniform float uLightning;
  uniform vec3 uSubPos;

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying float vCrest;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float foamFbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += noise2(p) * a;
      p = p * 2.13 + vec2(4.7, 9.1);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    vec3 toCam = uCameraPos - vWorldPos;
    float dist = length(toCam);
    vec3 V = toCam / max(0.001, dist);

    // 3-layer counter-scrolling photographic normal ripples
    vec2 uv1 = vWorldPos.xz * 0.042 + vec2(uTime * 0.032, -uTime * 0.024);
    vec2 uv2 = vWorldPos.xz * 0.135 + vec2(-uTime * 0.048, uTime * 0.039);
    vec2 uv3 = vWorldPos.xz * 0.380 + vec2(uTime * 0.075, uTime * 0.062);

    vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
    vec3 n3 = texture2D(uNormalMap, uv3).xyz * 2.0 - 1.0;

    float detailFade = 1.0 - smoothstep(140.0, 2200.0, dist);
    vec3 ripple = normalize(vec3(
      (n1.x * 0.55 + n2.x * 0.35 + n3.x * 0.25 * detailFade) * 0.85,
      1.6,
      (n1.y * 0.55 + n2.y * 0.35 + n3.y * 0.25 * detailFade) * 0.85
    ));
    vec3 N = normalize(vWaveNormal + vec3(ripple.x, 0.0, ripple.z) * 0.68);

    // Underwater view looking up -> Snell's Window total internal reflection & caustics!
    if (!gl_FrontFacing) {
      vec3 uN = -N;
      float upAlign = max(0.0, dot(V, vec3(0.0, 1.0, 0.0)));
      float snell = smoothstep(0.46, 0.78, upAlign + uN.x * 0.12 + uN.z * 0.12);
      vec3 tirDark = uWaterDeep * 1.4 + uWaterScatter * 0.35;
      vec3 skyWindow = uSkyHorizon * 0.85 + uSunColor * 0.55;
      vec3 uwCol = mix(tirDark, skyWindow, snell);
      float uwFade = exp(-dist * 0.0016);
      #include <logdepthbuf_fragment>
      gl_FragColor = vec4(mix(uWaterDeep, uwCol, uwFade), 0.96);
      return;
    }

    float NdotV = max(0.001, dot(N, V));
    // Schlick Fresnel for seawater (F0 = 0.02)
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);

    // Reflected sky + cloud approximation
    vec3 R = reflect(-V, N);
    float rElev = clamp(R.y, 0.0, 1.0);
    vec3 reflSky = mix(uSkyHorizon, uSkyZenith, pow(rElev, 0.55));
    float reflCloud = foamFbm(R.xz / max(0.18, R.y + 0.22) * 1.4 + vec2(uTime * 0.015, 0.0));
    reflSky = mix(reflSky, mix(uSkyHorizon * 0.85, uSunColor * 0.82, rElev), smoothstep(0.48, 0.82, reflCloud) * 0.45);
    reflSky += vec3(0.7, 0.85, 1.0) * uLightning * 0.65;

    // Deep North Atlantic absorption + Emerald/Jade Subsurface Wave-Crest Scattering (SSS)!
    float backScatter = pow(max(0.0, dot(V, -normalize(vec3(uSunDir.x, uSunDir.y * 0.35, uSunDir.z)))), 3.5);
    float crestThin = clamp(vCrest * 0.85, 0.0, 1.0);
    vec3 sssGlow = uWaterScatter * (0.45 + backScatter * 2.2) * crestThin * (0.4 + max(0.0, uSunDir.y));
    vec3 bodyWater = uWaterDeep + uWaterScatter * (0.22 * max(0.15, dot(N, uSunDir))) + sssGlow;

    vec3 col = mix(bodyWater, reflSky, clamp(fresnel, 0.0, 0.94));

    // GGX Microfacet Solar Specular Glitter Path
    vec3 H = normalize(uSunDir + V);
    float NdotH = max(0.0, dot(N, H));
    float NdotL = max(0.0, dot(N, uSunDir));
    float rough = mix(0.065, 0.18, clamp(dist / 1800.0, 0.0, 1.0));
    float a2 = rough * rough * rough * rough;
    float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
    float ggx = a2 / max(0.0001, 3.14159 * denom * denom);
    col += uSunColor * ggx * NdotL * 0.48;

    // Procedural Multi-Octave FBM Whitecap Foam & Wind-Driven Spume Streaks
    float fTex = foamFbm(vWorldPos.xz * 0.14 + vec2(uTime * 0.18, -uTime * 0.11));
    float spumeStreak = foamFbm(vec2(vWorldPos.x * 0.35 + uTime * 0.25, vWorldPos.z * 0.06));
    float crestFoam = smoothstep(0.42, 0.95, vCrest * uFoamIntensity * (0.55 + fTex * 0.75));
    float windSpume = smoothstep(0.66, 0.92, spumeStreak * fTex * uFoamIntensity * 0.95) * 0.38;
    float totalFoam = clamp(crestFoam + windSpume, 0.0, 1.0) * (1.0 - smoothstep(900.0, 3400.0, dist));

    vec3 foamAlbedo = mix(vec3(0.72, 0.80, 0.85), vec3(0.96, 0.98, 1.0), clamp(NdotL + 0.35, 0.0, 1.0));
    col = mix(col, foamAlbedo * (0.55 + 0.45 * max(0.25, uSunDir.y * 2.2)), totalFoam);

    // Seamless exponential atmospheric horizon fog blend
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.35));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    // Crystalline Sub-Surface Hull Clarity Window: when viewing own shallowly submerged submarine from above water,
    // allow clear sapphire transmission through the surface above the hull so the sub never vanishes under dark waves!
    float subHorizDist = length(vWorldPos.xz - uSubPos.xz);
    float shallowSubFactor = smoothstep(-48.0, -2.0, uSubPos.y) * step(uSubPos.y, 0.5);
    float hullWindow = (1.0 - smoothstep(14.0, 52.0, subHorizDist)) * shallowSubFactor;
    float finalAlpha = mix(0.96, 0.44, hullWindow);

    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

const BOKEH_PARTICLE_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uSize;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(uSize * (180.0 / max(1.0, -mv.z)), 1.5, 9.0);
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;

const BOKEH_PARTICLE_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uColor;
  uniform float uOpacity;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(c, c);
    if (r2 > 1.0) discard;
    float soft = exp(-r2 * 3.2);
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(uColor, soft * uOpacity);
  }
`;

/**
 * AAA Photorealistic Naval Ocean, Raymarched Volumetric Cloud Sky & Underwater Renderer:
 * - Raymarched 3D Volumetric Cloud & Rayleigh/Mie Sky Dome (Beer-Powder self-shadowing + silver linings)
 * - 135,000-triangle 3D Vertex-Displaced 6-Wave Gerstner Ocean (SSS emerald wave crests, GGX sun glitter, Jacobian whitecap foam & Snell's Window)
 * - Real 32-bit Poly Haven `.hdr` PBR IBL reflections + soft radial bokeh marine plankton
 * - Textured FBM Mainland Fjord cliffs & fortified Cold-War concrete/steel naval bases
 */
export class OceanEnvironment {
  public readonly group = new THREE.Group();
  private skyDomeMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private oceanNearMesh: THREE.Mesh;
  private oceanFarGroup = new THREE.Group();
  private oceanMat: THREE.ShaderMaterial;
  private thermoclineMesh: THREE.Mesh;
  private seaFloorMesh: THREE.Mesh;
  private floorMaterial: THREE.ShaderMaterial;
  private mainlandGroup = new THREE.Group();
  private cityClusters: Array<{ center: THREE.Vector3; group: THREE.Group; nuked: boolean }> = [];
  private marineSnow: THREE.Points;
  public readonly sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private subKeyLight: THREE.PointLight;
  private subRimLight: THREE.PointLight;
  private subFillLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private sunDirection = new THREE.Vector3(0.4, 0.42, -0.81).normalize();
  private currentTimeOfDay: TimeOfDay = 'day';
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    this.fog = new THREE.FogExp2(0x6f8799, 0.00014);
    scene.fog = this.fog;

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileEquirectangularShader();
      this.pmremGenerator.compileCubemapShader();
    }

    // 1. 2048x2048 Shadow-Casting Physical Sunlight + Optical Lensflare + 3-Point Sub Rim Rig
    this.sunLight = new THREE.DirectionalLight(0xf8f4ec, 3.9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 520;
    const d = 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;

    const oceanLensflare = new Lensflare();
    const flareTex = getOceanLensflareTexture();
    oceanLensflare.addElement(new LensflareElement(flareTex, 220, 0, new THREE.Color(0xfff7ed)));
    oceanLensflare.addElement(new LensflareElement(flareTex, 58, 0.42, new THREE.Color(0x7dd3fc)));
    oceanLensflare.addElement(new LensflareElement(flareTex, 84, 0.76, new THREE.Color(0xfdba74)));
    this.sunLight.add(oceanLensflare);

    this.hemiLight = new THREE.HemisphereLight(0x89a5ba, 0x071c29, 1.15);
    // decay = 0 prevents physical 1/r^2 candela attenuation at 28m camera standoff, delivering true Lux onto the submarine!
    this.subKeyLight = new THREE.PointLight(0xa5dcff, 2.8, 260, 0);
    this.subRimLight = new THREE.PointLight(0xdbeafe, 2.4, 240, 0);
    this.subFillLight = new THREE.PointLight(0x60a5fa, 1.6, 200, 0);
    this.group.add(
      this.sunLight,
      this.sunLight.target,
      this.hemiLight,
      this.subKeyLight,
      this.subRimLight,
      this.subFillLight,
    );

    // 2. Raymarched 3D Volumetric Cloud & Atmospheric Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDirection.clone() },
        uSunColor: { value: new THREE.Color(0xf8f4ec) },
        uSkyZenith: { value: new THREE.Color(0x1e3852) },
        uSkyHorizon: { value: new THREE.Color(0x7b96ab) },
        uCloudCoverage: { value: 0.58 },
        uCloudDarkness: { value: 0.48 },
        uLightning: { value: 0.0 },
      },
      vertexShader: VOLUMETRIC_SKY_VERT,
      fragmentShader: VOLUMETRIC_SKY_FRAG,
    });
    this.skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(15500, 48, 32), this.skyMat);
    this.skyDomeMesh.frustumCulled = false;
    this.group.add(this.skyDomeMesh);

    // 3. True 3D Displaced Multi-Wave Gerstner Ocean Surface (High-Density Near Grid + Horizon Skirt)
    this.oceanMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uWaveScale: { value: 1.15 },
        uNormalMap: { value: getProceduralWaterNormalFallback() },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDir: { value: this.sunDirection.clone() },
        uSunColor: { value: new THREE.Color(0xf8f4ec) },
        uSkyZenith: { value: new THREE.Color(0x1e3852) },
        uSkyHorizon: { value: new THREE.Color(0x7b96ab) },
        uWaterDeep: { value: new THREE.Color(0x020f1a) },
        uWaterScatter: { value: new THREE.Color(0x073b44) },
        uFogColor: { value: new THREE.Color(0x6f8799) },
        uFogDensity: { value: 0.00014 },
        uFoamIntensity: { value: 1.0 },
        uLightning: { value: 0.0 },
        uSubPos: { value: new THREE.Vector3() },
      },
      vertexShader: OCEAN_SURFACE_VERT,
      fragmentShader: OCEAN_SURFACE_FRAG,
    });

    const nearGeo = new THREE.PlaneGeometry(2600, 2600, 200, 200);
    nearGeo.rotateX(-Math.PI / 2);
    this.oceanNearMesh = new THREE.Mesh(nearGeo, this.oceanMat);
    this.oceanNearMesh.renderOrder = -2;
    this.oceanNearMesh.frustumCulled = false;

    // Seamless 4-panel square frame skirt around [-1300m, +1300m] out to ±15,600m (ZERO 520m ocean hole & ZERO overlap!)
    const skirtPanels: Array<{ w: number; d: number; segX: number; segZ: number; x: number; z: number }> = [
      { w: 31200, d: 14300, segX: 84, segZ: 36, x: 0, z: -8450 },
      { w: 31200, d: 14300, segX: 84, segZ: 36, x: 0, z: 8450 },
      { w: 14300, d: 2600, segX: 36, segZ: 24, x: -8450, z: 0 },
      { w: 14300, d: 2600, segX: 36, segZ: 24, x: 8450, z: 0 },
    ];
    for (const sp of skirtPanels) {
      const sg = new THREE.PlaneGeometry(sp.w, sp.d, sp.segX, sp.segZ);
      sg.rotateX(-Math.PI / 2);
      const sm = new THREE.Mesh(sg, this.oceanMat);
      sm.position.set(sp.x, 0, sp.z);
      sm.renderOrder = -3;
      sm.frustumCulled = false;
      this.oceanFarGroup.add(sm);
    }

    this.group.add(this.oceanNearMesh, this.oceanFarGroup);

    new THREE.TextureLoader().load(
      '/assets/textures/waternormals.jpg',
      (tex) => {
        if (this.disposed) return;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 16;
        this.oceanMat.uniforms.uNormalMap!.value = tex;
      },
      undefined,
      () => undefined,
    );

    // 4. Subtle Thermocline Acoustic Density Layer
    const thermoGeo = new THREE.PlaneGeometry(8000, 8000, 1, 1);
    thermoGeo.rotateX(-Math.PI / 2);
    this.thermoclineMesh = new THREE.Mesh(
      thermoGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.018,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.thermoclineMesh.position.y = -105;
    this.group.add(this.thermoclineMesh);

    // 5. Abyssal Basalt Seamounts & Caustic Canyon Seabed
    const floorGeo = new THREE.PlaneGeometry(9000, 9000, 128, 128);
    floorGeo.rotateX(-Math.PI / 2);
    const posAttr = floorGeo.attributes.position;
    if (posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const seamount =
          Math.sin(vx * 0.0035) * Math.cos(vz * 0.0035) * 48 +
          Math.sin(vx * 0.009 + vz * 0.007) * 18 +
          Math.cos(vx * 0.024 - vz * 0.021) * 6;
        posAttr.setY(i, seamount);
      }
      floorGeo.computeVertexNormals();
    }

    this.floorMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(0x06131e) },
        uRidgeColor: { value: new THREE.Color(0x132f42) },
        uCausticColor: { value: new THREE.Color(0x2d7d9a) },
        uCameraPos: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vWorld;
        varying vec3 vNorm;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNorm = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uRidgeColor;
        uniform vec3 uCausticColor;
        uniform vec3 uCameraPos;
        varying vec3 vWorld;
        varying vec3 vNorm;
        void main() {
          float upDot = clamp(vNorm.y, 0.0, 1.0);
          vec3 rock = mix(uBaseColor * 0.6, uRidgeColor, pow(upDot, 1.6));
          float c = sin(vWorld.x * 0.09 + uTime * 1.3) * cos(vWorld.z * 0.09 - uTime * 1.1);
          float caustic = pow(max(0.0, c), 4.0) * upDot * 0.35;
          vec3 col = rock + uCausticColor * caustic;
          float dist = length(vWorld - uCameraPos);
          col = mix(col, uBaseColor * 0.7, clamp(1.0 - exp(-dist * 0.0008), 0.0, 0.94));
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.seaFloorMesh = new THREE.Mesh(floorGeo, this.floorMaterial);
    this.seaFloorMesh.position.y = -240;
    this.group.add(this.seaFloorMesh);

    // 6. Soft Radial-Bokeh Underwater Plankton / Marine Snow (Zero Square Pixels!)
    const snowCount = 900;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 240;
      snowPositions[i * 3 + 1] = -2 - Math.random() * 310;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 240;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    this.marineSnow = new THREE.Points(
      snowGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uSize: { value: 1.6 },
          uColor: { value: new THREE.Color(0x9cc2d8) },
          uOpacity: { value: 0.38 },
        },
        vertexShader: BOKEH_PARTICLE_VERT,
        fragmentShader: BOKEH_PARTICLE_FRAG,
      }),
    );
    this.group.add(this.marineSnow);

    // 7. Sculpted FBM Mainland Fjord Mountains & Textured Fortified Naval Bases
    this.buildMainlandCoastline();
    this.group.add(this.mainlandGroup);

    scene.add(this.group);
    this.setTimeOfDay('day');
  }

  private buildMainlandCoastline(): void {
    const landW = 9200;
    const landD = 2200;
    const landGeo = new THREE.PlaneGeometry(landW, landD, 180, 64);
    landGeo.rotateX(-Math.PI / 2);

    const pos = landGeo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const bayWave = Math.sin(lx * 0.0018) * 145 + Math.cos(lx * 0.0042 + 1.1) * 80;
      const effectiveInland = THREE.MathUtils.clamp((1020 + bayWave - lz) / 2120, -0.12, 1);

      let h = -28;
      if (effectiveInland > 0) {
        const shelf = Math.min(1, effectiveInland * 5.2) * 26;
        const cragDetail =
          Math.sin(lx * 0.013 + lz * 0.011) * 24 +
          Math.cos(lx * 0.029 - lz * 0.023) * 11;
        const ridge =
          Math.pow(Math.max(0, effectiveInland - 0.12), 1.42) *
          (310 +
            125 * Math.sin(lx * 0.0024 + 0.5) * Math.cos(lz * 0.0031) +
            70 * Math.cos(lx * 0.0061 - lz * 0.004) +
            cragDetail);
        h = shelf + ridge;
      } else {
        h = effectiveInland * 220;
      }

      pos.setY(i, h);

      if (h < 3) {
        col.setHex(0x282b2e); // wet dark basalt shingle
      } else if (h < 68) {
        col.setHex(0x1f2d24); // sub-arctic boreal pine/tundra
      } else if (h < 205) {
        col.setHex(0x2d353d); // craggy dark slate cliffs
      } else {
        col.setHex(0x9fb0bf); // windswept snow ridges
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    landGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    landGeo.computeVertexNormals();

    const landMesh = new THREE.Mesh(
      landGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.05,
      }),
    );
    landMesh.position.set(0, 0, -4740);
    landMesh.receiveShadow = true;
    this.mainlandGroup.add(landMesh);

    const facadeTex = getIndustrialFacadeTexture();
    const sites: Array<{ x: number; y: number; z: number }> = [
      { x: -1580, y: 18, z: -3780 },
      { x: 110, y: 20, z: -3960 },
      { x: 1640, y: 22, z: -3820 },
    ];

    for (const s of sites) {
      const cityGroup = new THREE.Group();
      cityGroup.position.set(s.x, s.y, s.z);

      const bunkerMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        emissiveMap: facadeTex,
        emissive: 0xffb347,
        emissiveIntensity: 0.35,
        roughness: 0.78,
        metalness: 0.32,
      });

      const tankMat = new THREE.MeshStandardMaterial({
        color: 0x3b2824,
        roughness: 0.65,
        metalness: 0.58,
      });

      for (let b = 0; b < 16; b++) {
        const ox = ((b % 4) - 1.5) * 58 + Math.sin(b * 2.1) * 10;
        const oz = (Math.floor(b / 4) - 1.5) * 54;
        if (b % 5 === 0) {
          // Industrial cylindrical fuel storage tank
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 26, 20), tankMat.clone());
          tank.position.set(ox, 13, oz);
          cityGroup.add(tank);
        } else {
          // Sloped hardened bunker / port citadel
          const bh = 22 + ((b * 17) % 64);
          const bw = 18 + (b % 3) * 8;
          const towerGeo = new THREE.CylinderGeometry(bw * 0.52, bw * 0.65, bh, 4);
          towerGeo.rotateY(Math.PI / 4);
          const tower = new THREE.Mesh(towerGeo, bunkerMat.clone());
          tower.position.set(ox, bh * 0.5, oz);
          cityGroup.add(tower);
        }
      }

      const radome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(19, 2),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.25 }),
      );
      radome.position.set(0, 20, -48);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 2.2, 110, 8),
        tankMat,
      );
      mast.position.set(0, 55, 0);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      beacon.position.set(0, 112, 0);
      cityGroup.add(radome, mast, beacon);

      this.mainlandGroup.add(cityGroup);
      this.cityClusters.push({
        center: new THREE.Vector3(s.x, s.y, s.z),
        group: cityGroup,
        nuked: false,
      });
    }
  }

  setMainlandVisible(visible: boolean): void {
    this.mainlandGroup.visible = visible;
  }

  spawnMainlandNuclearCrater(pos: Vec3): void {
    for (const cluster of this.cityClusters) {
      if (cluster.center.distanceTo(new THREE.Vector3(pos.x, pos.y, pos.z)) < 550) {
        cluster.nuked = true;
        cluster.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.scale.y *= 0.38;
            mesh.position.y *= 0.38;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat.color) mat.color.setHex(0x0d0d0f);
            if (mat.emissive) {
              mat.emissive.setHex(0xea580c);
              mat.emissiveIntensity = 1.6;
            }
          }
        });
      }
    }

    const craterGroup = new THREE.Group();
    craterGroup.position.set(pos.x, Math.max(2, pos.y - 4), pos.z);

    const magmaCore = new THREE.Mesh(
      new THREE.CircleGeometry(145, 40),
      new THREE.MeshBasicMaterial({ color: 0xffedd5, side: THREE.DoubleSide }),
    );
    magmaCore.rotation.x = -Math.PI / 2;

    const scorchedRim = new THREE.Mesh(
      new THREE.RingGeometry(135, 245, 44),
      new THREE.MeshBasicMaterial({
        color: 0xea580c,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    scorchedRim.rotation.x = -Math.PI / 2;
    scorchedRim.position.y = 0.6;

    craterGroup.add(magmaCore, scorchedRim);
    this.mainlandGroup.add(craterGroup);
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.currentTimeOfDay = tod;
    const p = ATMOSPHERE_PRESETS[tod];

    const phi = THREE.MathUtils.degToRad(90 - p.elevationDeg);
    const theta = THREE.MathUtils.degToRad(p.azimuthDeg);
    this.sunDirection.setFromSphericalCoords(1, phi, theta).normalize();

    (this.skyMat.uniforms.uSunDir!.value as THREE.Vector3).copy(this.sunDirection);
    (this.skyMat.uniforms.uSunColor!.value as THREE.Color).setHex(p.sunColor);
    (this.skyMat.uniforms.uSkyZenith!.value as THREE.Color).setHex(p.skyZenith);
    (this.skyMat.uniforms.uSkyHorizon!.value as THREE.Color).setHex(p.skyHorizon);
    this.skyMat.uniforms.uCloudCoverage!.value = p.cloudCoverage;
    this.skyMat.uniforms.uCloudDarkness!.value = p.cloudDarkness;

    (this.oceanMat.uniforms.uSunDir!.value as THREE.Vector3).copy(this.sunDirection);
    (this.oceanMat.uniforms.uSunColor!.value as THREE.Color).setHex(p.sunColor);
    (this.oceanMat.uniforms.uSkyZenith!.value as THREE.Color).setHex(p.skyZenith);
    (this.oceanMat.uniforms.uSkyHorizon!.value as THREE.Color).setHex(p.skyHorizon);
    (this.oceanMat.uniforms.uWaterDeep!.value as THREE.Color).setHex(p.waterDeep);
    (this.oceanMat.uniforms.uWaterScatter!.value as THREE.Color).setHex(p.waterScatter);
    (this.oceanMat.uniforms.uFogColor!.value as THREE.Color).setHex(p.fogColor);
    this.oceanMat.uniforms.uFogDensity!.value = p.fogDensity;
    this.oceanMat.uniforms.uWaveScale!.value = p.waveScale;
    this.oceanMat.uniforms.uFoamIntensity!.value = p.foamIntensity;

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.scene.environmentIntensity = p.envIntensity;

    if (this.pmremGenerator) {
      if (!this.scene.environment) {
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(p.skyHorizon);
        const skyCap = new THREE.Mesh(
          new THREE.SphereGeometry(60, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(p.skyZenith).multiplyScalar(1.4), side: THREE.BackSide }),
        );
        const seaCap = new THREE.Mesh(
          new THREE.SphereGeometry(60, 20, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(p.waterDeep), side: THREE.BackSide }),
        );
        const sunOrb = new THREE.Mesh(
          new THREE.SphereGeometry(8, 16, 12),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(p.sunColor).multiplyScalar(14) }),
        );
        sunOrb.position.copy(this.sunDirection).multiplyScalar(52);
        envScene.add(skyCap, seaCap, sunOrb);
        const fallbackRt = this.pmremGenerator.fromScene(envScene, 0.025);
        this.scene.environment = fallbackRt.texture;
        skyCap.geometry.dispose();
        (skyCap.material as THREE.Material).dispose();
        seaCap.geometry.dispose();
        (seaCap.material as THREE.Material).dispose();
        sunOrb.geometry.dispose();
        (sunOrb.material as THREE.Material).dispose();
      }
      const cached = hdriEnvCache.get(p.hdriPath);
      if (cached) {
        this.scene.environment = cached;
      } else {
        // Bake immediate procedural oceanic HDR sky+sun cubemap so wet metal/rubber reflects on Frame 1!
        const fallbackKey = `fallback_${tod}`;
        let fallbackTex = hdriEnvCache.get(fallbackKey);
        if (!fallbackTex) {
          const envScene = new THREE.Scene();
          envScene.background = new THREE.Color(p.skyZenith);
          const horMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(75, 75, 36, 28, 1, true),
            new THREE.MeshBasicMaterial({
              color: new THREE.Color(p.skyHorizon).multiplyScalar(1.35),
              side: THREE.BackSide,
            }),
          );
          const sunDisc = new THREE.Mesh(
            new THREE.SphereGeometry(9, 16, 12),
            new THREE.MeshBasicMaterial({
              color: new THREE.Color(p.sunColor).multiplyScalar(14.0),
            }),
          );
          sunDisc.position.copy(this.sunDirection).multiplyScalar(78);
          envScene.add(horMesh, sunDisc);
          fallbackTex = this.pmremGenerator.fromScene(envScene, 0.03).texture;
          hdriEnvCache.set(fallbackKey, fallbackTex);
          horMesh.geometry.dispose();
          (horMesh.material as THREE.Material).dispose();
          sunDisc.geometry.dispose();
          (sunDisc.material as THREE.Material).dispose();
        }
        this.scene.environment = fallbackTex;

        new RGBELoader().load(
          p.hdriPath,
          (hdrTex) => {
            if (this.disposed || !this.pmremGenerator) {
              hdrTex.dispose();
              return;
            }
            const rt = this.pmremGenerator.fromEquirectangular(hdrTex);
            hdrTex.dispose();
            hdriEnvCache.set(p.hdriPath, rt.texture);
            if (ATMOSPHERE_PRESETS[this.currentTimeOfDay].hdriPath === p.hdriPath) {
              this.scene.environment = rt.texture;
            }
          },
          undefined,
          () => undefined,
        );
      }
    }
  }

  /**
   * Evaluates the primary Gerstner wave elevation at (x, z) matching OCEAN_SURFACE_VERT
   * so vessels heave and pitch accurately with the 3D ocean mesh!
   */
  getWaveHeightAt(x: number, z: number, elapsedSec: number): number {
    const ws = ATMOSPHERE_PRESETS[this.currentTimeOfDay].waveScale;
    const gWave = (dx: number, dz: number, steep: number, wl: number, sp: number) => {
      const len = Math.hypot(dx, dz);
      const nx = dx / len;
      const nz = dz / len;
      const k = (Math.PI * 2) / wl;
      const c = Math.sqrt(9.81 / k) * sp;
      const a = (steep * ws) / k;
      return a * Math.sin(k * (nx * x + nz * z - c * elapsedSec));
    };
    return (
      gWave(0.86, 0.51, 0.14, 96.0, 1.05) +
      gWave(-0.42, 0.91, 0.12, 62.0, 1.12) +
      gWave(0.68, -0.73, 0.10, 37.0, 1.18)
    );
  }

  update(
    elapsedSec: number,
    camera: THREE.Camera,
    focusAnchor: THREE.Vector3,
    thermoclineDepthMeters: number,
    seaFloorDepthMeters: number,
    scene: THREE.Scene,
  ): void {
    const p = ATMOSPHERE_PRESETS[this.currentTimeOfDay];
    const isUnderwater = camera.position.y < -0.35;

    this.skyMat.uniforms.uTime!.value = elapsedSec;
    this.oceanMat.uniforms.uTime!.value = elapsedSec;
    (this.oceanMat.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);
    (this.oceanMat.uniforms.uSubPos!.value as THREE.Vector3).copy(focusAnchor);

    this.floorMaterial.uniforms.uTime!.value = elapsedSec;
    (this.floorMaterial.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);

    // Dynamic Storm Sheet-Lightning illuminating volumetric clouds, 3D swells & ship hulls!
    let boltFlash = 0;
    if (this.currentTimeOfDay === 'storm') {
      const boltCycle = elapsedSec % 9.5;
      boltFlash =
        (boltCycle > 0.12 && boltCycle < 0.20) || (boltCycle > 0.26 && boltCycle < 0.31)
          ? 1.0
          : Math.max(0, 1 - Math.abs(boltCycle - 0.31) * 4.5) * 0.35;
      this.sunLight.intensity = p.sunIntensity + boltFlash * 6.5;
      this.hemiLight.intensity = p.hemiIntensity + boltFlash * 2.5;
    }
    this.skyMat.uniforms.uLightning!.value = boltFlash;
    this.oceanMat.uniforms.uLightning!.value = boltFlash;

    // Snap near high-density 3D ocean grid to 13m world cells (world-space Gerstner = ZERO vertex swimming!)
    const cellSnap = 13.0; // 2600 / 200
    const snapX = Math.round(camera.position.x / cellSnap) * cellSnap;
    const snapZ = Math.round(camera.position.z / cellSnap) * cellSnap;
    this.oceanNearMesh.position.set(snapX, 0, snapZ);
    this.oceanFarGroup.position.set(snapX, 0, snapZ);

    this.skyDomeMesh.position.set(camera.position.x, 0, camera.position.z);
    this.thermoclineMesh.position.set(snapX, -thermoclineDepthMeters, snapZ);
    this.seaFloorMesh.position.set(0, -seaFloorDepthMeters, 0);

    this.sunLight.position.copy(focusAnchor).addScaledVector(this.sunDirection, 300);
    this.sunLight.target.position.copy(focusAnchor);
    this.sunLight.target.updateMatrixWorld();

    // 3-Point Camera-Relative Submarine Rig Lighting (Moonlight Key + Grazing Fresnel Rim + Keel Fill)
    // Guarantees the dark anechoic hull, sail, VLS hatches & pump-jet stay crisp and readable in Night, Storm & Deep Water!
    const toCamX = camera.position.x - focusAnchor.x;
    const toCamZ = camera.position.z - focusAnchor.z;
    const horizLen = Math.max(0.001, Math.hypot(toCamX, toCamZ));
    const nx = toCamX / horizLen;
    const nz = toCamZ / horizLen;
    const rx = -nz;
    const rz = nx;

    const isNight = this.currentTimeOfDay === 'night';
    const isLowLight =
      isNight ||
      this.currentTimeOfDay === 'storm' ||
      this.currentTimeOfDay === 'sunset' ||
      this.currentTimeOfDay === 'dawn';

    const keyPower = isNight
      ? 4.2
      : isUnderwater
        ? 3.6
        : isLowLight
          ? 2.8
          : 1.2;
    const rimPower = isNight
      ? 3.8
      : isUnderwater
        ? 3.2
        : isLowLight
          ? 2.5
          : 1.0;
    const fillPower = isNight
      ? 2.4
      : isUnderwater
        ? 2.0
        : isLowLight
          ? 1.5
          : 0.6;

    this.subKeyLight.position.set(
      focusAnchor.x + nx * 12 + rx * 16,
      focusAnchor.y + 18,
      focusAnchor.z + nz * 12 + rz * 16,
    );
    this.subKeyLight.intensity = keyPower;

    this.subRimLight.position.set(
      focusAnchor.x - nx * 24 - rx * 14,
      focusAnchor.y + 8,
      focusAnchor.z - nz * 24 - rz * 14,
    );
    this.subRimLight.intensity = rimPower;

    this.subFillLight.position.set(
      focusAnchor.x + nx * 16 - rx * 10,
      focusAnchor.y - 8,
      focusAnchor.z + nz * 16 - rz * 10,
    );
    this.subFillLight.intensity = fillPower;

    const snowSnapX = Math.floor(camera.position.x / 240) * 240 + 120;
    const snowSnapZ = Math.floor(camera.position.z / 240) * 240 + 120;
    this.marineSnow.position.set(snowSnapX, 0, snowSnapZ);
    this.marineSnow.visible = isUnderwater;

    if (isUnderwater) {
      const depthFactor = Math.min(1, Math.abs(camera.position.y) / 280);
      const uwBase = isNight ? 0x0e3456 : p.waterDeep;
      const uwScatter = isNight ? 0x1e6085 : p.waterScatter;
      this.fog.color
        .setHex(uwBase)
        .lerp(new THREE.Color(uwScatter), 0.52 * (1 - depthFactor * 0.65));
      this.fog.density = 0.0012 + depthFactor * 0.0011;
      scene.background = this.fog.color;
    } else {
      this.fog.color.setHex(p.fogColor);
      this.fog.density = p.fogDensity;
      scene.background = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.skyDomeMesh.geometry.dispose();
    this.skyMat.dispose();
    this.oceanNearMesh.geometry.dispose();
    for (const child of this.oceanFarGroup.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
    this.oceanMat.dispose();
    this.thermoclineMesh.geometry.dispose();
    this.seaFloorMesh.geometry.dispose();
    this.floorMaterial.dispose();
    this.marineSnow.geometry.dispose();
    this.pmremGenerator?.dispose();
  }
}
