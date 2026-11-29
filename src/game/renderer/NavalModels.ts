import * as THREE from 'three';
import type { SubmarineClassId, VesselBlueprintId, WeaponType } from '@/types/game';

export interface SubmarineRig {
  root: THREE.Group;
  propeller: THREE.Object3D;
  periscopeMast: THREE.Object3D;
  divePlanes: THREE.Object3D;
}

export interface VesselRig {
  root: THREE.Group;
  radarSpinner?: THREE.Object3D;
}

let cachedAnechoicTexture: THREE.CanvasTexture | null = null;
let cachedShipDeckTexture: THREE.CanvasTexture | null = null;

function getAnechoicHullTexture(): THREE.CanvasTexture {
  if (cachedAnechoicTexture) return cachedAnechoicTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b232e';
    ctx.fillRect(0, 0, 256, 256);

    // Acoustic anechoic rubber tile grid + subtle weathering
    ctx.strokeStyle = '#111720';
    ctx.lineWidth = 1;
    for (let y = 0; y < 256; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const offset = (y / 16) % 2 === 0 ? 0 : 12;
      for (let x = offset; x < 256; x += 24) {
        ctx.fillStyle = (x + y) % 48 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(x + 1, y + 1, 22, 14);
      }
    }
    // White naval draft & rescue hatch markings
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(108, 42, 40, 40);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 3);
  cachedAnechoicTexture = tex;
  return tex;
}

function getShipSuperstructureTexture(): THREE.CanvasTexture {
  if (cachedShipDeckTexture) return cachedShipDeckTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#0f172a';
    for (let y = 14; y < 110; y += 22) {
      for (let x = 10; x < 118; x += 16) {
        ctx.fillRect(x, y, 10, 7);
      }
    }
    ctx.fillStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.fillRect(10, 14, 10, 7);
    ctx.fillRect(58, 36, 10, 7);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedShipDeckTexture = tex;
  return tex;
}

/**
 * Builds a high-detail modern nuclear attack submarine (Virginia / Seawolf / Astute SSN)
 * oriented along +Z = forward bow, -Z = stern propulsor.
 */
export function buildSubmarineMesh(classId: SubmarineClassId): SubmarineRig {
  const root = new THREE.Group();
  const hullLength = classId === 'virginia' ? 38 : classId === 'seawolf' ? 35 : 33;
  const hullRadius = classId === 'seawolf' ? 2.55 : classId === 'astute' ? 2.3 : 2.15;

  const hullMat = new THREE.MeshStandardMaterial({
    color: classId === 'astute' ? '#1c2530' : '#202937',
    map: getAnechoicHullTexture(),
    roughness: 0.62,
    metalness: 0.34,
  });

  const darkAccentMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.45,
    metalness: 0.58,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#b45309',
    roughness: 0.3,
    metalness: 0.85,
  });

  // Lathe tear-drop composite pressure hull (revolved around Y, then rotated to +Z forward)
  const profilePoints: THREE.Vector2[] = [];
  const segments = 32;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 = stern (-Z), 1 = bow (+Z)
    const zPos = (t - 0.5) * hullLength;
    let r = hullRadius;
    if (t < 0.24) {
      // Hydrodynamic tapered tailcone into pump-jet
      const k = t / 0.24;
      r = hullRadius * (0.18 + 0.82 * Math.sin(k * (Math.PI / 2)));
    } else if (t > 0.78) {
      // Elliptical hemispherical sonar bow dome
      const k = (1 - t) / 0.22;
      r = hullRadius * Math.sqrt(Math.max(0.001, 1 - (1 - k) * (1 - k)));
    }
    profilePoints.push(new THREE.Vector2(r, zPos));
  }

  const hullGeo = new THREE.LatheGeometry(profilePoints, 32);
  hullGeo.rotateX(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  root.add(hullMesh);

  // Dorsal acoustic spine / VPM casing deck
  const spineGeo = new THREE.BoxGeometry(hullRadius * 0.92, hullRadius * 0.45, hullLength * 0.62);
  const spineMesh = new THREE.Mesh(spineGeo, hullMat);
  spineMesh.position.set(0, hullRadius * 0.82, hullLength * 0.02);
  root.add(spineMesh);

  // VLS Vertical Launch System Hatches (Virginia Payload Module / Tomahawk tubes)
  const vlsCount = classId === 'virginia' ? 6 : 4;
  for (let i = 0; i < vlsCount; i++) {
    const hatchGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16);
    const hatch = new THREE.Mesh(hatchGeo, darkAccentMat);
    hatch.position.set(
      i % 2 === 0 ? -0.46 : 0.46,
      hullRadius * 1.05,
      hullLength * 0.04 - Math.floor(i / 2) * 1.35,
    );
    root.add(hatch);
  }

  // Conning Tower / Sail with modern blended fillet
  const sailGroup = new THREE.Group();
  const sailZ = hullLength * 0.19;
  const sailBodyGeo = new THREE.BoxGeometry(hullRadius * 0.72, hullRadius * 2.15, hullLength * 0.16);
  const sailBody = new THREE.Mesh(sailBodyGeo, hullMat);
  sailBody.position.set(0, hullRadius * 1.65, sailZ);
  sailGroup.add(sailBody);

  // Rounded leading edge of sail
  const sailNoseGeo = new THREE.CylinderGeometry(
    hullRadius * 0.36,
    hullRadius * 0.36,
    hullRadius * 2.15,
    16,
  );
  const sailNose = new THREE.Mesh(sailNoseGeo, hullMat);
  sailNose.position.set(0, hullRadius * 1.65, sailZ + hullLength * 0.08);
  sailGroup.add(sailNose);

  // Sail Fillet Cuff (Virginia/Astute signature hydrodynamic base)
  const filletGeo = new THREE.ConeGeometry(hullRadius * 0.72, hullLength * 0.12, 16);
  filletGeo.rotateX(Math.PI / 2);
  const fillet = new THREE.Mesh(filletGeo, hullMat);
  fillet.position.set(0, hullRadius * 0.95, sailZ + hullLength * 0.09);
  sailGroup.add(fillet);
  root.add(sailGroup);

  // Retractable Photonic Mast / Attack Periscope Assembly
  const periscopeMast = new THREE.Group();
  const mastPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 3.6, 12),
    darkAccentMat,
  );
  mastPole.position.y = 1.8;
  const sensorHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.38, 0.52),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2, metalness: 0.8 }),
  );
  sensorHead.position.set(0, 3.65, 0.08);
  const radarWhip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.05, 1.5, 8),
    darkAccentMat,
  );
  radarWhip.position.set(-0.28, 2.9, -0.35);
  periscopeMast.add(mastPole, sensorHead, radarWhip);
  periscopeMast.position.set(0, hullRadius * 2.35, sailZ + 0.5);
  root.add(periscopeMast);

  // Bow / Fairwater Retractable Dive Planes
  const divePlanes = new THREE.Group();
  const planeGeo = new THREE.BoxGeometry(hullRadius * 2.8, 0.14, 1.35);
  const planeMesh = new THREE.Mesh(planeGeo, darkAccentMat);
  divePlanes.position.set(0, hullRadius * 0.35, hullLength * 0.32);
  divePlanes.add(planeMesh);
  root.add(divePlanes);

  // Stern Stabilizers + Shrouded Pump-Jet Propulsor
  const sternZ = -hullLength * 0.46;
  const finV = new THREE.Mesh(new THREE.BoxGeometry(0.22, hullRadius * 2.5, 2.4), hullMat);
  finV.position.set(0, 0.25, sternZ + 0.8);
  const finH = new THREE.Mesh(new THREE.BoxGeometry(hullRadius * 2.5, 0.22, 2.2), hullMat);
  finH.position.set(0, 0, sternZ + 0.8);
  root.add(finV, finH);

  // Pump-Jet Shroud Ring
  const shroudGeo = new THREE.CylinderGeometry(
    hullRadius * 0.58,
    hullRadius * 0.66,
    1.85,
    24,
    1,
    true,
  );
  shroudGeo.rotateX(Math.PI / 2);
  const shroud = new THREE.Mesh(
    shroudGeo,
    new THREE.MeshStandardMaterial({
      color: '#16202c',
      roughness: 0.5,
      metalness: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  shroud.position.set(0, 0, -hullLength * 0.49);
  root.add(shroud);

  // Rotating Multi-Blade Propulsor Rotor
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, -hullLength * 0.5);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.1, 14), brassMat);
  hub.rotateX(-Math.PI / 2);
  propeller.add(hub);
  for (let b = 0; b < 7; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, hullRadius * 0.52, 0.36), brassMat);
    const angle = (b / 7) * Math.PI * 2;
    blade.position.set(Math.cos(angle) * 0.58, Math.sin(angle) * 0.58, 0);
    blade.rotation.z = angle;
    blade.rotation.y = 0.45;
    propeller.add(blade);
  }
  root.add(propeller);

  // Bow Sonar Conformal Rim & Torpedo Tube Doors
  const bowBand = new THREE.Mesh(
    new THREE.TorusGeometry(hullRadius * 0.86, 0.07, 8, 28),
    new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0369a1', emissiveIntensity: 0.35 }),
  );
  bowBand.position.set(0, 0, hullLength * 0.36);
  root.add(bowBand);

  return { root, propeller, periscopeMast, divePlanes };
}

/**
 * Builds realistic scaled 3D meshes for civilian merchant vessels, warships, carriers, and enemy subs.
 * Oriented along +Z = bow, -Z = stern.
 */
export function buildVesselMesh(blueprintId: VesselBlueprintId): VesselRig {
  const root = new THREE.Group();

  if (blueprintId === 'akula_ssn' || blueprintId === 'borei_ssbn') {
    const len = blueprintId === 'borei_ssbn' ? 46 : 36;
    const rad = blueprintId === 'borei_ssbn' ? 2.9 : 2.4;
    const mat = new THREE.MeshStandardMaterial({
      color: '#171c26',
      map: getAnechoicHullTexture(),
      roughness: 0.65,
      metalness: 0.35,
    });
    const redBottom = new THREE.MeshStandardMaterial({
      color: '#5c1919',
      roughness: 0.7,
      metalness: 0.25,
    });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len - rad * 2, 12, 24), mat);
    body.rotateX(Math.PI / 2);
    root.add(body);

    const keel = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.4, rad * 0.5, len * 0.72), redBottom);
    keel.position.y = -rad * 0.7;
    root.add(keel);

    if (blueprintId === 'borei_ssbn') {
      // Ballistic missile SLBM turtleback deck
      const missileDeck = new THREE.Mesh(
        new THREE.BoxGeometry(rad * 1.35, rad * 0.95, len * 0.42),
        mat,
      );
      missileDeck.position.set(0, rad * 0.85, -len * 0.04);
      root.add(missileDeck);
    }

    // Blended Russian shark-fin sail
    const sail = new THREE.Mesh(new THREE.BoxGeometry(rad * 0.75, rad * 1.9, len * 0.18), mat);
    sail.position.set(0, rad * 1.35, len * 0.16);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, rad * 2.4, 2.8), mat);
    tailFin.position.set(0, 0.4, -len * 0.47);
    root.add(sail, tailFin);

    return { root };
  }

  // Surface ships share shaped hull generator
  const addShipHull = (
    length: number,
    beam: number,
    freeboard: number,
    draft: number,
    hullColor: string,
    deckColor: string,
  ) => {
    const shape = new THREE.Shape();
    const hw = beam / 2;
    const hl = length / 2;
    shape.moveTo(-hw * 0.78, -hl);
    shape.lineTo(hw * 0.78, -hl);
    shape.lineTo(hw, -hl * 0.45);
    shape.lineTo(hw, hl * 0.52);
    shape.quadraticCurveTo(hw * 0.72, hl * 0.84, 0, hl);
    shape.quadraticCurveTo(-hw * 0.72, hl * 0.84, -hw, hl * 0.52);
    shape.lineTo(-hw, -hl * 0.45);
    shape.closePath();

    const upperGeo = new THREE.ExtrudeGeometry(shape, {
      depth: freeboard,
      bevelEnabled: false,
    });
    upperGeo.rotateX(Math.PI / 2);
    upperGeo.translate(0, freeboard, 0);
    const upperMat = new THREE.MeshStandardMaterial({
      color: hullColor,
      roughness: 0.58,
      metalness: 0.32,
    });
    root.add(new THREE.Mesh(upperGeo, upperMat));

    const lowerGeo = new THREE.ExtrudeGeometry(shape, {
      depth: draft,
      bevelEnabled: false,
    });
    lowerGeo.rotateX(Math.PI / 2);
    const lowerMat = new THREE.MeshStandardMaterial({
      color: '#6b1d1d',
      roughness: 0.72,
      metalness: 0.2,
    });
    root.add(new THREE.Mesh(lowerGeo, lowerMat));

    const deckPlank = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.9, 0.25, length * 0.82),
      new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.8 }),
    );
    deckPlank.position.set(0, freeboard + 0.08, -length * 0.03);
    root.add(deckPlank);
  };

  const bridgeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    map: getShipSuperstructureTexture(),
    roughness: 0.5,
    metalness: 0.25,
  });
  const navalGrayMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.52,
    metalness: 0.38,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.45,
    metalness: 0.65,
  });

  switch (blueprintId) {
    case 'container_ship': {
      addShipHull(88, 13.5, 4.8, 3.8, '#162c46', '#334155');
      const containerPalette = ['#0284c7', '#b91c1c', '#15803d', '#d97706', '#475569'];
      for (let row = -3; row <= 3; row++) {
        if (row === -2) continue; // leave space for bridge tower
        const stackH = 2.6 + ((Math.abs(row) + 2) % 3) * 1.2;
        const cMat = new THREE.MeshStandardMaterial({
          color: containerPalette[Math.abs(row * 3) % containerPalette.length],
          roughness: 0.68,
        });
        const stack = new THREE.Mesh(new THREE.BoxGeometry(10.8, stackH, 8.2), cMat);
        stack.position.set(0, 4.9 + stackH / 2, row * 10.2);
        root.add(stack);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.2, 10.5, 6.5), bridgeMat);
      bridge.position.set(0, 10.0, -20);
      root.add(bridge);
      return { root };
    }

    case 'supertanker':
    case 'lng_carrier': {
      addShipHull(98, 15.5, 4.4, 4.5, '#111827', '#7f1d1d');
      if (blueprintId === 'lng_carrier') {
        const domeMat = new THREE.MeshStandardMaterial({
          color: '#e2e8f0',
          roughness: 0.32,
          metalness: 0.5,
        });
        for (let i = -1.5; i <= 1.5; i += 1) {
          const sphere = new THREE.Mesh(new THREE.SphereGeometry(5.6, 20, 16), domeMat);
          sphere.position.set(0, 5.8, i * 16 + 8);
          root.add(sphere);
        }
      } else {
        // Supertanker crude oil manifold pipes
        const pipe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 68), darkMetalMat);
        pipe.position.set(0, 5.1, 6);
        root.add(pipe);
      }
      const aftTower = new THREE.Mesh(new THREE.BoxGeometry(12, 11.5, 8.5), bridgeMat);
      aftTower.position.set(0, 10.1, -34);
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.8, 6.2, 12),
        new THREE.MeshStandardMaterial({ color: '#dc2626' }),
      );
      funnel.position.set(0, 16.5, -36);
      root.add(aftTower, funnel);
      return { root };
    }

    case 'mega_yacht': {
      addShipHull(42, 7.8, 3.2, 2.2, '#f8fafc', '#cbd5e1');
      const deck1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.4, 24), bridgeMat);
      deck1.position.set(0, 4.4, -2);
      const deck2 = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 2.0, 15),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.85 }),
      );
      deck2.position.set(0, 6.6, -3);
      root.add(deck1, deck2);
      return { root };
    }

    case 'troop_transport': {
      addShipHull(72, 12.5, 5.0, 3.4, '#475569', '#334155');
      const superStruct = new THREE.Mesh(new THREE.BoxGeometry(9.6, 8.2, 24), navalGrayMat);
      superStruct.position.set(0, 9.1, 4);
      const crane = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.5, 1.2), darkMetalMat);
      crane.position.set(3.2, 8.8, 20);
      root.add(superStruct, crane);
      return { root };
    }

    case 'aircraft_carrier': {
      addShipHull(112, 18, 7.5, 5.2, '#475569', '#1e293b');
      // Wide angled flight deck
      const flightDeck = new THREE.Mesh(
        new THREE.BoxGeometry(27.5, 1.1, 114),
        new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 }),
      );
      flightDeck.position.set(-1.2, 8.1, 0);
      root.add(flightDeck);

      // Painted angled runway stripe
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.08, 92),
        new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
      );
      stripe.position.set(-3.5, 8.7, 2);
      stripe.rotation.y = 0.08;
      root.add(stripe);

      // Starboard Island Superstructure & Radar Mast (local -X = Starboard when bow +Z rotated to -Z North)
      const island = new THREE.Mesh(new THREE.BoxGeometry(5.2, 10.5, 18), navalGrayMat);
      island.position.set(-9.2, 13.5, -12);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.9, 0.7), darkMetalMat);
      radarSpinner.position.set(-9.2, 20.2, -12);
      root.add(island, radarSpinner);

      // Parked Carrier Strike Jets
      for (let j = 0; j < 5; j++) {
        const jet = new THREE.Mesh(
          new THREE.ConeGeometry(1.3, 4.2, 4),
          new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5 }),
        );
        jet.rotateX(Math.PI / 2);
        jet.position.set(7.5, 9.1, 30 - j * 9.5);
        jet.rotation.y = -0.5;
        root.add(jet);
      }
      return { root, radarSpinner };
    }

    case 'asw_frigate':
    case 'guided_destroyer':
    case 'kirov_battlecruiser':
    default: {
      const scale =
        blueprintId === 'kirov_battlecruiser'
          ? 1.32
          : blueprintId === 'guided_destroyer'
            ? 1.05
            : 0.84;
      addShipHull(62 * scale, 9.2 * scale, 3.8 * scale, 3.1 * scale, '#526378', '#334155');

      // Stealth raked bridge & AEGIS/SPY mast
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(6.8 * scale, 5.8 * scale, 15 * scale),
        navalGrayMat,
      );
      bridge.position.set(0, 6.5 * scale, 5 * scale);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1 * scale, 2.2 * scale, 7.5 * scale, 6),
        navalGrayMat,
      );
      mast.position.set(0, 12.2 * scale, 6 * scale);

      const radarSpinner = new THREE.Mesh(
        new THREE.BoxGeometry(4.2 * scale, 0.65 * scale, 0.55 * scale),
        darkMetalMat,
      );
      radarSpinner.position.set(0, 16.5 * scale, 6 * scale);

      // Forward naval deck gun & barrel
      const turret = new THREE.Mesh(
        new THREE.BoxGeometry(2.4 * scale, 1.6 * scale, 2.8 * scale),
        navalGrayMat,
      );
      turret.position.set(0, 4.6 * scale, 21 * scale);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16 * scale, 0.2 * scale, 4.2 * scale, 8),
        darkMetalMat,
      );
      barrel.rotateX(Math.PI / 2);
      barrel.position.set(0, 4.9 * scale, 23.6 * scale);

      // Aft helicopter hangar
      const hangar = new THREE.Mesh(
        new THREE.BoxGeometry(6.4 * scale, 4.2 * scale, 13 * scale),
        navalGrayMat,
      );
      hangar.position.set(0, 5.8 * scale, -11 * scale);

      root.add(bridge, mast, radarSpinner, turret, barrel, hangar);
      return { root, radarSpinner };
    }
  }
}

/**
 * Builds 3D projectile mesh for Mk-48 Heavyweight Torpedo or VLS Anti-Ship Missile.
 */
export function buildProjectileMesh(weaponType: WeaponType): THREE.Group {
  const group = new THREE.Group();
  if (weaponType === 'mk48_torpedo') {
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, 3.2, 8, 14),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.4, metalness: 0.6 }),
    );
    body.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.33, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35 }),
    );
    nose.rotateX(Math.PI / 2);
    nose.position.z = 1.2;
    group.add(body, nose);
  } else {
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 3.8, 8, 14),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.5 }),
    );
    body.rotateX(Math.PI / 2);
    const wings = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.08, 0.65),
      new THREE.MeshStandardMaterial({ color: '#334155' }),
    );
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 1.8, 10),
      new THREE.MeshBasicMaterial({ color: '#fb923c' }),
    );
    flame.rotateX(-Math.PI / 2);
    flame.position.z = -2.6;
    group.add(body, wings, flame);
  }
  return group;
}
