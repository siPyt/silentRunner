import { beforeEach, describe, expect, it } from 'vitest';
import { GameWorldEngine } from '@/game/GameWorldEngine';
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

    // 1. Nuke Titan Moon Colony
    const moonLaunch = engine.fireNuclearMissile(titanMoonColony.id);
    expect(moonLaunch.projectile).not.toBeNull();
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
  });
});
