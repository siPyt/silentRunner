import * as THREE from 'three';
import type { PlanetVisualConfig, TheaterSector } from '@/types/game';

const PLANET_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosLocal;
  varying vec3 vWorldPos;

  void main() {
    vPosLocal = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PLANET_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAtmosphereColor;
  uniform vec3 uSunDir;
  uniform vec3 uCameraPos;
  uniform float uGasGiant;
  uniform float uTime;

  varying vec3 vNormalWorld;
  varying vec3 vPosLocal;
  varying vec3 vWorldPos;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
        mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x),
        f.y
      ),
      mix(
        mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
        mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise3(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 n = normalize(vNormalWorld);
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    float ndl = dot(n, uSunDir);
    float dayLight = smoothstep(-0.12, 0.85, ndl);

    vec3 surfaceAlbedo;
    if (uGasGiant > 0.5) {
      float turb = fbm(vPosLocal * 6.0 + vec3(uTime * 0.01, 0.0, 0.0));
      float bands = sin(vPosLocal.y * 26.0 + turb * 5.2) * 0.5 + 0.5;
      surfaceAlbedo = mix(uSecondaryColor, uPrimaryColor * 1.22, bands);
    } else {
      float continent = fbm(vPosLocal * 4.2);
      float clouds = smoothstep(0.54, 0.78, fbm(vPosLocal * 7.5 + vec3(uTime * 0.015, 0.0, 0.0)));
      surfaceAlbedo = mix(uPrimaryColor, uSecondaryColor, smoothstep(0.45, 0.62, continent));
      surfaceAlbedo = mix(surfaceAlbedo, vec3(0.96, 0.98, 1.0), clouds * 0.65);
    }

    // Lit day side + subtle ambient fill
    vec3 lit = surfaceAlbedo * (0.04 + dayLight * 1.18);

    // Glowing golden colony city lights on dark night-side terminator!
    float nightMask = smoothstep(0.08, -0.28, ndl);
    float cityCluster = smoothstep(0.68, 0.82, fbm(vPosLocal * 18.0));
    lit += vec3(1.0, 0.76, 0.35) * cityCluster * nightMask * 0.85;

    // Rayleigh Atmospheric Fresnel Rim Glow
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, n)), 3.6);
    lit += uAtmosphereColor * fresnel * (0.35 + max(0.0, ndl) * 0.85);

    gl_FragColor = vec4(lit, 1.0);
  }
`;

/**
 * Renders the 3D Deep-Space Solar System Environment:
 * - Volumetric Nebula & Milky Way Sky Dome + 3,200 Multi-Spectral Starfield + Blazing Sun
 * - Towering GLSL Planet with Night-Side Colony City Lights, Atmospheric Rim Halo & Saturnian Rings
 * - Cratered 3D Moons with Illuminated Geodesic Colony Bio-Domes & Rotating Orbital Spacedocks
 * - Tumbling Shadowed 3D Asteroid Belt & Radiation Layer Plane
 */
export class SpaceEnvironment {
  public readonly group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private starField: THREE.Points;
  private planetGroup = new THREE.Group();
  private planetMat: THREE.ShaderMaterial | null = null;
  private orbitalStations: THREE.Object3D[] = [];
  private asteroidInstanced: THREE.InstancedMesh;
  private radiationPlane: THREE.Mesh;
  private spaceDust: THREE.Points;
  public readonly sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private loadedSectorId = '';
  private sunDir = new THREE.Vector3(0.68, 0.38, -0.62).normalize();

  constructor(
    private readonly scene: THREE.Scene,
    renderer?: THREE.WebGLRenderer,
  ) {
    scene.fog = new THREE.FogExp2(0x020510, 0.000045);
    scene.background = new THREE.Color(0x01030a);

    if (renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.pmremGenerator.compileEquirectangularShader();
    }

    // Crisp Solar Sunlight with Shadows + Cool Nebula Rim Fill
    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 4.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 700;
    const d = 150;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    this.rimLight.position.set(-250, -120, 220);

    this.hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x1e1b4b, 0.85);
    this.group.add(this.sunLight, this.sunLight.target, this.rimLight, this.hemiLight);

    // 1. Deep-Space Nebula & Solar Corona Sky Sphere
    const skyGeo = new THREE.SphereGeometry(12000, 36, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          // Galactic Milky Way & Nebula band
          float band = exp(-pow(abs(d.y * 0.85 + d.x * 0.35) * 3.8, 2.0));
          float swirl = sin(d.x * 7.0 + d.z * 5.0) * 0.5 + 0.5;
          vec3 nebula = mix(vec3(0.01, 0.03, 0.09), vec3(0.06, 0.14, 0.28), band * swirl);
          nebula += vec3(0.12, 0.04, 0.18) * band * (1.0 - swirl) * 0.65;

          // Blazing Solar Star & Corona
          float sunDot = max(0.0, dot(d, uSunDir));
          float sunCore = smoothstep(0.9985, 0.9998, sunDot) * 5.0;
          float sunCorona = pow(sunDot, 42.0) * 1.1 + pow(sunDot, 8.0) * 0.18;
          vec3 col = nebula + vec3(1.0, 0.93, 0.78) * (sunCore + sunCorona);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(this.skyMesh);

    // 2. 3,200 Multi-Color High-Contrast 3D Stars
    const starCount = 3200;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#ddd6fe'),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 6500 + Math.random() * 3500;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length]!;
      starCols[i * 3] = c.r;
      starCols[i * 3 + 1] = c.g;
      starCols[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 16,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    this.group.add(this.starField);

    // 3. Planet, Rings, Moons & Moon Colonies Container
    this.group.add(this.planetGroup);

    // 4. 3D Shadowed Rocky Asteroid Field (InstancedMesh for 60 FPS mobile speed)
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
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.86,
      metalness: 0.18,
    });
    const asteroidCount = 95;
    this.asteroidInstanced = new THREE.InstancedMesh(rockGeo, rockMat, asteroidCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < asteroidCount; i++) {
      const ang = (i / asteroidCount) * Math.PI * 2 + (i % 7) * 0.3;
      const dist = 340 + (i * 47) % 2400;
      dummy.position.set(
        Math.cos(ang) * dist,
        ((i * 29) % 260) - 130,
        Math.sin(ang) * dist - 600,
      );
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      const s = 4 + (i % 6) * 3.8;
      dummy.scale.set(s * 1.3, s * 0.85, s);
      dummy.updateMatrix();
      this.asteroidInstanced.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(this.asteroidInstanced);

    // 5. Magnetosphere / Radiation Sensor-Masking Plane (Space equivalent of Thermocline)
    const radGeo = new THREE.GridHelper(6000, 48, 0x0ea5e9, 0x075985);
    (radGeo.material as THREE.Material).transparent = true;
    (radGeo.material as THREE.Material).opacity = 0.12;
    this.radiationPlane = radGeo as unknown as THREE.Mesh;
    this.group.add(this.radiationPlane);

    // 6. Nearby Orbital Ice / Stardust Motion Particles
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
        color: 0x7dd3fc,
        size: 0.48,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.group.add(this.spaceDust);

    scene.add(this.group);
    this.buildSpaceReflectionEnv();
  }

  private buildSpaceReflectionEnv(): void {
    if (!this.pmremGenerator) return;
    const envScene = new THREE.Scene();
    const envSphere = new THREE.Mesh(
      new THREE.SphereGeometry(60, 20, 14),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: /* glsl */ `
          varying vec3 vP;
          void main() {
            vP = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vP;
          void main() {
            vec3 c = mix(vec3(0.05, 0.12, 0.25), vec3(0.35, 0.65, 0.95), clamp(vP.y * 0.5 + 0.5, 0.0, 1.0));
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      }),
    );
    envScene.add(envSphere);
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.envRenderTarget = this.pmremGenerator.fromScene(envScene, 0.02);
    this.scene.environment = this.envRenderTarget.texture;
    envSphere.geometry.dispose();
    (envSphere.material as THREE.Material).dispose();
  }

  configureSector(sector: TheaterSector): void {
    if (this.loadedSectorId === sector.id) return;
    this.loadedSectorId = sector.id;

    while (this.planetGroup.children.length > 0) {
      this.planetGroup.remove(this.planetGroup.children[0]!);
    }
    this.orbitalStations = [];

    const pv: PlanetVisualConfig = sector.planetVisual ?? {
      planetName: 'Jupiter',
      primaryColor: '#d97706',
      secondaryColor: '#92400e',
      atmosphereColor: '#fcd34d',
      hasRings: false,
      moons: [{ name: 'Europa', colonyName: 'Europa Colony', color: '#e0f2fe', radius: 38 }],
    };

    const isGasGiant =
      pv.planetName === 'Jupiter' || pv.planetName === 'Saturn' || pv.planetName === 'Neptune';

    // Giant Primary Planet off the forward horizon
    this.planetMat = new THREE.ShaderMaterial({
      uniforms: {
        uPrimaryColor: { value: new THREE.Color(pv.primaryColor) },
        uSecondaryColor: { value: new THREE.Color(pv.secondaryColor) },
        uAtmosphereColor: { value: new THREE.Color(pv.atmosphereColor) },
        uSunDir: { value: this.sunDir.clone() },
        uCameraPos: { value: new THREE.Vector3() },
        uGasGiant: { value: isGasGiant ? 1.0 : 0.0 },
        uTime: { value: 0 },
      },
      vertexShader: PLANET_VERTEX_SHADER,
      fragmentShader: PLANET_FRAGMENT_SHADER,
    });

    const planetRadius = isGasGiant ? 1050 : 680;
    const planetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius, 64, 48),
      this.planetMat,
    );
    planetMesh.position.set(-1450, 420, -4800);
    this.planetGroup.add(planetMesh);

    // Glorious 3D Planetary Ice Rings (Saturn / Neptune)
    if (pv.hasRings) {
      const ringGeo = new THREE.RingGeometry(planetRadius * 1.32, planetRadius * 2.35, 96, 8);
      ringGeo.rotateX(Math.PI / 2.25);
      const ringMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uRingColor: { value: new THREE.Color(pv.ringColor ?? '#fef08a') },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uRingColor;
          varying vec2 vUv;
          void main() {
            float r = vUv.y;
            float bands = sin(r * 62.0) * 0.3 + sin(r * 19.0) * 0.4 + 0.55;
            // Cassini division gap
            float cassini = 1.0 - smoothstep(0.56, 0.59, r) * (1.0 - smoothstep(0.63, 0.66, r));
            float alpha = clamp(bands * cassini * 0.72, 0.04, 0.78);
            gl_FragColor = vec4(uRingColor * (0.65 + bands * 0.45), alpha);
          }
        `,
      });
      const rings = new THREE.Mesh(ringGeo, ringMat);
      rings.position.copy(planetMesh.position);
      rings.rotation.z = 0.24;
      this.planetGroup.add(rings);
    }

    // 3D Moons + Glowing Geodesic Colony Bio-Domes + Rotating Orbital Ring Spacedocks!
    pv.moons.forEach((moon, idx) => {
      const moonHolder = new THREE.Group();
      const mx = idx === 0 ? 780 : idx === 1 ? -920 : 1250;
      const my = idx === 0 ? 110 : idx === 1 ? -140 : 260;
      const mz = -1850 - idx * 650;
      moonHolder.position.set(mx, my, mz);

      const mRadius = moon.radius * 3.4;
      const moonGeo = new THREE.IcosahedronGeometry(mRadius, 4);
      const mp = moonGeo.attributes.position;
      if (mp) {
        for (let i = 0; i < mp.count; i++) {
          const vx = mp.getX(i);
          const vy = mp.getY(i);
          const vz = mp.getZ(i);
          const crater = 1 + 0.028 * Math.sin(vx * 0.14) * Math.cos(vy * 0.14) * Math.sin(vz * 0.14);
          mp.setXYZ(i, vx * crater, vy * crater, vz * crater);
        }
        moonGeo.computeVertexNormals();
      }
      const moonMat = new THREE.MeshStandardMaterial({
        color: moon.color,
        roughness: 0.82,
        metalness: 0.12,
      });
      const moonMesh = new THREE.Mesh(moonGeo, moonMat);
      moonHolder.add(moonMesh);

      // Pressurized Glowing Cyan/Gold Geodesic Colony Domes on the Moon Surface!
      for (let d = 0; d < 5; d++) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(mRadius * (0.09 + (d % 2) * 0.04), 16, 12),
          new THREE.MeshBasicMaterial({
            color: d % 2 === 0 ? 0x38bdf8 : 0xfde047,
          }),
        );
        const lat = 0.25 + (d - 2) * 0.18;
        const lon = -0.55 + d * 0.24;
        dome.position.set(
          Math.sin(lon) * Math.cos(lat) * mRadius * 0.99,
          Math.sin(lat) * mRadius * 0.99,
          Math.cos(lon) * Math.cos(lat) * mRadius * 0.99,
        );
        moonHolder.add(dome);
      }

      // Rotating Centrifugal Orbital Spacedock Station beside the Moon!
      const station = new THREE.Group();
      const torusRing = new THREE.Mesh(
        new THREE.TorusGeometry(38, 3.2, 12, 48),
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          emissive: 0x0284c7,
          emissiveIntensity: 0.35,
          roughness: 0.3,
          metalness: 0.78,
        }),
      );
      const hubSpindle = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 5, 62, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 }),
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
  }

  update(
    elapsedSec: number,
    camera: THREE.Camera,
    focusAnchor: THREE.Vector3,
    radiationLayerDepth: number,
  ): void {
    this.skyMesh.position.copy(camera.position);
    this.starField.position.copy(camera.position);

    if (this.planetMat) {
      this.planetMat.uniforms.uTime!.value = elapsedSec;
      (this.planetMat.uniforms.uCameraPos!.value as THREE.Vector3).copy(camera.position);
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
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.starField.geometry.dispose();
    this.asteroidInstanced.geometry.dispose();
    this.spaceDust.geometry.dispose();
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.pmremGenerator?.dispose();
  }
}
