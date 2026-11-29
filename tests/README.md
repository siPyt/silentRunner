# Silent Running — Automated Test Suite

This directory houses automated Unit, Integration, and Performance tests following the **Arrange-Act-Assert (AAA)** standard in `.ai-ley/shared/global-instructions.md`.

## Directory Layout

- `unit/physicsAndSonar.test.ts`: Tests submarine hydrodynamics, Silent Running speed capping, depth-dependent cavitation thresholds, crush-depth pressure damage, thermocline acoustic shadowing, passive SNR math, and active sonar pings.
- `integration/combatAndModes.test.ts`: Validates wire-guided Mk-48 ADCAP torpedoes, VLS underwater missile broaching & sea-skimming strikes, acoustic decoy countermeasure seduction, Open-World DEFCON 5→1 escalation, WW3 Campaign Mission completion, and persistent `careerStore` upgrades.
- `performance/simulationPerf.test.ts`: Benchmarks 1,000 fixed-timestep simulation frames with an active Carrier Strike Group and ordnance salvos (< 0.2ms/tick budget).

## Running Tests

```bash
npm test
npm run test:coverage
```
