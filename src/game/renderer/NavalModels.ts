import * as THREE from 'three';
import {
  getSubmarineAnechoicPbrSet,
  getWeatheredShipHullPbrSet,
} from '@/game/renderer/GrittyPbrTextureVault';
import type { SubmarineClassId, VesselBlueprintId, WeaponType } from '@/types/game';

export interface SubmarineRig {
  root: THREE.Group;
  propeller: THREE.Object3D;
  periscopeMast: THREE.Object3D;
  divePlanes: THREE.Object3D;
  rudderFin: THREE.Object3D;
  bowSpotLight?: THREE.SpotLight;
  bowBeamMesh?: THREE.Mesh;
  surfaceWakeMesh?: THREE.Mesh;
}

export interface VesselRig {
  root: THREE.Group;
  radarSpinner?: THREE.Object3D;
  heliRotor?: THREE.Object3D;
  damageFireLight?: THREE.PointLight;
}

const subHullTexCache = new Map<string, THREE.CanvasTexture>();
let cachedBridgeTex: THREE.CanvasTexture | null = null;
let cachedContainerTex: THREE.CanvasTexture | null = null;
let cachedFlightDeckTex: THREE.CanvasTexture | null = null;

function getSailNumberTexture(hullDigits: string): THREE.CanvasTexture {
  const key = `sail-${hullDigits}`;
  const existing = subHullTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#151920';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    for (let y = 0; y < 256; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hullDigits, 128, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  subHullTexCache.set(key, tex);
  return tex;
}

function getBridgeWindowsTexture(): THREE.CanvasTexture {
  if (cachedBridgeTex) return cachedBridgeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dbe4ee';
    ctx.fillRect(0, 0, 256, 256);
    // Horizontal deck lines
    ctx.fillStyle = '#94a3b8';
    for (let y = 32; y < 256; y += 36) {
      ctx.fillRect(0, y, 256, 3);
    }
    // Bridge & cabin windows (some warmly lit)
    for (let y = 12; y < 240; y += 36) {
      for (let x = 14; x < 242; x += 24) {
        const lit = (x * 7 + y * 3) % 5 === 0;
        ctx.fillStyle = lit ? '#fde68a' : '#0f172a';
        ctx.fillRect(x, y, 15, 11);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedBridgeTex = tex;
  return tex;
}

function getContainerRibTexture(): THREE.CanvasTexture {
  if (cachedContainerTex) return cachedContainerTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.1)';
      ctx.fillRect(x, 0, 4, 128);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 128);
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(256, 64);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedContainerTex = tex;
  return tex;
}

function getFlightDeckTexture(): THREE.CanvasTexture {
  if (cachedFlightDeckTex) return cachedFlightDeckTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e242d';
    ctx.fillRect(0, 0, 256, 1024);

    // Non-skid asphalt wear streaks
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(65, 60, 95, 880);

    // Yellow deck edge safety stripes
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 14, 236, 996);

    // Angled landing strip white & red-white foul lines
    ctx.save();
    ctx.translate(115, 520);
    ctx.rotate(-0.07);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.strokeRect(-38, -420, 76, 820);
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(0, -410);
    ctx.lineTo(0, 390);
    ctx.stroke();
    ctx.restore();

    // Forward steam/EMALS catapult tracks
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(95, 40);
    ctx.lineTo(95, 360);
    ctx.moveTo(155, 50);
    ctx.lineTo(155, 370);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFlightDeckTex = tex;
  return tex;
}

let cachedVesselAoTex: THREE.DataTexture | null = null;
function getSoftContactAoTexture(): THREE.DataTexture {
  if (cachedVesselAoTex) return cachedVesselAoTex;
  const s = 64;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    const ny = (y / (s - 1)) * 2 - 1;
    for (let x = 0; x < s; x++) {
      const nx = (x / (s - 1)) * 2 - 1;
      const d = Math.hypot(nx, ny);
      const alpha = Math.max(0, 1 - d) ** 1.85;
      const o = (y * s + x) * 4;
      data[o] = 2;
      data[o + 1] = 8;
      data[o + 2] = 16;
      data[o + 3] = Math.round(alpha * 145);
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.needsUpdate = true;
  cachedVesselAoTex = tex;
  return tex;
}

function attachSurfaceContactAoDecal(root: THREE.Group, beam: number, length: number): void {
  const aoGeo = new THREE.PlaneGeometry(beam * 1.85, length * 1.22);
  aoGeo.rotateX(-Math.PI / 2);
  const aoMesh = new THREE.Mesh(
    aoGeo,
    new THREE.MeshBasicMaterial({
      map: getSoftContactAoTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  aoMesh.position.y = 0.08;
  aoMesh.castShadow = false;
  aoMesh.receiveShadow = false;
  root.add(aoMesh);
}

function enableMeshShadows(group: THREE.Object3D): void {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * Generates a true 3D multi-station lofted ship hull BufferGeometry with a sharp raked
 * Atlantic clipper bow, flared deck sheer, curved bilge, and cruiser transom.
 */
function createLoftedNavalHull(
  length: number,
  beam: number,
  yBottom: number,
  yTop: number,
  bowRakeMeters: number,
): THREE.BufferGeometry {
  const zSegs = 32;
  const vSegs = 10; // keel -> starboard rail, mirrored for port
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const hw = beam / 2;

  // Build ring of (2 * vSegs + 1) vertices per axial station
  const ringStride = vSegs * 2 + 1;
  for (let iz = 0; iz <= zSegs; iz++) {
    const tz = iz / zSegs; // 0 = stern (-L/2), 1 = bow (+L/2)
    // Beam envelope along Z: tucked stern (0.72), full midbody (1.0), knife-sharp bow (0.0)
    let beamEnv = 1.0;
    if (tz < 0.22) {
      const k = tz / 0.22;
      beamEnv = 0.68 + 0.32 * Math.sin(k * (Math.PI / 2));
    } else if (tz > 0.56) {
      const k = (tz - 0.56) / 0.44;
      beamEnv = Math.pow(Math.max(0, 1 - k), 0.78);
    }

    // Sheer rise toward the bow
    const bowSheer = tz > 0.62 ? Math.pow((tz - 0.62) / 0.38, 1.6) * (yTop > 0 ? 1.4 : 0) : 0;

    for (let ir = -vSegs; ir <= vSegs; ir++) {
      const side = Math.sign(ir);
      const u = Math.abs(ir) / vSegs; // 0 = keel centerline, 1 = deck gunwale rail
      const heightFrac = Math.pow(u, 0.85);
      const y = yBottom + (yTop + bowSheer - yBottom) * heightFrac;

      // Flare wider near top of freeboard, narrower near keel
      const sectionFlare = 0.62 + 0.38 * Math.sin(u * (Math.PI / 2));
      // Bow rakes forward from waterline/keel up to deck nose!
      const rakeOffset = tz > 0.68 ? ((tz - 0.68) / 0.32) * bowRakeMeters * heightFrac : 0;
      const z = (tz - 0.5) * length + rakeOffset;
      const x = side * hw * beamEnv * sectionFlare * (u === 0 ? 0 : 1);

      positions.push(x, y, z);
      uvs.push(tz, heightFrac);
    }
  }

  for (let iz = 0; iz < zSegs; iz++) {
    for (let ir = 0; ir < ringStride - 1; ir++) {
      const a = iz * ringStride + ir;
      const b = a + 1;
      const c = (iz + 1) * ringStride + ir;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth NACA-0018 symmetrical hydrofoil extrusion (chord along Z, span along Y).
 */
function createHydrofoilGeometry(chord: number, thickness: number, span: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = trailing edge (-chord/2), 1 = rounded leading edge (+chord/2)
    const xFrac = 1 - t; // NACA 0 = nose, 1 = tail
    const halfThick =
      5 *
      thickness *
      (0.2969 * Math.sqrt(Math.max(0, xFrac)) -
        0.126 * xFrac -
        0.3516 * xFrac * xFrac +
        0.2843 * xFrac * xFrac * xFrac -
        0.1015 * Math.pow(xFrac, 4));
    const zPos = (t - 0.5) * chord;
    if (i === 0) shape.moveTo(0, zPos);
    else shape.lineTo(halfThick, zPos);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const xFrac = 1 - t;
    const halfThick =
      5 *
      thickness *
      (0.2969 * Math.sqrt(Math.max(0, xFrac)) -
        0.126 * xFrac -
        0.3516 * xFrac * xFrac +
        0.2843 * xFrac * xFrac * xFrac -
        0.1015 * Math.pow(xFrac, 4));
    const zPos = (t - 0.5) * chord;
    shape.lineTo(-halfThick, zPos);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: thickness * 0.08,
    bevelThickness: thickness * 0.08,
  });
  // Extrude is along +Z -> rotate around X by -90 deg so span goes along +Y and chord goes along +Z
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Builds a sleek, high-detail modern nuclear attack submarine (Virginia / Seawolf / Astute SSN)
 * with wet-clearcoat PBR composite hull, hydrofoil sail & control surfaces, hull markings,
 * photonic mast turret, and shrouded pump-jet propulsor. Local +Z = Bow, -Z = Stern.
 */
export function buildSubmarineMesh(classId: SubmarineClassId): SubmarineRig {
  const root = new THREE.Group();
  const hullLength = classId === 'virginia' ? 40 : classId === 'seawolf' ? 37 : 35;
  const hullRadius = classId === 'seawolf' ? 2.65 : classId === 'astute' ? 2.4 : 2.25;
  const hullNumber = classId === 'virginia' ? '774' : classId === 'seawolf' ? '21' : 'S119';

  const subPbr = getSubmarineAnechoicPbrSet();

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: classId === 'astute' ? '#dce5f0' : '#e4ecf5',
    map: subPbr.albedo,
    normalMap: subPbr.normal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: subPbr.roughness,
    metalnessMap: subPbr.metalness,
    roughness: 0.92,
    metalness: 1.0,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.65,
    vertexColors: true,
  });

  const hullSurfaceMat = new THREE.MeshPhysicalMaterial({
    color: classId === 'astute' ? '#dce5f0' : '#e4ecf5',
    map: subPbr.albedo,
    normalMap: subPbr.normal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: subPbr.roughness,
    metalnessMap: subPbr.metalness,
    roughness: 0.92,
    metalness: 1.0,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.65,
  });

  const sailMat = new THREE.MeshPhysicalMaterial({
    color: '#e4ecf5',
    map: getSailNumberTexture(hullNumber),
    normalMap: subPbr.normal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: subPbr.roughness,
    roughness: 0.85,
    metalness: 0.32,
    clearcoat: 0.76,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.65,
    vertexColors: true,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#18202c',
    roughness: 0.4,
    metalness: 0.8,
  });

  const rescueCollarMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.52,
    metalness: 0.35,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#9a6b2f',
    roughness: 0.3,
    metalness: 0.92,
  });

  // 1. Unified 80-Station x 64-Radial Pressure Hull + Blended VPM Dorsal Casing + Baked Crevice AO!
  const stations = 80;
  const radialSegs = 64;
  const hPos: number[] = [];
  const hUv: number[] = [];
  const hCol: number[] = [];
  const hIdx: number[] = [];
  const sailZ = hullLength * 0.18;
  const sailChord = hullLength * 0.19;
  const sailHeight = hullRadius * 2.18;

  for (let s = 0; s <= stations; s++) {
    const t = s / stations; // 0 = stern (-Z), 1 = bow (+Z)
    const zPos = (t - 0.5) * hullLength;
    let r = hullRadius;
    if (t < 0.28) {
      const k = t / 0.28;
      r = hullRadius * (0.14 + 0.86 * Math.pow(Math.sin(k * (Math.PI / 2)), 0.78));
    } else if (t > 0.77) {
      const k = (t - 0.77) / 0.23;
      r = hullRadius * Math.sqrt(Math.max(0.0004, 1 - k * k));
    }

    // Hermite-blended dorsal Virginia Payload Module (VPM) missile spine along midbody
    const spineEnv =
      THREE.MathUtils.smoothstep(t, 0.16, 0.28) * (1 - THREE.MathUtils.smoothstep(t, 0.72, 0.84));
    const sailDistZ = Math.abs(zPos - sailZ) / (sailChord * 0.72);

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const ang = u * Math.PI * 2; // u = 0.5 -> ang = PI -> dorsal top (+Y) if sin/cos arranged to match UV vault!
      // Map u=0.5 to dorsal top (+Y) and u=0.25/0.75 to port/stbd chine so GrittyPbrTextureVault stripes & limber slots align 100%!
      const nx = Math.sin(ang);
      const ny = -Math.cos(ang);

      const dorsalLift = ny > 0 ? Math.pow(ny, 3.6) * (hullRadius * 0.22) * spineEnv : 0;
      const deckShoulderX = ny > 0.65 ? nx * r * (1 + 0.08 * spineEnv) : nx * r;
      const py = ny * r + dorsalLift;

      hPos.push(deckShoulderX, py, zPos);
      hUv.push(u, t);

      // Baked Crevice & Keel Ambient Occlusion + subtle dark anti-fouling lower belly tint
      const keelShade = THREE.MathUtils.lerp(0.62, 1.0, ny * 0.5 + 0.5);
      const sailRootAo =
        ny > 0.65 && sailDistZ < 1.0
          ? THREE.MathUtils.lerp(0.54, 1.0, Math.min(1, sailDistZ * 0.85 + Math.abs(nx) * 1.4))
          : 1.0;
      const ao = keelShade * sailRootAo;
      // Subtle red-oxide anti-fouling warmth on lower keel (ny < -0.25)
      const bellyRed = ny < -0.25 ? Math.min(1, (-ny - 0.25) * 1.4) * 0.35 : 0;
      hCol.push(ao * (1 + bellyRed * 0.8), ao * (1 - bellyRed * 0.25), ao * (1 - bellyRed * 0.3));
    }
  }

  const hStride = radialSegs + 1;
  for (let s = 0; s < stations; s++) {
    const r0 = s * hStride;
    const r1 = (s + 1) * hStride;
    for (let c = 0; c < radialSegs; c++) {
      const a = r0 + c;
      const b = a + 1;
      const d = r1 + c;
      const e = d + 1;
      hIdx.push(a, d, b);
      hIdx.push(b, d, e);
    }
  }

  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hUv, 2));
  hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(hCol, 3));
  hullGeo.setIndex(hIdx);
  hullGeo.computeVertexNormals();
  root.add(new THREE.Mesh(hullGeo, hullMat));

  // Virginia Payload Module / Tomahawk VLS Deck Silo Doors (12 beveled hatches)
  const vlsPairs = classId === 'virginia' ? 6 : 5;
  for (let i = 0; i < vlsPairs; i++) {
    for (const side of [-0.54, 0.54]) {
      const siloRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.45, 0.16, 20),
        darkSteelMat,
      );
      siloRim.position.set(side, hullRadius * 1.04, hullLength * 0.06 - i * 1.38);
      root.add(siloRim);
    }
  }

  // Fore & Aft Weathered White DSRV Rescue Escape Trunk Collars
  for (const rz of [hullLength * 0.28, -hullLength * 0.24]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 8, 20), rescueCollarMat);
    collar.rotateX(Math.PI / 2);
    collar.position.set(0, hullRadius * 1.03, rz);
    root.add(collar);
  }

  // 4 Bow 533mm Torpedo Muzzle Shutter Doors + Conformal Flank WAA Sonar Panels
  for (let t = 0; t < 2; t++) {
    for (const side of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 1.65), darkSteelMat);
      shutter.position.set(
        side * hullRadius * 0.92,
        -0.28 + t * 0.58,
        hullLength * 0.32 - t * 0.9,
      );
      root.add(shutter);
    }
  }

  const waaMat = new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.32, metalness: 0.25 });
  for (let p = 0; p < 3; p++) {
    for (const side of [-1, 1]) {
      const waa = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 3.4), waaMat);
      waa.position.set(side * hullRadius * 0.98, -0.15, -hullLength * 0.14 + p * 5.2);
      root.add(waa);
    }
  }

  // Bow Spherical Composite Acoustic Sonar Dome Cap (matte ebony composite, zero neon glow!)
  const sonarChin = new THREE.Mesh(
    new THREE.SphereGeometry(hullRadius * 0.92, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({
      color: '#0a0e14',
      roughness: 0.28,
      metalness: 0.2,
    }),
  );
  sonarChin.rotation.x = Math.PI / 2;
  sonarChin.position.set(0, 0, hullLength * 0.415);
  root.add(sonarChin);

  // 2. Seamless Swept-Fillet Virginia/Astute Hydrofoil Sail with Baked Root Crevice AO!
  const vSlices = 18;
  const cSegs = 32;
  const sPos: number[] = [];
  const sUv: number[] = [];
  const sCol: number[] = [];
  const sIdx: number[] = [];
  for (let v = 0; v <= vSlices; v++) {
    const fv = v / vSlices;
    const fillet = Math.pow(1 - Math.min(1, fv / 0.34), 2.2);
    const chord = THREE.MathUtils.lerp(sailChord, sailChord * 0.76, fv) + fillet * 2.4;
    const thick = THREE.MathUtils.lerp(1.45, 1.05, fv) + fillet * 0.75;
    const fwdShift = fillet * 1.15;
    const sy = fv * sailHeight;
    const rootAo = THREE.MathUtils.lerp(0.38, 1.0, Math.min(1, fv / 0.26));

    for (let c = 0; c <= cSegs; c++) {
      const fc = c / cSegs;
      const ang = fc * Math.PI * 2;
      const xc = 0.5 * (1 - Math.cos(ang)); // 0 = leading (+Z), 1 = trailing (-Z)
      const naca =
        5 *
        (0.2969 * Math.sqrt(Math.max(0, xc)) -
          0.126 * xc -
          0.3516 * xc * xc +
          0.2843 * xc * xc * xc -
          0.1036 * Math.pow(xc, 4));
      const sx = (ang < Math.PI ? 1 : -1) * naca * thick * 0.5;
      const sz = (0.5 - xc) * chord + fwdShift;
      sPos.push(sx, sy, sz);
      sUv.push(fc * 2, fv);
      sCol.push(rootAo, rootAo, rootAo);
    }
  }
  const sStride = cSegs + 1;
  for (let v = 0; v < vSlices; v++) {
    const r0 = v * sStride;
    const r1 = (v + 1) * sStride;
    for (let c = 0; c < cSegs; c++) {
      const a = r0 + c;
      const b = a + 1;
      const d = r1 + c;
      const e = d + 1;
      sIdx.push(a, b, d);
      sIdx.push(b, e, d);
    }
  }
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  sailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  sailGeo.setAttribute('color', new THREE.Float32BufferAttribute(sCol, 3));
  sailGeo.setIndex(sIdx);
  sailGeo.computeVertexNormals();
  const sailMesh = new THREE.Mesh(sailGeo, sailMat);
  sailMesh.position.set(0, hullRadius * 0.72, sailZ);
  root.add(sailMesh);

  // Low-Observable NATO Electroluminescent "Slime-Strip" Formation & Running Lights
  // Keeps bow, sail shoulders, and stern unmistakable in pitch-black night & deep abyssal trenches!
  const slimeCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const portNavMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const stbdNavMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

  for (const side of [-1, 1]) {
    const sailSlime = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 2.2), slimeCyanMat);
    sailSlime.position.set(side * 0.56, hullRadius * 0.72 + sailHeight * 0.86, sailZ + 0.15);
    root.add(sailSlime);

    const navBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      side < 0 ? portNavMat : stbdNavMat,
    );
    navBeacon.position.set(side * 0.64, hullRadius * 0.72 + sailHeight * 0.68, sailZ + sailChord * 0.36);
    root.add(navBeacon);
  }

  for (const zMark of [hullLength * 0.33, -hullLength * 0.04, -hullLength * 0.30]) {
    const deckSlime = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 1.35), slimeCyanMat);
    deckSlime.position.set(0, hullRadius * 1.035, zMark);
    root.add(deckSlime);
  }

  // Sail Cap & Recessed Bridge Cockpit Coaming Slot
  const sailCapGeo = createHydrofoilGeometry(sailChord * 0.76, 0.2, 0.16);
  const sailCap = new THREE.Mesh(sailCapGeo, darkSteelMat);
  sailCap.position.set(0, hullRadius * 0.72 + sailHeight - 0.04, sailZ);
  root.add(sailCap);

  // Port (Red) & Starboard (Green) Sail Navigation Lights (Local -X = Starboard, +X = Port)
  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#22c55e' }),
  );
  stbdLight.position.set(-hullRadius * 0.42, hullRadius * 2.2, sailZ + 0.4);
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  );
  portLight.position.set(hullRadius * 0.42, hullRadius * 2.2, sailZ + 0.4);
  root.add(stbdLight, portLight);

  // 3. Telescoping AN/BVS-1 Photonics Mast, Radar Mast & Satcom Assembly
  const periscopeMast = new THREE.Group();
  const mainMastTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.16, 4.0, 16),
    darkSteelMat,
  );
  mainMastTube.position.y = 2.0;

  // Electro-optical sensor ball turret with glowing cyan/emerald optics lens
  const sensorTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.62, 18),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.75 }),
  );
  sensorTurret.position.set(0, 4.15, 0);
  const opticsLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 14),
    new THREE.MeshStandardMaterial({
      color: '#064e3b',
      emissive: '#10b981',
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.9,
    }),
  );
  opticsLens.position.set(0, 4.18, 0.2);

  // Secondary ESM / Radar mast
  const esmMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.1, 3.1, 12),
    darkSteelMat,
  );
  esmMast.position.set(0, 1.55, -0.85);
  const esmBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.25, metalness: 0.8 }),
  );
  esmBulb.position.set(0, 3.15, -0.85);

  periscopeMast.add(mainMastTube, sensorTurret, opticsLens, esmMast, esmBulb);
  periscopeMast.position.set(0, hullRadius * 1.9, sailZ + 0.65);
  root.add(periscopeMast);

  // 4. Hydrofoil Bow Dive Planes (Articulated pitch)
  const divePlanes = new THREE.Group();
  const bowPlaneGeo = createHydrofoilGeometry(1.55, 0.16, hullRadius * 2.7);
  bowPlaneGeo.rotateZ(Math.PI / 2);
  bowPlaneGeo.translate(hullRadius * 1.35, 0, 0);
  const bowPlanesMesh = new THREE.Mesh(bowPlaneGeo, darkSteelMat);
  divePlanes.add(bowPlanesMesh);
  divePlanes.position.set(0, hullRadius * 0.22, hullLength * 0.33);
  root.add(divePlanes);

  // 5. Stern Hydrofoil Stabilizers, Articulated Rudder & Shrouded Pump-Jet Propulsor
  const sternZ = -hullLength * 0.45;
  const sternHGeo = createHydrofoilGeometry(2.3, 0.16, hullRadius * 2.8);
  sternHGeo.rotateZ(Math.PI / 2);
  sternHGeo.translate(hullRadius * 1.4, 0, 0);
  const sternH = new THREE.Mesh(sternHGeo, hullSurfaceMat);
  sternH.position.set(0, 0, sternZ + 0.7);
  root.add(sternH);

  // TB-29 Towed-Array Fairing Pod on Starboard Stabilizer Tip
  const tb29Pod = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.22, 3.8, 8, 14),
    hullSurfaceMat,
  );
  tb29Pod.rotateX(Math.PI / 2);
  tb29Pod.position.set(-hullRadius * 1.42, 0, sternZ + 0.4);
  root.add(tb29Pod);

  const rudderFin = new THREE.Group();
  const sternVGeo = createHydrofoilGeometry(2.4, 0.16, hullRadius * 2.75);
  const sternV = new THREE.Mesh(sternVGeo, hullSurfaceMat);
  sternV.position.set(0, -hullRadius * 1.25, 0);
  rudderFin.add(sternV);
  rudderFin.position.set(0, 0, sternZ + 0.65);
  root.add(rudderFin);

  // Sculpted Annular Pump-Jet Duct + Internal Stator Vanes
  const ductProfile = [
    new THREE.Vector2(hullRadius * 0.66, -1.05),
    new THREE.Vector2(hullRadius * 0.74, -0.2),
    new THREE.Vector2(hullRadius * 0.62, 1.05),
    new THREE.Vector2(hullRadius * 0.54, 1.05),
    new THREE.Vector2(hullRadius * 0.61, -0.2),
    new THREE.Vector2(hullRadius * 0.56, -1.05),
    new THREE.Vector2(hullRadius * 0.66, -1.05),
  ];
  const ductGeo = new THREE.LatheGeometry(ductProfile, 32);
  ductGeo.rotateX(Math.PI / 2);
  const ductMesh = new THREE.Mesh(ductGeo, hullSurfaceMat);
  ductMesh.position.set(0, 0, -hullLength * 0.485);
  root.add(ductMesh);

  for (let s = 0; s < 6; s++) {
    const stator = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, hullRadius * 0.58, 0.8),
      darkSteelMat,
    );
    const ang = (s / 6) * Math.PI * 2;
    stator.position.set(
      Math.cos(ang) * hullRadius * 0.3,
      Math.sin(ang) * hullRadius * 0.3,
      -hullLength * 0.475,
    );
    stator.rotation.z = ang;
    root.add(stator);
  }

  // Spinning 7-Blade Skewed Pump-Jet Rotor
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, -hullLength * 0.5);
  const rotorHub = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 18), brassMat);
  rotorHub.rotateX(-Math.PI / 2);
  propeller.add(rotorHub);
  for (let b = 0; b < 7; b++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, hullRadius * 0.54, 0.42),
      brassMat,
    );
    const angle = (b / 7) * Math.PI * 2;
    blade.position.set(Math.cos(angle) * 0.55, Math.sin(angle) * 0.55, 0.1);
    blade.rotation.z = angle;
    blade.rotation.y = 0.52;
    propeller.add(blade);
  }
  root.add(propeller);
  enableMeshShadows(root);

  // Volumetric Underwater Bow Searchlight + Beam Cone (extinguished automatically in Silent Running!)
  const bowSpotLight = new THREE.SpotLight(0xbae6fd, 0, 165, 0.46, 0.65, 1.1);
  bowSpotLight.position.set(0, hullRadius * 0.35, hullLength * 0.48);
  bowSpotLight.target.position.set(0, -4, hullLength * 0.48 + 90);
  root.add(bowSpotLight, bowSpotLight.target);

  const beamGeo = new THREE.ConeGeometry(16, 68, 20, 1, true);
  beamGeo.translate(0, -34, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const bowBeamMesh = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  bowBeamMesh.position.set(0, hullRadius * 0.35, hullLength * 0.48);
  bowBeamMesh.castShadow = false;
  root.add(bowBeamMesh);

  // Awash / Surfaced Whitewater Bow-Wave & Casing Foam Collar!
  const wakeRingGeo = new THREE.RingGeometry(hullRadius * 1.02, hullRadius * 1.95, 28, 1, -0.95, 1.9);
  const surfaceWakeMesh = new THREE.Mesh(
    wakeRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  surfaceWakeMesh.rotateX(-Math.PI / 2);
  surfaceWakeMesh.rotateZ(Math.PI / 2);
  surfaceWakeMesh.position.set(0, 0.25, hullLength * 0.34);
  surfaceWakeMesh.castShadow = false;
  root.add(surfaceWakeMesh);

  return {
    root,
    propeller,
    periscopeMast,
    divePlanes,
    rudderFin,
    bowSpotLight,
    bowBeamMesh,
    surfaceWakeMesh,
  };
}

/**
 * Builds sleek raked-bow hulls, detailed bridges, rotating radars, helicopters, guns,
 * container stacks, spherical LNG tanks, and carrier air wings for all 11 vessel classes.
 */
export function buildVesselMesh(blueprintId: VesselBlueprintId): VesselRig {
  const root = new THREE.Group();

  if (blueprintId === 'akula_ssn' || blueprintId === 'borei_ssbn') {
    const len = blueprintId === 'borei_ssbn' ? 48 : 38;
    const rad = blueprintId === 'borei_ssbn' ? 3.0 : 2.45;
    const subPbr = getSubmarineAnechoicPbrSet();
    const hullMat = new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      map: subPbr.albedo,
      normalMap: subPbr.normal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: subPbr.roughness,
      metalnessMap: subPbr.metalness,
      roughness: 1.0,
      metalness: 1.0,
    });
    const redKeelMat = new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      roughness: 0.55,
      metalness: 0.25,
    });

    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const z = (t - 0.5) * len;
      let r = rad;
      if (t < 0.3) r = rad * Math.pow(t / 0.3, 0.72);
      else if (t > 0.76) r = rad * Math.sqrt(Math.max(0.001, 1 - Math.pow((t - 0.76) / 0.24, 2)));
      pts.push(new THREE.Vector2(r, z));
    }
    const hGeo = new THREE.LatheGeometry(pts, 36);
    hGeo.rotateX(Math.PI / 2);
    root.add(new THREE.Mesh(hGeo, hullMat));

    const lowerKeel = new THREE.Mesh(
      new THREE.BoxGeometry(rad * 1.45, rad * 0.55, len * 0.68),
      redKeelMat,
    );
    lowerKeel.position.y = -rad * 0.68;
    root.add(lowerKeel);

    if (blueprintId === 'borei_ssbn') {
      // Raised SLBM ballistic missile turtleback casing
      const turtleBack = new THREE.Mesh(
        new THREE.CapsuleGeometry(rad * 0.78, len * 0.42, 10, 18),
        hullMat,
      );
      turtleBack.rotateX(Math.PI / 2);
      turtleBack.position.set(0, rad * 0.78, -len * 0.02);
      root.add(turtleBack);
    }

    // Blended Russian shark-fin limber sail
    const sailGeo = createHydrofoilGeometry(len * 0.22, 0.26, rad * 1.85);
    const sail = new THREE.Mesh(sailGeo, hullMat);
    sail.position.set(0, rad * 0.62, len * 0.15);
    root.add(sail);

    // Towed-array teardrop pod on top of vertical tailfin (signature Akula/Borei silhouette!)
    const tailV = new THREE.Mesh(createHydrofoilGeometry(3.2, 0.16, rad * 2.4), hullMat);
    tailV.position.set(0, -rad * 0.5, -len * 0.45);
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 2.2, 8, 12), hullMat);
    pod.rotateX(Math.PI / 2);
    pod.position.set(0, rad * 1.9, -len * 0.45);
    root.add(tailV, pod);

    return { root };
  }

  // True 3D Multi-Station Lofted Raked-Bow Naval Hull Builder
  const addDetailedShipHull = (
    length: number,
    beam: number,
    freeboard: number,
    draft: number,
    hullColor: string,
    deckColor: string,
    hasBulbousBow = true,
  ) => {
    const hw = beam / 2;
    const hl = length / 2;

    // 1. Lofted flared upper hull with welded steel plate seams, rust streaks & salt grime PBR!
    const isMerchant =
      blueprintId === 'container_ship' ||
      blueprintId === 'supertanker' ||
      blueprintId === 'lng_carrier';
    const shipPbr = getWeatheredShipHullPbrSet(isMerchant);
    const upperGeo = createLoftedNavalHull(length, beam, -0.1, freeboard, length * 0.055);
    const upperMat = new THREE.MeshStandardMaterial({
      color: hullColor,
      map: shipPbr.albedo,
      normalMap: shipPbr.normal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: shipPbr.roughness,
      metalnessMap: shipPbr.metalness,
      roughness: 1.0,
      metalness: 0.85,
      side: THREE.DoubleSide,
    });
    root.add(new THREE.Mesh(upperGeo, upperMat));

    // 2. Lofted anti-fouling lower underwater hull (-draft -> waterline 0)
    const lowerGeo = createLoftedNavalHull(length * 0.98, beam * 0.94, -draft, 0.15, length * 0.015);
    root.add(
      new THREE.Mesh(
        lowerGeo,
        new THREE.MeshStandardMaterial({
          color: '#7c1d23',
          roughness: 0.58,
          metalness: 0.24,
          side: THREE.DoubleSide,
        }),
      ),
    );

    if (hasBulbousBow) {
      const bulb = new THREE.Mesh(
        new THREE.CapsuleGeometry(beam * 0.12, length * 0.08, 10, 16),
        new THREE.MeshStandardMaterial({ color: '#7c1d23', roughness: 0.55 }),
      );
      bulb.rotateX(Math.PI / 2);
      bulb.position.set(0, -draft * 0.52, hl * 0.96);
      root.add(bulb);
    }

    // 3. Fitted Weather Deck Cap
    const deckShape = new THREE.Shape();
    deckShape.moveTo(-hw * 0.68, -hl * 0.98);
    deckShape.lineTo(hw * 0.68, -hl * 0.98);
    deckShape.quadraticCurveTo(hw * 0.98, -hl * 0.5, hw * 0.98, hl * 0.35);
    deckShape.quadraticCurveTo(hw * 0.65, hl * 0.85, 0, hl * 1.05);
    deckShape.quadraticCurveTo(-hw * 0.65, hl * 0.85, -hw * 0.98, hl * 0.35);
    deckShape.quadraticCurveTo(-hw * 0.98, -hl * 0.5, -hw * 0.68, -hl * 0.98);
    deckShape.closePath();

    const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.25, bevelEnabled: false });
    deckGeo.rotateX(Math.PI / 2);
    deckGeo.translate(0, freeboard + 0.12, 0);
    root.add(
      new THREE.Mesh(
        deckGeo,
        new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.76 }),
      ),
    );

    // Subtle glowing bow wave foam collar at waterline
    const foamV = new THREE.Mesh(
      new THREE.RingGeometry(beam * 0.52, beam * 0.78, 24, 1, -0.8, 1.6),
      new THREE.MeshBasicMaterial({
        color: '#f0f9ff',
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    foamV.rotateX(-Math.PI / 2);
    foamV.rotateZ(Math.PI / 2);
    foamV.position.set(0, 0.16, hl * 0.86);
    root.add(foamV);

    // Navigation running lights (Green Starboard = -X, Red Port = +X, White Masthead)
    const greenNav = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#22c55e' }),
    );
    greenNav.position.set(-hw * 0.98, freeboard + 2.5, hl * 0.15);
    const redNav = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ef4444' }),
    );
    redNav.position.set(hw * 0.98, freeboard + 2.5, hl * 0.15);
    root.add(greenNav, redNav);
  };

  const warshipSteelPbr = getWeatheredShipHullPbrSet(false);
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    map: getBridgeWindowsTexture(),
    roughness: 0.42,
    metalness: 0.22,
  });
  const warshipGrayMat = new THREE.MeshPhysicalMaterial({
    color: '#7c8da3',
    map: warshipSteelPbr.albedo,
    normalMap: warshipSteelPbr.normal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: warshipSteelPbr.roughness,
    metalnessMap: warshipSteelPbr.metalness,
    roughness: 1.0,
    metalness: 0.85,
    clearcoat: 0.28,
  });
  const createStealthSuperstructureGeo = (
    botW: number,
    height: number,
    botL: number,
    topW: number,
    topL: number,
  ): THREE.BufferGeometry => {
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
    const quad = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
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
      for (let i = 0; i < 6; i++) {
        pos.push(pts[i]![0], pts[i]![1], pts[i]![2]);
        uv.push(uvs[i]![0], uvs[i]![1]);
      }
    };
    quad(b3, b2, t2, t3);
    quad(b1, b0, t0, t1);
    quad(b0, b3, t3, t0);
    quad(b2, b1, t1, t2);
    quad(t3, t2, t1, t0);
    quad(b0, b1, b2, b3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  const darkRadarMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.35,
    metalness: 0.72,
  });
  const whiteDomeMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.25,
    metalness: 0.15,
  });

  switch (blueprintId) {
    case 'container_ship': {
      addDetailedShipHull(94, 14.8, 5.2, 4.2, '#132a46', '#334155');
      const containerColors = ['#0284c7', '#b91c1c', '#15803d', '#d97706', '#0f766e', '#4338ca'];
      const cTex = getContainerRibTexture();
      for (let bay = -3; bay <= 3; bay++) {
        if (bay === -2) continue;
        for (let lane = -1; lane <= 1; lane++) {
          const tiers = 2 + ((Math.abs(bay * 3 + lane) + 1) % 3);
          const h = tiers * 1.35;
          const col = containerColors[Math.abs(bay * 5 + lane * 2) % containerColors.length]!;
          const stack = new THREE.Mesh(
            new THREE.BoxGeometry(3.8, h, 9.2),
            new THREE.MeshStandardMaterial({ color: col, map: cTex, roughness: 0.62 }),
          );
          stack.position.set(lane * 4.05, 5.4 + h / 2, bay * 10.6);
          root.add(stack);
        }
      }
      // Towering white Accommodation & Bridge Wings
      const bridgeTower = new THREE.Mesh(new THREE.BoxGeometry(12.2, 11.5, 7.0), bridgeMat);
      bridgeTower.position.set(0, 11.0, -21);
      const bridgeWings = new THREE.Mesh(
        new THREE.BoxGeometry(15.6, 1.8, 3.2),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 }),
      );
      bridgeWings.position.set(0, 16.0, -19.5);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 0.5), darkRadarMat);
      radarSpinner.position.set(0, 19.2, -20.5);
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.8, 5.8, 16),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 }),
      );
      funnel.position.set(0, 15.2, -33);
      root.add(bridgeTower, bridgeWings, radarSpinner, funnel);
      return { root, radarSpinner };
    }

    case 'supertanker':
    case 'lng_carrier': {
      addDetailedShipHull(106, 17.2, 4.8, 4.8, '#111827', '#7f1d1d');
      if (blueprintId === 'lng_carrier') {
        const sphereMat = new THREE.MeshPhysicalMaterial({
          color: '#e2e8f0',
          roughness: 0.26,
          metalness: 0.45,
          clearcoat: 0.6,
        });
        for (let i = -1.5; i <= 1.5; i += 1) {
          const tank = new THREE.Mesh(new THREE.SphereGeometry(6.2, 28, 20), sphereMat);
          tank.position.set(0, 6.4, i * 17.5 + 8);
          root.add(tank);
        }
      } else {
        // VLCC deck catwalk, twin cargo manifolds & hose cranes
        const catwalk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 74), darkRadarMat);
        catwalk.position.set(0, 5.6, 6);
        const cranePost = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 7.5, 12), whiteDomeMat);
        cranePost.position.set(0, 8.5, 4);
        const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 0.8), whiteDomeMat);
        craneBoom.position.set(0, 11.2, 4);
        root.add(catwalk, cranePost, craneBoom);
      }
      const aftHouse = new THREE.Mesh(new THREE.BoxGeometry(13.5, 12.5, 9.2), bridgeMat);
      aftHouse.position.set(0, 11.0, -37);
      const bridgeWing = new THREE.Mesh(new THREE.BoxGeometry(17.8, 1.6, 3.0), whiteDomeMat);
      bridgeWing.position.set(0, 16.5, -34);
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.7, 2.2, 7.2, 16),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }),
      );
      funnel.position.set(0, 17.8, -40);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.55, 0.55), darkRadarMat);
      radarSpinner.position.set(0, 19.6, -35);
      root.add(aftHouse, bridgeWing, funnel, radarSpinner);
      return { root, radarSpinner };
    }

    case 'mega_yacht': {
      addDetailedShipHull(48, 8.8, 3.5, 2.4, '#f8fafc', '#cbd5e1', false);
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#0c4a6e',
        roughness: 0.08,
        metalness: 0.9,
        clearcoat: 1.0,
      });
      const tier1 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.4, 28), whiteDomeMat);
      tier1.position.set(0, 4.8, -1);
      const glassBand1 = new THREE.Mesh(new THREE.BoxGeometry(7.15, 1.1, 24), glassMat);
      glassBand1.position.set(0, 5.1, 0);
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.2, 17), whiteDomeMat);
      tier2.position.set(0, 7.1, -2);
      const glassBand2 = new THREE.Mesh(new THREE.BoxGeometry(5.55, 1.0, 14), glassMat);
      glassBand2.position.set(0, 7.3, -1);
      const satDomes = new THREE.Group();
      for (const sx of [-1.2, 1.2]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 16), whiteDomeMat);
        dome.position.set(sx, 9.2, -3);
        satDomes.add(dome);
      }
      root.add(tier1, glassBand1, tier2, glassBand2, satDomes);
      return { root };
    }

    case 'troop_transport': {
      addDetailedShipHull(80, 13.8, 5.4, 3.8, '#526378', '#334155');
      const superBlock = new THREE.Mesh(
        createStealthSuperstructureGeo(11.4, 8.6, 28, 8.6, 22),
        warshipGrayMat,
      );
      superBlock.position.set(0, 9.6, 6);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.8, 8.5, 6), warshipGrayMat);
      mast.position.set(0, 17.5, 10);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.65, 0.55), darkRadarMat);
      radarSpinner.position.set(0, 22.0, 10);
      const ciws = new THREE.Mesh(new THREE.CapsuleGeometry(0.65, 1.2, 8, 12), whiteDomeMat);
      ciws.position.set(0, 14.5, 18);
      root.add(superBlock, mast, radarSpinner, ciws);
      return { root, radarSpinner };
    }

    case 'aircraft_carrier': {
      addDetailedShipHull(122, 19.5, 8.2, 5.6, '#4b5b6e', '#1e293b');
      const flightDeck = new THREE.Mesh(
        new THREE.BoxGeometry(30.5, 1.3, 124),
        new THREE.MeshStandardMaterial({
          map: getFlightDeckTexture(),
          roughness: 0.82,
        }),
      );
      flightDeck.position.set(-1.4, 8.9, 0);
      root.add(flightDeck);

      // Sloped Stealth Starboard Island (local -X = Starboard)
      const islandBase = new THREE.Mesh(
        createStealthSuperstructureGeo(6.0, 11.5, 22, 4.2, 16),
        warshipGrayMat,
      );
      islandBase.position.set(-10.6, 14.8, -14);
      const priFlyBridge = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 2.2, 9.5),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2, metalness: 0.8 }),
      );
      priFlyBridge.position.set(-10.6, 18.2, -11);
      const towerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.0, 8.5, 6), warshipGrayMat);
      towerMast.position.set(-10.6, 24.2, -15);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.95, 0.75), darkRadarMat);
      radarSpinner.position.set(-10.6, 28.8, -15);
      root.add(islandBase, priFlyBridge, towerMast, radarSpinner);

      // Parked Stealth Carrier Air Wing (Delta-Wing F-35C Strike Fighters)
      const jetMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.35,
        metalness: 0.55,
      });
      for (let j = 0; j < 7; j++) {
        const fighter = new THREE.Group();
        const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.85, 5.4, 6), jetMat);
        fuselage.rotateX(Math.PI / 2);
        const wings = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 2.1), jetMat);
        wings.position.z = -0.6;
        const tails = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.9), darkRadarMat);
        tails.position.set(0, 0.45, -2.0);
        fighter.add(fuselage, wings, tails);
        fighter.position.set(j % 2 === 0 ? -9.5 : 9.2, 9.85, 38 - j * 10.5);
        fighter.rotation.y = j % 2 === 0 ? 0.45 : -0.55;
        root.add(fighter);
      }
      return { root, radarSpinner };
    }

    case 'asw_frigate':
    case 'guided_destroyer':
    case 'kirov_battlecruiser':
    default: {
      const scale =
        blueprintId === 'kirov_battlecruiser'
          ? 1.38
          : blueprintId === 'guided_destroyer'
            ? 1.08
            : 0.88;
      addDetailedShipHull(
        68 * scale,
        10.2 * scale,
        4.1 * scale,
        3.3 * scale,
        blueprintId === 'kirov_battlecruiser' ? '#495869' : '#58697d',
        '#2d3846',
      );

      // Stealth Angled AEGIS Citadel & Bridge Windows
      const citadel = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2 * scale, 5.4 * scale, 6.6 * scale, 6),
        warshipGrayMat,
      );
      citadel.rotation.y = Math.PI / 6;
      citadel.position.set(0, 7.4 * scale, 6 * scale);

      const bridgeGlass = new THREE.Mesh(
        new THREE.BoxGeometry(5.6 * scale, 1.1 * scale, 2.2 * scale),
        new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.15, metalness: 0.85 }),
      );
      bridgeGlass.position.set(0, 9.2 * scale, 9.6 * scale);

      // Integrated Enclosed Pyramid Mast + Spinning Search Radar
      const mast = new THREE.Mesh(
        new THREE.ConeGeometry(2.6 * scale, 8.8 * scale, 4),
        warshipGrayMat,
      );
      mast.rotation.y = Math.PI / 4;
      mast.position.set(0, 14.5 * scale, 5.5 * scale);

      const radarSpinner = new THREE.Mesh(
        new THREE.BoxGeometry(4.8 * scale, 0.7 * scale, 0.6 * scale),
        darkRadarMat,
      );
      radarSpinner.position.set(0, 19.2 * scale, 5.5 * scale);

      // Forward Stealth 127mm Naval Gun Turret + Tapered Barrel
      const gunCupola = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3 * scale, 1.9 * scale, 1.6 * scale, 6),
        warshipGrayMat,
      );
      gunCupola.position.set(0, 5.1 * scale, 23 * scale);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, 5.2 * scale, 10),
        darkRadarMat,
      );
      barrel.rotateX(Math.PI / 2);
      barrel.position.set(0, 5.4 * scale, 26.2 * scale);

      // Forward Mk-41 VLS Missile Cell Matrix
      const vlsPad = new THREE.Mesh(
        new THREE.BoxGeometry(4.4 * scale, 0.45 * scale, 6.2 * scale),
        darkRadarMat,
      );
      vlsPad.position.set(0, 4.5 * scale, 16.5 * scale);

      // Phalanx CIWS White Radome Mounts
      const ciwsFore = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.55 * scale, 1.1 * scale, 8, 12),
        whiteDomeMat,
      );
      ciwsFore.position.set(0, 11.2 * scale, 9.2 * scale);

      // Sloped Raked Smokestack Funnel & Aft Stealth Helicopter Hangar
      const stack = new THREE.Mesh(
        createStealthSuperstructureGeo(4.4 * scale, 4.8 * scale, 7.2 * scale, 2.8 * scale, 4.8 * scale),
        warshipGrayMat,
      );
      stack.position.set(0, 6.8 * scale, -4 * scale);

      const hangar = new THREE.Mesh(
        createStealthSuperstructureGeo(7.4 * scale, 4.4 * scale, 12.5 * scale, 5.6 * scale, 10.5 * scale),
        warshipGrayMat,
      );
      hangar.position.set(0, 6.4 * scale, -14 * scale);

      // ASW Helicopter on Stern Flight Pad with Spinning Main Rotor!
      const heliGroup = new THREE.Group();
      const heliBody = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.85 * scale, 2.8 * scale, 8, 12),
        darkRadarMat,
      );
      heliBody.rotateX(Math.PI / 2);
      const heliRotor = new THREE.Mesh(
        new THREE.BoxGeometry(6.2 * scale, 0.08, 0.35 * scale),
        new THREE.MeshBasicMaterial({ color: '#cbd5e1' }),
      );
      heliRotor.position.y = 1.15 * scale;
      heliGroup.add(heliBody, heliRotor);
      heliGroup.position.set(0, 5.2 * scale, -25 * scale);

      root.add(
        citadel,
        bridgeGlass,
        mast,
        radarSpinner,
        gunCupola,
        barrel,
        vlsPad,
        ciwsFore,
        stack,
        hangar,
        heliGroup,
      );
      attachSurfaceContactAoDecal(root, 12.5 * scale, 98 * scale);
      enableMeshShadows(root);
      return { root, radarSpinner, heliRotor };
    }
  }
}

/**
 * Builds 3D projectile mesh for Mk-48 Heavyweight Torpedo or VLS Anti-Ship Cruise Missile.
 */
export function buildProjectileMesh(weaponType: WeaponType): THREE.Group {
  const group = new THREE.Group();
  if (weaponType === 'mk48_torpedo') {
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.34, 3.6, 10, 18),
      new THREE.MeshPhysicalMaterial({
        color: '#14532d',
        roughness: 0.32,
        metalness: 0.65,
        clearcoat: 0.8,
      }),
    );
    body.rotateX(Math.PI / 2);
    const warheadBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.65, 16),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.4 }),
    );
    warheadBand.rotateX(Math.PI / 2);
    warheadBand.position.z = 1.35;
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.38, 0.55, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: '#0f172a', side: THREE.DoubleSide }),
    );
    shroud.rotateX(Math.PI / 2);
    shroud.position.z = -2.0;
    group.add(body, warheadBand, shroud);
  } else if (weaponType === 'trident_nuke') {
    // Heavy Multi-Stage UGM-133 Trident II D5 Thermonuclear Ballistic Missile
    const stage1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.98, 8.8, 20),
      new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        roughness: 0.24,
        metalness: 0.45,
        clearcoat: 0.75,
      }),
    );
    stage1.rotateX(Math.PI / 2);

    const interstage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 0.96, 1.35, 20),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.7 }),
    );
    interstage.rotateX(Math.PI / 2);
    interstage.position.z = 2.2;

    const nukeHazardBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.97, 0.97, 0.75, 20),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#ea580c',
        emissiveIntensity: 0.45,
      }),
    );
    nukeHazardBand.rotateX(Math.PI / 2);
    nukeHazardBand.position.z = 3.3;

    const noseShroud = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 3.8, 20),
      new THREE.MeshPhysicalMaterial({
        color: '#1e293b',
        roughness: 0.22,
        metalness: 0.65,
      }),
    );
    noseShroud.rotateX(Math.PI / 2);
    noseShroud.position.z = 6.3;

    // Blazing HDR solid-rocket booster plume
    const innerCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.88, 6.2, 16),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    innerCore.rotateX(-Math.PI / 2);
    innerCore.position.z = -7.4;

    const outerPlume = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 10.5, 16),
      new THREE.MeshBasicMaterial({
        color: '#fb923c',
        transparent: true,
        opacity: 0.78,
      }),
    );
    outerPlume.rotateX(-Math.PI / 2);
    outerPlume.position.z = -9.5;

    group.add(stage1, interstage, nukeHazardBand, noseShroud, innerCore, outerPlume);
  } else {
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.3, 4.2, 10, 18),
      new THREE.MeshPhysicalMaterial({
        color: '#f1f5f9',
        roughness: 0.25,
        metalness: 0.55,
        clearcoat: 0.7,
      }),
    );
    body.rotateX(Math.PI / 2);
    const wings = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.08, 0.72),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6 }),
    );
    const tailFins = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.1, 0.45),
      new THREE.MeshStandardMaterial({ color: '#1e293b' }),
    );
    tailFins.position.z = -1.9;
    // Bright emissive rocket plume core (catches UnrealBloomPass!)
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 2.4, 12),
      new THREE.MeshBasicMaterial({ color: '#ffedd5' }),
    );
    flame.rotateX(-Math.PI / 2);
    flame.position.z = -3.1;
    group.add(body, wings, tailFins, flame);
  }
  return group;
}
