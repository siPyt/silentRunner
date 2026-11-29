import * as THREE from 'three';
import type { Vec3 } from '@/types/game';

type PuffKind = 'fireball' | 'smoke' | 'cavitation' | 'exhaust' | 'plume' | 'wake';

interface VolumetricPuff {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  kind: PuffKind;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  aspectY: number;
  spinSpeed: number;
  rotationZ: number;
}

interface ExpandingRing {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  age: number;
  maxAge: number;
  maxScale: number;
}

const BILLBOARD_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

/**
 * Procedural 4-octave FBM volumetric shader for blackbody fireballs, rolling dark smoke,
 * aerated underwater cavitation clouds, and rocket exhaust plumes.
 * Shared GLSL source allows Three.js to compile the WebGLProgram once and share it across all puffs.
 */
const VOLUMETRIC_PUFF_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float uAgeNorm;
  uniform float uSeed;
  uniform float uOpacity;
  uniform float uMode; // 0 = fireball, 1 = dark smoke, 2 = cavitation/underwater bubble, 3 = rocket exhaust
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * noise2(p);
      p = rot * p * 2.07 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    if (dist > 1.0) discard;

    vec2 animUv = centered * 2.2 + vec2(uSeed * 11.3, -uAgeNorm * 1.85 + uSeed * 5.7);
    float n1 = fbm(animUv);
    float n2 = fbm(animUv * 2.1 - vec2(uAgeNorm * 1.1, uAgeNorm * 2.2));
    float turb = mix(n1, n2, 0.45);

    // Organic billowing silhouette with FBM-eroded outer boundary
    float radialMask = smoothstep(1.0, 0.22, dist + (turb - 0.5) * 0.48);
    float lifeFade = (1.0 - smoothstep(0.55, 1.0, uAgeNorm)) * smoothstep(0.0, 0.06, uAgeNorm + 0.04);

    vec3 col = vec3(1.0);
    float alpha = radialMask * lifeFade * uOpacity;

    if (uMode < 0.5) {
      // 0: Blackbody naval/space explosion fireball -> cooling dark smoke rim
      float heat = clamp((1.0 - dist * 0.88) * (1.12 - uAgeNorm * 0.85) + (turb - 0.45) * 0.55, 0.0, 1.0);
      vec3 soot = vec3(0.07, 0.08, 0.11);
      vec3 ember = vec3(0.68, 0.14, 0.03);
      vec3 orangeFire = vec3(1.0, 0.48, 0.08);
      vec3 whiteCore = vec3(1.0, 0.97, 0.82);

      col = mix(soot, ember, smoothstep(0.12, 0.38, heat));
      col = mix(col, orangeFire, smoothstep(0.38, 0.68, heat));
      col = mix(col, whiteCore, smoothstep(0.68, 0.94, heat));
      // Boost HDR emissive intensity on early detonation frames so BloomEffect catches the blast
      col *= 1.0 + (1.0 - uAgeNorm) * heat * 2.4;
      alpha *= clamp(0.45 + turb * 0.75, 0.0, 1.0);
    } else if (uMode > 3.5) {
      // 4: Thermonuclear Plasma Fireball & Mushroom Cap Crown (ultra-bright HDR core -> atomic violet/gold -> pyroclastic ash)
      float heat = clamp((1.05 - dist * 0.82) * (1.25 - uAgeNorm * 0.78) + (turb - 0.42) * 0.65, 0.0, 1.0);
      vec3 darkAsh = vec3(0.11, 0.09, 0.10);
      vec3 magma = vec3(0.95, 0.22, 0.04);
      vec3 solarGold = vec3(1.4, 0.78, 0.18);
      vec3 plasmaWhite = vec3(2.2, 2.05, 1.85);

      col = mix(darkAsh, magma, smoothstep(0.08, 0.34, heat));
      col = mix(col, solarGold, smoothstep(0.34, 0.66, heat));
      col = mix(col, plasmaWhite, smoothstep(0.66, 0.92, heat));
      col *= 1.0 + (1.0 - smoothstep(0.0, 0.45, uAgeNorm)) * heat * 3.8;
      alpha *= clamp(0.58 + turb * 0.65, 0.0, 1.0);
    } else if (uMode < 1.5) {
      // 1: Billowing dark oil/hull smoke with subtle warm base bounce
      float shade = mix(0.06, 0.24, turb * (1.0 - dist * 0.35));
      vec3 baseSmoke = vec3(shade, shade * 1.04, shade * 1.12);
      vec3 emberGlow = vec3(0.85, 0.28, 0.06) * (1.0 - smoothstep(0.0, 0.35, uAgeNorm)) * (1.0 - dist);
      col = baseSmoke + emberGlow * 0.35;
      alpha *= smoothstep(0.18, 0.72, turb + 0.25);
    } else if (uMode < 2.5) {
      // 2: Aerated underwater cavitation micro-bubbles
      float cellular = smoothstep(0.34, 0.78, n2);
      col = mix(vec3(0.45, 0.82, 0.96), vec3(0.92, 0.98, 1.0), cellular);
      alpha *= (0.35 + cellular * 0.65);
    } else {
      // 3: VLS / torpedo rocket exhaust trail with hot ignition core
      float core = (1.0 - uAgeNorm * 1.8) * (1.0 - dist);
      vec3 smoke = mix(vec3(0.62, 0.68, 0.76), vec3(0.92, 0.95, 0.99), turb);
      vec3 flame = vec3(1.4, 0.78, 0.32);
      col = mix(smoke, flame, clamp(core * 1.4, 0.0, 1.0));
      alpha *= 0.78;
    }

    if (alpha < 0.008) discard;
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Volumetric towering water geyser & VLS missile broach spray shader.
 */
const VOLUMETRIC_PLUME_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float uAgeNorm;
  uniform float uSeed;
  uniform float uOpacity;
  varying vec2 vUv;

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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p *= vec2(2.1, 1.85);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Tapered fountain column wider near base spray & crown
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    float envelope = mix(0.68, 0.42, smoothstep(0.0, 0.75, y)) + smoothstep(0.65, 1.0, y) * 0.22;

    float streak = fbm(vec2(x * 4.5 + uSeed * 7.1, y * 5.2 - uAgeNorm * 3.4));
    float mist = fbm(vec2(x * 2.2 - uSeed * 3.3, y * 2.8 - uAgeNorm * 1.8));

    float horizMask = smoothstep(envelope, envelope * 0.18, abs(x) + (mist - 0.5) * 0.28);
    float vertMask = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.62, y + (streak - 0.5) * 0.22);
    float lifeFade = 1.0 - smoothstep(0.45, 1.0, uAgeNorm);

    float alpha = horizMask * vertMask * lifeFade * uOpacity * (0.55 + streak * 0.55);
    if (alpha < 0.01) discard;

    vec3 deepSpray = vec3(0.68, 0.85, 0.95);
    vec3 sunlitFoam = vec3(0.97, 0.99, 1.0);
    vec3 col = mix(deepSpray, sunlitFoam, clamp(streak * 0.85 + y * 0.35, 0.0, 1.0));
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Lacy aerated Kelvin surface wake & shockwave ring shaders.
 */
const WAKE_FOAM_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float uAgeNorm;
  uniform float uSeed;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.12, 567.89));
    p += dot(p, p + 19.19);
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

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    if (d > 1.0) discard;

    float n = noise2(p * 4.5 + vec2(uSeed * 9.0, uAgeNorm * 1.4)) * 0.65
            + noise2(p * 9.5 - vec2(uAgeNorm * 2.0, uSeed * 4.0)) * 0.35;

    float lacy = smoothstep(0.32 + uAgeNorm * 0.28, 0.78, n);
    float radial = smoothstep(1.0, 0.25, d);
    float alpha = lacy * radial * (1.0 - uAgeNorm) * uOpacity;
    if (alpha < 0.008) discard;

    vec3 foamCol = mix(vec3(0.72, 0.90, 0.98), vec3(0.96, 0.99, 1.0), lacy);
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(foamCol, alpha);
  }
`;

const SONAR_RING_FRAG = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float uAgeNorm;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0 || r < 0.62) discard;

    // Sharp leading acoustic wavefront with soft trailing decay
    float band = smoothstep(0.62, 0.93, r) * smoothstep(1.0, 0.93, r);
    float alpha = band * (1.0 - uAgeNorm) * 0.78;
    if (alpha < 0.006) discard;

    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(uColor * 1.35, alpha);
  }
`;

/**
 * Manages GPU volumetric GLSL combat VFX: blackbody explosions, rolling smoke columns,
 * aerated Kelvin foam wakes, VLS missile water broaches, towering torpedo water plumes,
 * cavitation bubble trails, and active sonar wavefront rings.
 */
export class EffectsManager {
  private readonly group = new THREE.Group();
  private puffs: VolumetricPuff[] = [];
  private rings: ExpandingRing[] = [];
  private readonly puffPool: Record<'quad' | 'plume' | 'wake', Array<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>> = {
    quad: [],
    plume: [],
    wake: [],
  };
  private readonly ringPool: Record<'normal' | 'additive', Array<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>> = {
    normal: [],
    additive: [],
  };
  private readonly sharedQuadGeo = new THREE.PlaneGeometry(1, 1);
  private readonly sharedPlumeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly sharedHorizontalGeo = new THREE.PlaneGeometry(1, 1);
  private readonly masterPuffMat: THREE.ShaderMaterial;
  private readonly masterWakeMat: THREE.ShaderMaterial;
  private readonly masterPlumeMat: THREE.ShaderMaterial;
  private readonly masterRingMat: THREE.ShaderMaterial;
  private readonly masterAdditiveRingMat: THREE.ShaderMaterial;
  private readonly tempCamPos = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    // Shift plume pivot near base so water geysers erupt upward from the ocean surface
    this.sharedPlumeGeo.translate(0, 0.42, 0);
    this.sharedHorizontalGeo.rotateX(-Math.PI / 2);

    this.masterPuffMat = new THREE.ShaderMaterial({
      uniforms: {
        uAgeNorm: { value: 0 },
        uSeed: { value: 0 },
        uOpacity: { value: 1 },
        uMode: { value: 0 },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: VOLUMETRIC_PUFF_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.masterWakeMat = new THREE.ShaderMaterial({
      uniforms: {
        uAgeNorm: { value: 0 },
        uSeed: { value: 0 },
        uOpacity: { value: 0.58 },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: WAKE_FOAM_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.masterPlumeMat = new THREE.ShaderMaterial({
      uniforms: {
        uAgeNorm: { value: 0 },
        uSeed: { value: 0 },
        uOpacity: { value: 0.9 },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: VOLUMETRIC_PLUME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.masterRingMat = new THREE.ShaderMaterial({
      uniforms: {
        uAgeNorm: { value: 0 },
        uColor: { value: new THREE.Color('#00e5ff') },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: SONAR_RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.masterAdditiveRingMat = new THREE.ShaderMaterial({
      uniforms: {
        uAgeNorm: { value: 0 },
        uColor: { value: new THREE.Color('#fef08a') },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: SONAR_RING_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    scene.add(this.group);
  }

  private acquireQuadPuffMesh(mode: number, opacity: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const reused = this.puffPool.quad.pop();
    if (reused) {
      reused.material.uniforms.uAgeNorm!.value = 0;
      reused.material.uniforms.uSeed!.value = Math.random() * 100;
      reused.material.uniforms.uOpacity!.value = opacity;
      reused.material.uniforms.uMode!.value = mode;
      reused.visible = true;
      reused.rotation.set(0, 0, 0);
      return reused;
    }
    const mat = this.masterPuffMat.clone();
    mat.uniforms.uSeed!.value = Math.random() * 100;
    mat.uniforms.uOpacity!.value = opacity;
    mat.uniforms.uMode!.value = mode;
    const mesh = new THREE.Mesh(this.sharedQuadGeo, mat);
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return mesh;
  }

  private acquireWakeMesh(opacity: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const reused = this.puffPool.wake.pop();
    if (reused) {
      reused.material.uniforms.uAgeNorm!.value = 0;
      reused.material.uniforms.uSeed!.value = Math.random() * 100;
      reused.material.uniforms.uOpacity!.value = opacity;
      reused.visible = true;
      reused.rotation.set(0, 0, 0);
      return reused;
    }
    const mat = this.masterWakeMat.clone();
    mat.uniforms.uSeed!.value = Math.random() * 100;
    mat.uniforms.uOpacity!.value = opacity;
    const mesh = new THREE.Mesh(this.sharedHorizontalGeo, mat);
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return mesh;
  }

  private acquirePlumeMesh(opacity: number, puffShader = false): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    if (!puffShader) {
      const reused = this.puffPool.plume.pop();
      if (reused) {
        reused.material.uniforms.uAgeNorm!.value = 0;
        reused.material.uniforms.uSeed!.value = Math.random() * 100;
        reused.material.uniforms.uOpacity!.value = opacity;
        reused.visible = true;
        reused.rotation.set(0, 0, 0);
        return reused;
      }
      const mat = this.masterPlumeMat.clone();
      mat.uniforms.uSeed!.value = Math.random() * 100;
      mat.uniforms.uOpacity!.value = opacity;
      const mesh = new THREE.Mesh(this.sharedPlumeGeo, mat);
      mesh.renderOrder = 2;
      this.group.add(mesh);
      return mesh;
    }
    const mat = this.masterPuffMat.clone();
    mat.uniforms.uSeed!.value = Math.random() * 100;
    mat.uniforms.uOpacity!.value = opacity;
    mat.uniforms.uMode!.value = 4.0;
    const mesh = new THREE.Mesh(this.sharedPlumeGeo, mat);
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return mesh;
  }

  spawnCavitationBubble(pos: Vec3, scale = 0.55): void {
    if (this.puffs.length > 260) return;
    const mesh = this.acquireQuadPuffMesh(2.0, 0.52);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.85,
      pos.y + (Math.random() - 0.5) * 0.55,
      pos.z + (Math.random() - 0.5) * 0.85,
    );
    this.puffs.push({
      mesh,
      kind: 'cavitation',
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.7,
        0.55 + Math.random() * 0.55,
        (Math.random() - 0.5) * 0.7,
      ),
      age: 0,
      maxAge: 1.4,
      startScale: scale * 0.85,
      endScale: scale * 3.2,
      aspectY: 1.0,
      spinSpeed: (Math.random() - 0.5) * 1.4,
      rotationZ: Math.random() * Math.PI * 2,
    });
  }

  spawnWakeFoam(x: number, waveY: number, z: number, width: number): void {
    if (this.puffs.length > 260) return;
    const mesh = this.acquireWakeMesh(0.58);
    mesh.position.set(
      x + (Math.random() - 0.5) * width * 0.35,
      waveY + 0.16,
      z + (Math.random() - 0.5) * width * 0.35,
    );
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.puffs.push({
      mesh,
      kind: 'wake',
      velocity: new THREE.Vector3(0, 0, 0),
      age: 0,
      maxAge: 2.6,
      startScale: width * 0.75,
      endScale: width * 2.05,
      aspectY: 1.0,
      spinSpeed: (Math.random() - 0.5) * 0.25,
      rotationZ: 0,
    });
  }

  spawnMissileExhaust(pos: Vec3): void {
    if (this.puffs.length > 280) return;
    const isUnderwater = pos.y < 0;
    const mesh = this.acquireQuadPuffMesh(isUnderwater ? 2.0 : 3.0, isUnderwater ? 0.62 : 0.72);
    mesh.position.set(pos.x, pos.y, pos.z);
    this.puffs.push({
      mesh,
      kind: 'exhaust',
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 1.4,
        isUnderwater ? 2.2 : 0.75,
        (Math.random() - 0.5) * 1.4,
      ),
      age: 0,
      maxAge: 1.55,
      startScale: 1.15,
      endScale: 4.8,
      aspectY: 1.0,
      spinSpeed: (Math.random() - 0.5) * 1.8,
      rotationZ: Math.random() * Math.PI * 2,
    });
  }

  spawnMissileBroachSplash(pos: Vec3): void {
    const col = this.acquirePlumeMesh(0.9);
    col.position.set(pos.x, 0.1, pos.z);
    this.puffs.push({
      mesh: col,
      kind: 'plume',
      velocity: new THREE.Vector3(0, 1.5, 0),
      age: 0,
      maxAge: 1.5,
      startScale: 5.5,
      endScale: 15.5,
      aspectY: 2.1,
      spinSpeed: 0,
      rotationZ: 0,
    });
    this.spawnRing({ x: pos.x, y: 0.22, z: pos.z }, '#bae6fd', 26, 1.45);
  }

  spawnExplosion(pos: Vec3, magnitude = 1.0, isSpace = false): void {
    const scaleBoost = Math.max(1.15, magnitude * 1.35);

    // 1. Massive Ship-Scale Multi-Layered Blackbody Fireballs & Secondary Magazine Detonations!
    const count = magnitude >= 1.4 ? 22 : 15;
    for (let i = 0; i < count; i++) {
      const alongHull = (i % 3 - 1) * 14 * scaleBoost;
      const fireball = this.acquireQuadPuffMesh(i < 5 ? 4.0 : 0.0, 0.98);
      fireball.position.set(
        pos.x + alongHull * 0.65 + (Math.random() - 0.5) * 11 * scaleBoost,
        pos.y + Math.random() * 8.5 * scaleBoost,
        pos.z + alongHull + (Math.random() - 0.5) * 11 * scaleBoost,
      );
      this.puffs.push({
        mesh: fireball,
        kind: 'fireball',
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 22 * scaleBoost,
          (isSpace ? (Math.random() - 0.35) * 20 : 6 + Math.random() * 18) * scaleBoost,
          (Math.random() - 0.5) * 22 * scaleBoost,
        ),
        age: 0,
        maxAge: 1.9 + Math.random() * 0.75,
        startScale: 8.5 * scaleBoost,
        endScale: 36.0 * scaleBoost,
        aspectY: 1.0,
        spinSpeed: (Math.random() - 0.5) * 2.2,
        rotationZ: Math.random() * Math.PI * 2,
      });
    }

    // 2. Incandescent Hull-Plate Shrapnel & Burning Debris Plumes Arcing Outward!
    for (let d = 0; d < 8; d++) {
      const shard = this.acquireQuadPuffMesh(3.0, 0.92);
      shard.position.set(pos.x, pos.y + 2, pos.z);
      const ang = (d / 8) * Math.PI * 2 + Math.random() * 0.5;
      const outSpd = (26 + Math.random() * 28) * scaleBoost;
      this.puffs.push({
        mesh: shard,
        kind: 'exhaust',
        velocity: new THREE.Vector3(
          Math.cos(ang) * outSpd,
          (isSpace ? (Math.random() - 0.5) * 32 : 18 + Math.random() * 22) * scaleBoost,
          Math.sin(ang) * outSpd,
        ),
        age: 0,
        maxAge: 1.45 + Math.random() * 0.4,
        startScale: 3.2 * scaleBoost,
        endScale: 9.5 * scaleBoost,
        aspectY: 1.0,
        spinSpeed: (Math.random() - 0.5) * 4.0,
        rotationZ: Math.random() * Math.PI * 2,
      });
    }

    // 3. Towering Turbulent White-Water Geyser Plume (Naval Ocean Only!)
    if (!isSpace && pos.y > -35) {
      for (let k = 0; k < 3; k++) {
        const plume = this.acquirePlumeMesh(0.94);
        plume.position.set(
          pos.x + (k === 0 ? 0 : (Math.random() - 0.5) * 9 * scaleBoost),
          Math.max(0, pos.y),
          pos.z + (k === 0 ? 0 : (Math.random() - 0.5) * 9 * scaleBoost),
        );
        this.puffs.push({
          mesh: plume,
          kind: 'plume',
          velocity: new THREE.Vector3(0, 4.8 * scaleBoost, 0),
          age: 0,
          maxAge: 2.9 + k * 0.35,
          startScale: (13.0 - k * 2.5) * scaleBoost,
          endScale: (46.0 - k * 5) * scaleBoost,
          aspectY: 2.45,
          spinSpeed: 0,
          rotationZ: 0,
        });
      }
    }

    // 4. Dual Expanding Supersonic Blast Shockwave Rings
    this.spawnRing(
      { x: pos.x, y: isSpace ? pos.y : Math.max(-2, pos.y + 0.45), z: pos.z },
      '#fde047',
      95 * scaleBoost,
      1.35,
    );
    this.spawnRing(
      { x: pos.x, y: isSpace ? pos.y : Math.max(-2, pos.y + 0.35), z: pos.z },
      '#7dd3fc',
      135 * scaleBoost,
      2.1,
    );
  }

  spawnSmokeColumn(pos: Vec3): void {
    if (this.puffs.length > 280) return;
    const smoke = this.acquireQuadPuffMesh(1.0, 0.68);
    smoke.position.set(
      pos.x + (Math.random() - 0.5) * 4.2,
      pos.y + 4.5,
      pos.z + (Math.random() - 0.5) * 4.2,
    );
    this.puffs.push({
      mesh: smoke,
      kind: 'smoke',
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 2.6,
        6.8 + Math.random() * 1.8,
        (Math.random() - 0.5) * 2.6,
      ),
      age: 0,
      maxAge: 3.6,
      startScale: 5.2,
      endScale: 21.0,
      aspectY: 1.0,
      spinSpeed: (Math.random() - 0.5) * 0.85,
      rotationZ: Math.random() * Math.PI * 2,
    });
  }

  spawnSonarPulseRing(pos: Vec3, hostile = false): void {
    this.spawnRing(pos, hostile ? '#f87171' : '#00e5ff', 680, 2.5);
  }

  /**
   * Spawns a colossal multi-stage 3D Thermonuclear Detonation:
   * - Blinding HDR plasma fireball dome (expanding to 540m)
   * - Towering 850m incandescent mushroom cloud stem
   * - Rolling 760m toroidal pyroclastic mushroom cap crown
   * - Dual elevated Wilson condensation vapor rings + 2,600m supersonic blast shockwave
   */
  spawnNuclearDetonation(pos: Vec3, isSpace = false): void {
    // 1. Blinding primary thermonuclear plasma dome
    for (let i = 0; i < 6; i++) {
      const dome = this.acquireQuadPuffMesh(4.0, 0.99);
      dome.position.set(
        pos.x + (Math.random() - 0.5) * 35,
        pos.y + 18 + i * 12,
        pos.z + (Math.random() - 0.5) * 35,
      );
      this.puffs.push({
        mesh: dome,
        kind: 'fireball',
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          isSpace ? (Math.random() - 0.5) * 18 : 16 + i * 4,
          (Math.random() - 0.5) * 18,
        ),
        age: 0,
        maxAge: isSpace ? 9.5 : 12.0,
        startScale: 55 + i * 12,
        endScale: 460 + i * 35,
        aspectY: 1.0,
        spinSpeed: (Math.random() - 0.5) * 0.65,
        rotationZ: Math.random() * Math.PI * 2,
      });
    }

    // 2. Iconic Rising Mushroom Stem + Toroidal Anvil Mushroom Cap!
    if (!isSpace) {
      // Mushroom Stem (tall glowing updraft trunk)
      for (let s = 0; s < 3; s++) {
        const stem = this.acquirePlumeMesh(0.92, true);
        stem.position.set(
          pos.x + (Math.random() - 0.5) * 18,
          pos.y,
          pos.z + (Math.random() - 0.5) * 18,
        );
        this.puffs.push({
          mesh: stem,
          kind: 'plume',
          velocity: new THREE.Vector3(0, 8 + s * 2, 0),
          age: 0,
          maxAge: 21.0,
          startScale: 85,
          endScale: 310 + s * 30,
          aspectY: 2.65,
          spinSpeed: 0,
          rotationZ: 0,
        });
      }

      // Rolling Toroidal Mushroom Cap Crown (ring of giant rising anvil lobes)
      const capLobes = 14;
      for (let c = 0; c < capLobes; c++) {
        const ang = (c / capLobes) * Math.PI * 2;
        const ringRad = c < 10 ? 115 : 42;
        const capMesh = this.acquireQuadPuffMesh(c % 3 === 0 ? 1.0 : 4.0, 0.95);
        capMesh.position.set(
          pos.x + Math.cos(ang) * ringRad * 0.35,
          pos.y + 95 + (c % 3) * 28,
          pos.z + Math.sin(ang) * ringRad * 0.35,
        );
        this.puffs.push({
          mesh: capMesh,
          kind: 'fireball',
          velocity: new THREE.Vector3(
            Math.cos(ang) * 14,
            34 + (c % 3) * 4.5,
            Math.sin(ang) * 14,
          ),
          age: 0,
          maxAge: 22.0,
          startScale: 90,
          endScale: 390 + (c % 2) * 55,
          aspectY: 0.78,
          spinSpeed: (c % 2 === 0 ? 1 : -1) * 0.35,
          rotationZ: Math.random() * Math.PI * 2,
        });
      }

      // Base Pyroclastic Skirt Surge
      for (let b = 0; b < 8; b++) {
        const ang = (b / 8) * Math.PI * 2;
        const skirt = this.acquireQuadPuffMesh(1.0, 0.85);
        skirt.position.set(pos.x, pos.y + 18, pos.z);
        this.puffs.push({
          mesh: skirt,
          kind: 'smoke',
          velocity: new THREE.Vector3(Math.cos(ang) * 32, 4.5, Math.sin(ang) * 32),
          age: 0,
          maxAge: 16.0,
          startScale: 65,
          endScale: 290,
          aspectY: 0.65,
          spinSpeed: (Math.random() - 0.5) * 0.5,
          rotationZ: Math.random() * Math.PI * 2,
        });
      }

      // Dual Elevated White Wilson Condensation Cloud Rings!
      this.spawnRing({ x: pos.x, y: pos.y + 230, z: pos.z }, '#f8fafc', 720, 6.5);
      this.spawnRing({ x: pos.x, y: pos.y + 430, z: pos.z }, '#e2e8f0', 960, 8.0);
    } else {
      // Space Planetary / Moon / Fleet Antimatter Nova Sphere & Radial Plasma Ejecta!
      for (let c = 0; c < 18; c++) {
        const theta = (c / 18) * Math.PI * 2;
        const phi = ((c % 5) - 2) * 0.35;
        const nova = this.acquireQuadPuffMesh(4.0, 0.96);
        nova.position.set(pos.x, pos.y, pos.z);
        this.puffs.push({
          mesh: nova,
          kind: 'fireball',
          velocity: new THREE.Vector3(
            Math.cos(theta) * Math.cos(phi) * 34,
            Math.sin(phi) * 34,
            Math.sin(theta) * Math.cos(phi) * 34 + 12,
          ),
          age: 0,
          maxAge: 8.5,
          startScale: 42,
          endScale: 260,
          aspectY: 1.0,
          spinSpeed: (Math.random() - 0.5) * 0.7,
          rotationZ: Math.random() * Math.PI * 2,
        });
      }

      // Orient space shockwave rings perpendicular to the radial direction toward origin (tangent to Moon/Planet face!)
      const normal = new THREE.Vector3(-pos.x, -pos.y, -pos.z);
      if (normal.lengthSq() < 1) normal.set(0, 0, 1);
      normal.normalize();
      this.spawnOrientedRing(pos, normal, '#fef08a', 420, 4.2);
      this.spawnOrientedRing(pos, normal, '#fb923c', 290, 5.6);
      return;
    }

    // Naval Ocean Primary Supersonic Blast Wave & Secondary Thermal Shockwave Rings (flat on water surface)
    this.spawnRing({ x: pos.x, y: pos.y + 2, z: pos.z }, '#fef08a', 1450, 5.2);
    this.spawnRing({ x: pos.x, y: pos.y + 6, z: pos.z }, '#fb923c', 980, 7.0);
  }

  private spawnOrientedRing(
    pos: Vec3,
    normal: THREE.Vector3,
    colorHex: string,
    maxScale: number,
    maxAge: number,
  ): void {
    let mesh = this.ringPool.additive.pop();
    if (mesh) {
      mesh.material.uniforms.uAgeNorm!.value = 0;
      (mesh.material.uniforms.uColor!.value as THREE.Color).set(colorHex);
      mesh.visible = true;
    } else {
      const mat = this.masterAdditiveRingMat.clone();
      (mat.uniforms.uColor!.value as THREE.Color).set(colorHex);
      mesh = new THREE.Mesh(this.sharedHorizontalGeo, mat);
      mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    // sharedHorizontalGeo has face normal +Y -> rotate +Y onto impact surface normal!
    mesh.position.set(pos.x, pos.y, pos.z).addScaledVector(normal, 4);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    this.rings.push({ mesh, age: 0, maxAge, maxScale });
  }

  private spawnRing(pos: Vec3, colorHex: string, maxScale: number, maxAge: number): void {
    let mesh = this.ringPool.normal.pop();
    if (mesh) {
      mesh.material.uniforms.uAgeNorm!.value = 0;
      (mesh.material.uniforms.uColor!.value as THREE.Color).set(colorHex);
      mesh.quaternion.identity();
      mesh.visible = true;
    } else {
      const mat = this.masterRingMat.clone();
      (mat.uniforms.uColor!.value as THREE.Color).set(colorHex);
      mesh = new THREE.Mesh(this.sharedHorizontalGeo, mat);
      mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    mesh.position.set(pos.x, pos.y, pos.z);
    this.rings.push({ mesh, age: 0, maxAge, maxScale });
  }

  update(dt: number, camera?: THREE.Camera): void {
    if (camera) {
      camera.getWorldPosition(this.tempCamPos);
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.mesh.visible = false;
        if (p.kind === 'wake') {
          this.puffPool.wake.push(p.mesh);
        } else if (p.kind === 'plume' && p.mesh.material.uniforms.uMode === undefined) {
          this.puffPool.plume.push(p.mesh);
        } else if (p.mesh.geometry === this.sharedQuadGeo) {
          this.puffPool.quad.push(p.mesh);
        } else {
          this.group.remove(p.mesh);
          p.mesh.material.dispose();
        }
        this.puffs.splice(i, 1);
        continue;
      }

      const t = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.velocity, dt);

      // Ease-out expansion curve for realistic blast deceleration
      const eased = 1 - Math.pow(1 - t, 2.1);
      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, eased);

      if (p.kind === 'wake') {
        p.mesh.scale.set(s, 1, s * 1.25);
        p.mesh.rotation.y += p.spinSpeed * dt;
      } else if (p.kind === 'plume') {
        p.mesh.scale.set(s * 0.55, s * p.aspectY, 1);
        if (camera) {
          const dx = this.tempCamPos.x - p.mesh.position.x;
          const dz = this.tempCamPos.z - p.mesh.position.z;
          p.mesh.rotation.set(0, Math.atan2(dx, dz), 0);
        }
      } else {
        p.mesh.scale.set(s, s * p.aspectY, s);
        p.rotationZ += p.spinSpeed * dt;
        if (camera) {
          p.mesh.quaternion.copy(camera.quaternion);
          p.mesh.rotateZ(p.rotationZ);
        }
      }

      p.mesh.material.uniforms['uAgeNorm']!.value = t;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.mesh.visible = false;
        if (r.mesh.material.blending === THREE.AdditiveBlending) {
          this.ringPool.additive.push(r.mesh);
        } else {
          this.ringPool.normal.push(r.mesh);
        }
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      const scale = Math.max(1, r.maxScale * 2 * t);
      r.mesh.scale.set(scale, 1, scale);
      r.mesh.material.uniforms['uAgeNorm']!.value = t;
    }
  }

  dispose(): void {
    for (const p of this.puffs) {
      p.mesh.material.dispose();
    }
    for (const list of Object.values(this.puffPool)) {
      for (const m of list) m.material.dispose();
    }
    for (const r of this.rings) {
      r.mesh.material.dispose();
    }
    for (const list of Object.values(this.ringPool)) {
      for (const m of list) m.material.dispose();
    }
    this.masterPuffMat.dispose();
    this.masterWakeMat.dispose();
    this.masterPlumeMat.dispose();
    this.masterRingMat.dispose();
    this.masterAdditiveRingMat.dispose();
    this.sharedQuadGeo.dispose();
    this.sharedPlumeGeo.dispose();
    this.sharedHorizontalGeo.dispose();
  }
}
