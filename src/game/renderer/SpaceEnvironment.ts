import * as THREE from 'three';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';
import type { PlanetVisualConfig, TheaterSector, Vec3 } from '@/types/game';

const texLoader = new THREE.TextureLoader();
const spaceTexCache = new Map<string, THREE.Texture>();
let cachedSolarFlareTex: THREE.DataTexture | null = null;

function getSolarFlareTexture(): THREE.DataTexture {
  if (cachedSolarFlareTex) return cachedSolarFlareTex;
  const s = 128;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    const ny = (y / (s - 1)) * 2 - 1;
    for (let x = 0; x < s; x++) {
      const nx = (x / (s - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const v = Math.max(0, 1 - r);
      const glow = Math.pow(v, 2.8);
      const o = (y * s + x) * 4;
      data[o] = 255;
      data[o + 1] = Math.round(235 * glow + 20 * v);
      data[o + 2] = Math.round(195 * glow);
      data[o + 3] = Math.round(glow * 255);
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.needsUpdate = true;
  cachedSolarFlareTex = tex;
  return tex;
}

function loadCachedTexture(path: string, srgb = true): THREE.Texture {
  const existing = spaceTexCache.get(path);
  if (existing) return existing;
  const tex = texLoader.load(path);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 16;
  spaceTexCache.set(path, tex);
  return tex;
}

const PLANET_TEXTURE_MAP: Record<string, string> = {
  Earth: '/textures/planets/earth_atmos_2048.jpg',
  Mars: '/textures/planets/2k_mars.jpg',
  Ceres: '/textures/planets/2k_ceres_fictional.jpg',
  Jupiter: '/textures/planets/2k_jupiter.jpg',
  Saturn: '/textures/planets/2k_saturn.jpg',
  Neptune: '/textures/planets/2k_neptune.jpg',
};

/**
 * Photorealistic Hard-Sci-Fi Deep-Space Solar System Renderer:
 * - Real 2K ESO/NASA Milky Way Panorama + 3,200 Multi-Spectral Airy-Disk Stars (zero square point sprites!)
 * - ISS-Grade Earth Day/Night Terminator Shader (2K night city lights appear ONLY on dark night hemisphere + ocean sun glint!)
 * - Real Cylindrical Planetary Eclipse Shadows Cast Across Saturn & Neptune's 2K Ice Rings
 * - Cratered NASA LRO Moons with Subterranean Crater-Rim Micro-Cities & Skeletal Titanium Centrifuge Spacedocks (zero unlit balls or GridHelper!)
 */
export class SpaceEnvironment {
  public readonly group = new THREE.Group();
  private milkyWaySphere: THREE.Mesh;
  private sunCoronaSprite: THREE.Mesh;
  private starField: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private planetGroup = new THREE.Group();
  private rotatingPlanet: THREE.Object3D | null = null;
  private rotatingClouds: THREE.Object3D | null = null;
  private orbitalStations: THREE.Object3D[] = [];
  private celestialBodies: Array<{
    mesh: THREE.Object3D;
    worldCenter: THREE.Vector3;
    radius: number;
  }> = [];
  private impactedBodyKeys = new Set<string>();
  private asteroidInstanced: THREE.InstancedMesh;
  private spaceDust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  public readonly sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private orbitalEnvRt: THREE.WebGLRenderTarget | null = null;
  private loadedSectorId = '';
  private sunDir = new THREE.Vector3(0.68, 0.34, -0.65).normalize();
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    scene.fog = new THREE.FogExp2(0x010308, 0.000018);
    scene.background = new THREE.Color(0x010206);

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileCubemapShader();
      this.loadSpaceHdri();
    }

    // Stark Vacuum Solar Key Light (4096x4096 4K Shadows) + Optical Lensflare + Planetary Albedo Bounce
    this.sunLight = new THREE.DirectionalLight(0xfffcf5, 5.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 650;
    const d = 72;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;

    const lensflare = new Lensflare();
    const flareTex = getSolarFlareTexture();
    lensflare.addElement(new LensflareElement(flareTex, 260, 0, new THREE.Color(0xfff7ed)));
    lensflare.addElement(new LensflareElement(flareTex, 68, 0.45, new THREE.Color(0x38bdf8)));
    lensflare.addElement(new LensflareElement(flareTex, 95, 0.72, new THREE.Color(0xfbbf24)));
    this.sunLight.add(lensflare);

    this.rimLight = new THREE.DirectionalLight(0x6ba4d9, 1.35);
    this.rimLight.position.set(-250, -120, 220);

    this.hemiLight = new THREE.HemisphereLight(0x688fb8, 0x1a1410, 0.72);
    this.group.add(this.sunLight, this.sunLight.target, this.rimLight, this.hemiLight);

    // 1. Real 2K ESO/NASA Milky Way Galactic Core Panorama
    const skyGeo = new THREE.SphereGeometry(13500, 48, 32);
    const milkyTex = loadCachedTexture('/textures/planets/2k_stars_milky_way.jpg');
    this.milkyWaySphere = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({
        map: milkyTex,
        color: 0x7c8ca1,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.group.add(this.milkyWaySphere);

    // 2. Physical Solar Disc & Anamorphic Lens Corona
    const sunBillboardGeo = new THREE.PlaneGeometry(2100, 2100);
    const sunBillboardMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float core = exp(-r * r * 52.0) * 4.2;
          float corona = exp(-r * 5.2) * 0.72;
          float anamorphic = exp(-abs(vUv.y) * 46.0) * exp(-abs(vUv.x) * 2.6) * 0.65;
          float diagStreak = exp(-abs(vUv.x - vUv.y) * 55.0) * exp(-r * 4.0) * 0.25;
          float intensity = core + corona + anamorphic + diagStreak;
          vec3 col = mix(vec3(1.0, 0.76, 0.44), vec3(1.0, 0.99, 0.96), clamp(core, 0.0, 1.0));
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
        }
      `,
    });
    this.sunCoronaSprite = new THREE.Mesh(sunBillboardGeo, sunBillboardMat);
    this.group.add(this.sunCoronaSprite);

    // 3. 3,200 Multi-Spectral Airy-Disk Stars (Planckian O/B/G/K/M temperatures — ZERO square pixels!)
    const starCount = 3200;
    const starPos = new Float32Array(starCount * 3);
    const starColor = new Float32Array(starCount * 3);
    const starMag = new Float32Array(starCount);
    const spectralPalette = [
      [0.68, 0.82, 1.0],  // O/B blue-white
      [0.94, 0.96, 1.0],  // A white
      [1.0, 0.97, 0.88],  // G solar ivory
      [1.0, 0.84, 0.64],  // K amber
      [1.0, 0.68, 0.48],  // M red-orange giant
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 6200 + Math.random() * 4200;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const sp = spectralPalette[i % spectralPalette.length]!;
      starColor[i * 3] = sp[0]!;
      starColor[i * 3 + 1] = sp[1]!;
      starColor[i * 3 + 2] = sp[2]!;
      starMag[i] = Math.pow(Math.random(), 2.4) * 4.8 + 1.4;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColor, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starMag, 1));
    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aColor;
        attribute float aSize;
        varying vec3 vCol;
        void main() {
          vCol = aColor;
          gl_PointSize = aSize;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        varying vec3 vCol;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;
          float airy = exp(-r2 * 5.8);
          float crossSpike = (exp(-abs(p.x) * 14.0) + exp(-abs(p.y) * 14.0)) * exp(-r2 * 2.5) * 0.22;
          float a = clamp(airy + crossSpike, 0.0, 1.0);
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(vCol * (airy * 1.4 + crossSpike), a);
        }
      `,
    });
    this.starField = new THREE.Points(starGeo, starMat);
    this.group.add(this.starField);

    // 4. Planet, Shadowed Rings & Colonized Moons Group
    this.group.add(this.planetGroup);

    // 5. Craggy Regolith-Textured 3D Asteroid Belt Field
    const rockGeo = new THREE.IcosahedronGeometry(1, 2);
    const rockPos = rockGeo.attributes.position;
    if (rockPos) {
      for (let i = 0; i < rockPos.count; i++) {
        const vx = rockPos.getX(i);
        const vy = rockPos.getY(i);
        const vz = rockPos.getZ(i);
        const crag = 0.76 + 0.36 * Math.sin(vx * 5.2 + vy * 3.7) * Math.cos(vz * 4.4);
        rockPos.setXYZ(i, vx * crag, vy * crag * 0.78, vz * crag);
      }
      rockGeo.computeVertexNormals();
    }
    const moonSurfaceTex = loadCachedTexture('/textures/planets/moon_1024.jpg');
    const rockMat = new THREE.MeshStandardMaterial({
      map: moonSurfaceTex,
      bumpMap: moonSurfaceTex,
      bumpScale: 0.45,
      color: 0x6b7280,
      roughness: 0.92,
      metalness: 0.12,
    });
    const asteroidCount = 90;
    this.asteroidInstanced = new THREE.InstancedMesh(rockGeo, rockMat, asteroidCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < asteroidCount; i++) {
      const ang = (i / asteroidCount) * Math.PI * 2 + (i % 7) * 0.3;
      const dist = 380 + ((i * 47) % 2400);
      dummy.position.set(
        Math.cos(ang) * dist,
        ((i * 29) % 260) - 130,
        Math.sin(ang) * dist - 600,
      );
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      const s = 4.2 + (i % 6) * 3.8;
      dummy.scale.set(s * 1.35, s * 0.82, s);
      dummy.updateMatrix();
      this.asteroidInstanced.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(this.asteroidInstanced);

    // 6. Soft Bokeh Micrometeoroid Dust Motes (subtle motion cue — ZERO square pixels!)
    const dustCount = 550;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 280;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 240;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 280;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(65.0 / max(1.0, -mv.z), 1.0, 4.0);
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;
          float a = exp(-r2 * 4.5) * 0.28;
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(0.75, 0.86, 0.98, a);
        }
      `,
    });
    this.spaceDust = new THREE.Points(dustGeo, dustMat);
    this.group.add(this.spaceDust);

    scene.add(this.group);
  }

  /**
   * Bakes a High-Dynamic-Range (HDR) 3D Orbital Reflection Probe directly into a PMREM cubemap:
   * - Pitch-black vacuum contrast + blazing 22x HDR solar disc + ice-blue planetary limb arc + warm amber galactic rim.
   * - Gives brushed titanium, raw chrome scratches, gold Kapton foil & gunmetal armor razor-sharp metallic reflections!
   */
  private loadSpaceHdri(): void {
    if (!this.pmremGenerator || this.disposed) return;
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x010206);

    // 1. Blazing HDR Solar Specular Key Disc + Corona
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(9, 24, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(22.0, 19.5, 16.0) }),
    );
    sunCore.position.copy(this.sunDir).multiplyScalar(80);
    envScene.add(sunCore);

    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(22, 24, 16),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.6, 2.7, 1.7),
        transparent: true,
        opacity: 0.45,
      }),
    );
    sunHalo.position.copy(this.sunDir).multiplyScalar(82);
    envScene.add(sunHalo);

    // 2. Luminous Ice-Cyan Planetary Atmosphere Limb Bounce (below & ahead)
    const planetArc = new THREE.Mesh(
      new THREE.SphereGeometry(52, 32, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 2.15, 3.85) }),
    );
    planetArc.position.set(-28, -68, -58);
    envScene.add(planetArc);

    // 3. Warm Amber/Bronze Galactic Core & Station Sodium Rim Strip (opposing grazing angle)
    const warmRim = new THREE.Mesh(
      new THREE.BoxGeometry(95, 14, 18),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.35, 1.35, 0.58) }),
    );
    warmRim.position.set(-65, 22, 55);
    warmRim.lookAt(0, 0, 0);
    envScene.add(warmRim);

    // 4. Overhead Aerospace Specular Light-Ribs (gliding chrome highlight bands across curved hull chines!)
    const ribs: THREE.Mesh[] = [];
    for (let i = -1; i <= 1; i++) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(10, 4, 110),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 2.5, 3.15) }),
      );
      rib.position.set(i * 32, 78, 0);
      rib.lookAt(0, 0, 0);
      envScene.add(rib);
      ribs.push(rib);
    }

    this.orbitalEnvRt?.dispose();
    this.orbitalEnvRt = this.pmremGenerator.fromScene(envScene, 0.018);
    this.scene.environment = this.orbitalEnvRt.texture;
    this.scene.environmentIntensity = 1.68;

    sunCore.geometry.dispose();
    (sunCore.material as THREE.Material).dispose();
    sunHalo.geometry.dispose();
    (sunHalo.material as THREE.Material).dispose();
    planetArc.geometry.dispose();
    (planetArc.material as THREE.Material).dispose();
    warmRim.geometry.dispose();
    (warmRim.material as THREE.Material).dispose();
    for (const rib of ribs) {
      rib.geometry.dispose();
      (rib.material as THREE.Material).dispose();
    }
  }

  private createEarthTerminatorMesh(radius: number): THREE.Mesh {
    const dayTex = loadCachedTexture('/textures/planets/earth_atmos_2048.jpg');
    const nightTex = loadCachedTexture('/textures/planets/earth_lights_2048.png');
    const normTex = loadCachedTexture('/textures/planets/earth_normal_2048.jpg', false);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: dayTex },
        uNightMap: { value: nightTex },
        uNormalMap: { value: normTex },
        uSunDir: { value: this.sunDir },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uDayMap;
        uniform sampler2D uNightMap;
        uniform sampler2D uNormalMap;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;

        void main() {
          vec3 dayCol = texture2D(uDayMap, vUv).rgb;
          vec3 nightLights = texture2D(uNightMap, vUv).rgb;
          vec3 nSample = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;

          vec3 N = normalize(vNormalW + vec3(nSample.x, nSample.y, 0.0) * 0.35);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);

          float NdotL = dot(N, L);
          float dayLit = smoothstep(-0.08, 0.85, NdotL);
          float nightMask = smoothstep(0.08, -0.18, NdotL);
          float twilightBand = exp(-pow(NdotL * 7.5, 2.0)) * 0.35;

          // Specular solar glint over Earth's oceans (where blue > red*1.2)
          float isOcean = smoothstep(0.02, 0.14, dayCol.b - dayCol.r * 1.15);
          vec3 H = normalize(L + V);
          float oceanSpec = pow(max(0.0, dot(N, H)), 90.0) * isOcean * max(0.0, NdotL) * 0.85;

          // Rayleigh blue atmospheric scattering toward planetary limb
          float fresnel = pow(1.0 - clamp(dot(normalize(vNormalW), V), 0.0, 1.0), 3.2);
          vec3 atmoScatter = vec3(0.22, 0.54, 0.98) * fresnel * smoothstep(-0.22, 0.45, NdotL) * 0.78;
          vec3 sunsetTerminator = vec3(0.95, 0.38, 0.12) * twilightBand * (0.4 + fresnel);

          vec3 finalCol =
            dayCol * (0.015 + dayLit * 1.18) +
            vec3(1.0, 0.95, 0.85) * oceanSpec +
            nightLights * vec3(1.35, 0.92, 0.42) * nightMask * 1.45 +
            atmoScatter +
            sunsetTerminator;

          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), mat);
  }

  configureSector(sector: TheaterSector): void {
    if (this.loadedSectorId === sector.id) return;
    this.loadedSectorId = sector.id;

    while (this.planetGroup.children.length > 0) {
      this.planetGroup.remove(this.planetGroup.children[0]!);
    }
    this.orbitalStations = [];
    this.celestialBodies = [];
    this.impactedBodyKeys.clear();
    this.rotatingPlanet = null;
    this.rotatingClouds = null;

    const pv: PlanetVisualConfig = sector.planetVisual ?? {
      planetName: 'Saturn',
      primaryColor: '#eab308',
      secondaryColor: '#a16207',
      atmosphereColor: '#fde047',
      hasRings: true,
      moons: [{ name: 'Titan', colonyName: 'Titan Kraken Spacedock', color: '#f59e0b', radius: 48 }],
    };

    const isGasGiant =
      pv.planetName === 'Jupiter' || pv.planetName === 'Saturn' || pv.planetName === 'Neptune';
    const planetRadius = isGasGiant ? 1080 : 720;
    const planetCenter = new THREE.Vector3(-1350, 380, -4600);

    // 1. Primary 2K NASA Textured Planet Sphere (ISS Terminator Shader for Earth!)
    let planetMesh: THREE.Mesh;
    if (pv.planetName === 'Earth') {
      planetMesh = this.createEarthTerminatorMesh(planetRadius);
    } else {
      const texPath = PLANET_TEXTURE_MAP[pv.planetName] ?? '/textures/planets/2k_saturn.jpg';
      const planetAlbedo = loadCachedTexture(texPath);
      planetMesh = new THREE.Mesh(
        new THREE.SphereGeometry(planetRadius, 64, 48),
        new THREE.MeshStandardMaterial({
          map: planetAlbedo,
          roughness: isGasGiant ? 0.72 : 0.85,
          metalness: 0.04,
        }),
      );
    }
    planetMesh.position.copy(planetCenter);
    planetMesh.rotation.z = 0.18;
    this.planetGroup.add(planetMesh);
    this.rotatingPlanet = planetMesh;
    this.celestialBodies.push({
      mesh: planetMesh,
      worldCenter: planetCenter.clone(),
      radius: planetRadius,
    });

    if (pv.planetName === 'Earth') {
      const cloudsTex = loadCachedTexture('/textures/planets/earth_clouds_1024.png');
      const cloudsMesh = new THREE.Mesh(
        new THREE.SphereGeometry(planetRadius * 1.011, 64, 48),
        new THREE.MeshStandardMaterial({
          map: cloudsTex,
          transparent: true,
          opacity: 0.76,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      cloudsMesh.position.copy(planetCenter);
      this.planetGroup.add(cloudsMesh);
      this.rotatingClouds = cloudsMesh;
    }

    // Rayleigh Atmospheric Limb-Glow Halo Shell
    const atmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.042, 48, 36),
      new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uAtmoColor: { value: new THREE.Color(pv.atmosphereColor) },
          uSunDir: { value: this.sunDir },
        },
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec3 vNormalView;
          varying vec3 vNormalW;
          void main() {
            vNormalView = normalize(normalMatrix * normal);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: /* glsl */ `
          #include <logdepthbuf_pars_fragment>
          uniform vec3 uAtmoColor;
          uniform vec3 uSunDir;
          varying vec3 vNormalView;
          varying vec3 vNormalW;
          void main() {
            float rim = pow(0.66 - dot(vNormalView, vec3(0.0, 0.0, 1.0)), 3.4);
            float sunLit = smoothstep(-0.35, 0.55, dot(-vNormalW, normalize(uSunDir)));
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(uAtmoColor * sunLit, clamp(rim * sunLit * 0.92, 0.0, 0.88));
          }
        `,
      }),
    );
    atmoMesh.position.copy(planetCenter);
    this.planetGroup.add(atmoMesh);

    // 2. Real NASA Cassini 2K Ice Rings WITH Cylindrical Planetary Eclipse Shadow!
    if (pv.hasRings) {
      const innerR = planetRadius * 1.28;
      const outerR = planetRadius * 2.45;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 4);
      const pos = ringGeo.attributes.position!;
      const uv = ringGeo.attributes.uv!;
      const v3 = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v3.fromBufferAttribute(pos, i);
        const radialFrac = (v3.length() - innerR) / (outerR - innerR);
        uv.setXY(i, radialFrac, 0.5);
      }
      ringGeo.rotateX(Math.PI / 2.25);

      const ringTex = loadCachedTexture('/textures/planets/2k_saturn_ring_alpha.png');
      const ringMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uRingTex: { value: ringTex },
          uTint: { value: new THREE.Color(pv.ringColor ?? '#f5ebd6') },
          uPlanetCenter: { value: planetCenter.clone() },
          uPlanetRadius: { value: planetRadius * 0.98 },
          uSunDir: { value: this.sunDir },
          uOpacity: { value: pv.planetName === 'Saturn' ? 0.95 : 0.45 },
        },
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: /* glsl */ `
          #include <logdepthbuf_pars_fragment>
          uniform sampler2D uRingTex;
          uniform vec3 uTint;
          uniform vec3 uPlanetCenter;
          uniform float uPlanetRadius;
          uniform vec3 uSunDir;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          void main() {
            vec4 texel = texture2D(uRingTex, vUv);
            float alpha = texel.a * uOpacity;
            if (alpha < 0.01) discard;

            // Cylindrical planetary eclipse shadow cast across the rings away from the sun!
            vec3 rel = vWorldPos - uPlanetCenter;
            vec3 L = normalize(uSunDir);
            float alongSun = dot(rel, L);
            vec3 perp = rel - L * alongSun;
            float shadow = alongSun < 0.0
              ? smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.04, length(perp))
              : 1.0;

            vec3 col = texel.rgb * uTint * (0.06 + 0.94 * shadow);
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const rings = new THREE.Mesh(ringGeo, ringMat);
      rings.position.copy(planetCenter);
      rings.rotation.z = 0.24;
      this.planetGroup.add(rings);
    }

    // 3. Cratered NASA LRO Moons with Subterranean Crater-Rim Micro-City Filaments & Skeletal Titanium Spacedocks!
    const moonTex = loadCachedTexture('/textures/planets/moon_1024.jpg');
    pv.moons.forEach((moon, idx) => {
      const moonHolder = new THREE.Group();
      const mx = idx === 0 ? 780 : idx === 1 ? -920 : 1250;
      const my = idx === 0 ? 110 : idx === 1 ? -140 : 260;
      const mz = -1850 - idx * 650;
      moonHolder.position.set(mx, my, mz);

      const mRadius = moon.radius * 3.4;
      const moonMat = new THREE.ShaderMaterial({
        uniforms: {
          uMoonTex: { value: moonTex },
          uTint: { value: new THREE.Color(moon.color) },
          uSunDir: { value: this.sunDir },
        },
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;
          varying vec3 vNormalW;
          varying vec3 vLocalDir;
          void main() {
            vUv = uv;
            vLocalDir = normalize(position);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: /* glsl */ `
          #include <logdepthbuf_pars_fragment>
          uniform sampler2D uMoonTex;
          uniform vec3 uTint;
          uniform vec3 uSunDir;
          varying vec2 vUv;
          varying vec3 vNormalW;
          varying vec3 vLocalDir;

          float hash21(vec2 p) {
            p = fract(p * vec2(234.34, 435.345));
            p += dot(p, p + 34.23);
            return fract(p.x * p.y);
          }

          void main() {
            vec3 regolith = texture2D(uMoonTex, vUv).rgb * uTint;
            float NdotL = dot(normalize(vNormalW), normalize(uSunDir));
            float diff = smoothstep(-0.06, 0.88, NdotL);

            // Delicate subterranean crater-colony micro-light filaments facing combat zone (+Z)
            float colonyPatch = smoothstep(0.82, 0.96, dot(vLocalDir, normalize(vec3(-0.15, 0.12, 0.98))));
            vec2 gridUv = vUv * vec2(180.0, 90.0);
            float cell = hash21(floor(gridUv));
            vec2 fracUv = fract(gridUv) - 0.5;
            float microDot = exp(-dot(fracUv, fracUv) * 26.0) * step(0.72, cell);
            vec3 colonyGlow = vec3(1.35, 0.88, 0.38) * microDot * colonyPatch * (1.15 - diff * 0.55);

            vec3 col = regolith * (0.025 + diff * 1.12) + colonyGlow;
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(mRadius, 48, 36), moonMat);
      moonHolder.add(moonMesh);
      this.celestialBodies.push({
        mesh: moonMesh,
        worldCenter: new THREE.Vector3(mx, my, mz),
        radius: mRadius,
      });

      // Gritty Skeletal Titanium Centrifuge Orbital Spacedock
      const station = new THREE.Group();
      const darkTitanium = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.36,
        metalness: 0.88,
      });
      const torusRing = new THREE.Mesh(new THREE.TorusGeometry(34, 2.2, 12, 48), darkTitanium);
      const hubSpindle = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 68, 12), darkTitanium);
      hubSpindle.rotation.x = Math.PI / 2;
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 66, 8), darkTitanium);
        spoke.rotation.z = (sp * Math.PI) / 2;
        station.add(spoke);
      }
      const strobe = new THREE.Mesh(
        new THREE.SphereGeometry(1.6, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
      );
      strobe.position.z = 35;
      station.add(torusRing, hubSpindle, strobe);
      station.position.set(mx > 0 ? -mRadius * 1.55 : mRadius * 1.55, 18, mRadius * 0.55);
      moonHolder.add(station);
      this.orbitalStations.push(station);

      this.planetGroup.add(moonHolder);
    });

    // 4. Visible 3D Earth Globe (with ISS Day/Night Terminator Shader!) in Outer Sectors
    if (pv.planetName !== 'Earth') {
      const earthCenter = new THREE.Vector3(2250, 480, -4400);
      const remoteEarth = this.createEarthTerminatorMesh(240);
      remoteEarth.position.copy(earthCenter);
      this.planetGroup.add(remoteEarth);
      this.celestialBodies.push({
        mesh: remoteEarth,
        worldCenter: earthCenter.clone(),
        radius: 240,
      });
    }
  }

  /**
   * Projects a conformal 3D spherical-cap thermonuclear magma crater & radial ejecta scar
   * directly onto the impacted Moon, Planet, or Earth sphere (rotates with the planet,
   * never overhangs small moons, and never spawns floating discs in empty fleet space!).
   */
  spawnPlanetaryNuclearScar(pos: Vec3): void {
    const hitVec = new THREE.Vector3(pos.x, pos.y, pos.z);
    let bestBody: { mesh: THREE.Object3D; worldCenter: THREE.Vector3; radius: number } | null = null;
    let bestSurfaceGap = Infinity;

    for (const body of this.celestialBodies) {
      const distFromCenter = hitVec.distanceTo(body.worldCenter);
      const gap = Math.abs(distFromCenter - body.radius);
      if (distFromCenter <= body.radius * 1.45 && gap < bestSurfaceGap) {
        bestSurfaceGap = gap;
        bestBody = body;
      }
    }

    // Do NOT spawn a planetary crater disc in empty vacuum when nuking a starship fleet!
    if (!bestBody) return;

    const dedupeKey = `${Math.round(pos.x * 0.05)}_${Math.round(pos.y * 0.05)}_${Math.round(pos.z * 0.05)}`;
    if (this.impactedBodyKeys.has(dedupeKey)) return;
    this.impactedBodyKeys.add(dedupeKey);

    bestBody.mesh.updateMatrixWorld(true);
    const localHit = bestBody.mesh.worldToLocal(hitVec.clone());
    if (localHit.lengthSq() < 1e-4) {
      localHit.set(0, 0, 1);
    }
    const localDir = localHit.normalize();

    // Conformal spherical cap hugging the exact planet/moon curvature (radius * 1.014 clears clouds & prevents Z-fighting)
    const capAngularRadius = THREE.MathUtils.clamp(0.28, 0.14, bestBody.radius > 500 ? 0.19 : 0.34);
    const capGeo = new THREE.SphereGeometry(
      bestBody.radius * 1.014,
      36,
      20,
      0,
      Math.PI * 2,
      0,
      capAngularRadius,
    );

    const scarMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      uniforms: {
        uMaxTheta: { value: capAngularRadius },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform float uMaxTheta;
        varying vec3 vLocalPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        void main() {
          // SphereGeometry cap pole is +Y (0, 1, 0)
          float theta = acos(clamp(vLocalPos.y, -1.0, 1.0));
          float r = clamp(theta / max(0.001, uMaxTheta), 0.0, 1.0);
          if (r > 1.0) discard;

          float angle = atan(vLocalPos.z, vLocalPos.x);
          float rays = 0.55 + 0.45 * sin(angle * 11.0 + r * 8.0) * cos(angle * 7.0 - r * 5.0);
          float core = exp(-r * r * 18.0);
          float calderaRim = exp(-pow((r - 0.34) * 7.5, 2.0));
          float ejecta = exp(-r * 3.2) * rays * 0.65;

          vec3 whiteCore = vec3(2.4, 2.1, 1.7) * core;
          vec3 moltenRing = vec3(1.8, 0.58, 0.08) * (calderaRim * 0.95 + ejecta);
          vec3 darkScorch = vec3(0.75, 0.12, 0.02) * smoothstep(1.0, 0.25, r) * 0.45;
          float alpha = clamp((core + calderaRim * 0.85 + ejecta * 0.7) * (1.0 - r), 0.0, 0.96);
          if (alpha < 0.01) discard;
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(whiteCore + moltenRing + darkScorch, alpha);
        }
      `,
    });

    const capMesh = new THREE.Mesh(capGeo, scarMat);
    // Rotate cap's +Y pole onto localDir
    capMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), localDir);
    bestBody.mesh.add(capMesh);
  }

  update(
    elapsedSec: number,
    camera: THREE.Camera,
    focusAnchor: THREE.Vector3,
    _radiationLayerDepth: number,
  ): void {
    this.milkyWaySphere.position.copy(camera.position);
    this.starField.position.copy(camera.position);

    this.sunCoronaSprite.position.copy(camera.position).addScaledVector(this.sunDir, 7800);
    this.sunCoronaSprite.lookAt(camera.position);

    if (this.rotatingPlanet) {
      this.rotatingPlanet.rotation.y = elapsedSec * 0.012;
    }
    if (this.rotatingClouds) {
      this.rotatingClouds.rotation.y = elapsedSec * 0.017;
    }

    for (const st of this.orbitalStations) {
      st.rotation.z = elapsedSec * 0.28;
    }

    this.sunLight.position.copy(focusAnchor).addScaledVector(this.sunDir, 340);
    this.sunLight.target.position.copy(focusAnchor);
    this.sunLight.target.updateMatrixWorld();

    const boxSnapX = Math.floor(camera.position.x / 280) * 280 + 140;
    const boxSnapY = Math.floor(camera.position.y / 240) * 240 + 120;
    const boxSnapZ = Math.floor(camera.position.z / 280) * 280 + 140;
    this.spaceDust.position.set(boxSnapX, boxSnapY, boxSnapZ);
  }

  dispose(): void {
    this.disposed = true;
    this.milkyWaySphere.geometry.dispose();
    (this.milkyWaySphere.material as THREE.Material).dispose();
    this.sunCoronaSprite.geometry.dispose();
    (this.sunCoronaSprite.material as THREE.Material).dispose();
    this.starField.geometry.dispose();
    this.starField.material.dispose();
    this.asteroidInstanced.geometry.dispose();
    this.spaceDust.geometry.dispose();
    this.spaceDust.material.dispose();
    this.orbitalEnvRt?.dispose();
    this.pmremGenerator?.dispose();
  }
}
