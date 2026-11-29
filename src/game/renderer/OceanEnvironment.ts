import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import type { TimeOfDay, Vec3 } from '@/types/game';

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
  hdriPath: string;
  envIntensity: number;
}

const SKY_PRESETS: Record<TimeOfDay, NavalSkyPreset> = {
  dawn: {
    elevationDeg: 5.5,
    azimuthDeg: 145,
    turbidity: 8.5,
    rayleigh: 2.8,
    mieCoefficient: 0.006,
    mieDirectionalG: 0.82,
    waterColor: 0x002b42,
    sunColor: 0xffb076,
    sunIntensity: 3.4,
    hemiSky: 0xfca5a5,
    hemiGround: 0x0b3b54,
    hemiIntensity: 1.15,
    underwaterColor: 0x074863,
    distortionScale: 3.6,
    waveHeightScale: 1.0,
    hdriPath: '/textures/env/sunrise_ocean_1k.hdr',
    envIntensity: 1.15,
  },
  day: {
    elevationDeg: 26,
    azimuthDeg: 162,
    turbidity: 4.8,
    rayleigh: 1.45,
    mieCoefficient: 0.0055,
    mieDirectionalG: 0.8,
    waterColor: 0x021d2b,
    sunColor: 0xf8fafc,
    sunIntensity: 3.7,
    hemiSky: 0x8fb3c9,
    hemiGround: 0x072436,
    hemiIntensity: 1.2,
    underwaterColor: 0x052e40,
    distortionScale: 4.4,
    waveHeightScale: 1.1,
    hdriPath: '/textures/env/puresky_1k.hdr',
    envIntensity: 1.1,
  },
  sunset: {
    elevationDeg: 2.8,
    azimuthDeg: 205,
    turbidity: 10.0,
    rayleigh: 3.4,
    mieCoefficient: 0.008,
    mieDirectionalG: 0.86,
    waterColor: 0x06243b,
    sunColor: 0xff7b3a,
    sunIntensity: 3.5,
    hemiSky: 0xfd8b5c,
    hemiGround: 0x082840,
    hemiIntensity: 1.05,
    underwaterColor: 0x083e59,
    distortionScale: 4.0,
    waveHeightScale: 1.1,
    hdriPath: '/textures/env/sunrise_ocean_1k.hdr',
    envIntensity: 1.2,
  },
  night: {
    elevationDeg: -4,
    azimuthDeg: 170,
    turbidity: 2.0,
    rayleigh: 0.45,
    mieCoefficient: 0.002,
    mieDirectionalG: 0.7,
    waterColor: 0x02101f,
    sunColor: 0x7dd3fc,
    sunIntensity: 1.5,
    hemiSky: 0x1e3a5f,
    hemiGround: 0x041529,
    hemiIntensity: 0.9,
    underwaterColor: 0x052842,
    distortionScale: 2.8,
    waveHeightScale: 0.9,
    hdriPath: '/textures/env/puresky_1k.hdr',
    envIntensity: 0.45,
  },
  storm: {
    elevationDeg: 14,
    azimuthDeg: 155,
    turbidity: 16.0,
    rayleigh: 0.95,
    mieCoefficient: 0.022,
    mieDirectionalG: 0.65,
    waterColor: 0x071f2b,
    sunColor: 0xcbd5e1,
    sunIntensity: 2.1,
    hemiSky: 0x64748b,
    hemiGround: 0x092230,
    hemiIntensity: 1.1,
    underwaterColor: 0x06374a,
    distortionScale: 7.5,
    waveHeightScale: 2.1,
    hdriPath: '/textures/env/puresky_1k.hdr',
    envIntensity: 0.75,
  },
};

let fallbackWaterNormals: THREE.DataTexture | null = null;
const hdriEnvCache = new Map<string, THREE.Texture>();

function getInstantFallbackWaterNormalMap(): THREE.DataTexture {
  if (fallbackWaterNormals) return fallbackWaterNormals;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = 128;
    data[i * 4 + 1] = 128;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  fallbackWaterNormals = tex;
  return tex;
}

/**
 * Photorealistic Naval Ocean & Underwater Renderer:
 * - Real photographic Three.js `waternormals.jpg` + Planar Mirror `Water`
 * - Real 32-bit Poly Haven CC0 `.hdr` Equirectangular Sky PBR Lighting via `RGBELoader`
 * - Preetham Atmospheric `Sky` + `2048x2048` `PCFSoftShadowMap` shadows
 * - Underwater Snell's Window caustic canopy, god-ray cones, and sculpted seamount canyons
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
  private mainlandGroup = new THREE.Group();
  private cityClusters: Array<{ center: THREE.Vector3; group: THREE.Group; nuked: boolean }> = [];
  private marineSnow: THREE.Points;
  private godRaysGroup: THREE.Group;
  public readonly sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private subKeyLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private sunDirection = new THREE.Vector3(0.4, 0.6, -0.7).normalize();
  private currentTimeOfDay: TimeOfDay = 'day';
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    this.fog = new THREE.FogExp2(0x88ccee, 0.00012);
    scene.fog = this.fog;

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileEquirectangularShader();
    }

    // 1. Shadow-Casting Sunlight + Hemisphere Fill + Underwater Hull Key Light
    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 3.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 650;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;

    this.hemiLight = new THREE.HemisphereLight(0x93ddff, 0x0a4a6e, 1.35);
    this.subKeyLight = new THREE.PointLight(0x38bdf8, 2.6, 180, 1.1);

    this.group.add(this.sunLight, this.sunLight.target, this.hemiLight, this.subKeyLight);

    // 2. Preetham Physical Atmospheric Sky
    this.sky = new Sky();
    this.sky.scale.setScalar(16000);
    this.group.add(this.sky);

    // 3. Official Three.js Planar-Reflection Ocean Water with Photographic `waternormals.jpg`
    const waterGeo = new THREE.PlaneGeometry(16000, 16000);
    this.water = new Water(waterGeo, {
      textureWidth: 1024,
      textureHeight: 1024,
      waterNormals: getInstantFallbackWaterNormalMap(),
      sunDirection: this.sunDirection.clone(),
      sunColor: 0xfffbeb,
      waterColor: 0x00334e,
      distortionScale: 3.8,
      fog: true,
      alpha: 0.92,
    });
    this.water.rotation.x = -Math.PI / 2;
    const waterMat = this.water.material as THREE.ShaderMaterial;
    waterMat.transparent = true;
    if (waterMat.uniforms.size) {
      waterMat.uniforms.size.value = 2.6;
    }
    this.group.add(this.water);

    // Load real photographic seamless ocean wave normal map
    new THREE.TextureLoader().load('/textures/waternormals.jpg', (tex) => {
      if (this.disposed) return;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      const uniforms = (this.water.material as THREE.ShaderMaterial).uniforms;
      if (uniforms.normalSampler) {
        uniforms.normalSampler.value = tex;
      }
    });

    // 4. Underwater Overhead Sunlit Caustic Canopy
    const canopyGeo = new THREE.PlaneGeometry(8000, 8000, 64, 64);
    canopyGeo.rotateX(Math.PI / 2);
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

    // 7. Dramatic 3D Underwater Seamounts & Caustic Canyon Terrain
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

    // 8. Marine Snow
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

    // 9. 3D Mainland Mountainous Coastline, Naval Bases & Illuminated Coastal Cities
    this.buildMainlandCoastline();
    this.group.add(this.mainlandGroup);

    scene.add(this.group);
    this.setTimeOfDay('day');
  }

  private buildMainlandCoastline(): void {
    const landW = 9200;
    const landD = 2200;
    const landGeo = new THREE.PlaneGeometry(landW, landD, 110, 36);
    landGeo.rotateX(-Math.PI / 2);

    const pos = landGeo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i); // -1100 (inland north) .. +1100 (shoreline south)
      // Organic bays & headlands along X
      const bayWave =
        Math.sin(lx * 0.0018) * 140 + Math.cos(lx * 0.0042 + 1.1) * 75;
      const effectiveInland = THREE.MathUtils.clamp(
        (1020 + bayWave - lz) / 2120,
        -0.12,
        1,
      );

      let h = -28;
      if (effectiveInland > 0) {
        const shelf = Math.min(1, effectiveInland * 5.2) * 28;
        const ridge =
          Math.pow(Math.max(0, effectiveInland - 0.14), 1.45) *
          (295 +
            115 * Math.sin(lx * 0.0024 + 0.5) * Math.cos(lz * 0.0031) +
            65 * Math.cos(lx * 0.0061 - lz * 0.004));
        h = shelf + ridge;
      } else {
        h = effectiveInland * 220;
      }

      pos.setY(i, h);

      if (h < 2) {
        col.setHex(0x948c75); // wet coastal sand/shingle
      } else if (h < 58) {
        col.setHex(0x27402e); // coastal pine/emerald lowland
      } else if (h < 195) {
        col.setHex(0x3f4954); // granite mountain cliffs
      } else {
        col.setHex(0xdbeafe); // snow-dusted coastal peaks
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
        roughness: 0.88,
        metalness: 0.06,
      }),
    );
    // Position so southern shoreline sits right at z ≈ -3720m!
    landMesh.position.set(0, 0, -4740);
    landMesh.receiveShadow = true;
    this.mainlandGroup.add(landMesh);

    // Build 3 Illuminated Mainland City / Military Silo Clusters matching Theater Strike Targets!
    const sites: Array<{ x: number; y: number; z: number; military: boolean }> = [
      { x: -1580, y: 20, z: -3780, military: false },
      { x: 110, y: 22, z: -3960, military: true },
      { x: 1640, y: 24, z: -3820, military: true },
    ];

    for (const s of sites) {
      const cityGroup = new THREE.Group();
      cityGroup.position.set(s.x, s.y, s.z);

      const bldgMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: s.military ? 0xfbbf24 : 0xffe4b5,
        emissiveIntensity: 0.65,
        roughness: 0.45,
        metalness: 0.5,
      });

      // Skyline towers & port cranes
      for (let b = 0; b < 18; b++) {
        const bw = 18 + (b % 4) * 9;
        const bd = 18 + ((b + 2) % 3) * 10;
        const bh = 28 + ((b * 19) % 88);
        const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bldgMat.clone());
        const ox = ((b % 6) - 2.5) * 48 + Math.sin(b * 2.1) * 12;
        const oz = (Math.floor(b / 6) - 1) * 52;
        tower.position.set(ox, bh * 0.5, oz);
        tower.castShadow = true;
        tower.receiveShadow = true;
        cityGroup.add(tower);
      }

      // Strategic White Radome / ICBM Silo Apron & Crimson Warning Beacon
      const radome = new THREE.Mesh(
        new THREE.SphereGeometry(22, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }),
      );
      radome.position.set(0, 22, -45);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      beacon.position.set(0, 118, 0);
      cityGroup.add(radome, beacon);

      this.mainlandGroup.add(cityGroup);
      this.cityClusters.push({
        center: new THREE.Vector3(s.x, s.y, s.z),
        group: cityGroup,
        nuked: false,
      });
    }
  }

  /**
   * Scorches a Mainland City / Base into glowing molten rubble after a Trident II D5 nuclear strike!
   */
  spawnMainlandNuclearCrater(pos: Vec3): void {
    for (const cluster of this.cityClusters) {
      if (cluster.center.distanceTo(new THREE.Vector3(pos.x, pos.y, pos.z)) < 550) {
        cluster.nuked = true;
        cluster.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.scale.y *= 0.42;
            mesh.position.y *= 0.42;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat.color) mat.color.setHex(0x111111);
            if (mat.emissive) {
              mat.emissive.setHex(0xea580c);
              mat.emissiveIntensity = 1.4;
            }
          }
        });
      }
    }

    // Glowing 360m molten nuclear crater & magma rim on the mainland coast
    const craterGroup = new THREE.Group();
    craterGroup.position.set(pos.x, Math.max(2, pos.y - 4), pos.z);

    const magmaCore = new THREE.Mesh(
      new THREE.CircleGeometry(145, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffedd5,
        side: THREE.DoubleSide,
      }),
    );
    magmaCore.rotation.x = -Math.PI / 2;

    const scorchedRim = new THREE.Mesh(
      new THREE.RingGeometry(135, 240, 44),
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

    this.scene.environmentIntensity = p.envIntensity;

    // Load real 32-bit Poly Haven CC0 HDRI environment lighting (with Sky fallback while loading)
    if (this.pmremGenerator) {
      const cached = hdriEnvCache.get(p.hdriPath);
      if (cached) {
        this.scene.environment = cached;
      } else {
        const envScene = new THREE.Scene();
        const skyClone = new Sky();
        skyClone.scale.setScalar(100);
        Object.assign(skyClone.material.uniforms, this.sky.material.uniforms);
        envScene.add(skyClone);
        const fallbackRt = this.pmremGenerator.fromScene(envScene, 0.02);
        this.scene.environment = fallbackRt.texture;
        skyClone.geometry.dispose();
        skyClone.material.dispose();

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
            if (SKY_PRESETS[this.currentTimeOfDay].hdriPath === p.hdriPath) {
              this.scene.environment = rt.texture;
            }
          },
          undefined,
          () => undefined,
        );
      }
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

    // Dynamic Storm Sheet-Lightning Flashes illuminating storm swells & ship silhouettes!
    if (this.currentTimeOfDay === 'storm') {
      const boltCycle = elapsedSec % 9.5;
      const flash =
        (boltCycle > 0.12 && boltCycle < 0.20) || (boltCycle > 0.26 && boltCycle < 0.31)
          ? 1.0
          : Math.max(0, 1 - Math.abs(boltCycle - 0.31) * 4.5) * 0.35;
      this.sunLight.intensity = p.sunIntensity + flash * 6.5;
      this.hemiLight.intensity = p.hemiIntensity + flash * 2.8;
    }

    this.sunLight.position.copy(focusAnchor).addScaledVector(this.sunDirection, 320);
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

    this.water.visible = !isUnderwater;
    this.sky.visible = !isUnderwater;
    this.mainlandGroup.visible = !isUnderwater;
    this.underwaterCanopy.visible = isUnderwater;
    this.marineSnow.visible = isUnderwater;
    this.godRaysGroup.visible =
      isUnderwater && camera.position.y > -180 && this.currentTimeOfDay !== 'night';

    if (this.godRaysGroup.visible) {
      this.godRaysGroup.position.set(focusAnchor.x, 0, focusAnchor.z);
    }

    if (isUnderwater) {
      const boxSnapX = Math.floor(camera.position.x / 260) * 260 + 130;
      const boxSnapZ = Math.floor(camera.position.z / 260) * 260 + 130;
      this.marineSnow.position.set(boxSnapX, Math.sin(elapsedSec * 0.3) * 1.4, boxSnapZ);

      const depthFactor = Math.min(1, Math.max(0, -camera.position.y / 300));
      const uwCol = new THREE.Color(p.underwaterColor).lerp(
        new THREE.Color(0x020d1c),
        depthFactor * 0.72,
      );
      scene.background = uwCol;
      this.fog.color.copy(uwCol);
      this.fog.density = 0.00055 + depthFactor * 0.00045;
    } else {
      scene.background = null;
      this.fog.color.setHex(p.hemiSky);
      this.fog.density = this.currentTimeOfDay === 'storm' ? 0.00036 : 0.0001;
    }
  }

  dispose(): void {
    this.disposed = true;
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
    this.pmremGenerator?.dispose();
  }
}
