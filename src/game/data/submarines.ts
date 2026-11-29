import type {
  SubmarineBlueprint,
  SubmarineClassId,
  SubmarineUpgrades,
} from '@/types/game';

export const SUBMARINE_BLUEPRINTS: Record<SubmarineClassId, SubmarineBlueprint> = {
  virginia: {
    id: 'virginia',
    name: 'USS Virginia (Block V)',
    hullCode: 'SSN-774',
    nation: 'United States Navy',
    description:
      'Versatile modern nuclear attack submarine equipped with a shrouded pump-jet propulsor, photonic mast, 4x 533mm torpedo tubes, and Virginia Payload Module VLS cells for Sub-Harpoon & Maritime Tomahawk strikes.',
    lengthMeters: 140,
    beamMeters: 10.4,
    maxSpeedKnots: 34,
    testDepthMeters: 360,
    crushDepthMeters: 490,
    torpedoTubeCount: 4,
    vlsCellCount: 12,
    baseNoiseDb: 92,
    maxHullIntegrity: 100,
    reloadSeconds: 11,
    unlockCostCredits: 0,
  },
  seawolf: {
    id: 'seawolf',
    name: 'USS Seawolf',
    hullCode: 'SSN-21',
    nation: 'United States Navy',
    description:
      'Apex Cold-War/WW3 hunter-killer engineered to dive deeper, sprint quietly at high tactical speed, and unleash massive salvos from 8 heavyweight torpedo tubes.',
    lengthMeters: 108,
    beamMeters: 12.2,
    maxSpeedKnots: 38,
    testDepthMeters: 480,
    crushDepthMeters: 620,
    torpedoTubeCount: 6,
    vlsCellCount: 8,
    baseNoiseDb: 89,
    maxHullIntegrity: 130,
    reloadSeconds: 9.5,
    unlockCostCredits: 4500,
  },
  astute: {
    id: 'astute',
    name: 'HMS Astute',
    hullCode: 'S119',
    nation: 'Royal Navy',
    description:
      'Ultra-quiet fleet attack submarine featuring Type 2076 world-leading passive sonar processing and advanced acoustic hull tiles for ghost-like littoral and open-ocean ambushes.',
    lengthMeters: 97,
    beamMeters: 11.3,
    maxSpeedKnots: 32,
    testDepthMeters: 340,
    crushDepthMeters: 460,
    torpedoTubeCount: 5,
    vlsCellCount: 8,
    baseNoiseDb: 85,
    maxHullIntegrity: 105,
    reloadSeconds: 10,
    unlockCostCredits: 3500,
  },
};

export interface EffectiveSubStats {
  maxSpeedKnots: number;
  baseNoiseDb: number;
  sonarGainBonusDb: number;
  reloadSeconds: number;
  cavitationBonusKnots: number;
  maxDecoys: number;
}

export function getEffectiveSubStats(
  blueprint: SubmarineBlueprint,
  upgrades: SubmarineUpgrades,
): EffectiveSubStats {
  return {
    maxSpeedKnots: blueprint.maxSpeedKnots + upgrades.propulsorLevel * 2,
    baseNoiseDb: blueprint.baseNoiseDb - upgrades.hullCoatingLevel * 3.5,
    sonarGainBonusDb: upgrades.sonarArrayLevel * 5.5,
    reloadSeconds: Math.max(4.5, blueprint.reloadSeconds - upgrades.weaponsBayLevel * 1.5),
    cavitationBonusKnots: upgrades.propulsorLevel * 2.5,
    maxDecoys: 6 + upgrades.weaponsBayLevel * 2,
  };
}
