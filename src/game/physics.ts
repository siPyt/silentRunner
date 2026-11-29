import type { EffectiveSubStats } from '@/game/data/submarines';
import type {
  PlayerSubmarineState,
  SubmarineBlueprint,
  ThrottleSetting,
} from '@/types/game';

/** 1 Knot = 0.514444 m/s, scaled slightly (1.45x) for responsive mobile tactical pacing */
export const KNOTS_TO_WORLD_MPS = 0.75;

const THROTTLE_RATIOS: Record<ThrottleSetting, number> = {
  BACK_FULL: -0.35,
  ALL_STOP: 0,
  AHEAD_1_3: 0.24,
  AHEAD_2_3: 0.48,
  AHEAD_STD: 0.68,
  AHEAD_FULL: 0.86,
  FLANK: 1.0,
};

export const THROTTLE_ORDER: ThrottleSetting[] = [
  'BACK_FULL',
  'ALL_STOP',
  'AHEAD_1_3',
  'AHEAD_2_3',
  'AHEAD_STD',
  'AHEAD_FULL',
  'FLANK',
];

export function normalizeHeading(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  const diff = ((toDeg - fromDeg + 540) % 360) - 180;
  return diff;
}

/**
 * Calculates depth-dependent cavitation speed threshold in knots.
 * Hydrostatic pressure increases with depth, allowing higher RPM before propeller cavitation bubbles form.
 */
export function getCavitationThresholdKnots(
  depthMeters: number,
  cavitationBonusKnots = 0,
): number {
  return 11.5 + Math.max(0, depthMeters) * 0.068 + cavitationBonusKnots;
}

export function computeTargetSpeedForThrottle(
  throttle: ThrottleSetting,
  maxSpeedKnots: number,
  silentRunning: boolean,
): number {
  const effectiveThrottle =
    silentRunning &&
    (throttle === 'AHEAD_2_3' ||
      throttle === 'AHEAD_STD' ||
      throttle === 'AHEAD_FULL' ||
      throttle === 'FLANK')
      ? 'AHEAD_1_3'
      : throttle;
  return THROTTLE_RATIOS[effectiveThrottle] * maxSpeedKnots;
}

/**
 * Advances submarine hydrodynamics, depth/pitch planes, cavitation, and crush-depth hull stress.
 */
export function stepPlayerSubmarinePhysics(
  sub: PlayerSubmarineState,
  blueprint: SubmarineBlueprint,
  stats: EffectiveSubStats,
  seaFloorDepthMeters: number,
  invulnerable: boolean,
  dt: number,
): { crushDamageTaken: number } {
  // 1. Speed & propulsion acceleration
  // Note: Traditional Silent Running caps conventional screw RPM to AHEAD 1/3, whereas
  // Red October-style MHD Caterpillar Drive decouples the main screw and jets water silently
  // through internal superconducting tunnels up to ~80% flank speed with zero cavitation!
  if (sub.caterpillarDrive) {
    const rawTarget = computeTargetSpeedForThrottle(sub.throttle, stats.maxSpeedKnots, false);
    const mhdMaxSpeed = stats.maxSpeedKnots * 0.82;
    sub.targetSpeedKnots = Math.max(-stats.maxSpeedKnots * 0.3, Math.min(mhdMaxSpeed, rawTarget));
  } else {
    sub.targetSpeedKnots = computeTargetSpeedForThrottle(
      sub.throttle,
      stats.maxSpeedKnots,
      sub.silentRunning,
    );
  }
  const accelRate = sub.targetSpeedKnots > sub.speedKnots ? 2.6 : 3.4;
  const speedDiff = sub.targetSpeedKnots - sub.speedKnots;
  if (Math.abs(speedDiff) <= accelRate * dt) {
    sub.speedKnots = sub.targetSpeedKnots;
  } else {
    sub.speedKnots += Math.sign(speedDiff) * accelRate * dt;
  }

  // 2. Rudder / Heading hydrodynamics
  const flowFactor = Math.max(0.22, Math.min(1.15, Math.abs(sub.speedKnots) / 16));
  const maxTurnDegPerSec = 9.5 * flowFactor;

  if (Math.abs(sub.rudderInput) > 0.04) {
    const turnDelta = sub.rudderInput * maxTurnDegPerSec * dt;
    sub.headingDeg = normalizeHeading(sub.headingDeg + turnDelta);
    sub.targetHeadingDeg = sub.headingDeg;
    sub.rollDeg = lerpNumber(sub.rollDeg, -sub.rudderInput * 11 * flowFactor, Math.min(1, dt * 3));
  } else {
    const headingDelta = shortestAngleDeltaDeg(sub.headingDeg, sub.targetHeadingDeg);
    if (Math.abs(headingDelta) > 0.25) {
      const clampedTurn =
        Math.sign(headingDelta) * Math.min(Math.abs(headingDelta), maxTurnDegPerSec * dt);
      sub.headingDeg = normalizeHeading(sub.headingDeg + clampedTurn);
      sub.rollDeg = lerpNumber(
        sub.rollDeg,
        -Math.sign(headingDelta) * 8 * flowFactor,
        Math.min(1, dt * 3),
      );
    } else {
      sub.headingDeg = normalizeHeading(sub.targetHeadingDeg);
      sub.rollDeg = lerpNumber(sub.rollDeg, 0, Math.min(1, dt * 2.5));
    }
  }

  // 3. Dive Planes & Depth change
  const maxSafeFloor = Math.max(40, seaFloorDepthMeters - 12);
  sub.targetDepthMeters = Math.max(0, Math.min(maxSafeFloor, sub.targetDepthMeters));

  const depthError = sub.targetDepthMeters - sub.depthMeters; // + means diving deeper
  const desiredPitchDeg = Math.max(-24, Math.min(24, -depthError * 0.48));
  sub.pitchDeg = lerpNumber(sub.pitchDeg, desiredPitchDeg, Math.min(1, dt * 2.2));

  // Vertical rate combines hydrodynamic plane lift + ballast trim (allows slow vertical change even at ALL_STOP)
  const ballastRateMps = Math.max(-2.6, Math.min(2.6, depthError * 0.28));
  const planeLiftMps =
    -Math.sin((sub.pitchDeg * Math.PI) / 180) * Math.abs(sub.speedKnots) * KNOTS_TO_WORLD_MPS * 0.55;
  const verticalDiveMps = ballastRateMps + planeLiftMps;

  sub.depthMeters = Math.max(0, Math.min(maxSafeFloor, sub.depthMeters + verticalDiveMps * dt));
  sub.position.y = -sub.depthMeters;

  // Auto-retract periscope if diving past safe periscope depth (23m)
  if (sub.depthMeters > 23 && sub.periscopeRaised) {
    sub.periscopeRaised = false;
  }

  // 4. Horizontal translation (Three.js right-handed naval: 0 deg = -Z North, 90 deg = +X East)
  const headingRad = (sub.headingDeg * Math.PI) / 180;
  const forwardMps = sub.speedKnots * KNOTS_TO_WORLD_MPS;
  sub.position.x += Math.sin(headingRad) * forwardMps * dt;
  sub.position.z -= Math.cos(headingRad) * forwardMps * dt;

  // 5. Indefinite Space Phase-Cloak / Naval MHD Caterpillar Drive (never wears off unless firing weapons!)
  sub.cloakEnergyPct = 100;
  sub.cloakCooldownSec = Math.max(0, (sub.cloakCooldownSec ?? 0) - dt);

  const cavThreshold = getCavitationThresholdKnots(sub.depthMeters, stats.cavitationBonusKnots);
  // MHD Caterpillar Drive decouples external propeller blades -> ZERO cavitation bubbles!
  sub.cavitating = sub.caterpillarDrive ? false : Math.abs(sub.speedKnots) > cavThreshold;

  const machineryQuietBonus =
    (sub.silentRunning ? -7 : 0) +
    (sub.caterpillarDrive ? -34 : 0) +
    (sub.cloaked ? -26 : 0);
  const speedNoise = sub.caterpillarDrive
    ? Math.min(3.5, Math.abs(sub.speedKnots) * 0.12)
    : Math.pow(Math.abs(sub.speedKnots), 1.32) * 0.68;
  const cavitationPenalty = sub.cavitating ? 28 : 0;
  sub.radiatedNoiseDb = Math.max(
    48,
    Math.round(stats.baseNoiseDb + machineryQuietBonus + speedNoise + cavitationPenalty),
  );

  // 6. Crush Depth Hydrostatic Hull Stress
  let crushDamageTaken = 0;
  if (sub.depthMeters > blueprint.testDepthMeters && !invulnerable) {
    const excessRatio =
      (sub.depthMeters - blueprint.testDepthMeters) /
      Math.max(1, blueprint.crushDepthMeters - blueprint.testDepthMeters);
    crushDamageTaken = (1.8 + excessRatio * 14.0) * dt;
    sub.hullIntegrity = Math.max(0, sub.hullIntegrity - crushDamageTaken);
  }

  // 7. Cooldowns & Torpedo Tube Reloads
  sub.vlsCooldownSec = Math.max(0, sub.vlsCooldownSec - dt);
  sub.nuclearCooldownSec = Math.max(0, (sub.nuclearCooldownSec ?? 0) - dt);
  sub.decoyCooldownSec = Math.max(0, sub.decoyCooldownSec - dt);
  sub.activePingCooldownSec = Math.max(0, sub.activePingCooldownSec - dt);

  for (const tube of sub.tubes) {
    if (!tube.ready && sub.torpedoReserve > 0) {
      tube.reloadRemainingSec = Math.max(0, tube.reloadRemainingSec - dt);
      if (tube.reloadRemainingSec === 0) {
        tube.ready = true;
      }
    }
  }

  return { crushDamageTaken };
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
