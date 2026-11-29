import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { PlanetVisualConfig, TheaterSector, Vec3 } from '@/types/game';

const texLoader = new THREE.TextureLoader();
const spaceTexCache = new Map<string, THREE.Texture>();

function loadCachedTexture(path: string, srgb = true): THREE.Texture {
  const existing = spaceTexCache.get(path);
  if (existing) return existing;
  const tex = texLoader.load(path);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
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
 * Photorealistic Deep-Space Solar System Environment powered by Real 2K NASA Planetary & Milky Way Maps:
 * - Real 2K ESO/NASA Milky Way Panorama Sky Sphere + 3,200 Multi-Spectral 3D Stars + Solar Corona
 * - Real 2K NASA Planetary Spheres (Earth + 2K Normal + Clouds + Night City Lights, Mars, Ceres, Jupiter, Saturn + Cassini Ring Alpha, Neptune)
 * - Rayleigh Atmospheric Fresnel Limb-Glow Shells
 * - Real NASA LRO Cratered Moons with Illuminated Geodesic Colony Bio-Domes & Rotating Orbital Spacedocks
 */
export class SpaceEnvironment {
  public readonly group = new THREE.Group();
  private milkyWaySphere: THREE.Mesh;
  private sunCoronaSprite: THREE.Mesh;
  private starField: THREE.Points;
  private planetGroup = new THREE.Group();
  private rotatingPlanet: THREE.Object3D | null = null;
  private rotatingClouds: THREE.Object3D | null = null;
  private orbitalStations: THREE.Object3D[] = [];
  private asteroidInstanced: THREE.InstancedMesh;
  private radiationPlane: THREE.Object3D;
  private spaceDust: THREE.Points;
  public readonly sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private loadedSectorId = '';
  private sunDir = new THREE.Vector3(0.68, 0.36, -0.63).normalize();
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    scene.fog = new THREE.FogExp2(0x01030a, 0.000035);
    scene.background = new THREE.Color(0x010308);

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileEquirectangularShader();
      this.loadSpaceHdri();
    }

    // Shadow-Casting Solar Starlight + Cool Nebula Rim Light
    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 4.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 700;
    const d = 150;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    this.rimLight.position.set(-250, -120, 220);

    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.75);
    this.group.add(this.sunLight, this.sunLight.target, this.rimLight, this.hemiLight);

    // 1. Real 2K ESO/NASA Milky Way Panorama Sky Sphere
    const skyGeo = new THREE.SphereGeometry(13000, 48, 32);
    const milkyTex = loadCachedTexture('/textures/planets/2k_stars_milky_way.jpg');
    this.milkyWaySphere = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({
        map: milkyTex,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.group.add(this.milkyWaySphere);

    // Blazing Solar Star Disc & Volumetric Corona Billboard in Sun Direction
    const sunBillboardGeo = new THREE.PlaneGeometry(1800, 1800);
    const sunBillboardMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          float core = exp(-r * r * 38.0) * 3.5;
          float corona = exp(-r * 4.5) * 0.85;
          float rays = exp(-abs(vUv.x) * 28.0) * exp(-r * 2.5) * 0.45 +
                       exp(-abs(vUv.y) * 28.0) * exp(-r * 2.5) * 0.45;
          float a = clamp(core + corona + rays, 0.0, 1.0);
          vec3 col = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.98, 0.92), clamp(core, 0.0, 1.0));
          gl_FragColor = vec4(col * (core + corona + rays), a);
        }
      `,
    });
    this.sunCoronaSprite = new THREE.Mesh(sunBillboardGeo, sunBillboardMat);
    this.group.add(this.sunCoronaSprite);

    // 2. Crisp Foreground 3D Starfield
    const starCount = 2400;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 5500 + Math.random() * 4000;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 12,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.group.add(this.starField);

    // 3. Planet, Rings & Colonized Moons Group
    this.group.add(this.planetGroup);

    // 4. Real Moon-Textured 3D Asteroid Field
    const rockGeo = new THREE.IcosahedronGeometry(1, 2);
    const rockPos = rockGeo.attributes.position;
    if (rockPos) {
      for (let i = 0; i < rockPos.count; i++) {
        const vx = rockPos.getX(i);
        const vy = rockPos.getY(i);
        const vz = rockPos.getZ(i);
        const crag = 0.78 + 0.34 * Math.sin(vx * 5.2 + vy * 3.7) * Math.cos(vz * 4.4);
        rockPos.setXYZ(i, vx * crag, vy * crag * 0.78, vz * crag);
      }
      rockGeo.computeVertexNormals();
    }
    const moonSurfaceTex = loadCachedTexture('/textures/planets/moon_1024.jpg');
    const rockMat = new THREE.MeshStandardMaterial({
      map: moonSurfaceTex,
      color: 0x94a3b8,
      roughness: 0.88,
      metalness: 0.14,
    });
    const asteroidCount = 95;
    this.asteroidInstanced = new THREE.InstancedMesh(rockGeo, rockMat, asteroidCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < asteroidCount; i++) {
      const ang = (i / asteroidCount) * Math.PI * 2 + (i % 7) * 0.3;
      const dist = 360 + ((i * 47) % 2400);
      dummy.position.set(
        Math.cos(ang) * dist,
        ((i * 29) % 260) - 130,
        Math.sin(ang) * dist - 600,
      );
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      const s = 4.2 + (i % 6) * 3.8;
      dummy.scale.set(s * 1.3, s * 0.85, s);
      dummy.updateMatrix();
      this.asteroidInstanced.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(this.asteroidInstanced);

    // 5. Magnetosphere Radiation Layer Grid
    const radGrid = new THREE.GridHelper(6000, 48, 0x0ea5e9, 0x075985);
    (radGrid.material as THREE.Material).transparent = true;
    (radGrid.material as THREE.Material).opacity = 0.09;
    this.radiationPlane = radGrid;
    this.group.add(this.radiationPlane);

    // 6. Nearby Orbital Stardust Particles
    const dustCount = 900;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 280;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 240;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 280;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.spaceDust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xbae6fd,
        size: 0.46,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    );
    this.group.add(this.spaceDust);

    scene.add(this.group);
  }

  private loadSpaceHdri(): void {
    if (!this.pmremGenerator) return;
    new RGBELoader().load(
      '/textures/env/puresky_1k.hdr',
      (hdr) => {
        if (this.disposed || !this.pmremGenerator) {
          hdr.dispose();
          return;
        }
        const rt = this.pmremGenerator.fromEquirectangular(hdr);
        hdr.dispose();
        this.scene.environment = rt.texture;
        this.scene.environmentIntensity = 0.9;
      },
      undefined,
      () => undefined,
    );
  }

  configureSector(sector: TheaterSector): void {
    if (this.loadedSectorId === sector.id) return;
    this.loadedSectorId = sector.id;

    while (this.planetGroup.children.length > 0) {
      this.planetGroup.remove(this.planetGroup.children[0]!);
    }
    this.orbitalStations = [];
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

    // 1. Primary 2K NASA Textured Planet Sphere
    const texPath = PLANET_TEXTURE_MAP[pv.planetName] ?? '/textures/planets/2k_saturn.jpg';
    const planetAlbedo = loadCachedTexture(texPath);

    const planetMatParams: THREE.MeshStandardMaterialParameters = {
      map: planetAlbedo,
      roughness: isGasGiant ? 0.65 : 0.78,
      metalness: 0.05,
    };

    if (pv.planetName === 'Earth') {
      planetMatParams.normalMap = loadCachedTexture('/textures/planets/earth_normal_2048.jpg', false);
      planetMatParams.normalScale = new THREE.Vector2(1.2, 1.2);
      planetMatParams.emissiveMap = loadCachedTexture('/textures/planets/earth_lights_2048.png');
      planetMatParams.emissive = new THREE.Color(0xffcc66);
      planetMatParams.emissiveIntensity = 0.75;
    }

    const planetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius, 64, 48),
      new THREE.MeshStandardMaterial(planetMatParams),
    );
    planetMesh.position.copy(planetCenter);
    planetMesh.rotation.z = 0.18;
    this.planetGroup.add(planetMesh);
    this.rotatingPlanet = planetMesh;

    // Real NASA Cloud Layer for Earth
    if (pv.planetName === 'Earth') {
      const cloudsTex = loadCachedTexture('/textures/planets/earth_clouds_1024.png');
      const cloudsMesh = new THREE.Mesh(
        new THREE.SphereGeometry(planetRadius * 1.012, 64, 48),
        new THREE.MeshStandardMaterial({
          map: cloudsTex,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      cloudsMesh.position.copy(planetCenter);
      this.planetGroup.add(cloudsMesh);
      this.rotatingClouds = cloudsMesh;
    }

    // Rayleigh Atmospheric Fresnel Limb-Glow Halo Shell
    const atmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.045, 48, 36),
      new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uAtmoColor: { value: new THREE.Color(pv.atmosphereColor) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormalView;
          void main() {
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uAtmoColor;
          varying vec3 vNormalView;
          void main() {
            float intensity = pow(0.68 - dot(vNormalView, vec3(0.0, 0.0, 1.0)), 3.2);
            gl_FragColor = vec4(uAtmoColor, clamp(intensity * 0.95, 0.0, 0.9));
          }
        `,
      }),
    );
    atmoMesh.position.copy(planetCenter);
    this.planetGroup.add(atmoMesh);

    // 2. Real NASA Cassini Alpha-Mapped 3D Planetary Rings (Saturn / Neptune)
    if (pv.hasRings) {
      const innerR = planetRadius * 1.28;
      const outerR = planetRadius * 2.42;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 4);
      // Map RingGeometry UVs radially (u = 0 at inner edge -> 1 at outer edge) for NASA 2k_saturn_ring_alpha.png!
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
      const rings = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          map: ringTex,
          color: pv.ringColor ?? '#ffffff',
          transparent: true,
          opacity: pv.planetName === 'Saturn' ? 0.94 : 0.42,
          side: THREE.DoubleSide,
          roughness: 0.6,
          depthWrite: false,
        }),
      );
      rings.position.copy(planetCenter);
      rings.rotation.z = 0.24;
      this.planetGroup.add(rings);
    }

    // 3. Real NASA LRO Textured Moons + Glowing Colony Bio-Domes + Rotating Orbital Ring Spacedocks!
    const moonTex = loadCachedTexture('/textures/planets/moon_1024.jpg');
    pv.moons.forEach((moon, idx) => {
      const moonHolder = new THREE.Group();
      const mx = idx === 0 ? 780 : idx === 1 ? -920 : 1250;
      const my = idx === 0 ? 110 : idx === 1 ? -140 : 260;
      const mz = -1850 - idx * 650;
      moonHolder.position.set(mx, my, mz);

      const mRadius = moon.radius * 3.4;
      const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(mRadius, 48, 36),
        new THREE.MeshStandardMaterial({
          map: moonTex,
          bumpMap: moonTex,
          bumpScale: 1.8,
          color: moon.color,
          roughness: 0.85,
          metalness: 0.08,
        }),
      );
      moonHolder.add(moonMesh);

      // Glowing Geodesic Colony Bio-Domes & City Grid on the Moon!
      for (let d = 0; d < 5; d++) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(mRadius * (0.085 + (d % 2) * 0.035), 16, 12),
          new THREE.MeshBasicMaterial({
            color: d % 2 === 0 ? 0x38bdf8 : 0xfde047,
          }),
        );
        const lat = 0.22 + (d - 2) * 0.16;
        const lon = -0.52 + d * 0.22;
        dome.position.set(
          Math.sin(lon) * Math.cos(lat) * mRadius * 0.995,
          Math.sin(lat) * mRadius * 0.995,
          Math.cos(lon) * Math.cos(lat) * mRadius * 0.995,
        );
        moonHolder.add(dome);
      }

      // Rotating Centrifugal Orbital Ring Spacedock beside the Moon!
      const station = new THREE.Group();
      const torusRing = new THREE.Mesh(
        new THREE.TorusGeometry(38, 3.2, 14, 48),
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          emissive: 0x0284c7,
          emissiveIntensity: 0.4,
          roughness: 0.28,
          metalness: 0.82,
        }),
      );
      const hubSpindle = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 5, 62, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 }),
      );
      hubSpindle.rotation.x = Math.PI / 2;
      const dockBeacon = new THREE.Mesh(
        new THREE.SphereGeometry(4.2, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
      );
      dockBeacon.position.z = 32;
      station.add(torusRing, hubSpindle, dockBeacon);
      station.position.set(mx > 0 ? -mRadius * 1.65 : mRadius * 1.65, 18, mRadius * 0.6);
      moonHolder.add(station);
      this.orbitalStations.push(station);

      this.planetGroup.add(moonHolder);
    });

    // 4. Visible 3D Blue Earth Globe in Outer Sectors so players can target & nuke Earth from anywhere in the Solar System!
    if (pv.planetName !== 'Earth') {
      const earthCenter = new THREE.Vector3(2250, 480, -4400);
      const earthRadius = 240;
      const remoteEarth = new THREE.Mesh(
        new THREE.SphereGeometry(earthRadius, 48, 36),
        new THREE.MeshStandardMaterial({
          map: loadCachedTexture('/textures/planets/earth_atmos_2048.jpg'),
          emissiveMap: loadCachedTexture('/textures/planets/earth_lights_2048.png'),
          emissive: new THREE.Color(0xffcc66),
          emissiveIntensity: 0.9,
          roughness: 0.72,
        }),
      );
      remoteEarth.position.copy(earthCenter);
      this.planetGroup.add(remoteEarth);

      const earthHalo = new THREE.Mesh(
        new THREE.SphereGeometry(earthRadius * 1.08, 36, 28),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.28,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      earthHalo.position.copy(earthCenter);
      this.planetGroup.add(earthHalo);
    }
  }

  /**
   * Burns a permanent glowing molten nuclear impact crater & shockwave ring directly onto a 3D Planet, Moon, or Earth!
   */
  spawnPlanetaryNuclearScar(pos: Vec3): void {
    const scarGroup = new THREE.Group();
    scarGroup.position.set(pos.x, pos.y, pos.z);
    // Orient crater disc facing toward the combat sector origin (0, 0, 0)
    scarGroup.lookAt(0, 0, 0);

    const moltenHeart = new THREE.Mesh(
      new THREE.CircleGeometry(72, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
      }),
    );
    const lavaMantle = new THREE.Mesh(
      new THREE.RingGeometry(64, 155, 44),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    lavaMantle.position.z = 1.2;

    const scorchOuter = new THREE.Mesh(
      new THREE.RingGeometry(145, 245, 44),
      new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    scorchOuter.position.z = 2.0;

    scarGroup.add(moltenHeart, lavaMantle, scorchOuter);
    this.planetGroup.add(scarGroup);
  }

  update(
    elapsedSec: number,
    camera: THREE.Camera,
    focusAnchor: THREE.Vector3,
    radiationLayerDepth: number,
  ): void {
    this.milkyWaySphere.position.copy(camera.position);
    this.starField.position.copy(camera.position);

    this.sunCoronaSprite.position
      .copy(camera.position)
      .addScaledVector(this.sunDir, 7500);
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

    const snapX = Math.round(focusAnchor.x / 120) * 120;
    const snapZ = Math.round(focusAnchor.z / 120) * 120;
    this.radiationPlane.position.set(snapX, -radiationLayerDepth, snapZ);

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
    this.asteroidInstanced.geometry.dispose();
    this.spaceDust.geometry.dispose();
    this.pmremGenerator?.dispose();
  }
}
