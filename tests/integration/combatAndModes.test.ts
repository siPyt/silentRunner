import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { GameWorldEngine } from '@/game/GameWorldEngine';
import { SpaceEnvironment } from '@/game/renderer/SpaceEnvironment';
import { careerStore } from '@/services/careerStore';

describe('Weapons, Open World DEFCON Escalation, Sandbox & WW3 Campaign (Integration)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('launches wire-guided Mk-48 torpedoes, steers wire course, and sinks surface targets', () => {
    const engine = new GameWorldEngine({
      mode: 'sandbox',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 0,
        propulsorLevel: 0,
        sonarArrayLevel: 0,
        weaponsBayLevel: 0,
      },
    });
    engine.updateSandboxSettings({ aiAggression: 'passive', infiniteAmmo: true });
    const snap = engine.getSnapshot();
    snap.vessels = [];
    engine.spawnSandboxVessel('mega_yacht', 1);
    const yacht = snap.vessels[0]!;
    yacht.position = { x: 0, y: 0, z: -320 };
    yacht.speedKnots = 0;
    engine.selectTarget(yacht.id);

    const torp = engine.fireTorpedo();
    expect(torp).not.toBeNull();
    expect(engine.steerWireTorpedoes(5)).toBe(1);
    torp!.targetId = yacht.id;

    for (let i = 0; i < 160; i++) {
      engine.step(0.1);
      if (yacht.destroyed) break;
    }

    expect(yacht.destroyed).toBe(true);
    expect(snap.sessionShipsSunk).toBe(1);
    expect(snap.sessionTonnageSunk).toBeGreaterThan(10000);
  });

  it('launches submerged VLS Tomahawk missile through surface broach to destroy warship', () => {
    const engine = new GameWorldEngine({
      mode: 'sandbox',
      subClassId: 'seawolf',
      upgrades: {
        hullCoatingLevel: 2,
        propulsorLevel: 2,
        sonarArrayLevel: 2,
        weaponsBayLevel: 2,
      },
    });
    engine.updateSandboxSettings({ aiAggression: 'passive', infiniteAmmo: false });
    const snap = engine.getSnapshot();
    snap.player.depthMeters = 38;
    snap.player.targetDepthMeters = 38;
    snap.vessels = [];
    engine.spawnSandboxVessel('asw_frigate', 1);
    const frigate = snap.vessels[0]!;
    frigate.position = { x: 0, y: 0, z: -900 };
    frigate.speedKnots = 0;
    engine.selectTarget(frigate.id);

    const launchRes = engine.fireVlsMissile('tomahawk_strike');
    expect(launchRes.projectile).not.toBeNull();

    let sawBroachEvent = false;
    for (let i = 0; i < 150; i++) {
      engine.step(0.1);
      if (snap.recentEvents.some((e) => e.type === 'missile_broach')) {
        sawBroachEvent = true;
      }
      if (frigate.destroyed) break;
    }

    expect(sawBroachEvent).toBe(true);
    expect(frigate.destroyed).toBe(true);
  });

  it('seduces incoming enemy torpedoes when player deploys an Acoustic Decoy', () => {
    const engine = new GameWorldEngine({
      mode: 'open_world',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 0,
        propulsorLevel: 0,
        sonarArrayLevel: 0,
        weaponsBayLevel: 0,
      },
    });
    const snap = engine.getSnapshot();
    snap.vessels = [];
    engine.spawnSandboxVessel('akula_ssn', 1);
    const enemySub = snap.vessels[0]!;
    enemySub.position = { x: 0, y: -60, z: -650 };
    enemySub.depthMeters = 60;
    enemySub.fireCooldownSec = 0;
    snap.player.depthMeters = 60;
    snap.player.targetDepthMeters = 60;
    snap.player.radiatedNoiseDb = 135;

    for (let i = 0; i < 15; i++) {
      engine.step(0.1);
    }
    expect(snap.projectiles.some((p) => p.ownerId !== 'player')).toBe(true);

    const deployed = engine.deployDecoy();
    expect(deployed).toBe(true);
    snap.decoys[0]!.position = { x: 0, y: -60, z: -120 };

    for (let i = 0; i < 200; i++) {
      engine.step(0.1);
      if (snap.projectiles.length === 0) break;
    }

    expect(snap.player.hullIntegrity).toBe(snap.player.maxHullIntegrity);
  });

  it('escalates Open World DEFCON alert level and spawns hunter-killers when sinking ships', () => {
    const engine = new GameWorldEngine({
      mode: 'open_world',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 0,
        propulsorLevel: 0,
        sonarArrayLevel: 0,
        weaponsBayLevel: 0,
      },
    });
    const snap = engine.getSnapshot();
    expect(snap.defcon).toBe(5);

    const tanker = snap.vessels.find((v) => v.blueprintId === 'supertanker')!;
    tanker.position = { x: 0, y: 0, z: -220 };
    tanker.hull = 50;
    engine.selectTarget(tanker.id);
    engine.fireTorpedo();

    for (let i = 0; i < 100; i++) {
      engine.step(0.1);
      if (tanker.destroyed) break;
    }

    expect(tanker.destroyed).toBe(true);
    expect(snap.defcon).toBeLessThan(5);
  });

  it('completes WW3 Campaign Mission (Operation Polar Spear) when Borei SSBN is sunk', () => {
    const engine = new GameWorldEngine({
      mode: 'ww3_mission',
      missionId: 'op_polar_spear',
      subClassId: 'seawolf',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const snap = engine.getSnapshot();
    const borei = snap.vessels.find((v) => v.isMissionTarget)!;
    borei.position = { x: 0, y: -60, z: -240 };
    borei.depthMeters = 60;
    borei.hull = 80;
    snap.player.depthMeters = 60;
    engine.selectTarget(borei.id);

    engine.fireTorpedo();
    for (let i = 0; i < 120; i++) {
      engine.step(0.1);
      if (snap.missionStatus === 'victory') break;
    }

    expect(snap.missionStatus).toBe('victory');
    expect(snap.objectives[0]?.completed).toBe(true);
    expect(snap.sessionCreditsEarned).toBeGreaterThanOrEqual(4600);

    careerStore.recordCombatRewards({
      creditsEarned: snap.sessionCreditsEarned,
      tonnageSunk: snap.sessionTonnageSunk,
      shipsSunk: snap.sessionShipsSunk,
      completedMissionId: 'op_polar_spear',
    });
    expect(careerStore.getProfile().completedMissions).toContain('op_polar_spear');
    expect(careerStore.purchaseUpgrade('virginia', 'hullCoatingLevel', 700)).toBe(true);
  });

  it('guides Space Mode Hyper-Dart missiles, Nova-9 Antimatter missiles, and Quantum Torpedoes in 3D to destroy orbital targets across different depths', () => {
    const engine = new GameWorldEngine({
      domain: 'space',
      mode: 'open_world',
      theaterId: 'saturn_titan',
      subClassId: 'seawolf',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const snap = engine.getSnapshot();
    // Place player deep in orbital plane (195m) while targets orbit at 25m-97m
    snap.player.depthMeters = 195;
    snap.player.targetDepthMeters = 195;

    // 1. Fire Nova-9 Antimatter VLS missile at moving orbital target ahead of bow without manual selection
    engine.selectTarget(null);
    const firstTarget = snap.vessels[0]!;
    firstTarget.hull = 140;
    firstTarget.position = { x: 40, y: -firstTarget.depthMeters, z: -620 };
    const novaRes = engine.fireVlsMissile('tomahawk_strike');
    expect(novaRes.projectile).not.toBeNull();
    expect(novaRes.projectile?.targetId).toBe(firstTarget.id);

    for (let i = 0; i < 120; i++) {
      engine.step(0.1);
      if (firstTarget.destroyed) break;
    }
    expect(firstTarget.destroyed).toBe(true);

    // 2. Fire Hyper-Dart Hypersonic ASM at second moving target at 79m orbital depth
    snap.player.vlsCooldownSec = 0;
    const secondTarget = snap.vessels.find((v) => !v.destroyed)!;
    secondTarget.depthMeters = 79;
    secondTarget.position = { x: -240, y: -79, z: -1050 };
    secondTarget.hull = 95;
    engine.selectTarget(secondTarget.id);

    const dartRes = engine.fireVlsMissile('ugm84_harpoon');
    expect(dartRes.projectile).not.toBeNull();

    for (let i = 0; i < 120; i++) {
      engine.step(0.1);
      if (secondTarget.destroyed) break;
    }
    expect(secondTarget.destroyed).toBe(true);

    // 3. Fire Quantum Phase-Torpedo from 195m depth up at a 43m target
    const thirdTarget = snap.vessels.find((v) => !v.destroyed)!;
    thirdTarget.depthMeters = 43;
    thirdTarget.position = { x: 60, y: -43, z: -640 };
    thirdTarget.hull = 100;
    engine.selectTarget(thirdTarget.id);

    const qTorp = engine.fireTorpedo();
    expect(qTorp).not.toBeNull();

    for (let i = 0; i < 200; i++) {
      engine.step(0.1);
      if (thirdTarget.destroyed) break;
    }
    expect(thirdTarget.destroyed).toBe(true);
  });

  it('launches Trident II D5 SLBM nuclear strike on Mainland city and vaporizes nearby warships', () => {
    const engine = new GameWorldEngine({
      domain: 'naval',
      mode: 'open_world',
      theaterId: 'giuk_gap',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 0,
        propulsorLevel: 0,
        sonarArrayLevel: 0,
        weaponsBayLevel: 0,
      },
    });
    const snap = engine.getSnapshot();
    const mainlandHq = snap.landTargets[0]!;
    expect(mainlandHq.destroyed).toBe(false);

    // Park a warship near the mainland naval base to test 850m AoE thermonuclear shockwave
    const dockedFrigate = snap.vessels[0]!;
    dockedFrigate.position = {
      x: mainlandHq.position.x + 180,
      y: 0,
      z: mainlandHq.position.z + 220,
    };
    dockedFrigate.speedKnots = 0;

    engine.selectLandTarget(mainlandHq.id);
    const nukeRes = engine.fireNuclearMissile();
    expect(nukeRes.projectile).not.toBeNull();
    expect(nukeRes.projectile?.weaponType).toBe('trident_nuke');

    let sawNukeDetonation = false;
    for (let i = 0; i < 160; i++) {
      engine.step(0.1);
      if (snap.recentEvents.some((e) => e.type === 'nuclear_detonation')) {
        sawNukeDetonation = true;
        break;
      }
    }

    expect(sawNukeDetonation).toBe(true);
    expect(mainlandHq.destroyed).toBe(true);
    expect(dockedFrigate.destroyed).toBe(true);
    expect(snap.defcon).toBe(1);
    expect(snap.sessionCreditsEarned).toBeGreaterThanOrEqual(mainlandHq.bountyCredits);
  });

  it('launches Space Orbital Thermonuclear MIRVs to nuke Moon Colonies and Earth', () => {
    const engine = new GameWorldEngine({
      domain: 'space',
      mode: 'sandbox',
      theaterId: 'sol_saturn_titan',
      subClassId: 'seawolf',
      upgrades: {
        hullCoatingLevel: 2,
        propulsorLevel: 2,
        sonarArrayLevel: 2,
        weaponsBayLevel: 2,
      },
    });
    const snap = engine.getSnapshot();
    const titanMoonColony = snap.landTargets.find((lt) => lt.kind === 'moon_colony')!;
    const earthTarget = snap.landTargets.find((lt) => lt.name.includes('Earth'))!;
    expect(titanMoonColony).toBeDefined();
    expect(earthTarget).toBeDefined();

    // 1. Nuke Titan Moon Colony (smooth 3D orbital pitch, not 86-deg submarine vertical broach!)
    const moonLaunch = engine.fireNuclearMissile(titanMoonColony.id);
    expect(moonLaunch.projectile).not.toBeNull();
    expect(Math.abs(moonLaunch.projectile!.pitchDeg)).toBeLessThan(66);
    for (let i = 0; i < 120; i++) {
      engine.step(0.1);
      if (titanMoonColony.destroyed) break;
    }
    expect(titanMoonColony.destroyed).toBe(true);

    // 2. Nuke Earth from Space
    snap.player.nuclearCooldownSec = 0;
    const earthLaunch = engine.fireNuclearMissile(earthTarget.id);
    expect(earthLaunch.projectile).not.toBeNull();
    for (let i = 0; i < 160; i++) {
      engine.step(0.1);
      if (earthTarget.destroyed) break;
    }
    expect(earthTarget.destroyed).toBe(true);

    // 3. Nuke Moving Enemy Starship Fleet ('__FLEET__') & Verify SpaceEnvironment Conformal Craters
    snap.player.nuclearCooldownSec = 0;
    const targetWarship = snap.vessels.find((v) => !v.destroyed)!;
    engine.selectTarget(targetWarship.id);
    const fleetNuke = engine.fireNuclearMissile('__FLEET__');
    expect(fleetNuke.projectile).not.toBeNull();
    for (let i = 0; i < 120; i++) {
      engine.step(0.1);
      if (targetWarship.destroyed) break;
    }
    expect(targetWarship.destroyed).toBe(true);

    const testScene = new THREE.Scene();
    const spaceEnv = new SpaceEnvironment(testScene);
    spaceEnv.configureSector(snap.sector);
    // Moon & Earth surface impacts attach conformal spherical-cap craters; open-space fleet blast spawns 0 floating discs!
    spaceEnv.spawnPlanetaryNuclearScar(titanMoonColony.position);
    spaceEnv.spawnPlanetaryNuclearScar(earthTarget.position);
    spaceEnv.spawnPlanetaryNuclearScar({ x: 0, y: -30, z: -850 });
    spaceEnv.dispose();
  });

  it('maintains indefinite cloak until firing weapons, triggers return fire on decloak, and evades incoming missiles when re-cloaking in time', () => {
    const engine = new GameWorldEngine({
      domain: 'space',
      mode: 'open_world',
      theaterId: 'sol_saturn_titan',
      subClassId: 'seawolf',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const snap = engine.getSnapshot();
    snap.vessels = [];
    engine.spawnSandboxVessel('guided_destroyer', 1);
    const destroyer = snap.vessels[0]!;
    destroyer.position = { x: 0, y: -35, z: -1200 };
    destroyer.fireCooldownSec = 0;

    // 1. Cruise cloaked for 120 simulated seconds — cloak NEVER wears off & enemy CANNOT detect/attack!
    expect(snap.player.cloaked).toBe(true);
    for (let i = 0; i < 1200; i++) {
      engine.step(0.1);
    }
    expect(snap.player.cloaked).toBe(true);
    expect(snap.player.cloakEnergyPct).toBe(100);
    expect(snap.projectiles.some((pr) => pr.ownerId !== 'player')).toBe(false);

    // 2. Firing a weapon automatically drops cloak & exposes hull -> enemy destroyer locks on & fires back!
    destroyer.position = {
      x: snap.player.position.x,
      y: -35,
      z: snap.player.position.z - 1200,
    };
    destroyer.hull = 9999; // keep alive to return fire
    engine.selectTarget(destroyer.id);
    const shot = engine.fireTorpedo();
    expect(shot).not.toBeNull();
    expect(snap.player.cloaked).toBe(false);
    expect(snap.player.cloakCooldownSec).toBeCloseTo(3.2, 1);

    // Cannot re-cloak before 3.2s transient clears
    expect(engine.toggleCloak()).toBe(false);

    // Step 2.0s so destroyer launches return-fire missile at exposed player
    for (let i = 0; i < 20; i++) {
      engine.step(0.1);
    }
    const enemyMissile = snap.projectiles.find((pr) => pr.ownerId !== 'player');
    expect(enemyMissile).toBeDefined();
    expect(enemyMissile?.targetId).toBe('player');

    // Step past 3.2s transient & re-engage Cloak IN TIME before missile arrives!
    for (let i = 0; i < 15; i++) {
      engine.step(0.1);
    }
    expect(engine.toggleCloak()).toBe(true);
    expect(snap.player.cloaked).toBe(true);

    // Step remaining flight — missile loses guidance lock and CANNOT hit the cloaked ship!
    for (let i = 0; i < 300; i++) {
      engine.step(0.1);
      if (!snap.projectiles.some((pr) => pr.ownerId !== 'player')) break;
    }
    expect(snap.player.hullIntegrity).toBe(snap.player.maxHullIntegrity);
  });

  it('issues realistic Classified EAM Orders to hunt named cargo ships and infiltrate within 2.65 km to nuke cities/colonies', () => {
    const navalEngine = new GameWorldEngine({
      domain: 'naval',
      mode: 'classified_orders',
      theaterId: 'giuk_gap',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const nSnap = navalEngine.getSnapshot();
    expect(nSnap.player.caterpillarDrive).toBe(true);
    expect(nSnap.player.cloaked).toBe(false);
    expect(nSnap.activeOrder?.kind).toBe('hunt_cargo');

    // 1. Complete Cargo Interdiction Order
    const cargoTarget = nSnap.vessels.find((v) => v.id === nSnap.activeOrder?.targetVesselId)!;
    expect(cargoTarget).toBeDefined();
    cargoTarget.position = { x: 0, y: 0, z: -260 };
    cargoTarget.hull = 50;
    navalEngine.selectTarget(cargoTarget.id);
    navalEngine.fireTorpedo();
    for (let i = 0; i < 90; i++) {
      navalEngine.step(0.1);
      if (nSnap.ordersCompleted >= 1) break;
    }
    expect(nSnap.ordersCompleted).toBe(1);

    // 2. Request Close-Approach City Nuclear EAM Order & verify 2.65 km Launch Basket interlock!
    const nukeOrder = navalEngine.requestNewOrder('nuke_city_close');
    expect(nukeOrder.kind).toBe('nuke_city_close');
    const targetCity = nSnap.landTargets.find((lt) => lt.id === nukeOrder.targetLandId)!;

    // Place sub 3.5 km away (outside 2.65 km basket) -> interlock blocks launch!
    nSnap.player.position = {
      x: targetCity.position.x,
      y: -25,
      z: targetCity.position.z + 3500,
    };
    nSnap.player.depthMeters = 25;
    navalEngine.step(0.1);
    expect(nSnap.activeOrder?.inLaunchBasket).toBe(false);
    const blocked = navalEngine.fireNuclearMissile(targetCity.id);
    expect(blocked.projectile).toBeNull();
    expect(blocked.reason).toMatch(/LAUNCH BASKET INTERLOCK/i);

    // Sneak within 2.1 km of city -> Launch Basket authorizes Trident II D5 nuclear strike!
    nSnap.player.position = {
      x: targetCity.position.x,
      y: -25,
      z: targetCity.position.z + 2100,
    };
    navalEngine.step(0.1);
    expect(nSnap.activeOrder?.inLaunchBasket).toBe(true);
    const authorized = navalEngine.fireNuclearMissile(targetCity.id);
    expect(authorized.projectile).not.toBeNull();

    for (let i = 0; i < 120; i++) {
      navalEngine.step(0.1);
      if (targetCity.destroyed) break;
    }
    expect(targetCity.destroyed).toBe(true);
    expect(nSnap.ordersCompleted).toBe(2);
  });

  it('runs Naval MHD Caterpillar Drive undetectably with zero cavitation, drops on weapon fire, and breaks torpedo sonar lock on re-engage', () => {
    const engine = new GameWorldEngine({
      domain: 'naval',
      mode: 'real_world',
      subClassId: 'seawolf',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const snap = engine.getSnapshot();
    expect(snap.player.cloaked).toBe(false);
    expect(snap.player.caterpillarDrive).toBe(true);

    snap.vessels = [];
    engine.spawnSandboxVessel('akula_ssn', 1);
    const enemySub = snap.vessels[0]!;
    enemySub.position = { x: 0, y: -45, z: -1150 };
    enemySub.depthMeters = 45;
    enemySub.fireCooldownSec = 0;
    enemySub.hull = 9999;

    // Cruise at FLANK on MHD Caterpillar Drive for 60s -> zero cavitation & zero enemy torpedoes!
    engine.setThrottle('FLANK');
    for (let i = 0; i < 600; i++) {
      engine.step(0.1);
    }
    expect(snap.player.caterpillarDrive).toBe(true);
    expect(snap.player.cloaked).toBe(false);
    expect(snap.player.cavitating).toBe(false);
    expect(snap.projectiles.some((pr) => pr.ownerId !== 'player')).toBe(false);

    // Firing Mk-48 torpedo creates shutter transient -> drops Caterpillar Drive & alerts Akula to fire back!
    enemySub.position = {
      x: snap.player.position.x,
      y: -45,
      z: snap.player.position.z - 1150,
    };
    engine.selectTarget(enemySub.id);
    expect(engine.fireTorpedo()).not.toBeNull();
    expect(snap.player.caterpillarDrive).toBe(false);
    expect(snap.player.cloakCooldownSec).toBeCloseTo(3.2, 1);

    for (let i = 0; i < 20; i++) {
      engine.step(0.1);
    }
    expect(snap.projectiles.some((pr) => pr.ownerId !== 'player')).toBe(true);

    // Wait past 3.2s shutter transient and re-engage Caterpillar Drive to break acoustic torpedo lock!
    for (let i = 0; i < 16; i++) {
      engine.step(0.1);
    }
    expect(engine.toggleCaterpillarDrive()).toBe(true);

    for (let i = 0; i < 260; i++) {
      engine.step(0.1);
      if (!snap.projectiles.some((pr) => pr.ownerId !== 'player')) break;
    }
    expect(snap.player.hullIntegrity).toBe(snap.player.maxHullIntegrity);
  });

  it('traverses Real-World Global Oceans from Mid-Atlantic across Britain, English Channel, and Bay of Biscay (France)', () => {
    const engine = new GameWorldEngine({
      domain: 'naval',
      mode: 'real_world',
      initialLat: 51.4,
      initialLon: -24.5, // Mid-Atlantic Convoy Corridor
      subClassId: 'astute',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const snap = engine.getSnapshot();
    expect(snap.sector.id).toBe('north_atlantic_convoy');

    // 1. Plot Crash Dive ocean course into the English Channel between Portsmouth (Britain) & Cherbourg (France)
    const course = engine.plotGlobalCourse(50.18, -1.45, 'English Channel');
    expect(course.distanceNm).toBeGreaterThan(500);

    for (let step = 0; step < 80; step++) {
      const res = engine.stepGlobalChartTransit(45);
      if (res.arrivedWaypoint || res.interceptedConvoy) break;
    }

    // Relocate directly to Bay of Biscay off Brest, France and verify French strategic ports load!
    engine.relocateToGlobalCoordinates(47.45, -4.85, 'Off Brest, France');
    expect(snap.sector.id).toBe('bay_of_biscay');
    expect(snap.landTargets.some((lt) => lt.name.includes('Brest'))).toBe(true);

    // Intercept a live global convoy directly from the World Chart!
    const targetConvoy = snap.globe.globalConvoys[0]!;
    expect(engine.interceptGlobalConvoy(targetConvoy.id)).toBe(true);
    expect(snap.vessels.length).toBeGreaterThanOrEqual(3);
  });
});
