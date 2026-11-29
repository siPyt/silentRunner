import * as THREE from 'three';
import {
  getBrushedTitaniumGreeblePbrSet,
  getHeatTemperedExhaustPbrSet,
  getSpaceStealthArmorPbrSet,
  getSubmarineAnechoicPbrSet,
  getWeatheredShipHullPbrSet,
} from '@/game/renderer/GrittyPbrTextureVault';
import type { SubmarineRig, VesselRig } from '@/game/renderer/NavalModels';
import type { SubmarineClassId, VesselBlueprintId, WeaponType } from '@/types/game';

export interface SpaceSubRig extends SubmarineRig {
  hullMeshes: THREE.Mesh[];
  cloakShell: THREE.Mesh;
  cloakMaterial: THREE.ShaderMaterial;
  thrusterGlows: THREE.Mesh[];
  engineLight: THREE.PointLight;
  rcsPlumes: {
    portFore: THREE.Mesh;
    stbdFore: THREE.Mesh;
    portAft: THREE.Mesh;
    stbdAft: THREE.Mesh;
  };
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * Generates a sloped radar-deflecting stealth frustum with baked base/crevice Ambient Occlusion
 * (eliminates 90-degree BoxGeometry bricks across all space hulls & superstructures).
 */
function createSlopedStealthFrustum(
  botW: number,
  height: number,
  botL: number,
  topW: number,
  topL: number,
  baseAo = 0.42,
): THREE.BufferGeometry {
  const hy = height * 0.5;
  const b0: [number, number, number] = [-botW * 0.5, -hy, -botL * 0.5];
  const b1: [number, number, number] = [botW * 0.5, -hy, -botL * 0.5];
  const b2: [number, number, number] = [botW * 0.5, -hy, botL * 0.5];
  const b3: [number, number, number] = [-botW * 0.5, -hy, botL * 0.5];

  const t0: [number, number, number] = [-topW * 0.5, hy, -topL * 0.5];
  const t1: [number, number, number] = [topW * 0.5, hy, -topL * 0.5];
  const t2: [number, number, number] = [topW * 0.5, hy, topL * 0.5];
  const t3: [number, number, number] = [-topW * 0.5, hy, topL * 0.5];

  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];

  const addQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    ao0: number,
    ao1: number,
    ao2: number,
    ao3: number,
  ) => {
    const pts = [p0, p2, p1, p0, p3, p2];
    const uvs: Array<[number, number]> = [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 0],
      [0, 1],
      [1, 1],
    ];
    const aos = [ao0, ao2, ao1, ao0, ao3, ao2];
    for (let i = 0; i < 6; i++) {
      pos.push(pts[i]![0], pts[i]![1], pts[i]![2]);
      uv.push(uvs[i]![0], uvs[i]![1]);
      col.push(aos[i]!, aos[i]!, aos[i]!);
    }
  };

  addQuad(b3, b2, t2, t3, baseAo, baseAo, 1.0, 1.0); // Bow face (+Z)
  addQuad(b1, b0, t0, t1, baseAo, baseAo, 0.95, 0.95); // Stern face (-Z)
  addQuad(b0, b3, t3, t0, baseAo, baseAo, 1.0, 1.0); // Port (-X)
  addQuad(b2, b1, t1, t2, baseAo, baseAo, 1.0, 1.0); // Starboard (+X)
  addQuad(t3, t2, t1, t0, 1.0, 1.0, 1.0, 1.0); // Top (+Y)
  addQuad(b0, b1, b2, b3, baseAo * 0.8, baseAo * 0.8, baseAo * 0.8, baseAo * 0.8); // Belly (-Y)

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an 88-station SMOOTH-LONGITUDINAL, MICRO-BEVELED Stealth Space Cruiser Fuselage:
 * - Smooth indexed vertex sharing along all 88 stations eliminates diagonal polygon faceting,
 *   producing continuous automotive/aerospace metallic specular reflection lines!
 * - Double-vertex CNC micro-bevels at chine edges & spinal trench rims catch razor-sharp titanium glints!
 * - Deep recessed dorsal engineering/railgun trench (baked crevice AO = 0.24) + flared aft nacelle shoulders.
 */
function createSculptedChinedSpaceHullGeometry(
  length: number,
  maxHalfWidth: number,
  maxHalfHeight: number,
  stations = 88,
): THREE.BufferGeometry {
  // [xNorm, yNorm, vertexAO] — Tight double-vertex micro-bevels create crisp machined metal creases
  // while keeping broad compound-curved armor plates silky-smooth!
  const profile: Array<[number, number, number]> = [
    [0.0, 0.72, 0.24],     // Recessed dorsal engineering trench centerline
    [0.155, 0.73, 0.28],   // Trench floor corner
    [0.172, 0.985, 0.92],  // Trench inner wall top
    [0.195, 1.00, 1.00],   // Dorsal spine inner micro-bevel (catches razor sun glint!)
    [0.255, 1.00, 1.00],   // Dorsal spine crown
    [0.285, 0.985, 1.00],  // Dorsal spine outer micro-bevel
    [0.64, 0.68, 0.95],    // Upper starboard stealth armor plate
    [0.965, 0.12, 1.00],   // Upper chine approach bevel
    [1.00, 0.04, 1.00],    // Razor lateral chine apex
    [0.965, -0.04, 0.96],  // Lower chine bevel
    [0.60, -0.74, 0.72],   // Ventral starboard armor slope
    [0.18, -0.95, 0.56],   // Ventral keel bevel
    [0.0, -0.97, 0.50],    // Ventral keel centerline
    [-0.18, -0.95, 0.56],
    [-0.60, -0.74, 0.72],
    [-0.965, -0.04, 0.96],
    [-1.00, 0.04, 1.00],
    [-0.965, 0.12, 1.00],
    [-0.64, 0.68, 0.95],
    [-0.285, 0.985, 1.00],
    [-0.255, 1.00, 1.00],
    [-0.195, 1.00, 1.00],
    [-0.172, 0.985, 0.92],
    [-0.155, 0.73, 0.28],
    [0.0, 0.72, 0.24],
  ];

  const segs = profile.length - 1;
  const rawPos: number[] = [];
  const rawUv: number[] = [];
  const rawCol: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= stations; s++) {
    const t = s / stations; // 0 = Stern (-Z), 1 = Needle Prow (+Z)
    const z = (t - 0.5) * length;

    let widthEnv = 1.0;
    let heightEnv = 1.0;
    if (t > 0.54) {
      // Sleek hypersonic waverider taper toward needle prow
      const u = (1 - t) / 0.46;
      widthEnv = Math.pow(Math.max(0.008, u), 0.74);
      heightEnv = Math.pow(Math.max(0.008, u), 0.60);
    } else if (t < 0.16) {
      // Broad twin-reactor aft bulkhead taper
      const u = t / 0.16;
      widthEnv = 0.76 + 0.24 * Math.sin(u * (Math.PI * 0.5));
      heightEnv = 0.78 + 0.22 * u;
    } else {
      // Subtle supersonic area-rule Coke-bottle waisting -> muscular aft engine shoulders
      widthEnv = 1.0 - Math.sin((t - 0.2) * Math.PI * 1.45) * 0.085;
    }

    const noseDroop = t > 0.66 ? -Math.pow((t - 0.66) / 0.34, 2) * 0.88 : 0;
    const sternAo = t < 0.08 ? 0.58 + (t / 0.08) * 0.42 : 1.0;

    for (let p = 0; p <= segs; p++) {
      const [px, py, baseAo] = profile[p]!;
      rawPos.push(px * maxHalfWidth * widthEnv, py * maxHalfHeight * heightEnv + noseDroop, z);
      rawUv.push(t * 2.8, p / segs);
      const ao = baseAo * sternAo;
      rawCol.push(ao, ao, ao);
    }
  }

  const stride = segs + 1;
  for (let s = 0; s < stations; s++) {
    const r0 = s * stride;
    const r1 = (s + 1) * stride;
    for (let c = 0; c < segs; c++) {
      const i0 = r0 + c;
      const i1 = i0 + 1;
      const i2 = r1 + c;
      const i3 = i2 + 1;
      indices.push(i0, i1, i2);
      indices.push(i1, i3, i2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(rawPos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(rawUv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rawCol, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a true 3D Lofted Variable-Camber Aero-Stealth Delta Wing / Weapon Sponson
 * (thick blended 1.4m armored wing root with crevice AO tapering to razor 0.10m stealth leading/trailing edges).
 */
function createLoftedStealthWingGeometry(
  side: -1 | 1,
  rootSpanOffset: number,
  tipSpan: number,
  length: number,
): THREE.BufferGeometry {
  const spanSlices = 14;
  // Closed airfoil cross-section [zFrac (0=leading, 1=trailing), yThicknessNorm, ao]
  const foil: Array<[number, number, number]> = [
    [0.0, 0.0, 1.0],       // Razor leading edge apex
    [0.08, 0.62, 1.0],     // Leading upper bevel
    [0.34, 1.0, 1.0],      // Upper spar ridge
    [0.78, 0.58, 0.96],    // Upper aft slope
    [1.0, 0.02, 0.92],     // Razor trailing edge upper
    [1.0, -0.02, 0.90],    // Razor trailing edge lower
    [0.74, -0.48, 0.78],   // Lower aft slope
    [0.32, -0.78, 0.72],   // Lower spar belly
    [0.08, -0.48, 0.85],   // Leading lower bevel
    [0.0, 0.0, 1.0],       // Close at leading edge
  ];
  const fSegs = foil.length - 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  for (let s = 0; s <= spanSlices; s++) {
    const u = s / spanSlices; // 0 = thick blended hull root, 1 = razor wingtip
    const x = side * THREE.MathUtils.lerp(rootSpanOffset, tipSpan, u);
    const zLead = THREE.MathUtils.lerp(length * 0.24, -length * 0.22, Math.pow(u, 0.88));
    const zTrail = THREE.MathUtils.lerp(-length * 0.36, -length * 0.44, u);
    const halfThick = THREE.MathUtils.lerp(0.76, 0.08, Math.pow(u, 0.65));
    const anhedralY = -Math.pow(u, 1.4) * 0.58; // Subtle aggressive predator anhedral droop!
    const rootAo = THREE.MathUtils.lerp(0.44, 1.0, Math.min(1, u / 0.28));

    for (let f = 0; f <= fSegs; f++) {
      const [zf, yf, fao] = foil[f]!;
      const z = THREE.MathUtils.lerp(zLead, zTrail, zf);
      const y = yf * halfThick + anhedralY;
      pos.push(x, y, z);
      uv.push(u * 1.6, f / fSegs);
      const ao = fao * rootAo;
      col.push(ao, ao, ao);
    }
  }

  const stride = fSegs + 1;
  for (let s = 0; s < spanSlices; s++) {
    const r0 = s * stride;
    const r1 = (s + 1) * stride;
    for (let c = 0; c < fSegs; c++) {
      const i0 = r0 + c;
      const i1 = i0 + 1;
      const i2 = r1 + c;
      const i3 = i2 + 1;
      if (side > 0) {
        idx.push(i0, i2, i1);
        idx.push(i1, i2, i3);
      } else {
        idx.push(i0, i1, i2);
        idx.push(i1, i3, i2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom GLSL Volumetric Supersonic Mach-Diamond Fusion Plume Material
 * with animated standing shock diamonds and soft Fresnel plasma falloff.
 */
function createMachDiamondPlumeMaterial(hostile: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(hostile ? 0xfff3d6 : 0xf0f9ff) },
      uOuterColor: { value: new THREE.Color(hostile ? 0xf97316 : 0x38bdf8) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uOuterColor;
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        // ConeGeometry uv.y: 1.0 = nozzle throat base, 0.0 = exhaust tail tip
        float axial = clamp(vUv.y, 0.0, 1.0);
        float edgeSoft = pow(abs(vNormalV.z), 1.85);
        // Animated supersonic Mach shock diamonds pulsing at 38 Hz!
        float wave = sin((1.0 - axial) * 18.0 - uTime * 38.0);
        float shock = 0.62 + 0.38 * pow(abs(wave), 3.5);
        float coreMask = smoothstep(0.30, 0.96, axial) * edgeSoft;
        vec3 col = mix(uOuterColor * 1.25, uCoreColor * 2.4, coreMask) * shock;
        float alpha = pow(axial, 1.4) * edgeSoft * 0.94;
        if (alpha < 0.01) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Builds an industrial-grade, heavy-metal Stealth Space Cruiser (UNSS Eidolon / Reaper / Specter):
 * - True opaque PBR metallic materials (so N8AO Screen-Space Ambient Occlusion renders full crevice shadows!)
 * - 2048x1024 anisotropic brushed gunmetal/titanium hull + raw CNC titanium mechanical greebles
 * - Gold-Kapton cryo-bays, vapor-deposited gold ballistic canopy glass, 6-barrel PDC Gatling turrets,
 *   twin spinal electromagnetic railguns, and gimballed heat-blued Inconel Epstein fusion nozzles!
 */
export function buildSpaceSubmarineMesh(classId: SubmarineClassId): SpaceSubRig {
  const root = new THREE.Group();
  const length = classId === 'virginia' ? 49 : classId === 'seawolf' ? 53 : 46;
  const halfSpan = classId === 'seawolf' ? 6.6 : 5.9;

  const hullPbr = getSpaceStealthArmorPbrSet();
  const greeblePbr = getBrushedTitaniumGreeblePbrSet();
  const exhaustPbr = getHeatTemperedExhaustPbrSet();
  const carbonPbr = getSubmarineAnechoicPbrSet();

  // 1. Primary Heavy Rolled Gunmetal & Brushed Titanium Hull Armor (OPAQUE by default for full N8AO!)
  const stealthArmorMat = new THREE.MeshPhysicalMaterial({
    color: classId === 'astute' ? 0xdde5ef : 0xeef3f9,
    map: hullPbr.albedo,
    normalMap: hullPbr.normal,
    normalScale: new THREE.Vector2(2.1, 2.1),
    roughnessMap: hullPbr.roughness,
    metalnessMap: hullPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    anisotropy: 0.58,
    anisotropyRotation: Math.PI * 0.5,
    clearcoat: 0.16,
    clearcoatRoughness: 0.36,
    envMapIntensity: 1.55,
    vertexColors: true,
    transparent: false,
    opacity: 1.0,
  });

  // 2. Bare CNC-Machined Brushed Titanium Alloy (vertex-colored & non-vertex-colored variants)
  const titaniumVertexMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe4ee,
    map: greeblePbr.albedo,
    normalMap: greeblePbr.normal,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: greeblePbr.roughness,
    metalnessMap: greeblePbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    anisotropy: 0.75,
    envMapIntensity: 1.7,
    vertexColors: true,
    transparent: false,
    opacity: 1.0,
  });

  const machinedTitaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe4ee,
    map: greeblePbr.albedo,
    normalMap: greeblePbr.normal,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: greeblePbr.roughness,
    metalnessMap: greeblePbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    anisotropy: 0.75,
    envMapIntensity: 1.7,
    transparent: false,
    opacity: 1.0,
  });

  // 3. Polished Chrome Hydraulic Actuator Rod & Railgun Conductor Material
  const chromePistonMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.09,
    metalness: 0.99,
    envMapIntensity: 2.0,
    transparent: false,
    opacity: 1.0,
  });

  // 4. NASA Crinkled Gold Kapton MLI Thermal Foil (inside cryo-flask saddles & equipment bays!)
  const kaptonGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    normalMap: greeblePbr.normal,
    normalScale: new THREE.Vector2(2.2, 2.2),
    roughness: 0.24,
    metalness: 0.98,
    envMapIntensity: 1.9,
    transparent: false,
    opacity: 1.0,
  });

  // 5. Regeneratively-Cooled Heat-Blued Inconel/Titanium Epstein Nozzle Material (with thin-film oxide iridescence!)
  const exhaustNozzleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: exhaustPbr.albedo,
    normalMap: exhaustPbr.normal,
    normalScale: new THREE.Vector2(2.2, 2.2),
    roughnessMap: exhaustPbr.roughness,
    metalnessMap: exhaustPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    iridescence: 0.68,
    iridescenceIOR: 1.45,
    iridescenceThicknessRange: [180, 520],
    envMapIntensity: 1.85,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1.0,
  });

  // 6. Dark Carburized Tungsten-Carbon Composite (leading edges, railgun mandibles & canards)
  const darkTungstenMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: carbonPbr.albedo,
    normalMap: carbonPbr.normal,
    roughnessMap: carbonPbr.roughness,
    roughness: 0.42,
    metalness: 0.86,
    envMapIntensity: 1.4,
    vertexColors: true,
    transparent: false,
    opacity: 1.0,
  });

  // 7. Vapor-Deposited Gold-Iridium Radar-Reflective Ballistic Canopy Glass (F-22 / Astronaut Visor Specular!)
  const goldCanopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffbf47,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.22,
    roughness: 0.05,
    metalness: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.3,
    transparent: false,
    opacity: 1.0,
  });

  const radiatorMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    map: greeblePbr.albedo,
    normalMap: greeblePbr.normal,
    emissive: 0xea580c,
    emissiveIntensity: 0.82,
    roughness: 0.48,
    metalness: 0.78,
    vertexColors: true,
    transparent: false,
    opacity: 1.0,
  });

  const hullMeshes: THREE.Mesh[] = [];
  const registerHull = (...meshes: THREE.Mesh[]) => {
    for (const m of meshes) {
      root.add(m);
      hullMeshes.push(m);
    }
  };

  // === 1. 88-Station Smooth-Curved / Micro-Beveled Stealth Fuselage ===
  const fuselageGeo = createSculptedChinedSpaceHullGeometry(length, halfSpan * 0.72, 3.15, 88);
  const fuselage = new THREE.Mesh(fuselageGeo, stealthArmorMat);
  registerHull(fuselage);

  // === 2. Lofted 3D Aero-Stealth Delta Wings + Leading-Edge Titanium Shields + Under-Wing Missile Pylons ===
  for (const side of [-1, 1] as const) {
    const wingGeo = createLoftedStealthWingGeometry(
      side,
      halfSpan * 0.56,
      halfSpan * 1.48,
      length,
    );
    const wingMesh = new THREE.Mesh(wingGeo, stealthArmorMat);
    registerHull(wingMesh);

    // Under-wing weapon hardpoint pylon + captive standoff tactical missile
    const pylon = new THREE.Mesh(
      createSlopedStealthFrustum(0.32, 0.68, 3.4, 0.22, 2.8, 0.4),
      titaniumVertexMat,
    );
    pylon.position.set(side * halfSpan * 0.98, -0.62, -length * 0.24);
    registerHull(pylon);

    const captiveMissile = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 4.6, 14),
      machinedTitaniumMat,
    );
    captiveMissile.rotateX(Math.PI / 2);
    captiveMissile.position.set(side * halfSpan * 0.98, -1.04, -length * 0.23);
    const seekerCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.95, 14),
      goldCanopyGlassMat,
    );
    seekerCone.rotateX(Math.PI / 2);
    seekerCone.position.set(side * halfSpan * 0.98, -1.04, -length * 0.23 + 2.75);
    registerHull(captiveMissile, seekerCone);

    // Wingtip armored RCS thruster pod + navigation beacon (Local -X = Starboard Green, +X = Port Red)
    const tipPod = new THREE.Mesh(
      createSlopedStealthFrustum(0.46, 0.34, 3.6, 0.28, 2.8, 0.55),
      titaniumVertexMat,
    );
    tipPod.position.set(side * halfSpan * 1.46, -0.56, -length * 0.32);
    registerHull(tipPod);

    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0x22c55e : 0xef4444 }),
    );
    navLight.position.set(side * (halfSpan * 1.48 + 0.16), -0.56, -length * 0.31);
    root.add(navLight);
  }

  // === 3. Twin Heavy Spinal Electromagnetic Railgun Assemblies & Forward Sensor Probes ===
  const boomGeo = createSlopedStealthFrustum(0.84, 0.88, length * 0.38, 0.42, length * 0.35, 0.35);
  for (const sx of [-1.24, 1.24]) {
    const shroud = new THREE.Mesh(boomGeo, darkTungstenMat);
    shroud.position.set(sx, 0.18, length * 0.36);
    registerHull(shroud);

    // Exposed chrome accelerator barrel protruding past mandible shroud + slotted muzzle brake
    const railBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 5.4, 14),
      chromePistonMat,
    );
    railBarrel.rotateX(Math.PI / 2);
    railBarrel.position.set(sx * 0.82, 0.18, length * 0.53);
    const muzzleBrake = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.36, 1.15),
      machinedTitaniumMat,
    );
    muzzleBrake.position.set(sx * 0.82, 0.18, length * 0.58);
    registerHull(railBarrel, muzzleBrake);
  }

  // 7 Heavy Toroidal Magnetic Accelerator Coils + Gold Busbars bridging the twin railgun mandibles
  for (let c = 0; c < 7; c++) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.095, 12, 20),
      machinedTitaniumMat,
    );
    coil.position.set(0, 0.18, length * 0.22 + c * 1.65);
    registerHull(coil);
  }
  const busbar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, length * 0.28, 10),
    kaptonGoldMat,
  );
  busbar.rotateX(Math.PI / 2);
  busbar.position.set(0, 0.52, length * 0.35);
  registerHull(busbar);

  // === 4. Armored CIC Bridge Citadel + Multi-Pane Gold-Iridium Canopy + Phased-Array Radar Masts ===
  const cicGeo = createSlopedStealthFrustum(3.0, 1.24, length * 0.25, 1.48, length * 0.15, 0.32);
  const cic = new THREE.Mesh(cicGeo, stealthArmorMat);
  cic.position.set(0, 2.08, length * 0.105);
  registerHull(cic);

  // Multi-pane gold ballistic canopy + titanium blast mullions
  const canopyGlass = new THREE.Mesh(
    createSlopedStealthFrustum(1.76, 0.34, 2.8, 1.32, 2.1, 1.0),
    goldCanopyGlassMat,
  );
  canopyGlass.position.set(0, 2.38, length * 0.165);
  registerHull(canopyGlass);

  for (const mx of [-0.46, 0, 0.46]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 2.4), machinedTitaniumMat);
    mullion.position.set(mx, 2.40, length * 0.165);
    registerHull(mullion);
  }

  // Forward Whipple lidar/comms whip antennas
  for (const ax of [-0.62, 0.62]) {
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.055, 3.6, 8), chromePistonMat);
    whip.rotateX(Math.PI / 2 - 0.12);
    whip.position.set(ax, 2.35, length * 0.24);
    registerHull(whip);
  }

  // === 5. Recessed Dorsal Engineering Trench: Structural Ribs, Gold-Kapton Cryo-Bays & 10 VLS Silos ===
  for (let r = 0; r < 8; r++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.22, 0.28),
      machinedTitaniumMat,
    );
    rib.position.set(0, 2.26, -length * 0.36 + r * 2.45);
    registerHull(rib);
  }

  // Braided stainless cryo-transfer pipes & Gold-Kapton MLI He-3 spherical pressure tanks
  for (const cx of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, length * 0.44, 12),
      chromePistonMat,
    );
    pipe.rotateX(Math.PI / 2);
    pipe.position.set(cx, 2.38, -length * 0.17);
    registerHull(pipe);
  }

  for (let f = 0; f < 6; f++) {
    const fx = f % 2 === 0 ? -0.52 : 0.52;
    const fz = -length * 0.28 - Math.floor(f / 2) * 1.28;
    const flask = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 18, 14),
       f % 3 === 0 ? kaptonGoldMat : machinedTitaniumMat,
    );
    flask.position.set(fx, 2.42, fz);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.04, 8, 18), chromePistonMat);
    strap.position.copy(flask.position);
    registerHull(flask, strap);
  }

  // 10 Beveled Dorsal VLS / Planet-Cracker MIRV Silo Hatch Covers along the twin dorsal spine ridges
  const vlsGeo = createSlopedStealthFrustum(0.92, 0.18, 1.58, 0.76, 1.40, 0.36);
  for (let i = 0; i < 10; i++) {
    const side = (i % 2 === 0 ? -1 : 1) * 1.18;
    const vz = -length * 0.23 + Math.floor(i / 2) * 2.35;
    const vlsDoor = new THREE.Mesh(vlsGeo, titaniumVertexMat);
    vlsDoor.position.set(side, 2.98, vz);
    registerHull(vlsDoor);
  }

  // === 6. 4 Articulated Twin-Gatling Rotary PDC Turrets + 8 Recessed RCS Vernier Clusters ===
  const cupolaGeo = createSlopedStealthFrustum(1.05, 0.44, 1.28, 0.64, 0.84, 0.32);
  const pdcCoords: Array<[number, number, number]> = [
    [-halfSpan * 0.56, 0.92, length * 0.09],
    [halfSpan * 0.56, 0.92, length * 0.09],
    [-halfSpan * 0.88, 0.22, -length * 0.23],
    [halfSpan * 0.88, 0.22, -length * 0.23],
  ];
  for (const [px, py, pz] of pdcCoords) {
    const turretBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.62, 0.22, 16),
      machinedTitaniumMat,
    );
    turretBase.position.set(px, py - 0.12, pz);
    const cupola = new THREE.Mesh(cupolaGeo, titaniumVertexMat);
    cupola.position.set(px, py + 0.12, pz);
    registerHull(turretBase, cupola);

    // Twin rotary Gatling barrel clusters + muzzle clamp
    for (const bx of [-0.16, 0.16]) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.085, 1.75, 12),
        chromePistonMat,
      );
      barrel.rotateX(Math.PI / 2 - 0.09);
      barrel.position.set(px + bx, py + 0.22, pz + 0.88);
      registerHull(barrel);
    }
  }

  const rcsPodGeo = createSlopedStealthFrustum(0.62, 0.36, 0.88, 0.38, 0.58, 0.38);
  for (const rz of [length * 0.30, -length * 0.38]) {
    for (const rx of [-halfSpan * 0.52, halfSpan * 0.52]) {
      const rcs = new THREE.Mesh(rcsPodGeo, titaniumVertexMat);
      rcs.position.set(rx, 0.22, rz);
      const nozzleBell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, 0.24, 12),
        exhaustNozzleMat,
      );
      nozzleBell.rotation.z = rx > 0 ? -Math.PI / 2 : Math.PI / 2;
      nozzleBell.position.set(rx + (rx > 0 ? 0.34 : -0.34), 0.22, rz);
      registerHull(rcs, nozzleBell);
    }
  }

  // Reactive Cold-Gas RCS Attitude-Control Thruster Puff Cones
  const makeRcsPlume = (x: number, z: number, dirX: number): THREE.Mesh => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 2.8, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    cone.rotation.z = dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
    cone.position.set(x + dirX * 1.55, 0.22, z);
    cone.castShadow = false;
    root.add(cone);
    return cone;
  };
  const rcsPlumes = {
    portFore: makeRcsPlume(halfSpan * 0.52, length * 0.30, 1),
    stbdFore: makeRcsPlume(-halfSpan * 0.52, length * 0.30, -1),
    portAft: makeRcsPlume(halfSpan * 0.52, -length * 0.38, 1),
    stbdAft: makeRcsPlume(-halfSpan * 0.52, -length * 0.38, -1),
  };

  // === 7. Articulated Fore Canards, Mast Sensor & 4 Glowing Graphene Waste-Heat Radiator Blades ===
  const divePlanes = new THREE.Group();
  const canard = new THREE.Mesh(
    createSlopedStealthFrustum(halfSpan * 1.48, 0.16, 1.9, halfSpan * 1.18, 1.15, 0.55),
    darkTungstenMat,
  );
  divePlanes.add(canard);
  divePlanes.position.set(0, 0.05, length * 0.27);
  root.add(divePlanes);
  hullMeshes.push(canard);

  const rudderFin = new THREE.Group();
  const vaneGeo = createSlopedStealthFrustum(0.20, 4.4, 5.4, 0.08, 3.1, 0.35);
  for (const ang of [0.66, -0.66, 2.48, -2.48]) {
    const vane = new THREE.Mesh(vaneGeo, radiatorMat);
    vane.position.set(Math.sin(ang) * 2.35, Math.cos(ang) * 2.35, 0);
    vane.rotation.z = -ang;
    rudderFin.add(vane);
    hullMeshes.push(vane);
  }
  rudderFin.position.set(0, 0, -length * 0.35);
  root.add(rudderFin);

  const periscopeMast = new THREE.Group();
  const mastStrut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 1.1, 12),
    machinedTitaniumMat,
  );
  mastStrut.position.y = 0.55;
  const mastSensor = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 16, 14),
    goldCanopyGlassMat,
  );
  mastSensor.position.y = 1.22;
  periscopeMast.add(mastStrut, mastSensor);
  periscopeMast.position.set(0, 2.35, length * 0.05);
  root.add(periscopeMast);
  hullMeshes.push(mastStrut, mastSensor);

  // === 8. Twin Gimballed Heat-Blued Inconel Epstein Bells + Hydraulic Actuators + Mach-Diamond Plumes ===
  const propeller = new THREE.Group();
  const thrusterGlows: THREE.Mesh[] = [];
  const driveZ = -length * 0.485;

  const bellProfile: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const f = i / 24; // 0 = wide aft lip, 1 = narrow fore throat
    const r = 1.05 + Math.pow(1 - f, 0.68) * 1.04;
    bellProfile.push(new THREE.Vector2(r, (f - 0.5) * 4.5));
  }
  const bellGeo = new THREE.LatheGeometry(bellProfile, 36);
  bellGeo.rotateX(Math.PI / 2);

  const machPlumeMat = createMachDiamondPlumeMaterial(false);

  // Armored aft reactor bulkhead heat-shield plate
  const aftBulkhead = new THREE.Mesh(
    createSlopedStealthFrustum(6.4, 3.6, 1.4, 5.6, 1.1, 0.38),
    titaniumVertexMat,
  );
  aftBulkhead.position.set(0, 0, -length * 0.455);
  registerHull(aftBulkhead);

  for (const sx of [-2.08, 2.08]) {
    const bell = new THREE.Mesh(bellGeo, exhaustNozzleMat);
    bell.position.set(sx, 0, driveZ);
    registerHull(bell);

    // 6 Chrome Hydraulic Gimbal Actuator Struts connecting bulkhead to nozzle stiffening ring!
    for (let g = 0; g < 6; g++) {
      const gang = (g / 6) * Math.PI * 2 + 0.25;
      const gx = sx + Math.cos(gang) * 1.52;
      const gy = Math.sin(gang) * 1.52;
      const actuator = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.075, 2.1, 8),
        chromePistonMat,
      );
      actuator.rotateX(Math.PI / 2);
      actuator.rotation.z = Math.sin(gang) * 0.14;
      actuator.position.set(gx, gy, driveZ + 1.35);
      registerHull(actuator);
    }

    // Blazing white-cyan magnetic confinement throat aperture + injector rings
    const throatDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.06, 28),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide }),
    );
    throatDisc.position.set(sx, 0, driveZ - 0.45);
    root.add(throatDisc);

    for (let m = 0; m < 3; m++) {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(1.42 + m * 0.16, 0.095, 12, 28),
        machinedTitaniumMat,
      );
      collar.position.set(sx, 0, driveZ + 1.35 - m * 1.05);
      registerHull(collar);
    }

    const machCone = new THREE.Mesh(
      new THREE.ConeGeometry(1.62, 10.2, 28, 1, true),
      machPlumeMat,
    );
    machCone.rotateX(-Math.PI / 2);
    machCone.position.set(sx, 0, driveZ - 5.2);
    propeller.add(machCone);
    thrusterGlows.push(machCone);
  }
  root.add(propeller);

  // On-hull dynamic fusion engine bounce light (illuminates aft titanium rings, radiator blades & wing trailing edges!)
  const engineLight = new THREE.PointLight(0x38bdf8, 4.2, 42, 1.4);
  engineLight.position.set(0, 0.4, driveZ - 4.0);
  root.add(engineLight);

  // === 9. Conformal Hexagonal Fresnel Active Phase-Cloak Distortion Shell ===
  const cloakGeo = createSculptedChinedSpaceHullGeometry(length * 1.03, halfSpan * 0.75, 3.28, 52);
  const cloakMaterial = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;

      float hexGrid(vec2 p) {
        p *= 1.85;
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float edge = 0.5 - max(abs(gv.x), dot(abs(gv), normalize(r)));
        return smoothstep(0.07, 0.01, edge);
      }

      void main() {
        if (uOpacity <= 0.005) discard;
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0), 2.5);
        float scan = 0.55 + 0.45 * sin(vLocal.z * 0.38 - uTime * 5.2);
        float hex = hexGrid(vLocal.xz + vec2(0.0, uTime * 0.4));
        vec3 col = mix(vec3(0.08, 0.62, 0.98), vec3(0.45, 0.35, 1.0), scan);
        float alpha = clamp((fresnel * 0.85 + hex * 0.30 * scan) * uOpacity, 0.0, 0.92);
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(col * (1.2 + fresnel * 1.4), alpha);
      }
    `,
  });
  const cloakShell = new THREE.Mesh(cloakGeo, cloakMaterial);
  root.add(cloakShell);

  enableShadows(root);
  cloakShell.castShadow = false;

  return {
    root,
    propeller,
    periscopeMast,
    divePlanes,
    rudderFin,
    hullMeshes,
    cloakShell,
    cloakMaterial,
    thrusterGlows,
    engineLight,
    rcsPlumes,
  };
}

/**
 * Builds sculpted, chined, heavy-metallic 3D Interplanetary Freighters, He-3 Supertankers,
 * Centrifuge Liners, Spinal Railgun Destroyers, Dreadnoughts & Star-Carriers.
 */
export function buildSpaceVesselMesh(blueprintId: VesselBlueprintId): VesselRig {
  const root = new THREE.Group();
  const stealthPbr = getSpaceStealthArmorPbrSet();
  const exhaustPbr = getHeatTemperedExhaustPbrSet();
  const rustPbr = getWeatheredShipHullPbrSet(true);

  const hullDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0xaab6c5,
    map: stealthPbr.albedo,
    normalMap: stealthPbr.normal,
    roughnessMap: stealthPbr.roughness,
    metalnessMap: stealthPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    anisotropy: 0.45,
    envMapIntensity: 1.5,
    vertexColors: true,
  });
  const nozzleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: exhaustPbr.albedo,
    normalMap: exhaustPbr.normal,
    roughnessMap: exhaustPbr.roughness,
    metalnessMap: exhaustPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    iridescence: 0.55,
    side: THREE.DoubleSide,
  });
  const plainDarkMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: stealthPbr.albedo,
    normalMap: stealthPbr.normal,
    roughnessMap: stealthPbr.roughness,
    metalnessMap: stealthPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
  });
  const hullIndustrialMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: rustPbr.albedo,
    normalMap: rustPbr.normal,
    roughnessMap: rustPbr.roughness,
    metalnessMap: rustPbr.metalness,
    roughness: 1.0,
    metalness: 0.88,
    vertexColors: true,
  });
  const warshipArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8e1ec,
    map: stealthPbr.albedo,
    normalMap: stealthPbr.normal,
    roughnessMap: stealthPbr.roughness,
    metalnessMap: stealthPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    anisotropy: 0.5,
    envMapIntensity: 1.55,
    vertexColors: true,
  });

  const hostilePlumeMat = createMachDiamondPlumeMaterial(true);
  const friendlyPlumeMat = createMachDiamondPlumeMaterial(false);

  const addFusionEngines = (
    zPos: number,
    offsets: Array<[number, number]>,
    radius: number,
    hostile: boolean,
  ) => {
    for (const [ox, oy] of offsets) {
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.68, radius * 1.18, radius * 2.4, 24, 1, true),
        nozzleMat,
      );
      nozzle.rotateX(Math.PI / 2);
      nozzle.position.set(ox, oy, zPos);
      const throat = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.66, 20),
        new THREE.MeshBasicMaterial({
          color: hostile ? 0xfff3d6 : 0xe0f2fe,
          side: THREE.DoubleSide,
        }),
      );
      throat.position.set(ox, oy, zPos - radius * 0.4);
      const plume = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 1.05, radius * 5.2, 20, 1, true),
        hostile ? hostilePlumeMat : friendlyPlumeMat,
      );
      plume.rotateX(-Math.PI / 2);
      plume.position.set(ox, oy, zPos - radius * 3.1);
      root.add(nozzle, throat, plume);
    }
  };

  switch (blueprintId) {
    case 'container_ship': {
      const spine = new THREE.Mesh(
        createSlopedStealthFrustum(3.6, 3.6, 92, 3.0, 90, 0.5),
        hullIndustrialMat,
      );
      const bowCommand = new THREE.Mesh(
        createSculptedChinedSpaceHullGeometry(24, 5.2, 3.6, 28),
        warshipArmorMat,
      );
      bowCommand.position.z = 46;
      root.add(spine, bowCommand);

      const podGeo = createSlopedStealthFrustum(4.4, 4.2, 9.6, 3.8, 8.8, 0.45);
      const podColors = [0x64748b, 0x9a3412, 0x3f6212, 0x991b1b, 0x1e40af];
      for (let i = -3; i <= 3; i++) {
        const cMat = new THREE.MeshStandardMaterial({
          color: podColors[Math.abs(i) % podColors.length],
          map: rustPbr.albedo,
          normalMap: rustPbr.normal,
          roughness: 0.52,
          metalness: 0.72,
          vertexColors: true,
        });
        for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
          const pod = new THREE.Mesh(podGeo, cMat);
          pod.position.set(Math.cos(angle) * 5.8, Math.sin(angle) * 5.8, i * 11.2);
          pod.rotation.z = angle;
          root.add(pod);
        }
      }
      addFusionEngines(-48, [[-4, 0], [4, 0]], 2.4, false);
      enableShadows(root);
      return { root };
    }

    case 'supertanker':
    case 'lng_carrier': {
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 108, 16), plainDarkMat);
      spine.rotateX(Math.PI / 2);
      const bowModule = new THREE.Mesh(
        createSculptedChinedSpaceHullGeometry(22, 4.6, 3.2, 24),
        warshipArmorMat,
      );
      bowModule.position.z = 54;
      const radShield = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 9.5, 2.2, 28), plainDarkMat);
      radShield.rotateX(Math.PI / 2);
      radShield.position.z = -46;
      root.add(spine, bowModule, radShield);

      const tankMat = new THREE.MeshPhysicalMaterial({
        color: blueprintId === 'supertanker' ? 0xd97706 : 0xcbd5e1,
        map: rustPbr.albedo,
        normalMap: rustPbr.normal,
        roughness: 0.28,
        metalness: 0.94,
      });
      for (let i = -2; i <= 2; i++) {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(7.8, 28, 20), tankMat);
        const weldBand = new THREE.Mesh(new THREE.TorusGeometry(7.85, 0.25, 8, 28), plainDarkMat);
        sphere.position.set(0, 0, i * 16.5 + 4);
        weldBand.position.copy(sphere.position);
        root.add(sphere, weldBand);
      }
      addFusionEngines(-54, [[-4.5, 3], [4.5, 3], [-4.5, -3], [4.5, -3]], 2.2, false);
      enableShadows(root);
      return { root };
    }

    case 'mega_yacht': {
      const hull = new THREE.Mesh(
        createSculptedChinedSpaceHullGeometry(56, 4.8, 3.2, 44),
        warshipArmorMat,
      );
      const gravityRing = new THREE.Mesh(
        new THREE.TorusGeometry(10.5, 1.35, 16, 44),
        new THREE.MeshStandardMaterial({
          color: 0xdbe4ee,
          emissive: 0xd97706,
          emissiveIntensity: 0.35,
          roughness: 0.24,
          metalness: 0.92,
        }),
      );
      gravityRing.position.z = -4;
      root.add(hull, gravityRing);
      addFusionEngines(-28, [[0, 0]], 2.1, false);
      enableShadows(root);
      return { root, heliRotor: gravityRing };
    }

    case 'aircraft_carrier': {
      const centerHull = new THREE.Mesh(
        createSculptedChinedSpaceHullGeometry(122, 9.5, 5.2, 56),
        warshipArmorMat,
      );
      const podGeo = createSculptedChinedSpaceHullGeometry(98, 5.4, 3.6, 40);
      const portPod = new THREE.Mesh(podGeo, hullDarkMat);
      portPod.position.set(14.5, -0.4, -5);
      const stbdPod = new THREE.Mesh(podGeo, hullDarkMat);
      stbdPod.position.set(-14.5, -0.4, -5);

      const bridgeTower = new THREE.Mesh(
        createSlopedStealthFrustum(6.8, 8.8, 22, 3.6, 13, 0.35),
        hullDarkMat,
      );
      bridgeTower.position.set(0, 7.6, -16);
      const radarSpinner = new THREE.Mesh(
        createSlopedStealthFrustum(7.2, 0.65, 0.85, 6.4, 0.55, 0.8),
        warshipArmorMat,
      );
      radarSpinner.position.set(0, 12.8, -16);
      root.add(centerHull, portPod, stbdPod, bridgeTower, radarSpinner);
      addFusionEngines(-61, [[-14.5, -0.4], [-3.5, 0], [3.5, 0], [14.5, -0.4]], 3.2, true);
      enableShadows(root);
      return { root, radarSpinner };
    }

    case 'akula_ssn':
    case 'borei_ssbn': {
      const len = blueprintId === 'borei_ssbn' ? 58 : 44;
      const body = new THREE.Mesh(
        createSculptedChinedSpaceHullGeometry(len, 5.2, 2.8, 52),
        hullDarkMat,
      );
      const redVisor = new THREE.Mesh(
        createSlopedStealthFrustum(2.2, 0.24, 3.0, 1.8, 2.4, 1.0),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      redVisor.position.set(0, 1.65, len * 0.18);
      root.add(body, redVisor);
      addFusionEngines(-len * 0.5, [[-2.2, 0], [2.2, 0]], 1.8, true);
      enableShadows(root);
      return { root };
    }

    default: {
      const scale =
        blueprintId === 'kirov_battlecruiser'
          ? 1.38
          : blueprintId === 'guided_destroyer'
            ? 1.08
            : 0.86;
      const hull = new THREE.Mesh(
        createSculptedChinedSpaceHullGeometry(70 * scale, 6.8 * scale, 4.2 * scale, 56),
        warshipArmorMat,
      );

      const railGeo = createSlopedStealthFrustum(
        0.95 * scale,
        1.15 * scale,
        26 * scale,
        0.48 * scale,
        24 * scale,
        0.4,
      );
      for (const rx of [-2.2 * scale, 2.2 * scale]) {
        const rail = new THREE.Mesh(railGeo, hullDarkMat);
        rail.position.set(rx, 0.55 * scale, 28 * scale);
        root.add(rail);
      }

      const citadel = new THREE.Mesh(
        createSlopedStealthFrustum(7.2 * scale, 5.4 * scale, 22 * scale, 3.8 * scale, 14 * scale, 0.35),
        hullDarkMat,
      );
      citadel.position.set(0, 4.4 * scale, -4 * scale);

      const radarSpinner = new THREE.Mesh(
        createSlopedStealthFrustum(5.6 * scale, 0.6 * scale, 0.7 * scale, 5.0 * scale, 0.5 * scale, 0.85),
        warshipArmorMat,
      );
      radarSpinner.position.set(0, 7.8 * scale, -4 * scale);

      root.add(hull, citadel, radarSpinner);
      addFusionEngines(-35 * scale, [[-3 * scale, 0], [3 * scale, 0]], 2.3 * scale, true);
      enableShadows(root);
      return { root, radarSpinner };
    }
  }
}

export function buildSpaceProjectileMesh(weaponType: WeaponType): THREE.Group {
  const group = new THREE.Group();
  const greeblePbr = getBrushedTitaniumGreeblePbrSet();
  if (weaponType === 'trident_nuke') {
    const stealthPbr = getSpaceStealthArmorPbrSet();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.98, 1.15, 9.5, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0xdbe4ee,
        map: stealthPbr.albedo,
        normalMap: stealthPbr.normal,
        metalness: 0.95,
        roughness: 0.24,
      }),
    );
    body.rotateX(Math.PI / 2);

    const warheadBus = new THREE.Mesh(
      new THREE.ConeGeometry(0.98, 4.4, 24),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        map: greeblePbr.albedo,
        normalMap: greeblePbr.normal,
        roughness: 0.32,
        metalness: 0.85,
      }),
    );
    warheadBus.rotateX(Math.PI / 2);
    warheadBus.position.z = 6.9;

    const fusionTail = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 13.0, 20, 1, true),
      createMachDiamondPlumeMaterial(true),
    );
    fusionTail.rotateX(-Math.PI / 2);
    fusionTail.position.z = -11.0;

    group.add(body, warheadBus, fusionTail);
    return group;
  }

  const isTorp = weaponType === 'mk48_torpedo';
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 4.8, 16),
    new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      map: greeblePbr.albedo,
      normalMap: greeblePbr.normal,
      metalness: 0.95,
      roughness: 0.22,
    }),
  );
  body.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 1.4, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, metalness: 0.96, roughness: 0.12 }),
  );
  nose.rotateX(Math.PI / 2);
  nose.position.z = 3.1;
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.72, 6.2, 16, 1, true),
    createMachDiamondPlumeMaterial(!isTorp),
  );
  tail.rotateX(-Math.PI / 2);
  tail.position.z = -5.2;
  group.add(body, nose, tail);
  return group;
}
