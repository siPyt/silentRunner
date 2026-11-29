import * as THREE from 'three';
import {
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
 * Generates a 56-station razor-chined faceted diamond stealth fuselage with hard-edge split normals
 * so every stealth armor facet catches sharp directional solar highlights.
 */
function createSleekChinedSpaceHullGeometry(
  length: number,
  maxHalfWidth: number,
  maxHalfHeight: number,
  stations = 56,
): THREE.BufferGeometry {
  const profile: Array<[number, number]> = [
    [0, 1.0],
    [0.62, 0.68],
    [1.0, 0.06],
    [0.58, -0.78],
    [0, -0.92],
    [-0.58, -0.78],
    [-1.0, 0.06],
    [-0.62, 0.68],
    [0, 1.0],
  ];
  const segs = profile.length - 1;
  const rawPos: number[] = [];
  const rawUv: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= stations; s++) {
    const t = s / stations; // 0 = Stern (-Z), 1 = Needle Prow (+Z)
    const z = (t - 0.5) * length;

    let widthEnv = 1.0;
    let heightEnv = 1.0;
    if (t > 0.58) {
      const u = (1 - t) / 0.42;
      widthEnv = Math.pow(Math.max(0.012, u), 0.78);
      heightEnv = Math.pow(Math.max(0.012, u), 0.65);
    } else if (t < 0.16) {
      const u = t / 0.16;
      widthEnv = 0.68 + 0.32 * u;
      heightEnv = 0.74 + 0.26 * u;
    } else {
      widthEnv = 1.0 - Math.sin((t - 0.25) * Math.PI * 1.4) * 0.06;
    }

    const noseDroop = t > 0.7 ? -Math.pow((t - 0.7) / 0.3, 2) * 0.78 : 0;

    for (let p = 0; p <= segs; p++) {
      const [px, py] = profile[p]!;
      rawPos.push(px * maxHalfWidth * widthEnv, py * maxHalfHeight * heightEnv + noseDroop, z);
      rawUv.push(t * 2.0, p / segs);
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

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(rawPos, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(rawUv, 2));
  indexed.setIndex(indices);
  const faceted = indexed.toNonIndexed();
  indexed.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

/**
 * Builds a gritty, predatory hard-sci-fi Stealth Space Cruiser (UNSS Eidolon / Reaper / Specter):
 * - 56-station razor-chined faceted stealth hull with 2K battle-scarred tungsten/gunmetal PBR
 * - Twin forward spinal railgun mandible booms + electromagnetic accelerator coils
 * - Low-profile armored CIC canopy with recessed MCRN tungsten-amber LIDAR visor
 * - 10 flush VLS / Planet-Cracker MIRV doors, 4 rotary PDC gatlings & 8 RCS vernier quads
 * - 4 glowing cherry-orange graphene thermal radiator vanes + twin ribbed Epstein fusion bells
 * - Conformal Cherenkov Phase-Cloak emitter strips along hull chines
 */
export function buildSpaceSubmarineMesh(classId: SubmarineClassId): SpaceSubRig {
  const root = new THREE.Group();
  const length = classId === 'virginia' ? 46 : classId === 'seawolf' ? 50 : 43;
  const halfSpan = classId === 'seawolf' ? 6.2 : 5.5;

  const pbr = getSpaceStealthArmorPbrSet();
  const carbonPbr = getSubmarineAnechoicPbrSet();

  const stealthArmorMat = new THREE.MeshStandardMaterial({
    color: classId === 'astute' ? 0xd8dee9 : 0xe2e8f0,
    map: pbr.albedo,
    normalMap: pbr.normal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: pbr.roughness,
    metalnessMap: pbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    transparent: true,
    opacity: 1.0,
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    map: carbonPbr.albedo,
    normalMap: carbonPbr.normal,
    roughnessMap: carbonPbr.roughness,
    metalnessMap: carbonPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
    transparent: true,
    opacity: 1.0,
  });

  const titaniumTrimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.34,
    metalness: 0.9,
    transparent: true,
    opacity: 1.0,
  });

  const radiatorMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    emissive: 0xd93808,
    emissiveIntensity: 0.72,
    roughness: 0.65,
    metalness: 0.4,
    transparent: true,
    opacity: 1.0,
  });

  // Gritty MCRN tactical tungsten-amber LIDAR visor
  const lidarVisorMat = new THREE.MeshBasicMaterial({
    color: 0xffb03a,
    transparent: true,
    opacity: 0.94,
  });

  const hullMeshes: THREE.Mesh[] = [];

  // 1. 56-Station Razor-Chined Faceted Diamond Stealth Fuselage
  const fuselageGeo = createSleekChinedSpaceHullGeometry(length, halfSpan * 0.68, 3.0, 56);
  const fuselage = new THREE.Mesh(fuselageGeo, stealthArmorMat);
  root.add(fuselage);
  hullMeshes.push(fuselage);

  // 2. Swept-Blade Stealth Chine Wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, length * 0.24);
  wingShape.lineTo(halfSpan * 1.38, -length * 0.22);
  wingShape.lineTo(halfSpan * 1.24, -length * 0.42);
  wingShape.lineTo(0, -length * 0.34);
  wingShape.lineTo(-halfSpan * 1.24, -length * 0.42);
  wingShape.lineTo(-halfSpan * 1.38, -length * 0.22);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.22,
    bevelThickness: 0.16,
  });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, 0.08, 0);
  const wings = new THREE.Mesh(wingGeo, stealthArmorMat);
  root.add(wings);
  hullMeshes.push(wings);

  // 3. Twin Forward Spinal Railgun Mandible Booms + Accelerator Coils
  for (const sx of [-1.25, 1.25]) {
    const boom = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.72, length * 0.34),
      darkCarbonMat,
    );
    boom.position.set(sx, 0.12, length * 0.36);
    root.add(boom);
    hullMeshes.push(boom);
  }
  for (let c = 0; c < 5; c++) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.09, 8, 16),
      titaniumTrimMat,
    );
    coil.position.set(0, 0.12, length * 0.24 + c * 1.85);
    root.add(coil);
    hullMeshes.push(coil);
  }

  // 4. Low-Profile Sloped Armored CIC Canopy + Recessed Amber LIDAR Visor
  const cicGeo = new THREE.CylinderGeometry(1.15, 2.15, length * 0.22, 4);
  cicGeo.rotateY(Math.PI / 4);
  cicGeo.rotateX(Math.PI / 2);
  cicGeo.scale(1.0, 0.48, 1.0);
  const cic = new THREE.Mesh(cicGeo, stealthArmorMat);
  cic.position.set(0, 1.85, length * 0.1);
  root.add(cic);
  hullMeshes.push(cic);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 2.2), lidarVisorMat);
  visor.position.set(0, 1.92, length * 0.19);
  root.add(visor);

  // 5. 10 Dorsal VLS / Planet-Cracker MIRV Silo Bay Doors
  for (let i = 0; i < 10; i++) {
    const side = (i % 2 === 0 ? -1 : 1) * 1.05;
    const vz = -length * 0.24 + Math.floor(i / 2) * 2.3;
    const vlsDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.15, 1.5), titaniumTrimMat);
    vlsDoor.position.set(side, 1.62, vz);
    root.add(vlsDoor);
    hullMeshes.push(vlsDoor);
  }

  // 6. 4 Retractable Rotary PDC Gatling Cheek Turrets + 8 RCS Vernier Quads
  const pdcCoords: Array<[number, number, number]> = [
    [-halfSpan * 0.64, 0.48, length * 0.08],
    [halfSpan * 0.64, 0.48, length * 0.08],
    [-halfSpan * 0.86, 0.28, -length * 0.22],
    [halfSpan * 0.86, 0.28, -length * 0.22],
  ];
  for (const [px, py, pz] of pdcCoords) {
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.34, 12), titaniumTrimMat);
    cupola.position.set(px, py, pz);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.45, 8), darkCarbonMat);
    barrel.rotateX(Math.PI / 2 - 0.1);
    barrel.position.set(px, py + 0.18, pz + 0.68);
    root.add(cupola, barrel);
    hullMeshes.push(cupola, barrel);
  }

  for (const rz of [length * 0.3, -length * 0.38]) {
    for (const rx of [-halfSpan * 0.52, halfSpan * 0.52]) {
      const rcs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.7), titaniumTrimMat);
      rcs.position.set(rx, 0.2, rz);
      root.add(rcs);
      hullMeshes.push(rcs);
    }
  }

  // Recessed Dorsal Cryo-Conduit Trench & Spherical He-3 Pressure Flasks
  for (const cx of [-0.36, 0.36]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, length * 0.42, 8),
      titaniumTrimMat,
    );
    pipe.rotateX(Math.PI / 2);
    pipe.position.set(cx, 1.56, -length * 0.16);
    root.add(pipe);
    hullMeshes.push(pipe);
  }
  for (let f = 0; f < 4; f++) {
    const flask = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), titaniumTrimMat);
    flask.position.set(f % 2 === 0 ? -0.58 : 0.58, 1.48, -length * 0.30 - Math.floor(f / 2) * 1.15);
    root.add(flask);
    hullMeshes.push(flask);
  }

  // Reactive Cold-Gas RCS Attitude-Control Thruster Puff Cones!
  const makeRcsPlume = (x: number, z: number, dirX: number): THREE.Mesh => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 2.6, 10),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    cone.rotation.z = dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
    cone.position.set(x + dirX * 1.45, 0.2, z);
    cone.castShadow = false;
    root.add(cone);
    return cone;
  };
  const rcsPlumes = {
    portFore: makeRcsPlume(halfSpan * 0.52, length * 0.3, 1),
    stbdFore: makeRcsPlume(-halfSpan * 0.52, length * 0.3, -1),
    portAft: makeRcsPlume(halfSpan * 0.52, -length * 0.38, 1),
    stbdAft: makeRcsPlume(-halfSpan * 0.52, -length * 0.38, -1),
  };

  // 7. Forward Articulated Canards & 4 Swept Graphene Waste-Heat Radiator Vanes
  const divePlanes = new THREE.Group();
  const canard = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.45, 0.14, 1.7), darkCarbonMat);
  divePlanes.add(canard);
  divePlanes.position.set(0, 0, length * 0.27);
  root.add(divePlanes);
  hullMeshes.push(canard);

  const rudderFin = new THREE.Group();
  for (const ang of [0.66, -0.66, 2.48, -2.48]) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.0, 4.8), radiatorMat);
    vane.position.set(Math.sin(ang) * 2.2, Math.cos(ang) * 2.2, 0);
    vane.rotation.z = -ang;
    rudderFin.add(vane);
    hullMeshes.push(vane);
  }
  rudderFin.position.set(0, 0, -length * 0.34);
  root.add(rudderFin);

  // Retractable Electro-Optical / LIDAR Mast
  const periscopeMast = new THREE.Group();
  const mastSensor = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), titaniumTrimMat);
  mastSensor.position.y = 1.3;
  periscopeMast.add(mastSensor);
  periscopeMast.position.set(0, 1.8, length * 0.08);
  root.add(periscopeMast);

  // 8. Twin Ribbed Epstein Fusion Drive Bells + Cooling Manifolds + Mach-Diamond Plumes
  const propeller = new THREE.Group();
  const thrusterGlows: THREE.Mesh[] = [];
  const driveZ = -length * 0.485;

  for (const sx of [-1.95, 1.95]) {
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.85, 3.8, 24, 1, true),
      darkCarbonMat,
    );
    bell.rotateX(Math.PI / 2);
    bell.position.set(sx, 0, driveZ);
    root.add(bell);
    hullMeshes.push(bell);

    for (let m = 0; m < 3; m++) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.12, 8, 20), titaniumTrimMat);
      collar.position.set(sx, 0, driveZ + 1.1 - m * 0.95);
      root.add(collar);
      hullMeshes.push(collar);
    }

    const outerPlume = new THREE.Mesh(
      new THREE.ConeGeometry(1.45, 7.8, 18),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    outerPlume.rotateX(-Math.PI / 2);
    outerPlume.position.set(sx, 0, driveZ - 3.6);

    const innerShock = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 4.2, 14),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    );
    innerShock.rotateX(-Math.PI / 2);
    innerShock.position.set(sx, 0, driveZ - 2.1);

    propeller.add(outerPlume, innerShock);
    thrusterGlows.push(outerPlume, innerShock);
  }
  root.add(propeller);

  // 9. Conformal Hexagonal Fresnel Active Phase-Cloak Distortion Shell!
  const cloakGeo = createSleekChinedSpaceHullGeometry(length * 1.03, halfSpan * 0.72, 3.18, 40);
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
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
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
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0), 2.4);
        float scan = 0.55 + 0.45 * sin(vLocal.z * 0.38 - uTime * 5.2);
        float hex = hexGrid(vLocal.xz + vec2(0.0, uTime * 0.4));
        vec3 col = mix(vec3(0.08, 0.62, 0.98), vec3(0.45, 0.35, 1.0), scan);
        float alpha = clamp((fresnel * 0.85 + hex * 0.32 * scan) * uOpacity, 0.0, 0.92);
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
    rcsPlumes,
  };
}

/**
 * Builds gritty, battle-scarred 3D Interplanetary Freighters, He-3 Supertankers,
 * Centrifuge Liners, Spinal Railgun Destroyers, Dreadnoughts, and Star-Carriers.
 */
export function buildSpaceVesselMesh(blueprintId: VesselBlueprintId): VesselRig {
  const root = new THREE.Group();
  const stealthPbr = getSpaceStealthArmorPbrSet();
  const rustPbr = getWeatheredShipHullPbrSet(true);

  const hullDarkMat = new THREE.MeshStandardMaterial({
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
    metalness: 0.85,
  });
  const warshipArmorMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    map: stealthPbr.albedo,
    normalMap: stealthPbr.normal,
    roughnessMap: stealthPbr.roughness,
    metalnessMap: stealthPbr.metalness,
    roughness: 1.0,
    metalness: 1.0,
  });
  const hostileDriveMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  const friendlyDriveMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const addFusionEngines = (
    zPos: number,
    offsets: Array<[number, number]>,
    radius: number,
    hostile: boolean,
  ) => {
    for (const [ox, oy] of offsets) {
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.7, radius * 1.15, radius * 2.2, 16),
        hullDarkMat,
      );
      nozzle.rotateX(Math.PI / 2);
      nozzle.position.set(ox, oy, zPos);
      const plume = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.95, radius * 4.5, 14),
        hostile ? hostileDriveMat : friendlyDriveMat,
      );
      plume.rotateX(-Math.PI / 2);
      plume.position.set(ox, oy, zPos - radius * 2.8);
      root.add(nozzle, plume);
    }
  };

  switch (blueprintId) {
    case 'container_ship': {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 92), hullIndustrialMat);
      const bowCommand = new THREE.Mesh(new THREE.ConeGeometry(6.5, 16, 6), hullIndustrialMat);
      bowCommand.rotateX(Math.PI / 2);
      bowCommand.position.z = 48;
      root.add(spine, bowCommand);

      const podColors = [0x475569, 0x7c2d12, 0x365314, 0x7f1d1d, 0x1e3a8a];
      for (let i = -3; i <= 3; i++) {
        const cMat = new THREE.MeshStandardMaterial({
          color: podColors[Math.abs(i) % podColors.length],
          map: rustPbr.albedo,
          normalMap: rustPbr.normal,
          roughness: 0.72,
          metalness: 0.55,
        });
        for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
          const pod = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 9.5), cMat);
          pod.position.set(Math.cos(angle) * 5.8, Math.sin(angle) * 5.8, i * 11.2);
          root.add(pod);
        }
      }
      addFusionEngines(-48, [[-4, 0], [4, 0]], 2.4, false);
      enableShadows(root);
      return { root };
    }

    case 'supertanker':
    case 'lng_carrier': {
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 108, 12), hullIndustrialMat);
      spine.rotateX(Math.PI / 2);
      const radShield = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.5, 24), hullDarkMat);
      radShield.rotateX(Math.PI / 2);
      radShield.position.z = -44;
      root.add(spine, radShield);

      const tankMat = new THREE.MeshStandardMaterial({
        color: blueprintId === 'supertanker' ? 0xb45309 : 0x94a3b8,
        map: rustPbr.albedo,
        normalMap: rustPbr.normal,
        roughness: 0.42,
        metalness: 0.78,
      });
      for (let i = -2; i <= 2; i++) {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(7.8, 24, 18), tankMat);
        sphere.position.set(0, 0, i * 16.5 + 8);
        root.add(sphere);
      }
      addFusionEngines(-54, [[-4.5, 3], [4.5, 3], [-4.5, -3], [4.5, -3]], 2.2, false);
      enableShadows(root);
      return { root };
    }

    case 'mega_yacht': {
      const hull = new THREE.Mesh(
        createSleekChinedSpaceHullGeometry(54, 4.8, 3.2, 32),
        warshipArmorMat,
      );
      const gravityRing = new THREE.Mesh(
        new THREE.TorusGeometry(10.5, 1.4, 12, 36),
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          emissive: 0xd97706,
          emissiveIntensity: 0.35,
          roughness: 0.32,
          metalness: 0.82,
        }),
      );
      gravityRing.position.z = -4;
      root.add(hull, gravityRing);
      addFusionEngines(-27, [[0, 0]], 2.0, false);
      enableShadows(root);
      return { root, heliRotor: gravityRing };
    }

    case 'aircraft_carrier': {
      const core = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 118), warshipArmorMat);
      const portPod = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6.5, 96), warshipArmorMat);
      portPod.position.set(16, 0, -4);
      const stbdPod = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6.5, 96), warshipArmorMat);
      stbdPod.position.set(-16, 0, -4);
      const launchBayGlow = new THREE.Mesh(
        new THREE.BoxGeometry(10, 2.4, 119),
        new THREE.MeshBasicMaterial({ color: 0xea580c }),
      );
      const bridgeTower = new THREE.Mesh(new THREE.BoxGeometry(7, 9, 20), hullDarkMat);
      bridgeTower.position.set(0, 8.5, -18);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(7, 0.8, 0.8), hullDarkMat);
      radarSpinner.position.set(0, 14, -18);
      root.add(core, portPod, stbdPod, launchBayGlow, bridgeTower, radarSpinner);
      addFusionEngines(-60, [[-12, 0], [0, 2], [0, -2], [12, 0]], 3.2, true);
      enableShadows(root);
      return { root, radarSpinner };
    }

    case 'akula_ssn':
    case 'borei_ssbn': {
      const len = blueprintId === 'borei_ssbn' ? 58 : 44;
      const body = new THREE.Mesh(
        createSleekChinedSpaceHullGeometry(len, 5.2, 2.8, 40),
        hullDarkMat,
      );
      const redVisor = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.28, 3.2),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      redVisor.position.set(0, 1.55, len * 0.18);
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
        createSleekChinedSpaceHullGeometry(68 * scale, 6.8 * scale, 4.2 * scale, 40),
        warshipArmorMat,
      );

      for (const rx of [-2.4 * scale, 2.4 * scale]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.9 * scale, 1.2 * scale, 26 * scale),
          hullDarkMat,
        );
        rail.position.set(rx, 0.6 * scale, 28 * scale);
        root.add(rail);
      }

      const citadel = new THREE.Mesh(
        new THREE.BoxGeometry(7.5 * scale, 5.5 * scale, 22 * scale),
        hullDarkMat,
      );
      citadel.position.set(0, 4.2 * scale, -4 * scale);

      const radarSpinner = new THREE.Mesh(
        new THREE.BoxGeometry(5.5 * scale, 0.7 * scale, 0.7 * scale),
        warshipArmorMat,
      );
      radarSpinner.position.set(0, 8.2 * scale, -4 * scale);

      root.add(hull, citadel, radarSpinner);
      addFusionEngines(-34 * scale, [[-3 * scale, 0], [3 * scale, 0]], 2.3 * scale, true);
      enableShadows(root);
      return { root, radarSpinner };
    }
  }
}

export function buildSpaceProjectileMesh(weaponType: WeaponType): THREE.Group {
  const group = new THREE.Group();
  if (weaponType === 'trident_nuke') {
    const stealthPbr = getSpaceStealthArmorPbrSet();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.15, 9.5, 18),
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        map: stealthPbr.albedo,
        normalMap: stealthPbr.normal,
        metalness: 0.88,
        roughness: 0.28,
      }),
    );
    body.rotateX(Math.PI / 2);

    const warheadBus = new THREE.Mesh(
      new THREE.ConeGeometry(1.08, 4.2, 18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }),
    );
    warheadBus.rotateX(Math.PI / 2);
    warheadBus.position.z = 6.8;

    const plasmaHalo = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.55,
      }),
    );
    plasmaHalo.position.z = 5.5;

    const fusionTail = new THREE.Mesh(
      new THREE.ConeGeometry(1.65, 13.0, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
      }),
    );
    fusionTail.rotateX(-Math.PI / 2);
    fusionTail.position.z = -11.0;

    group.add(body, warheadBus, plasmaHalo, fusionTail);
    return group;
  }

  const color = weaponType === 'mk48_torpedo' ? 0x38bdf8 : 0xf97316;
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.85, 14, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }),
  );
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 6.5, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 }),
  );
  tail.rotateX(-Math.PI / 2);
  tail.position.z = -3.4;
  group.add(core, halo, tail);
  return group;
}
