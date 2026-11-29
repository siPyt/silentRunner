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
    skyTop: new THREE.Color('#16325c'),
    skyHorizon: new THREE.Color('#e08b67'),
    underwaterShallow: new THREE.Color('#0b4f6c'),
    underwaterDeep: new THREE.Color('#021324'),
    sunColor: new THREE.Color('#ffb380'),
    sunIntensity: 1.9,
    ambientIntensity: 0.75,
    sunElevationRad: 0.22,
    waveScale: 1.0,
  },
  day: {
    skyTop: new THREE.Color('#0f4c81'),
    skyHorizon: new THREE.Color('#7ec8e3'),
    underwaterShallow: new THREE.Color('#086375'),
    underwaterDeep: new THREE.Color('#02182b'),
    sunColor: new THREE.Color('#fff8e7'),
    sunIntensity: 2.5,
    ambientIntensity: 1.05,
    sunElevationRad: 0.85,
    waveScale: 1.0,
  },
  sunset: {
    skyTop: new THREE.Color('#1a1f4a'),
    skyHorizon: new THREE.Color('#f97316'),
    underwaterShallow: new THREE.Color('#0c4a6e'),
    underwaterDeep: new THREE.Color('#020c1b'),
    sunColor: new THREE.Color('#fb923c'),
    sunIntensity: 2.1,
    ambientIntensity: 0.72,
    sunElevationRad: 0.16,
    waveScale: 1.05,
  },
  night: {
    skyTop: new THREE.Color('#020617'),
    skyHorizon: new THREE.Color('#0f2942'),
    underwaterShallow: new THREE.Color('#05293f'),
    underwaterDeep: new THREE.Color('#010914'),
    sunColor: new THREE.Color('#93c5fd'),
    sunIntensity: 0.85,
    ambientIntensity: 0.55,
    sunElevationRad: 0.58,
    waveScale: 0.95,
  },
  storm: {
    skyTop: new THREE.Color('#0f172a'),
    skyHorizon: new THREE.Color('#334155'),
    underwaterShallow: new THREE.Color('#083344'),
    underwaterDeep: new THREE.Color('#020b16'),
    sunColor: new THREE.Color('#cbd5e1'),
    sunIntensity: 1.0,
    ambientIntensity: 0.65,
    sunElevationRad: 0.5,
    waveScale: 2.15,
  },
};

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vFoam;

  vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, pos) - c * uTime);
    float a = (steepness * uWaveScale) / k;

    tangent += vec3(
      -d.x * d.x * (steepness * uWaveScale) * sin(f),
      d.x * (steepness * uWaveScale) * cos(f),
      -d.x * d.y * (steepness * uWaveScale) * sin(f)
    );
    binormal += vec3(
      -d.x * d.y * (steepness * uWaveScale) * sin(f),
      d.y * (steepness * uWaveScale) * cos(f),
      -d.y * d.y * (steepness * uWaveScale) * sin(f)
    );

    return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec2 xz = worldBase.xz;

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 offset = vec3(0.0);

    offset += gerstnerWave(xz, vec2(1.0, 0.35), 0.14, 68.0, 1.05, tangent, binormal);
    offset += gerstnerWave(xz, vec2(0.45, 0.9), 0.11, 37.0, 1.15, tangent, binormal);
    offset += gerstnerWave(xz, vec2(-0.65, 0.55), 0.08, 19.0, 1.25, tangent, binormal);
    offset += gerstnerWave(xz, vec2(0.2, -0.95), 0.05, 11.0, 1.35, tangent, binormal);

    vec3 displacedWorld = worldBase.xyz + offset;
    vWorldPos = displacedWorld;
    vNormal = normalize(cross(binormal, tangent));
    vFoam = smoothstep(0.65 * uWaveScale, 1.85 * uWaveScale, offset.y);

    gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uCameraPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uWaterShallow;
  uniform vec3 uWaterDeep;
  uniform float uUnderwater;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vFoam;

  void main() {
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    vec3 n = normalize(vNormal);

    if (uUnderwater > 0.5) {
      // Looking up at ocean surface from below: Snell's Window & shimmering sky light
      vec3 downNormal = -n;
      float cosTheta = max(0.0, dot(viewDir, vec3(0.0, -1.0, 0.0)));
      float snellWindow = smoothstep(0.42, 0.78, dot(normalize(vWorldPos - uCameraPos), vec3(0.0, 1.0, 0.0)));
      vec3 refractedSky = mix(uWaterDeep * 1.4, uSkyHorizon * 0.95 + uSunColor * 0.25, snellWindow);
      float sunGlint = pow(max(0.0, dot(reflect(-uSunDir, downNormal), viewDir)), 36.0);
      vec3 col = refractedSky + uSunColor * sunGlint * 0.55 + vec3(vFoam * 0.18);
      float dist = length(uCameraPos - vWorldPos);
      float fogFactor = 1.0 - exp(-dist * 0.0022);
      col = mix(col, uWaterShallow * 0.65, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, 0.88);
      return;
    }

    // Above-water realistic PBR-inspired ocean shading
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, n)), 4.0);
    fresnel = clamp(0.06 + 0.94 * fresnel, 0.0, 1.0);

    vec3 reflDir = reflect(-viewDir, n);
    vec3 skyReflect = mix(uSkyHorizon, uSkyTop, clamp(reflDir.y * 0.85 + 0.15, 0.0, 1.0));

    float scatter = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 waterBody = mix(uWaterDeep, uWaterShallow, scatter * 0.65);

    vec3 halfVec = normalize(uSunDir + viewDir);
    float spec = pow(max(0.0, dot(n, halfVec)), 180.0);

    vec3 color = mix(waterBody, skyReflect, fresnel * 0.78);
    color += uSunColor * spec * 1.65;
    color = mix(color, vec3(0.92, 0.96, 1.0), clamp(vFoam * 0.55, 0.0, 0.65));

    float dist = length(uCameraPos - vWorldPos);
    float horizonFog = 1.0 - exp(-dist * 0.00028);
    color = mix(color, uSkyHorizon, clamp(horizonFog, 0.0, 0.92));

    gl_FragColor = vec4(color, 0.95);
  }
`;

/**
 * Renders the dual-sided animated ocean surface, sky dome, thermocline shimmer plane,
 * seabed bathymetry grid, and underwater marine-snow volumetric particles.
 */
export class OceanEnvironment {
  public readonly group = new THREE.Group();
  private oceanMesh: THREE.Mesh;
  private oceanMaterial: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private skyMaterial: THREE.ShaderMaterial;
  private thermoclineMesh: THREE.Mesh;
  private seaFloorMesh: THREE.Mesh;
  private marineSnow: THREE.Points;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private underwaterFillLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private currentTimeOfDay: TimeOfDay = 'day';

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2('#042f49', 0.0018);
    scene.fog = this.fog;

    // Directional Sunlight & Hemisphere ambient
    this.sunLight = new THREE.DirectionalLight('#fff8e7', 2.4);
    this.sunLight.position.set(300, 450, 220);
    this.hemiLight = new THREE.HemisphereLight('#7ec8e3', '#031c30', 1.05);
    this.underwaterFillLight = new THREE.DirectionalLight('#22d3ee', 0.75);
    this.underwaterFillLight.position.set(-120, -80, -150);

    this.group.add(this.sunLight, this.hemiLight, this.underwaterFillLight);

    // Sky Dome
    const skyGeo = new THREE.SphereGeometry(9000, 32, 20);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#0f4c81') },
        uHorizonColor: { value: new THREE.Color('#7ec8e3') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        uSunColor: { value: new THREE.Color('#fff8e7') },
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
          vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunDisc = smoothstep(0.996, 0.9995, dot(normalize(vDir), uSunDir));
          float sunHalo = pow(max(0.0, dot(normalize(vDir), uSunDir)), 24.0) * 0.35;
          sky += uSunColor * (sunDisc * 2.2 + sunHalo);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.group.add(this.skyMesh);

    // Ocean Surface Mesh (High-density near center, large extent)
    const oceanGeo = new THREE.PlaneGeometry(12000, 12000, 180, 180);
    oceanGeo.rotateX(-Math.PI / 2);

    this.oceanMaterial = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uWaveScale: { value: 1.0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        uSunColor: { value: new THREE.Color('#fff8e7') },
        uSkyTop: { value: new THREE.Color('#0f4c81') },
        uSkyHorizon: { value: new THREE.Color('#7ec8e3') },
        uWaterShallow: { value: new THREE.Color('#086375') },
        uWaterDeep: { value: new THREE.Color('#02182b') },
        uUnderwater: { value: 1.0 },
      },
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
    });

    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMaterial);
    this.oceanMesh.renderOrder = 2;
    this.group.add(this.oceanMesh);

    // Subtle Thermocline Layer Plane
    const thermoGeo = new THREE.PlaneGeometry(8000, 8000, 1, 1);
    thermoGeo.rotateX(-Math.PI / 2);
    const thermoMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.thermoclineMesh = new THREE.Mesh(thermoGeo, thermoMat);
    this.thermoclineMesh.position.y = -110;
    this.group.add(this.thermoclineMesh);

    // Seabed Bathymetry Floor
    const floorGeo = new THREE.PlaneGeometry(12000, 12000, 64, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const posAttr = floorGeo.attributes.position;
    if (posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const ridge = Math.sin(vx * 0.0025) * Math.cos(vz * 0.0025) * 18;
        posAttr.setY(i, ridge);
      }
      floorGeo.computeVertexNormals();
    }
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0b192c',
      roughness: 0.95,
      metalness: 0.05,
    });
    this.seaFloorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.seaFloorMesh.position.y = -420;
    this.group.add(this.seaFloorMesh);

    // Floating Underwater Marine Snow / Plankton Particles
    const snowCount = 900;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 320;
      snowPositions[i * 3 + 1] = -Math.random() * 380;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 320;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: '#a5f3fc',
      size: 0.65,
      transparent: true,
      opacity: 0.42,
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
    const sunDir = new THREE.Vector3(
      Math.cos(p.sunElevationRad) * 0.72,
      Math.sin(p.sunElevationRad),
      Math.cos(p.sunElevationRad) * 0.68,
    ).normalize();

    this.sunLight.position.copy(sunDir).multiplyScalar(600);
    this.sunLight.color.copy(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.copy(p.skyHorizon);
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
  }

  /**
   * Deterministic CPU wave elevation matching the primary Gerstner swells so surface ships pitch and bob naturally.
   */
  getWaveHeightAt(x: number, z: number, elapsedSec: number): number {
    const scale = PALETTES[this.currentTimeOfDay].waveScale;
    const w1 = this.sampleWaveY(x, z, 1.0, 0.35, 0.14 * scale, 68.0, 1.05, elapsedSec);
    const w2 = this.sampleWaveY(x, z, 0.45, 0.9, 0.11 * scale, 37.0, 1.15, elapsedSec);
    const w3 = this.sampleWaveY(x, z, -0.65, 0.55, 0.08 * scale, 19.0, 1.25, elapsedSec);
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
    const isUnderwater = camera.position.y < 0.15;

    this.oceanMaterial.uniforms.uTime!.value = elapsedSec;
    (this.oceanMaterial.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);
    this.oceanMaterial.uniforms.uUnderwater!.value = isUnderwater ? 1.0 : 0.0;

    // Keep ocean, sky, floor & marine snow centered near active region
    const snapX = Math.round(focusAnchor.x / 64) * 64;
    const snapZ = Math.round(focusAnchor.z / 64) * 64;
    this.oceanMesh.position.set(snapX, 0, snapZ);
    this.skyMesh.position.set(camera.position.x, 0, camera.position.z);
    this.thermoclineMesh.position.set(snapX, -thermoclineDepthMeters, snapZ);
    this.seaFloorMesh.position.set(snapX, -seaFloorDepthMeters, snapZ);

    // Reposition marine snow box around underwater camera
    this.marineSnow.visible = isUnderwater;
    if (isUnderwater) {
      const boxSnapX = Math.floor(camera.position.x / 320) * 320 + 160;
      const boxSnapZ = Math.floor(camera.position.z / 320) * 320 + 160;
      this.marineSnow.position.set(boxSnapX, Math.sin(elapsedSec * 0.25) * 1.5, boxSnapZ);
    }

    if (isUnderwater) {
      const depthRatio = Math.min(1, Math.max(0, -camera.position.y / 260));
      const underwaterBg = p.underwaterShallow.clone().lerp(p.underwaterDeep, depthRatio);
      scene.background = underwaterBg;
      this.fog.color.copy(underwaterBg);
      this.fog.density = 0.00145 + depthRatio * 0.0009;
      this.skyMesh.visible = false;
    } else {
      scene.background = p.skyHorizon;
      this.fog.color.copy(p.skyHorizon);
      this.fog.density = 0.00022;
      this.skyMesh.visible = true;
    }
  }

  dispose(): void {
    this.oceanMesh.geometry.dispose();
    this.oceanMaterial.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.thermoclineMesh.geometry.dispose();
    this.seaFloorMesh.geometry.dispose();
    this.marineSnow.geometry.dispose();
  }
}
