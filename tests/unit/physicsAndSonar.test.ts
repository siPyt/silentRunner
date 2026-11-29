import { describe, expect, it } from 'vitest';
import { getEffectiveSubStats, SUBMARINE_BLUEPRINTS } from '@/game/data/submarines';
import {
  computeTargetSpeedForThrottle,
  getCavitationThresholdKnots,
  normalizeHeading,
  shortestAngleDeltaDeg,
  stepPlayerSubmarinePhysics,
} from '@/game/physics';
import {
  applyPlayerActiveSonarPing,
  computeBearingDeg,
  computePassiveSnrDb,
  isAcrossThermocline,
  updatePlayerSonarContacts,
} from '@/game/sonar';
import { GameWorldEngine } from '@/game/GameWorldEngine';

describe('Submarine Hydrodynamics & Acoustics (Unit)', () => {
  it('normalizes naval headings and computes shortest signed turn deltas', () => {
    // Arrange & Act & Assert
    expect(normalizeHeading(-45)).toBe(315);
    expect(normalizeHeading(370)).toBe(10);
    expect(shortestAngleDeltaDeg(350, 15)).toBe(25);
    expect(shortestAngleDeltaDeg(15, 350)).toBe(-25);
  });

  it('caps propulsion target speed to AHEAD 1/3 when Silent Running is active', () => {
    // Arrange
    const maxSpeed = 34;

    // Act
    const flankNormal = computeTargetSpeedForThrottle('FLANK', maxSpeed, false);
    const flankSilent = computeTargetSpeedForThrottle('FLANK', maxSpeed, true);

    // Assert
    expect(flankNormal).toBe(34);
    expect(flankSilent).toBeCloseTo(34 * 0.24, 2);
  });

  it('increases cavitation speed threshold with hydrostatic water depth and propulsor upgrades', () => {
    // Arrange & Act
    const shallowThreshold = getCavitationThresholdKnots(20, 0);
    const deepThreshold = getCavitationThresholdKnots(220, 5);

    // Assert
    expect(deepThreshold).toBeGreaterThan(shallowThreshold + 15);
  });

  it('applies crush depth hydrostatic damage when diving past test depth unless invulnerable', () => {
    // Arrange
    const engine = new GameWorldEngine({
      mode: 'open_world',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 0,
        propulsorLevel: 0,
        sonarArrayLevel: 0,
        weaponsBayLevel: 0,
      },
      theaterId: 'mediterranean', // 510m floor > 360m Virginia test depth
    });
    const snap = engine.getSnapshot();
    const bp = SUBMARINE_BLUEPRINTS.virginia;
    const stats = getEffectiveSubStats(bp, {
      hullCoatingLevel: 0,
      propulsorLevel: 0,
      sonarArrayLevel: 0,
      weaponsBayLevel: 0,
    });
    snap.player.depthMeters = 430;
    snap.player.targetDepthMeters = 430;

    // Act
    const res = stepPlayerSubmarinePhysics(snap.player, bp, stats, 510, false, 1.0);

    // Assert
    expect(res.crushDamageTaken).toBeGreaterThan(0);
    expect(snap.player.hullIntegrity).toBeLessThan(bp.maxHullIntegrity);
  });

  it('auto-retracts periscope mast when diving deeper than 23m', () => {
    // Arrange
    const engine = new GameWorldEngine({
      mode: 'sandbox',
      subClassId: 'astute',
      upgrades: {
        hullCoatingLevel: 1,
        propulsorLevel: 1,
        sonarArrayLevel: 1,
        weaponsBayLevel: 1,
      },
    });
    const snap = engine.getSnapshot();
    snap.player.depthMeters = 15;
    snap.player.targetDepthMeters = 60;
    snap.player.periscopeRaised = true;

    // Act
    for (let i = 0; i < 30; i++) {
      engine.step(0.1);
    }

    // Assert
    expect(snap.player.depthMeters).toBeGreaterThan(23);
    expect(snap.player.periscopeRaised).toBe(false);
  });
});

describe('Sonar Propagation & Thermocline Physics (Unit)', () => {
  it('detects thermocline cross-layer acoustic separation accurately', () => {
    // Arrange & Act & Assert
    expect(isAcrossThermocline(40, 165, 105)).toBe(true);
    expect(isAcrossThermocline(45, 80, 105)).toBe(false);
    expect(computeBearingDeg({ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 })).toBe(90);
  });

  it('penalizes passive SNR across the thermocline and when cavitating', () => {
    // Arrange & Act
    const quietSameLayer = computePassiveSnrDb({
      sourceNoiseDb: 140,
      distanceMeters: 2000,
      acrossThermocline: false,
      observerSpeedKnots: 6,
      observerCavitating: false,
      sonarGainBonusDb: 5,
    });
    const noisyCrossLayer = computePassiveSnrDb({
      sourceNoiseDb: 140,
      distanceMeters: 2000,
      acrossThermocline: true,
      observerSpeedKnots: 28,
      observerCavitating: true,
      sonarGainBonusDb: 0,
    });

    // Assert
    expect(quietSameLayer - noisyCrossLayer).toBeGreaterThan(35);
  });

  it('illuminates contacts and alerts nearby warships on Active Sonar Ping', () => {
    // Arrange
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
    for (const v of snap.vessels) {
      v.classified = false;
      v.sonarQuality = 0;
    }

    // Act
    const count = applyPlayerActiveSonarPing(snap.player, snap.vessels);
    updatePlayerSonarContacts(snap.player, snap.vessels, snap.thermoclineDepthMeters, 0, 0.1);

    // Assert
    expect(count).toBeGreaterThan(0);
    expect(snap.vessels.some((v) => v.classified)).toBe(true);
    const warship = snap.vessels.find((v) => v.category === 'warship');
    expect(warship?.aiState).toBe('attack');
  });
});
