import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import type { TimeOfDay } from '@/types/game';

interface NavalSkyPreset {
  elevationDeg: number;
  azimuthDeg: number;
  turbidity: number;
  rayleigh: number;
  mieCoefficient: number;
  mieDirectionalG: number;
  waterColor: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  underwaterColor: number;
  distortionScale: number;
  waveHeightScale: number;
}

const SKY_PRESETS: Record<TimeOfDay, NavalSkyPreset> = {
  dawn: {
    elevationDeg: 5.5,
    azimuthDeg: 145,
    turbidity: 8.5,
    rayleigh: 2.8,
    mieCoefficient: 0.006,
    mieDirectionalG: 0.82,
    waterColor: 0x00344d,
    sunColor: 0xffb076,
    sunIntensity: 3.2,
    hemiSky: 0xfca5a5,
    hemiGround: 0x0b3b54,
    hemiIntensity: 1.15,
    underwaterColor: 0x074863,
    distortionScale: 3.4,
    waveHeightScale: 1.0,
  },
  day: {
    elevationDeg: 32,
    azimuthDeg: 162,
    turbidity: 3.2,
    rayleigh: 1.65,
    mieCoefficient: 0.0035,
    mieDirectionalG: 0.78,
    waterColor: 0x004466,
    sunColor: 0xfffbeb,
    sunIntensity: 3.8,
    hemiSky: 0x93ddff,
    hemiGround: 0x0a4a6e,
    hemiIntensity: 1.45,
    underwaterColor: 0x085e7d,
    distortionScale: 3.6,
    waveHeightScale: 1.0,
  },
  sunset: {
    elevationDeg: 2.8,
    azimuthDeg: 205,
    turbidity: 10.0,
    rayleigh: 3.4,
    mieCoefficient: 0.008,
    mieDirectionalG: 0.86,
    waterColor: 0x062942,
    sunColor: 0xff7b3a,
    sunIntensity: 3.4,
    hemiSky: 0xfd8b5c,
    hemiGround: 0x082840,
    hemiIntensity: 1.1,
    underwaterColor: 0x083e59,
    distortionScale: 3.9,
    waveHeightScale: 1.1,
  },
  night: {
    elevationDeg: -4,
    azimuthDeg: 170,
    turbidity: 2.0,
    rayleigh: 0.45,
    mieCoefficient: 0.002,
    mieDirectionalG: 0.7,
    waterColor: 0x021324,
    sunColor: 0x7dd3fc,
    sunIntensity: 1.6,
    hemiSky: 0x1e3a5f,
    hemiGround: 0x041529,
    hemiIntensity: 0.95,
    underwaterColor: 0x052842,
    distortionScale: 2.8,
    waveHeightScale: 0.9,
  },
  storm: {
    elevationDeg: 14,
    azimuthDeg: 155,
    turbidity: 16.0,
    rayleigh: 0.95,
    mieCoefficient: 0.022,
    mieDirectionalG: 0.65,
    waterColor: 0x082330,
    sunColor: 0xcbd5e1,
    sunIntensity: 2.1,
    hemiSky: 0x64748b,
    hemiGround: 0x092230,
    hemiIntensity: 1.15,
    underwaterColor: 0x06374a,
    distortionScale: 7.2,
    waveHeightScale: 2.1,
  },
};

let cachedWaterNormalMap: THREE.DataTexture | null = null;

/**
 * Generates a mathematically seamless 512x512 tangent-space RGB normal map
 * from 16 multi-directional ocean wave harmonics for Three.js `Water.js`.
 */
function getSeamlessWaterNormalMap(): THREE.DataTexture {
  if (cachedWaterNormalMap) return cachedWaterNormalMap;

  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const waves: Array<{ nx: number; ny: number; amp: number; phase: number }> = [
    { nx: 1, ny: 1, amp: 0.22, phase: 0.3 },
    { nx: 2, ny: -1, amp: 0.18, phase: 1.4 },
    { nx: 1, ny: 3, amp: 0.14, phase: 2.1 },
    { nx: -3, ny: 2, amp: 0.12, phase: 0.8 },
    { nx: 4, ny: 3, amp: 0.09, phase: 3.7 },
    { nx: -5, ny: 4, amp: 0.075, phase: 1.9 },
    { nx: 7, ny: -3, amp: 0.06, phase: 4.5 },
    { nx: 6, ny: 8, amp: 0.05, phase: 2.6 },
    { nx: -9, ny: 5, amp: 0.04, phase: 0.4 },
    { nx: 11, ny: -7, amp: 0.032, phase: 5.1 },
    { nx: -13, ny: -9, amp: 0.026, phase: 1.2 },
    { nx: 16, ny: 11, amp: 0.02, phase: 3.0 },
  ];

  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let dHdu = 0;
      let dHdv = 0;
      for (const w of waves) {
        const arg = twoPi * (w.nx * u + w.ny * v) + w.phase;
        const c = Math.cos(arg) * w.amp;
        dHdu += c * w.nx;
        dHdv += c * w.ny;
      }
      const vx = -dHdu * 0.42;
      const vy = -dHdv * 0.42;
      const vz = 1.0;
      const invLen = 1 / Math.hypot(vx, vy, vz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((vx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((vy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((vz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedWaterNormalMap = tex;
  return tex;
}

/**
 * Photorealistic Naval Ocean & Underwater Renderer:
 * - Above water: Three.js `Sky` (Preetham Rayleigh/Mie atmosphere) + Three.js `Water` (real-time planar mirror reflections)
 * - Real-time `PCFSoftShadowMap` directional sun shadows tracking the submarine
 * - Underwater: Shimmering Snell's Window caustic surface canopy, volumetric god-rays, and caustic-lit 3D seamounts
 */
export class OceanEnvironment {
  public readonly group = new THREE.Group();
  private sky: Sky;
  private water: Water;
  private underwaterCanopy: THREE.Mesh;
  private underwaterCanopyMat: THREE.ShaderMaterial;
  private thermoclineMesh: THREE.Mesh;
  private seaFloorMesh: THREE.Mesh;
  private floorMaterial: THREE.ShaderMaterial;
  private marineSnow: THREE.Points;
  private godRaysGroup: THREE.Group;
  public readonly sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private subKeyLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private sunDirection = new THREE.Vector3(0.4, 0.6, -0.7).normalize();
  private currentTimeOfDay: TimeOfDay = 'day';

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    this.fog = new THREE.FogExp2(0x88ccee, 0.00014);
    scene.fog = this.fog;

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileEquirectangularShader();
    }

    // 1. Real Shadow-Casting Sunlight + Hemisphere Fill + Underwater Hull Key Light
    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 3.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 650;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;

    this.hemiLight = new THREE.HemisphereLight(0x93ddff, 0x0a4a6e, 1.45);
    this.subKeyLight = new THREE.PointLight(0x38bdf8, 2.8, 180, 1.1);

    this.group.add(this.sunLight, this.sunLight.target, this.hemiLight, this.subKeyLight);

    // 2. Official Three.js Preetham Physical Atmospheric Sky
    this.sky = new Sky();
    this.sky.scale.setScalar(16000);
    this.group.add(this.sky);

    // 3. Official Three.js Planar-Reflection Ocean Water (Above-Water Surface)
    const waterGeo = new THREE.PlaneGeometry(16000, 16000);
    this.water = new Water(waterGeo, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: getSeamlessWaterNormalMap(),
      sunDirection: this.sunDirection.clone(),
      sunColor: 0xfffbeb,
      waterColor: 0x004466,
      distortionScale: 3.6,
      fog: true,
      alpha: 0.9,
    });
    this.water.rotation.x = -Math.PI / 2;
    const waterMat = this.water.material as THREE.ShaderMaterial;
    waterMat.transparent = true;
    if (waterMat.uniforms.size) {
      waterMat.uniforms.size.value = 3.2;
    }
    this.group.add(this.water);

    // 4. Underwater Overhead Sunlit Caustic Canopy (Visible when camera dives underwater)
    const canopyGeo = new THREE.PlaneGeometry(8000, 8000, 64, 64);
    canopyGeo.rotateX(Math.PI / 2); // faces downward toward submerged camera
    this.underwaterCanopyMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunColor: { value: new THREE.Color(0xfffbeb) },
        uWaterTint: { value: new THREE.Color(0x085e7d) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          wp.y += sin(wp.x * 0.06 + uTime * 1.6) * 0.65 + cos(wp.z * 0.05 - uTime * 1.3) * 0.55;
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uCameraPos;
        uniform vec3 uSunColor;
        uniform vec3 uWaterTint;
        varying vec3 vWorld;

        float causticPattern(vec2 uv, float t) {
          vec2 p = uv * 0.08;
          float c1 = sin(p.x * 3.1 + t * 1.7 + cos(p.y * 2.7 - t * 1.2));
          float c2 = cos(p.x * 2.4 - t * 1.4 + sin(p.y * 3.5 + t * 1.9));
          return pow(abs(c1 * c2), 2.5);
        }

        void main() {
          vec3 ray = normalize(vWorld - uCameraPos);
          float snell = smoothstep(0.42, 0.82, ray.y);
          float caust = causticPattern(vWorld.xz, uTime);
          vec3 col = mix(uWaterTint * 0.85, uWaterTint * 2.1 + uSunColor * 0.55, snell);
          col += uSunColor * caust * (0.22 + snell * 0.55);
          float dist = length(vWorld - uCameraPos);
          float fade = exp(-dist * 0.0009);
          gl_FragColor = vec4(col, clamp(0.88 * fade, 0.0, 0.92));
        }
      `,
    });
    this.underwaterCanopy = new THREE.Mesh(canopyGeo, this.underwaterCanopyMat);
    this.underwaterCanopy.position.y = -0.15;
    this.underwaterCanopy.visible = false;
    this.group.add(this.underwaterCanopy);

    // 5. Volumetric Underwater Sun God-Ray Shafts
    this.godRaysGroup = new THREE.Group();
    const rayGeo = new THREE.ConeGeometry(18, 160, 14, 1, true);
    rayGeo.translate(0, -80, 0);
    for (let i = 0; i < 16; i++) {
      const rayMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.048,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ray = new THREE.Mesh(rayGeo, rayMat);
      const angle = (i / 16) * Math.PI * 2;
      const radius = 22 + (i % 4) * 38;
      ray.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      ray.rotation.z = 0.18;
      ray.rotation.x = -0.12;
      this.godRaysGroup.add(ray);
    }
    this.group.add(this.godRaysGroup);

    // 6. Thermocline Shimmer Sheet
    const thermoGeo = new THREE.PlaneGeometry(8000, 8000, 1, 1);
    thermoGeo.rotateX(-Math.PI / 2);
    this.thermoclineMesh = new THREE.Mesh(
      thermoGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.03,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.thermoclineMesh.position.y = -105;
    this.group.add(this.thermoclineMesh);

    // 7. Dramatic 3D Underwater Seamounts & Caustic-Illuminated Canyon Terrain
    const floorGeo = new THREE.PlaneGeometry(9000, 9000, 110, 110);
    floorGeo.rotateX(-Math.PI / 2);
    const posAttr = floorGeo.attributes.position;
    if (posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const seamount =
          Math.sin(vx * 0.0035) * Math.cos(vz * 0.0035) * 48 +
          Math.sin(vx * 0.009 + vz * 0.007) * 18 +
          Math.cos(vx * 0.022 - vz * 0.019) * 5;
        posAttr.setY(i, seamount);
      }
      floorGeo.computeVertexNormals();
    }

    this.floorMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(0x0d283d) },
        uRidgeColor: { value: new THREE.Color(0x1b4965) },
        uCausticColor: { value: new THREE.Color(0x38bdf8) },
        uCameraPos: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNorm;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNorm = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uRidgeColor;
        uniform vec3 uCausticColor;
        uniform vec3 uCameraPos;
        varying vec3 vWorld;
        varying vec3 vNorm;
        void main() {
          float upDot = clamp(vNorm.y, 0.0, 1.0);
          vec3 rock = mix(uBaseColor * 0.65, uRidgeColor, pow(upDot, 1.5));
          float c = sin(vWorld.x * 0.09 + uTime * 1.3) * cos(vWorld.z * 0.09 - uTime * 1.1);
          float caustic = pow(max(0.0, c), 4.0) * upDot * 0.45;
          vec3 col = rock + uCausticColor * caustic;
          float dist = length(vWorld - uCameraPos);
          col = mix(col, uBaseColor * 0.8, clamp(1.0 - exp(-dist * 0.0007), 0.0, 0.92));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.seaFloorMesh = new THREE.Mesh(floorGeo, this.floorMaterial);
    this.seaFloorMesh.position.y = -240;
    this.group.add(this.seaFloorMesh);

    // 8. Underwater Plankton / Marine Snow
    const snowCount = 1200;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 260;
      snowPositions[i * 3 + 1] = -Math.random() * 320;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    this.marineSnow = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({
        color: 0xdbeafe,
        size: 0.48,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    this.group.add(this.marineSnow);

    scene.add(this.group);
    this.setTimeOfDay('day');
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.currentTimeOfDay = tod;
    const p = SKY_PRESETS[tod];

    const phi = THREE.MathUtils.degToRad(90 - p.elevationDeg);
    const theta = THREE.MathUtils.degToRad(p.azimuthDeg);
    this.sunDirection.setFromSphericalCoords(1, phi, theta);

    const skyUniforms = this.sky.material.uniforms;
    skyUniforms.turbidity!.value = p.turbidity;
    skyUniforms.rayleigh!.value = p.rayleigh;
    skyUniforms.mieCoefficient!.value = p.mieCoefficient;
    skyUniforms.mieDirectionalG!.value = p.mieDirectionalG;
    (skyUniforms.sunPosition!.value as THREE.Vector3).copy(this.sunDirection);

    const waterUniforms = (this.water.material as THREE.ShaderMaterial).uniforms;
    (waterUniforms.sunDirection!.value as THREE.Vector3).copy(this.sunDirection).normalize();
    (waterUniforms.sunColor!.value as THREE.Color).setHex(p.sunColor);
    (waterUniforms.waterColor!.value as THREE.Color).setHex(p.waterColor);
    waterUniforms.distortionScale!.value = p.distortionScale;

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    (this.underwaterCanopyMat.uniforms.uSunColor!.value as THREE.Color).setHex(p.sunColor);
    (this.underwaterCanopyMat.uniforms.uWaterTint!.value as THREE.Color).setHex(p.underwaterColor);

    if (this.pmremGenerator) {
      const envScene = new THREE.Scene();
      const skyClone = new Sky();
      skyClone.scale.setScalar(100);
      const cu = skyClone.material.uniforms;
      cu.turbidity!.value = p.turbidity;
      cu.rayleigh!.value = p.rayleigh;
      cu.mieCoefficient!.value = p.mieCoefficient;
      cu.mieDirectionalG!.value = p.mieDirectionalG;
      (cu.sunPosition!.value as THREE.Vector3).copy(this.sunDirection);
      envScene.add(skyClone);

      if (this.envRenderTarget) {
        this.envRenderTarget.dispose();
      }
      this.envRenderTarget = this.pmremGenerator.fromScene(envScene, 0.02);
      this.scene.environment = this.envRenderTarget.texture;
      skyClone.geometry.dispose();
      skyClone.material.dispose();
    }
  }

  getWaveHeightAt(x: number, z: number, elapsedSec: number): number {
    const s = SKY_PRESETS[this.currentTimeOfDay].waveHeightScale;
    return (
      (Math.sin(x * 0.055 + elapsedSec * 1.45) * 0.42 +
        Math.cos(z * 0.048 - elapsedSec * 1.25) * 0.38 +
        Math.sin((x + z) * 0.09 + elapsedSec * 1.9) * 0.2) *
      s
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
    const p = SKY_PRESETS[this.currentTimeOfDay];
    const isUnderwater = camera.position.y < 0.35;

    const waterUniforms = (this.water.material as THREE.ShaderMaterial).uniforms;
    waterUniforms.time!.value = elapsedSec * 0.85;

    this.underwaterCanopyMat.uniforms.uTime!.value = elapsedSec;
    (this.underwaterCanopyMat.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);

    this.floorMaterial.uniforms.uTime!.value = elapsedSec;
    (this.floorMaterial.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);

    // Keep shadow-casting sun & environment centered on player submarine
    this.sunLight.position
      .copy(focusAnchor)
      .addScaledVector(this.sunDirection, 320);
    this.sunLight.target.position.copy(focusAnchor);
    this.sunLight.target.updateMatrixWorld();

    this.subKeyLight.position.set(focusAnchor.x + 10, focusAnchor.y + 22, focusAnchor.z - 10);

    const snapX = Math.round(focusAnchor.x / 64) * 64;
    const snapZ = Math.round(focusAnchor.z / 64) * 64;
    this.water.position.set(snapX, 0, snapZ);
    this.underwaterCanopy.position.set(snapX, -0.1, snapZ);
    this.sky.position.set(camera.position.x, 0, camera.position.z);
    this.thermoclineMesh.position.set(snapX, -thermoclineDepthMeters, snapZ);
    this.seaFloorMesh.position.set(snapX, -Math.min(260, seaFloorDepthMeters), snapZ);

    // Toggle seamlessly between Planar-Reflection Above-Water Ocean vs. Underwater Caustic World
    this.water.visible = !isUnderwater;
    this.sky.visible = !isUnderwater;
    this.underwaterCanopy.visible = isUnderwater;
    this.marineSnow.visible = isUnderwater;
    this.godRaysGroup.visible = isUnderwater && camera.position.y > -180 && this.currentTimeOfDay !== 'night';

    if (this.godRaysGroup.visible) {
      this.godRaysGroup.position.set(focusAnchor.x, 0, focusAnchor.z);
    }

    if (isUnderwater) {
      const boxSnapX = Math.floor(camera.position.x / 260) * 260 + 130;
      const boxSnapZ = Math.floor(camera.position.z / 260) * 260 + 130;
      this.marineSnow.position.set(boxSnapX, Math.sin(elapsedSec * 0.3) * 1.4, boxSnapZ);

      const depthFactor = Math.min(1, Math.max(0, -camera.position.y / 300));
      const uwCol = new THREE.Color(p.underwaterColor).lerp(new THREE.Color(0x020d1c), depthFactor * 0.72);
      scene.background = uwCol;
      this.fog.color.copy(uwCol);
      // Crystal-clear underwater visibility so seamounts & distant ships/subs remain crisp!
      this.fog.density = 0.00058 + depthFactor * 0.00045;
    } else {
      scene.background = null;
      this.fog.color.setHex(p.hemiSky);
      this.fog.density = this.currentTimeOfDay === 'storm' ? 0.00038 : 0.00011;
    }
  }

  dispose(): void {
    this.water.geometry.dispose();
    (this.water.material as THREE.Material).dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.underwaterCanopy.geometry.dispose();
    this.underwaterCanopyMat.dispose();
    this.thermoclineMesh.geometry.dispose();
    this.seaFloorMesh.geometry.dispose();
    this.floorMaterial.dispose();
    this.marineSnow.geometry.dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.pmremGenerator?.dispose();
  }
}
