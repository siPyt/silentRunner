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
});
