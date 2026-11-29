import { describe, expect, it } from 'vitest';
import { GameWorldEngine } from '@/game/GameWorldEngine';

describe('Simulation Frame-Time Performance Benchmark', () => {
  it('simulates 1,000 naval combat ticks with Carrier Strike Group + salvos under 200ms', () => {
    // Arrange
    const engine = new GameWorldEngine({
      mode: 'sandbox',
      subClassId: 'virginia',
      upgrades: {
        hullCoatingLevel: 2,
        propulsorLevel: 2,
        sonarArrayLevel: 2,
        weaponsBayLevel: 2,
      },
    });
    engine.spawnCarrierStrikeGroup();
    engine.setThrottle('FLANK');
    engine.setRudderInput(0.35);
    engine.fireTorpedo();
    engine.fireVlsMissile('ugm84_harpoon');

    // Act
    const startMs = performance.now();
    for (let i = 0; i < 1000; i++) {
      engine.step(1 / 60);
    }
    const elapsedMs = performance.now() - startMs;

    // Assert (< 0.2ms per 60Hz tick leaves >98% frame budget for 3D mobile WebGL rendering)
    expect(elapsedMs).toBeLessThan(200);
  });
});
