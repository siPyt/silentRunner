import * as THREE from 'three';
import type { SubmarineRig, VesselRig } from '@/game/renderer/NavalModels';
import type { SubmarineClassId, VesselBlueprintId, WeaponType } from '@/types/game';

export interface SpaceSubRig extends SubmarineRig {
  hullMeshes: THREE.Mesh[];
  cloakShell: THREE.Mesh;
  thrusterGlows: THREE.Mesh[];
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
 * Builds a sleek sci-fi Stealth Space-Submarine (Eidolon / Specter / Reaper SSV)
 * with angular stealth chines, recessed radiator strips, twin fusion drive cones,
 * and an active holographic Phase-Cloak shell. Local +Z = Bow, -Z = Stern.
 */
export function buildSpaceSubmarineMesh(classId: SubmarineClassId): SpaceSubRig {
  const root = new THREE.Group();
  const length = classId === 'virginia' ? 40 : classId === 'seawolf' ? 42 : 36;
  const width = classId === 'seawolf' ? 9.5 : 8.2;

  const stealthArmorMat = new THREE.MeshPhysicalMaterial({
    color: classId === 'astute' ? 0x1a2234 : 0x1e293b,
    roughness: 0.28,
    metalness: 0.78,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
    transparent: true,
    opacity: 1.0,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.85,
    transparent: true,
    opacity: 1.0,
  });

  const sensorStripMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.9,
  });

  const hullMeshes: THREE.Mesh[] = [];

  // 1. Faceted Stealth Fuselage Spine (Hexagonal tapered hull)
  const fuselageGeo = new THREE.ConeGeometry(width * 0.42, length, 6);
  fuselageGeo.rotateX(Math.PI / 2);
  fuselageGeo.scale(1.35, 0.58, 1.0);
  const fuselage = new THREE.Mesh(fuselageGeo, stealthArmorMat);
  root.add(fuselage);
  hullMeshes.push(fuselage);

  // Aft Engine Nacelle Block
  const aftBody = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.86, width * 0.36, length * 0.48),
    stealthArmorMat,
  );
  aftBody.position.set(0, 0, -length * 0.22);
  root.add(aftBody);
  hullMeshes.push(aftBody);

  // Swept Stealth Delta Chine Wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, length * 0.22);
  wingShape.lineTo(width * 1.05, -length * 0.32);
  wingShape.lineTo(width * 0.92, -length * 0.44);
  wingShape.lineTo(0, -length * 0.38);
  wingShape.lineTo(-width * 0.92, -length * 0.44);
  wingShape.lineTo(-width * 1.05, -length * 0.32);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.55,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.2,
    bevelThickness: 0.18,
  });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, 0.22, 0);
  const wings = new THREE.Mesh(wingGeo, stealthArmorMat);
  root.add(wings);
  hullMeshes.push(wings);

  // Armored Command Bridge Canopy & Glowing Cyan Sensor Visor
  const bridge = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.24, length * 0.36, 4),
    trimMat,
  );
  bridge.rotateX(Math.PI / 2);
  bridge.rotation.z = Math.PI / 4;
  bridge.position.set(0, width * 0.24, length * 0.08);
  root.add(bridge);
  hullMeshes.push(bridge);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.34, 0.24, length * 0.22),
    sensorStripMat,
  );
  visor.position.set(0, width * 0.22, length * 0.16);
  root.add(visor);

  // Dorsal VLS Missile Bay Doors
  for (let i = 0; i < 4; i++) {
    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.36, 0.18, 1.4),
      trimMat,
    );
    bay.position.set(0, width * 0.21, -2 - i * 2.2);
    root.add(bay);
    hullMeshes.push(bay);
  }

  // Forward Articulated Canard Dive Planes
  const divePlanes = new THREE.Group();
  const canard = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.95, 0.16, 1.8),
    trimMat,
  );
  divePlanes.add(canard);
  divePlanes.position.set(0, 0, length * 0.28);
  root.add(divePlanes);
  hullMeshes.push(canard);

  // Twin Canting Tail Rudder Stabilizers
  const rudderFin = new THREE.Group();
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, width * 0.42, 3.6),
      stealthArmorMat,
    );
    fin.position.set(side * width * 0.42, width * 0.18, 0);
    fin.rotation.z = -side * 0.38;
    rudderFin.add(fin);
    hullMeshes.push(fin);
  }
  rudderFin.position.set(0, 0, -length * 0.41);
  root.add(rudderFin);

  // Retractable Electro-Optical / Gravimetric Mast Sensor
  const periscopeMast = new THREE.Group();
  const mastSensor = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 1),
    sensorStripMat,
  );
  mastSensor.position.y = 1.6;
  periscopeMast.add(mastSensor);
  periscopeMast.position.set(0, width * 0.2, length * 0.08);
  root.add(periscopeMast);

  // Twin Epstein/Ion Fusion Drive Bells + Blazing Blue Plumes
  const propeller = new THREE.Group();
  const thrusterGlows: THREE.Mesh[] = [];
  for (const sx of [-width * 0.24, width * 0.24]) {
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 1.35, 2.4, 18, 1, true),
      trimMat,
    );
    bell.rotateX(Math.PI / 2);
    bell.position.set(sx, 0, -length * 0.48);
    root.add(bell);
    hullMeshes.push(bell);

    const coreGlow = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 5.2, 16),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88,
      }),
    );
    coreGlow.rotateX(-Math.PI / 2);
    coreGlow.position.set(sx, 0, -length * 0.48 - 2.6);
    propeller.add(coreGlow);
    thrusterGlows.push(coreGlow);
  }
  root.add(propeller);

  // Holographic Active Phase-Cloak Distortion Wireframe Shell!
  const cloakShellGeo = fuselageGeo.clone();
  cloakShellGeo.scale(2.1, 1.35, 1.04);
  const cloakShell = new THREE.Mesh(
    cloakShellGeo,
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );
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
    thrusterGlows,
  };
}

/**
 * Builds 3D Interplanetary Freighters, He-3 Supertankers, Centrifuge Luxury Liners,
 * Spinal Railgun Destroyers, Dreadnoughts, and Star-Carriers! Local +Z = Bow, -Z = Stern.
 */
export function buildSpaceVesselMesh(blueprintId: VesselBlueprintId): VesselRig {
  const root = new THREE.Group();

  const hullDarkMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.72,
  });
  const hullLightMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.58,
    clearcoat: 0.45,
  });
  const warshipArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0x475569,
    roughness: 0.38,
    metalness: 0.68,
    clearcoat: 0.35,
  });
  const hostileDriveMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  const friendlyDriveMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const addFusionEngines = (zPos: number, offsets: Array<[number, number]>, radius: number, hostile: boolean) => {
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
      // Interplanetary Truss Cargo Hauler with glowing modular pods
      const spine = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 92), hullDarkMat);
      const bowCommand = new THREE.Mesh(new THREE.ConeGeometry(6.5, 16, 6), hullLightMat);
      bowCommand.rotateX(Math.PI / 2);
      bowCommand.position.z = 48;
      root.add(spine, bowCommand);

      const podColors = [0x0284c7, 0xd97706, 0x16a34a, 0xdc2626, 0x7c3aed];
      for (let i = -3; i <= 3; i++) {
        const cMat = new THREE.MeshStandardMaterial({
          color: podColors[Math.abs(i) % podColors.length],
          roughness: 0.45,
          metalness: 0.5,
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
      // Helium-3 / Cryogenic Spherical Tanker Megaship
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 108, 12), hullDarkMat);
      spine.rotateX(Math.PI / 2);
      const radShield = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.5, 24), hullLightMat);
      radShield.rotateX(Math.PI / 2);
      radShield.position.z = -44;
      root.add(spine, radShield);

      const tankMat = new THREE.MeshPhysicalMaterial({
        color: blueprintId === 'supertanker' ? 0xfbbf24 : 0xe2e8f0,
        roughness: 0.22,
        metalness: 0.78,
        clearcoat: 0.75,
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
      // Luxury Star-Liner with Live Rotating Centrifugal Gravity Ring!
      const hull = new THREE.Mesh(new THREE.ConeGeometry(4.8, 52, 16), hullLightMat);
      hull.rotateX(Math.PI / 2);
      hull.scale.set(1.1, 0.72, 1.0);
      const gravityRing = new THREE.Mesh(
        new THREE.TorusGeometry(10.5, 1.4, 12, 36),
        new THREE.MeshPhysicalMaterial({
          color: 0xf8fafc,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.35,
          roughness: 0.2,
          metalness: 0.7,
        }),
      );
      gravityRing.position.z = -4;
      root.add(hull, gravityRing);
      addFusionEngines(-26, [[0, 0]], 2.0, false);
      enableShadows(root);
      return { root, heliRotor: gravityRing };
    }

    case 'aircraft_carrier': {
      // System Fleet Star-Carrier (Twin Flight Pods + Glowing Launch Trench)
      const core = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 118), warshipArmorMat);
      const portPod = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6.5, 96), warshipArmorMat);
      portPod.position.set(16, 0, -4);
      const stbdPod = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6.5, 96), warshipArmorMat);
      stbdPod.position.set(-16, 0, -4);
      const launchBayGlow = new THREE.Mesh(
        new THREE.BoxGeometry(10, 2.8, 119),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
      );
      const bridgeTower = new THREE.Mesh(new THREE.BoxGeometry(7, 9, 20), hullDarkMat);
      bridgeTower.position.set(0, 8.5, -18);
      const radarSpinner = new THREE.Mesh(new THREE.BoxGeometry(7, 0.8, 0.8), hullLightMat);
      radarSpinner.position.set(0, 14, -18);
      root.add(core, portPod, stbdPod, launchBayGlow, bridgeTower, radarSpinner);
      addFusionEngines(-60, [[-12, 0], [0, 2], [0, -2], [12, 0]], 3.2, true);
      enableShadows(root);
      return { root, radarSpinner };
    }

    case 'akula_ssn':
    case 'borei_ssbn': {
      // Enemy Stealth Void Hunter / Planet-Buster Cruiser
      const len = blueprintId === 'borei_ssbn' ? 56 : 42;
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(6.8, len, 4),
        new THREE.MeshPhysicalMaterial({
          color: 0x18181b,
          roughness: 0.3,
          metalness: 0.82,
          clearcoat: 0.6,
        }),
      );
      body.rotateX(Math.PI / 2);
      body.rotation.z = Math.PI / 4;
      body.scale.set(1.3, 0.55, 1.0);
      const redVisor = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.35, len * 0.45),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      redVisor.position.y = 1.9;
      root.add(body, redVisor);
      addFusionEngines(-len * 0.5, [[-2.4, 0], [2.4, 0]], 1.8, true);
      enableShadows(root);
      return { root };
    }

    default: {
      // Spinal Railgun Destroyer / Corvette / Heavy Plasma Dreadnought
      const scale =
        blueprintId === 'kirov_battlecruiser'
          ? 1.38
          : blueprintId === 'guided_destroyer'
            ? 1.08
            : 0.86;
      const hull = new THREE.Mesh(
        new THREE.ConeGeometry(7.2 * scale, 68 * scale, 6),
        warshipArmorMat,
      );
      hull.rotateX(Math.PI / 2);
      hull.scale.set(1.15, 0.68, 1.0);

      // Twin Spinal Railgun Booms extending past the bow!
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
        hullLightMat,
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
    // Orbital Planet-Cracker W88-X Antimatter-Boosted MIRV Ballistic Bus
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.15, 9.5, 18),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.85,
        roughness: 0.22,
      }),
    );
    body.rotateX(Math.PI / 2);

    const warheadBus = new THREE.Mesh(
      new THREE.ConeGeometry(1.08, 4.2, 18),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    warheadBus.rotateX(Math.PI / 2);
    warheadBus.position.z = 6.8;

    const plasmaHalo = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 16, 14),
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

  const color = weaponType === 'mk48_torpedo' ? 0x00e5ff : 0xf97316;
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
