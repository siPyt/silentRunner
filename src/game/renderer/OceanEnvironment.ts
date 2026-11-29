import * as THREE from 'three';
import type { TimeOfDay } from '@/types/game';

interface EnvironmentPalette {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  underwaterShallow: THREE.Color;
  underwaterDeep: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  ambientIntensity: number;
  sunElevationRad: number;
  waveScale: number;
}

const PALETTES: Record<TimeOfDay, EnvironmentPalette> = {
  dawn: {
    skyTop: new THREE.Color('#132d54'),
    skyHorizon: new THREE.Color('#f2946b'),
    underwaterShallow: new THREE.Color('#0d6380'),
    underwaterDeep: new THREE.Color('#031527'),
    sunColor: new THREE.Color('#ffbe8f'),
    sunIntensity: 2.8,
    ambientIntensity: 0.95,
    sunElevationRad: 0.2,
    waveScale: 1.0,
  },
  day: {
    skyTop: new THREE.Color('#0c4a82'),
    skyHorizon: new THREE.Color('#8cd3f0'),
    underwaterShallow: new THREE.Color('#087f96'),
    underwaterDeep: new THREE.Color('#031b33'),
    sunColor: new THREE.Color('#fffbeb'),
    sunIntensity: 3.2,
    ambientIntensity: 1.25,
    sunElevationRad: 0.78,
    waveScale: 1.0,
  },
  sunset: {
    skyTop: new THREE.Color('#1a1c4b'),
    skyHorizon: new THREE.Color('#fb7185'),
    underwaterShallow: new THREE.Color('#0e587a'),
    underwaterDeep: new THREE.Color('#030f21'),
    sunColor: new THREE.Color('#fdba74'),
    sunIntensity: 3.0,
    ambientIntensity: 0.9,
    sunElevationRad: 0.14,
    waveScale: 1.08,
  },
  night: {
    skyTop: new THREE.Color('#020617'),
    skyHorizon: new THREE.Color('#132e4f'),
    underwaterShallow: new THREE.Color('#083b59'),
    underwaterDeep: new THREE.Color('#020b18'),
    sunColor: new THREE.Color('#93c5fd'),
    sunIntensity: 1.35,
    ambientIntensity: 0.75,
    sunElevationRad: 0.52,
    waveScale: 0.95,
  },
  storm: {
    skyTop: new THREE.Color('#0f172a'),
    skyHorizon: new THREE.Color('#475569'),
    underwaterShallow: new THREE.Color('#0b4559'),
    underwaterDeep: new THREE.Color('#020e1c'),
    sunColor: new THREE.Color('#e2e8f0'),
    sunIntensity: 1.5,
    ambientIntensity: 0.85,
    sunElevationRad: 0.48,
    waveScale: 2.25,
  },
};

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  varying vec3 vWorldPos;
  varying vec3 vMacroNormal;
  varying float vCrestHeight;

  vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, pos) - c * uTime);
    float s = steepness * uWaveScale;
    float a = s / k;

    tangent += vec3(
      -d.x * d.x * s * sin(f),
      d.x * s * cos(f),
      -d.x * d.y * s * sin(f)
    );
    binormal += vec3(
      -d.x * d.y * s * sin(f),
      d.y * s * cos(f),
      -d.y * d.y * s * sin(f)
    );

    return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec2 xz = worldBase.xz;

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 offset = vec3(0.0);

    offset += gerstnerWave(xz, vec2(1.0, 0.35), 0.15, 72.0, 1.05, tangent, binormal);
    offset += gerstnerWave(xz, vec2(0.45, 0.9), 0.12, 38.0, 1.15, tangent, binormal);
    offset += gerstnerWave(xz, vec2(-0.65, 0.55), 0.09, 19.0, 1.25, tangent, binormal);
    offset += gerstnerWave(xz, vec2(0.2, -0.95), 0.06, 9.5, 1.4, tangent, binormal);

    vec3 displacedWorld = worldBase.xyz + offset;
    vWorldPos = displacedWorld;
    vMacroNormal = normalize(cross(binormal, tangent));
    vCrestHeight = offset.y;

    gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform vec3 uCameraPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uWaterShallow;
  uniform vec3 uWaterDeep;
  uniform float uUnderwater;

  varying vec3 vWorldPos;
  varying vec3 vMacroNormal;
  varying float vCrestHeight;

  // Procedural multi-octave capillary water ripples for razor-sharp close-up reflections
  float waveHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float waveNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(waveHash(i + vec2(0.0, 0.0)), waveHash(i + vec2(1.0, 0.0)), u.x),
      mix(waveHash(i + vec2(0.0, 1.0)), waveHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float rippleHeight(vec2 xz, float t) {
    float h = 0.0;
    h += waveNoise(xz * 0.26 + vec2(t * 0.85, -t * 0.55)) * 0.5;
    h += waveNoise(xz * 0.72 + vec2(-t * 1.25, t * 0.95)) * 0.25;
    h += waveNoise(xz * 1.85 + vec2(t * 1.8, t * 1.4)) * 0.125;
    return h;
  }

  vec3 computeFineNormal(vec2 xz, vec3 macroN, float dist) {
    // Attenuate high-frequency ripples in distance to prevent aliasing shimmer
    float detailFade = 1.0 - smoothstep(80.0, 950.0, dist);
    if (detailFade <= 0.01) return macroN;
    float eps = 0.28;
    float hC = rippleHeight(xz, uTime);
    float hX = rippleHeight(xz + vec2(eps, 0.0), uTime);
    float hZ = rippleHeight(xz + vec2(0.0, eps), uTime);
    vec3 microN = normalize(vec3((hC - hX) * 0.55 * detailFade, 1.0, (hC - hZ) * 0.55 * detailFade));
    return normalize(mix(macroN, normalize(macroN + vec3(microN.x, 0.0, microN.z)), 0.85));
  }

  void main() {
    float dist = length(uCameraPos - vWorldPos);
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    vec3 n = computeFineNormal(vWorldPos.xz, normalize(vMacroNormal), dist);

    // Lace foam pattern on wave crests
    float foamNoise = waveNoise(vWorldPos.xz * 0.35 + vec2(uTime * 0.3, -uTime * 0.2));
    float crestMask = smoothstep(0.48 * uWaveScale, 1.65 * uWaveScale, vCrestHeight + foamNoise * 0.38);

    if (uUnderwater > 0.5) {
      // Looking up from underwater: shimmering Snell's Window & turquoise refraction
      vec3 downNormal = -n;
      vec3 rayToSurface = normalize(vWorldPos - uCameraPos);
      float upDot = dot(rayToSurface, vec3(0.0, 1.0, 0.0) + downNormal * 0.22);
      float snellWindow = smoothstep(0.48, 0.76, upDot);

      vec3 refractedSky = mix(
        uWaterShallow * 0.72,
        uSkyHorizon * 1.05 + uSunColor * 0.32,
        snellWindow
      );
      float sunGlint = pow(max(0.0, dot(reflect(-uSunDir, downNormal), viewDir)), 64.0);
      vec3 col = refractedSky + uSunColor * sunGlint * 1.15 + vec3(crestMask * 0.22);

      float uwFog = 1.0 - exp(-dist * 0.0024);
      col = mix(col, uWaterShallow * 0.58, clamp(uwFog, 0.0, 1.0));
      gl_FragColor = vec4(col, 0.9);
      return;
    }

    // Above-water cinematic ocean shading with subsurface wave-crest glow & sharp sun glitter
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, n)), 4.5);
    fresnel = clamp(0.04 + 0.96 * fresnel, 0.0, 1.0);

    vec3 reflDir = reflect(-viewDir, n);
    vec3 skyReflect = mix(uSkyHorizon, uSkyTop, clamp(reflDir.y * 0.82 + 0.18, 0.0, 1.0));

    // Subsurface turquoise glow when sunlight back-lights wave crests
    float backLight = pow(clamp(dot(viewDir, -uSunDir), 0.0, 1.0), 3.0);
    float sss = clamp(vCrestHeight * 0.5 + 0.35, 0.0, 1.0) * (0.35 + backLight * 0.65);
    vec3 waterBody = mix(uWaterDeep, uWaterShallow * 1.35, sss);

    vec3 halfVec = normalize(uSunDir + viewDir);
    float broadSpec = pow(max(0.0, dot(n, halfVec)), 72.0) * 0.55;
    float tightGlitter = pow(max(0.0, dot(n, halfVec)), 420.0) * 3.2;

    vec3 color = mix(waterBody, skyReflect, fresnel * 0.82);
    color += uSunColor * (broadSpec + tightGlitter);

    // Crisp white seafoam lace on crests
    vec3 foamColor = mix(vec3(0.82, 0.92, 0.98), vec3(1.0), foamNoise);
    color = mix(color, foamColor, clamp(crestMask * 0.68, 0.0, 0.78));

    float horizonFog = 1.0 - exp(-dist * 0.00024);
    color = mix(color, uSkyHorizon, clamp(horizonFog, 0.0, 0.94));

    gl_FragColor = vec4(color, 0.96);
  }
`;

/**
 * Renders the dual-sided high-detail ocean surface, procedural PBR reflection environment,
 * underwater sun god-ray shafts, thermocline shimmer, seabed terrain, and submarine rim lights.
 */
export class OceanEnvironment {
  public readonly group = new THREE.Group();
  private nearOceanMesh: THREE.Mesh;
  private farOceanMesh: THREE.Mesh;
  private oceanMaterial: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private skyMaterial: THREE.ShaderMaterial;
  private thermoclineMesh: THREE.Mesh;
  private seaFloorMesh: THREE.Mesh;
  private marineSnow: THREE.Points;
  private godRaysGroup: THREE.Group;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private subSpotlight: THREE.PointLight;
  private subRimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private currentTimeOfDay: TimeOfDay = 'day';

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    this.fog = new THREE.FogExp2('#06425c', 0.0014);
    scene.fog = this.fog;

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileEquirectangularShader();
    }

    // Main Sunlight, Sky Hemisphere & Dedicated Submarine Key/Rim Lights so dark hulls gleam underwater
    this.sunLight = new THREE.DirectionalLight('#fffbeb', 3.0);
    this.sunLight.position.set(300, 450, 220);

    this.hemiLight = new THREE.HemisphereLight('#8cd3f0', '#06263d', 1.25);

    this.subSpotlight = new THREE.PointLight('#38bdf8', 2.4, 140, 1.2);
    this.subRimLight = new THREE.DirectionalLight('#67e8f9', 1.15);
    this.subRimLight.position.set(-140, 90, 160);

    this.group.add(this.sunLight, this.hemiLight, this.subSpotlight, this.subRimLight);

    // Sky Dome
    const skyGeo = new THREE.SphereGeometry(9500, 36, 24);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#0c4a82') },
        uHorizonColor: { value: new THREE.Color('#8cd3f0') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.3).normalize() },
        uSunColor: { value: new THREE.Color('#fffbeb') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.52));
          vec3 d = normalize(vDir);
          float sunDisc = smoothstep(0.9975, 0.9996, dot(d, uSunDir));
          float sunHalo = pow(max(0.0, dot(d, uSunDir)), 18.0) * 0.42;
          sky += uSunColor * (sunDisc * 3.2 + sunHalo);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.group.add(this.skyMesh);

    // Shared Dual-Sided Ocean ShaderMaterial
    this.oceanMaterial = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uWaveScale: { value: 1.0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.3).normalize() },
        uSunColor: { value: new THREE.Color('#fffbeb') },
        uSkyTop: { value: new THREE.Color('#0c4a82') },
        uSkyHorizon: { value: new THREE.Color('#8cd3f0') },
        uWaterShallow: { value: new THREE.Color('#087f96') },
        uWaterDeep: { value: new THREE.Color('#031b33') },
        uUnderwater: { value: 1.0 },
      },
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
    });

    // High-density inner ocean patch (fine vertex waves right around camera/sub) + wide outer horizon ocean
    const nearGeo = new THREE.PlaneGeometry(2400, 2400, 200, 200);
    nearGeo.rotateX(-Math.PI / 2);
    this.nearOceanMesh = new THREE.Mesh(nearGeo, this.oceanMaterial);
    this.nearOceanMesh.renderOrder = 2;

    const farGeo = new THREE.RingGeometry(1180, 11000, 96, 24);
    farGeo.rotateX(-Math.PI / 2);
    this.farOceanMesh = new THREE.Mesh(farGeo, this.oceanMaterial);
    this.farOceanMesh.renderOrder = 2;

    this.group.add(this.nearOceanMesh, this.farOceanMesh);

    // Volumetric Underwater Sun God-Ray Shafts
    this.godRaysGroup = new THREE.Group();
    const rayGeo = new THREE.ConeGeometry(16, 135, 12, 1, true);
    rayGeo.translate(0, -67.5, 0);
    for (let i = 0; i < 14; i++) {
      const rayMat = new THREE.MeshBasicMaterial({
        color: '#67e8f9',
        transparent: true,
        opacity: 0.042,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ray = new THREE.Mesh(rayGeo, rayMat);
      const angle = (i / 14) * Math.PI * 2;
      const radius = 25 + (i % 4) * 32;
      ray.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      ray.rotation.z = 0.16;
      ray.rotation.x = -0.12;
      ray.scale.set(0.7 + (i % 3) * 0.45, 1.0, 0.7 + (i % 3) * 0.45);
      this.godRaysGroup.add(ray);
    }
    this.group.add(this.godRaysGroup);

    // Subtle Thermocline Layer Plane
    const thermoGeo = new THREE.PlaneGeometry(8000, 8000, 1, 1);
    thermoGeo.rotateX(-Math.PI / 2);
    const thermoMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.038,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.thermoclineMesh = new THREE.Mesh(thermoGeo, thermoMat);
    this.thermoclineMesh.position.y = -105;
    this.group.add(this.thermoclineMesh);

    // Sculpted Seabed Bathymetry Terrain
    const floorGeo = new THREE.PlaneGeometry(10000, 10000, 80, 80);
    floorGeo.rotateX(-Math.PI / 2);
    const posAttr = floorGeo.attributes.position;
    if (posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const ridge =
          Math.sin(vx * 0.003) * Math.cos(vz * 0.003) * 22 +
          Math.sin(vx * 0.011 + vz * 0.008) * 6;
        posAttr.setY(i, ridge);
      }
      floorGeo.computeVertexNormals();
    }
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0e2439',
      roughness: 0.9,
      metalness: 0.08,
    });
    this.seaFloorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.seaFloorMesh.position.y = -420;
    this.group.add(this.seaFloorMesh);

    // Floating Underwater Marine Snow / Bioluminescent Plankton
    const snowCount = 1100;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 280;
      snowPositions[i * 3 + 1] = -Math.random() * 340;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 280;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: '#bae6fd',
      size: 0.55,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.marineSnow = new THREE.Points(snowGeo, snowMat);
    this.group.add(this.marineSnow);

    scene.add(this.group);
    this.setTimeOfDay('day');
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.currentTimeOfDay = tod;
    const p = PALETTES[tod];
    // Place sun slightly ahead-starboard in -Z North sky so hulls & waves catch dramatic rim highlights
    const sunDir = new THREE.Vector3(
      Math.cos(p.sunElevationRad) * 0.58,
      Math.sin(p.sunElevationRad),
      -Math.cos(p.sunElevationRad) * 0.81,
    ).normalize();

    this.sunLight.position.copy(sunDir).multiplyScalar(700);
    this.sunLight.color.copy(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.copy(p.skyHorizon);
    this.hemiLight.groundColor.copy(p.underwaterShallow);
    this.hemiLight.intensity = p.ambientIntensity;

    this.oceanMaterial.uniforms.uWaveScale!.value = p.waveScale;
    (this.oceanMaterial.uniforms.uSunDir!.value as THREE.Vector3).copy(sunDir);
    (this.oceanMaterial.uniforms.uSunColor!.value as THREE.Color).copy(p.sunColor);
    (this.oceanMaterial.uniforms.uSkyTop!.value as THREE.Color).copy(p.skyTop);
    (this.oceanMaterial.uniforms.uSkyHorizon!.value as THREE.Color).copy(p.skyHorizon);
    (this.oceanMaterial.uniforms.uWaterShallow!.value as THREE.Color).copy(p.underwaterShallow);
    (this.oceanMaterial.uniforms.uWaterDeep!.value as THREE.Color).copy(p.underwaterDeep);

    (this.skyMaterial.uniforms.uTopColor!.value as THREE.Color).copy(p.skyTop);
    (this.skyMaterial.uniforms.uHorizonColor!.value as THREE.Color).copy(p.skyHorizon);
    (this.skyMaterial.uniforms.uSunDir!.value as THREE.Vector3).copy(sunDir);
    (this.skyMaterial.uniforms.uSunColor!.value as THREE.Color).copy(p.sunColor);

    this.rebuildEnvironmentMap(p);
  }

  private rebuildEnvironmentMap(p: EnvironmentPalette): void {
    if (!this.pmremGenerator) return;
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uTop: { value: p.skyTop },
          uMid: { value: p.skyHorizon },
          uBot: { value: p.underwaterShallow },
        },
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop;
          uniform vec3 uMid;
          uniform vec3 uBot;
          varying vec3 vPos;
          void main() {
            vec3 col = vPos.y >= 0.0
              ? mix(uMid, uTop, pow(vPos.y, 0.5))
              : mix(uMid * 0.65, uBot, clamp(-vPos.y * 1.5, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    envScene.add(envSky);

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = this.pmremGenerator.fromScene(envScene, 0.03);
    this.scene.environment = this.envRenderTarget.texture;
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();
  }

  getWaveHeightAt(x: number, z: number, elapsedSec: number): number {
    const scale = PALETTES[this.currentTimeOfDay].waveScale;
    const w1 = this.sampleWaveY(x, z, 1.0, 0.35, 0.15 * scale, 72.0, 1.05, elapsedSec);
    const w2 = this.sampleWaveY(x, z, 0.45, 0.9, 0.12 * scale, 38.0, 1.15, elapsedSec);
    const w3 = this.sampleWaveY(x, z, -0.65, 0.55, 0.09 * scale, 19.0, 1.25, elapsedSec);
    return w1 + w2 + w3;
  }

  private sampleWaveY(
    x: number,
    z: number,
    dx: number,
    dz: number,
    steepness: number,
    wavelength: number,
    speed: number,
    time: number,
  ): number {
    const len = Math.hypot(dx, dz) || 1;
    const ndx = dx / len;
    const ndz = dz / len;
    const k = (Math.PI * 2) / wavelength;
    const c = Math.sqrt(9.8 / k) * speed;
    const f = k * (ndx * x + ndz * z - c * time);
    const a = steepness / k;
    return a * Math.sin(f);
  }

  update(
    elapsedSec: number,
    camera: THREE.Camera,
    focusAnchor: THREE.Vector3,
    thermoclineDepthMeters: number,
    seaFloorDepthMeters: number,
    scene: THREE.Scene,
  ): void {
    const p = PALETTES[this.currentTimeOfDay];
    const isUnderwater = camera.position.y < 0.2;

    this.oceanMaterial.uniforms.uTime!.value = elapsedSec;
    (this.oceanMaterial.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);
    this.oceanMaterial.uniforms.uUnderwater!.value = isUnderwater ? 1.0 : 0.0;

    // Keep high-detail inner ocean & submarine key light locked smoothly around player submarine
    const snapX = Math.round(focusAnchor.x / 24) * 24;
    const snapZ = Math.round(focusAnchor.z / 24) * 24;
    this.nearOceanMesh.position.set(snapX, 0, snapZ);
    this.farOceanMesh.position.set(snapX, -0.08, snapZ);
    this.skyMesh.position.set(camera.position.x, 0, camera.position.z);
    this.thermoclineMesh.position.set(snapX, -thermoclineDepthMeters, snapZ);
    this.seaFloorMesh.position.set(snapX, -seaFloorDepthMeters, snapZ);

    // Subtle top-down turquoise sunlight scatter on the submarine hull so details always shine
    this.subSpotlight.position.set(focusAnchor.x + 8, focusAnchor.y + 24, focusAnchor.z - 10);
    const shallowScatter = Math.max(0.45, 1.0 - Math.max(0, -focusAnchor.y) / 260);
    this.subSpotlight.intensity = 2.6 * shallowScatter;

    // Shimmering underwater sun god-rays near periscope/shallow depths
    this.godRaysGroup.visible = isUnderwater && camera.position.y > -165 && this.currentTimeOfDay !== 'night';
    if (this.godRaysGroup.visible) {
      this.godRaysGroup.position.set(focusAnchor.x, 0, focusAnchor.z);
      const depthFade = Math.max(0, 1 + camera.position.y / 165);
      this.godRaysGroup.children.forEach((child, idx) => {
        const mesh = child as THREE.Mesh;
        const pulse = 0.65 + 0.35 * Math.sin(elapsedSec * 1.4 + idx * 1.1);
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.038 * depthFade * pulse;
      });
    }

    this.marineSnow.visible = isUnderwater;
    if (isUnderwater) {
      const boxSnapX = Math.floor(camera.position.x / 280) * 280 + 140;
      const boxSnapZ = Math.floor(camera.position.z / 280) * 280 + 140;
      this.marineSnow.position.set(boxSnapX, Math.sin(elapsedSec * 0.3) * 1.4, boxSnapZ);
    }

    if (isUnderwater) {
      const depthRatio = Math.min(1, Math.max(0, -camera.position.y / 280));
      const underwaterBg = p.underwaterShallow.clone().lerp(p.underwaterDeep, depthRatio);
      scene.background = underwaterBg;
      this.fog.color.copy(underwaterBg);
      this.fog.density = 0.00115 + depthRatio * 0.00075;
      this.skyMesh.visible = false;
    } else {
      scene.background = p.skyHorizon;
      this.fog.color.copy(p.skyHorizon);
      this.fog.density = 0.00018;
      this.skyMesh.visible = true;
    }
  }

  dispose(): void {
    this.nearOceanMesh.geometry.dispose();
    this.farOceanMesh.geometry.dispose();
    this.oceanMaterial.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.thermoclineMesh.geometry.dispose();
    this.seaFloorMesh.geometry.dispose();
    this.marineSnow.geometry.dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.pmremGenerator?.dispose();
  }
}
