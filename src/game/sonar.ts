import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import { normalizeHeading } from '@/game/physics';
import type { PlayerSubmarineState, Vec3, WorldVessel } from '@/types/game';

export function horizontalDistanceMeters(a: Vec3, b: Vec3): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function computeBearingDeg(from: Vec3, to: Vec3): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const rad = Math.atan2(dx, -dz);
  return normalizeHeading((rad * 180) / Math.PI);
}

export function isAcrossThermocline(
  depthA: number,
  depthB: number,
  thermoclineDepthMeters: number,
): boolean {
  const bandHalfWidth = 6;
  const aAbove = depthA < thermoclineDepthMeters - bandHalfWidth;
  const aBelow = depthA > thermoclineDepthMeters + bandHalfWidth;
  const bAbove = depthB < thermoclineDepthMeters - bandHalfWidth;
  const bBelow = depthB > thermoclineDepthMeters + bandHalfWidth;
  return (aAbove && bBelow) || (aBelow && bAbove);
}

/**
 * Computes Passive Sonar Signal-to-Noise Ratio (SNR) in dB for a target contact.
 */
export function computePassiveSnrDb(params: {
  sourceNoiseDb: number;
  distanceMeters: number;
  acrossThermocline: boolean;
  observerSpeedKnots: number;
  observerCavitating: boolean;
  sonarGainBonusDb: number;
}): number {
  const safeDist = Math.max(50, params.distanceMeters);
  // Cylindrical/spherical hybrid ocean transmission loss
  const transmissionLoss = 17.5 * Math.log10(safeDist);
  const thermoclineLoss = params.acrossThermocline ? 16 : 0;
  const ownFlowNoise =
    62 + Math.abs(params.observerSpeedKnots) * 0.95 + (params.observerCavitating ? 22 : 0);

  return (
    params.sourceNoiseDb +
    params.sonarGainBonusDb -
    transmissionLoss -
    thermoclineLoss -
    ownFlowNoise
  );
}

/**
 * Updates passive sonar contact tracking, bearing, range, and TMA classification for all vessels.
 */
export function updatePlayerSonarContacts(
  player: PlayerSubmarineState,
  vessels: WorldVessel[],
  thermoclineDepthMeters: number,
  sonarGainBonusDb: number,
  dt: number,
): void {
  for (const v of vessels) {
    if (v.destroyed) {
      v.detected = false;
      continue;
    }

    const dist = horizontalDistanceMeters(player.position, v.position);
    const bearing = computeBearingDeg(player.position, v.position);
    v.rangeMeters = Math.round(dist);
    v.bearingDeg = Math.round(bearing);

    const blueprint = VESSEL_BLUEPRINTS[v.blueprintId];
    const targetRadiatedDb = blueprint.baseNoiseDb + v.speedKnots * 0.65;
    const crossLayer = isAcrossThermocline(
      player.depthMeters,
      v.depthMeters,
      thermoclineDepthMeters,
    );

    const snr = computePassiveSnrDb({
      sourceNoiseDb: targetRadiatedDb,
      distanceMeters: dist,
      acrossThermocline: crossLayer,
      observerSpeedKnots: player.speedKnots,
      observerCavitating: player.cavitating,
      sonarGainBonusDb,
    });

    // Visual periscope line-of-sight bonus for surface vessels within 4200m
    const visualLineOfSight =
      player.periscopeRaised && player.depthMeters <= 22 && v.depthMeters < 5 && dist <= 4200;

    if (visualLineOfSight) {
      v.sonarQuality = Math.min(100, v.sonarQuality + 48 * dt);
      v.detected = true;
      v.classified = true;
    } else if (snr >= 0) {
      const gainRate = 7 + Math.min(35, snr * 1.4);
      v.sonarQuality = Math.min(100, v.sonarQuality + gainRate * dt);
    } else {
      v.sonarQuality = Math.max(0, v.sonarQuality - 8 * dt);
    }

    if (v.sonarQuality >= 22) {
      v.detected = true;
    } else if (v.sonarQuality < 10) {
      v.detected = false;
    }

    if (v.sonarQuality >= 62) {
      v.classified = true;
    }
  }
}

/**
 * Active Sonar Ping immediately illuminates all underwater and surface contacts within 6.2 km,
 * while broadcasting the submarine's exact position to nearby hostile warships/submarines.
 */
export function applyPlayerActiveSonarPing(
  player: PlayerSubmarineState,
  vessels: WorldVessel[],
): number {
  let illuminatedCount = 0;
  for (const v of vessels) {
    if (v.destroyed) continue;
    const dist = horizontalDistanceMeters(player.position, v.position);
    if (dist <= 6200) {
      v.sonarQuality = 100;
      v.detected = true;
      v.classified = true;
      illuminatedCount++;
    }
    if (dist <= 8500 && (v.category === 'warship' || v.category === 'submarine')) {
      v.aiState = 'attack';
      v.targetHeadingDeg = computeBearingDeg(v.position, player.position);
    }
  }
  return illuminatedCount;
}
