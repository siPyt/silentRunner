import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import {
  KNOTS_TO_WORLD_MPS,
  normalizeHeading,
  shortestAngleDeltaDeg,
} from '@/game/physics';
import { computeBearingDeg, horizontalDistanceMeters } from '@/game/sonar';
import type {
  AcousticDecoy,
  ActiveProjectile,
  CombatEvent,
  LandStrikeTarget,
  PlayerSubmarineState,
  Vec3,
  WorldVessel,
} from '@/types/game';

let projectileSeq = 1;

/**
 * Computes the closest point on 3D line segment AB to point P to prevent high-speed
 * missile/torpedo tunneling across frames (especially under 2x/4x time compression).
 */
function closestPointOnSegment(a: Vec3, b: Vec3, p: Vec3): Vec3 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) return a;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq));
  return {
    x: a.x + abx * t,
    y: a.y + aby * t,
    z: a.z + abz * t,
  };
}

/**
 * Finds the best live vessel within the weapon's forward seeker cone when fired
 * without a pre-locked target or when the primary target was already destroyed.
 */
function acquireSeekerTarget(
  proj: ActiveProjectile,
  vessels: WorldVessel[],
  isSpaceDomain: boolean,
  maxRangeMeters: number,
  halfConeDeg: number,
): WorldVessel | null {
  let best: WorldVessel | null = null;
  let bestScore = Infinity;

  for (const v of vessels) {
    if (v.destroyed) continue;
    if (!isSpaceDomain && proj.weaponType !== 'mk48_torpedo') {
      if (v.category === 'submarine' && v.depthMeters > 10) continue;
    }
    const dist = horizontalDistanceMeters(proj.position, v.position);
    if (dist > maxRangeMeters) continue;
    const brg = computeBearingDeg(proj.position, v.position);
    const offBoresight = Math.abs(shortestAngleDeltaDeg(proj.headingDeg, brg));
    if (offBoresight > halfConeDeg) continue;

    const score = dist + offBoresight * 18;
    if (score < bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

export function spawnPlayerTorpedo(
  player: PlayerSubmarineState,
  target: WorldVessel | null,
  infiniteAmmo: boolean,
  reloadSeconds: number,
  isSpaceDomain = false,
): ActiveProjectile | null {
  const readyTube = player.tubes.find((t) => t.ready);
  if (!readyTube) return null;

  if (!infiniteAmmo) {
    if (player.torpedoReserve <= 0) return null;
    player.torpedoReserve -= 1;
    readyTube.ready = false;
    readyTube.reloadRemainingSec = reloadSeconds;
  }

  const heading = target
    ? computeBearingDeg(player.position, target.position)
    : player.headingDeg;
  const bowRad = (player.headingDeg * Math.PI) / 180;

  return {
    id: `proj-torp-${projectileSeq++}`,
    weaponType: 'mk48_torpedo',
    ownerId: 'player',
    targetId: target?.id ?? null,
    position: {
      x: player.position.x + Math.sin(bowRad) * 22,
      y: -player.depthMeters,
      z: player.position.z - Math.cos(bowRad) * 22,
    },
    velocity: { x: 0, y: 0, z: 0 },
    headingDeg: isSpaceDomain ? heading : player.headingDeg,
    commandedHeadingDeg: heading,
    pitchDeg: 0,
    speedKnots: isSpaceDomain ? 76 : 54,
    depthMeters: player.depthMeters,
    targetDepthMeters: target
      ? isSpaceDomain
        ? target.depthMeters
        : target.category === 'submarine'
          ? target.depthMeters
          : 4.5
      : player.depthMeters,
    wireIntact: true,
    seekerActive: true,
    phase: 'torpedo_run',
    fuelRemainingSec: 95,
    armingDelaySec: isSpaceDomain ? 0.55 : 1.4,
    damage: 115,
    exploded: false,
  };
}

export function spawnPlayerVlsMissile(
  player: PlayerSubmarineState,
  weaponType: 'ugm84_harpoon' | 'tomahawk_strike',
  target: WorldVessel | null,
  infiniteAmmo: boolean,
  isSpaceDomain = false,
): { projectile: ActiveProjectile | null; reason?: string } {
  if (!isSpaceDomain && player.depthMeters > 55) {
    return {
      projectile: null,
      reason: 'Ascend above 55m VLS launch depth to fire missiles',
    };
  }
  if (player.vlsCooldownSec > 0) {
    return { projectile: null, reason: 'VLS cell pressurizing' };
  }
  if (!isSpaceDomain && target && target.category === 'submarine' && target.depthMeters > 10) {
    return {
      projectile: null,
      reason: 'Anti-ship missiles cannot hit submerged submarines — use Mk-48 Torpedo',
    };
  }

  if (!infiniteAmmo) {
    if (weaponType === 'ugm84_harpoon') {
      if (player.harpoonReserve <= 0) return { projectile: null, reason: 'No missiles remaining' };
      player.harpoonReserve -= 1;
    } else {
      if (player.tomahawkReserve <= 0)
        return { projectile: null, reason: 'No strike missiles remaining' };
      player.tomahawkReserve -= 1;
    }
  }

  player.vlsCooldownSec = 2.0;

  const launchBearing = target
    ? computeBearingDeg(player.position, target.position)
    : player.headingDeg;

  return {
    projectile: {
      id: `proj-vls-${projectileSeq++}`,
      weaponType,
      ownerId: 'player',
      targetId: target?.id ?? null,
      position: {
        x: player.position.x,
        y: -player.depthMeters + 3.5,
        z: player.position.z,
      },
      velocity: { x: 0, y: 18, z: 0 },
      headingDeg: launchBearing,
      commandedHeadingDeg: launchBearing,
      pitchDeg: isSpaceDomain ? 18 : 85,
      speedKnots: isSpaceDomain ? 185 : 38,
      depthMeters: Math.max(0, player.depthMeters - 3.5),
      targetDepthMeters: target ? target.depthMeters : 0,
      wireIntact: false,
      seekerActive: true,
      phase: isSpaceDomain ? 'sea_skim' : 'underwater_launch',
      fuelRemainingSec: 80,
      armingDelaySec: isSpaceDomain ? 0.45 : 1.0,
      damage: weaponType === 'tomahawk_strike' ? 165 : 105,
      exploded: false,
    },
  };
}

export function spawnPlayerNuclearMissile(params: {
  player: PlayerSubmarineState;
  targetPos: Vec3;
  targetLabel: string;
  targetId: string | null;
  infiniteAmmo: boolean;
  isSpaceDomain: boolean;
}): { projectile: ActiveProjectile | null; reason?: string } {
  const { player, targetPos, targetLabel, targetId, infiniteAmmo, isSpaceDomain } = params;

  if (!isSpaceDomain && player.depthMeters > 68) {
    return {
      projectile: null,
      reason: 'Ascend above 68m SLBM launch depth to fire Trident II D5 nuclear missiles',
    };
  }
  if ((player.nuclearCooldownSec ?? 0) > 0) {
    return { projectile: null, reason: 'SLBM nuclear missile tube pressurizing' };
  }
  if (!infiniteAmmo) {
    if (player.nuclearReserve <= 0) {
      return { projectile: null, reason: 'All Strategic Nuclear Warheads expended' };
    }
    player.nuclearReserve -= 1;
  }

  player.nuclearCooldownSec = 4.0;
  const launchBearing = computeBearingDeg(player.position, targetPos);
  const startPos: Vec3 = {
    x: player.position.x,
    y: -player.depthMeters + 4.2,
    z: player.position.z,
  };
  const horizToTarget = Math.max(
    1,
    Math.hypot(targetPos.x - startPos.x, targetPos.z - startPos.z),
  );
  const directPitchDeg = (Math.atan2(targetPos.y - startPos.y, horizToTarget) * 180) / Math.PI;
  const initialPitchDeg = isSpaceDomain
    ? Math.max(-55, Math.min(65, directPitchDeg + 12))
    : 86;

  return {
    projectile: {
      id: `proj-nuke-${projectileSeq++}`,
      weaponType: 'trident_nuke',
      ownerId: 'player',
      targetId,
      targetPosition: { ...targetPos },
      targetLabel,
      launchOrigin: { ...startPos },
      position: startPos,
      velocity: { x: 0, y: 0, z: 0 }, // velocity.x tracks 0..1 trajectory progress
      headingDeg: launchBearing,
      commandedHeadingDeg: launchBearing,
      pitchDeg: initialPitchDeg,
      speedKnots: isSpaceDomain ? 420 : 52,
      depthMeters: Math.max(0, player.depthMeters - 4.2),
      targetDepthMeters: -targetPos.y,
      wireIntact: false,
      seekerActive: false,
      phase: isSpaceDomain ? 'ballistic_boost' : 'underwater_launch',
      fuelRemainingSec: 120,
      armingDelaySec: 0.4,
      damage: 850,
      exploded: false,
    },
  };
}

export function spawnEnemyTorpedo(
  vessel: WorldVessel,
  player: PlayerSubmarineState,
  isSpaceDomain = false,
): ActiveProjectile {
  const bearing = computeBearingDeg(vessel.position, player.position);
  const rad = (bearing * Math.PI) / 180;
  const startDepth =
    isSpaceDomain || vessel.category === 'submarine' ? vessel.depthMeters : 8;
  return {
    id: `proj-enemy-${projectileSeq++}`,
    weaponType: 'mk48_torpedo',
    ownerId: vessel.id,
    targetId: 'player',
    position: {
      x: vessel.position.x + Math.sin(rad) * 28,
      y: -startDepth,
      z: vessel.position.z - Math.cos(rad) * 28,
    },
    velocity: { x: 0, y: 0, z: 0 },
    headingDeg: bearing,
    commandedHeadingDeg: bearing,
    pitchDeg: 0,
    speedKnots: isSpaceDomain ? 58 : 47,
    depthMeters: startDepth,
    targetDepthMeters: player.depthMeters,
    wireIntact: false,
    seekerActive: true,
    phase: 'torpedo_run',
    fuelRemainingSec: 70,
    armingDelaySec: 2.0,
    damage: 34,
    exploded: false,
  };
}

/**
 * Steps all active torpedoes and VLS cruise missiles, handling wire-breaks,
 * acoustic/ECM decoy seduction, underwater broaching, 3D orbital vector homing in space,
 * sea-skimming in naval oceans, and swept segment impact detection.
 */
export function stepProjectiles(params: {
  projectiles: ActiveProjectile[];
  player: PlayerSubmarineState;
  vessels: WorldVessel[];
  landTargets?: LandStrikeTarget[];
  decoys: AcousticDecoy[];
  invulnerablePlayer: boolean;
  isSpaceDomain?: boolean;
  elapsedSec: number;
  dt: number;
}): CombatEvent[] {
  const events: CombatEvent[] = [];
  const {
    projectiles,
    player,
    vessels,
    landTargets = [],
    decoys,
    invulnerablePlayer,
    isSpaceDomain = false,
    elapsedSec,
    dt,
  } = params;

  for (const proj of projectiles) {
    if (proj.exploded) continue;

    proj.fuelRemainingSec -= dt;
    proj.armingDelaySec = Math.max(0, proj.armingDelaySec - dt);
    if (proj.fuelRemainingSec <= 0) {
      proj.exploded = true;
      continue;
    }

    const prevPos: Vec3 = {
      x: proj.position.x,
      y: proj.position.y,
      z: proj.position.z,
    };

    if (proj.weaponType === 'trident_nuke') {
      // Strategic Nuclear Ballistic Missile (UGM-133 Trident II D5 SLBM / Planet-Cracker MIRV)
      // If targeting a live fleet vessel instead of a fixed mainland/moon site, dynamically update aimpoint
      const liveShipTarget = vessels.find((v) => v.id === proj.targetId && !v.destroyed);
      if (liveShipTarget) {
        proj.targetPosition = {
          x: liveShipTarget.position.x,
          y: -liveShipTarget.depthMeters,
          z: liveShipTarget.position.z,
        };
      }
      const dest = proj.targetPosition ?? { x: proj.position.x, y: 0, z: proj.position.z - 2500 };

      if (!isSpaceDomain && proj.phase === 'underwater_launch') {
        proj.position.y += 32 * dt;
        proj.depthMeters = Math.max(0, -proj.position.y);
        proj.pitchDeg = 88;
        if (proj.position.y >= 0) {
          proj.phase = 'ballistic_boost';
          proj.speedKnots = 420;
          proj.launchOrigin = { x: proj.position.x, y: 0, z: proj.position.z };
          proj.velocity.x = 0;
          events.push({
            id: `ev-nuke-broach-${elapsedSec}-${proj.id}`,
            timestamp: elapsedSec,
            type: 'missile_broach',
            position: { x: proj.position.x, y: 0, z: proj.position.z },
            message: '☢ TRIDENT II D5 SLBM BROACHED OCEAN — SOLID BOOSTER IGNITED!',
            severity: 'critical',
          });
        }
        continue;
      }

      const origin = proj.launchOrigin ?? prevPos;
      const chordDist = Math.max(
        180,
        Math.hypot(dest.x - origin.x, dest.y - origin.y, dest.z - origin.z),
      );

      // In Space Mode, fly a sleek 3D orbital boost-cruise vector (gentle dorsal VLS clearance loft, no Earth-gravity parabola!)
      const progressRate = isSpaceDomain
        ? 1 / Math.max(2.4, Math.min(5.0, chordDist / 780))
        : 520 / chordDist;
      const nextU = Math.min(1.0, proj.velocity.x + progressRate * dt);
      proj.velocity.x = nextU;

      const arcPeak = isSpaceDomain
        ? Math.min(85, chordDist * 0.035)
        : Math.min(960, Math.max(320, chordDist * 0.23));
      const arcLift = 4 * nextU * (1 - nextU) * arcPeak;

      const nextX = origin.x + (dest.x - origin.x) * nextU;
      const nextY = origin.y + (dest.y - origin.y) * nextU + arcLift;
      const nextZ = origin.z + (dest.z - origin.z) * nextU;

      const stepDx = nextX - prevPos.x;
      const stepDy = nextY - prevPos.y;
      const stepDz = nextZ - prevPos.z;
      const stepHoriz = Math.hypot(stepDx, stepDz);

      if (stepHoriz > 0.001) {
        proj.headingDeg = normalizeHeading((Math.atan2(stepDx, -stepDz) * 180) / Math.PI);
      }
      proj.pitchDeg = Math.max(-78, Math.min(82, (Math.atan2(stepDy, Math.max(0.1, stepHoriz)) * 180) / Math.PI));
      proj.position.x = nextX;
      proj.position.y = nextY;
      proj.position.z = nextZ;
      proj.depthMeters = -nextY;

      if (nextU >= 0.52 && proj.phase === 'ballistic_boost') {
        proj.phase = 'mirv_reentry';
      }

      if (nextU >= 1.0) {
        proj.exploded = true;
        proj.position = { ...dest };

        // 1. Check Strategic Mainland / Moon / Earth Colony Strike Target
        const hitLand = landTargets.find((lt) => lt.id === proj.targetId);
        if (hitLand) {
          hitLand.destroyed = true;
          hitLand.hitCount += 1;
        }

        // 2. Massive 850m AoE Thermonuclear Shockwave & EMP against all vessels in blast zone!
        const blastRadius = 850;
        let collateralSunk = 0;
        for (const v of vessels) {
          if (v.destroyed) continue;
          const vCenter: Vec3 = { x: v.position.x, y: -v.depthMeters, z: v.position.z };
          const d3d = Math.hypot(vCenter.x - dest.x, vCenter.y - dest.y, vCenter.z - dest.z);
          if (d3d <= blastRadius) {
            const dmg = Math.round(proj.damage * (1 - (d3d / (blastRadius + 150)) * 0.65));
            v.hull = Math.max(0, v.hull - dmg);
            v.detected = true;
            v.classified = true;
            v.sonarQuality = 100;
            if (v.hull <= 0 && v.aiState !== 'sinking') {
              v.aiState = 'sinking';
              v.destroyed = true;
              v.speedKnots *= 0.15;
              collateralSunk++;
            }
          }
        }

        const label = proj.targetLabel ?? hitLand?.name ?? 'STRATEGIC TARGET';
        const extraNote =
          collateralSunk > 0 ? ` (${collateralSunk} nearby warship(s) vaporized!)` : '';

        events.push({
          id: `ev-nuke-det-${elapsedSec}-${proj.id}`,
          timestamp: elapsedSec,
          type: 'nuclear_detonation',
          position: { ...dest },
          magnitude: 4.8,
          message: `☢ THERMONUCLEAR DETONATION ON ${label.toUpperCase()}!${extraNote}`,
          severity: 'critical',
        });
      }
      continue;
    }

    if (proj.weaponType === 'mk48_torpedo') {
      // Wire integrity check for player torpedoes (optical/quantum tether)
      if (proj.ownerId === 'player' && proj.wireIntact) {
        if (Math.abs(player.speedKnots) > (isSpaceDomain ? 32 : 25)) {
          proj.wireIntact = false;
        }
      }

      let desiredHeading = proj.commandedHeadingDeg;
      let desiredDepth = proj.targetDepthMeters;

      const seducingDecoy = decoys.find((d) => {
        if (d.ownerId === proj.ownerId) return false;
        const dist = horizontalDistanceMeters(proj.position, d.position);
        if (dist > 950) return false;
        const angleToDecoy = Math.abs(
          shortestAngleDeltaDeg(proj.headingDeg, computeBearingDeg(proj.position, d.position)),
        );
        return angleToDecoy <= 65;
      });

      if (seducingDecoy) {
        desiredHeading = computeBearingDeg(proj.position, seducingDecoy.position);
        desiredDepth = seducingDecoy.depthMeters;
        if (horizontalDistanceMeters(proj.position, seducingDecoy.position) < 20) {
          proj.exploded = true;
          seducingDecoy.remainingSec = 0;
          events.push({
            id: `ev-decoy-hit-${elapsedSec}-${proj.id}`,
            timestamp: elapsedSec,
            type: 'explosion_hit',
            position: { ...proj.position },
            magnitude: 0.7,
            message: isSpaceDomain
              ? 'Torpedo seduced and detonated on holographic ECM decoy!'
              : 'Torpedo seduced and detonated on acoustic decoy!',
            severity: 'success',
          });
          continue;
        }
      } else if (proj.ownerId === 'player') {
        let lockedVessel = vessels.find((v) => v.id === proj.targetId && !v.destroyed) ?? null;
        if (!lockedVessel && proj.seekerActive) {
          lockedVessel = acquireSeekerTarget(proj, vessels, isSpaceDomain, 3200, 75);
          if (lockedVessel) {
            proj.targetId = lockedVessel.id;
          }
        }
        if (lockedVessel && (proj.wireIntact || proj.seekerActive)) {
          const distToTarget = horizontalDistanceMeters(proj.position, lockedVessel.position);
          const bearingToTarget = computeBearingDeg(proj.position, lockedVessel.position);
          const coneAngle = Math.abs(shortestAngleDeltaDeg(proj.headingDeg, bearingToTarget));
          if (proj.wireIntact || isSpaceDomain || (distToTarget < 2400 && coneAngle < 85)) {
            desiredHeading = bearingToTarget;
            desiredDepth = isSpaceDomain
              ? lockedVessel.depthMeters
              : lockedVessel.category === 'submarine'
                ? lockedVessel.depthMeters
                : 4.5;
            proj.targetDepthMeters = desiredDepth;
          }
        }
      } else if (proj.targetId === 'player') {
        const playerStealthed = isSpaceDomain
          ? player.cloaked
          : player.caterpillarDrive || player.silentRunning;
        if (playerStealthed) {
          // Player re-engaged Phase-Cloak (Space) or MHD Caterpillar Drive (Naval) in time!
          // Incoming missile/torpedo loses sensor/sonar guidance lock & veers harmlessly away!
          proj.targetId = null;
          proj.seekerActive = false;
          proj.commandedHeadingDeg = normalizeHeading(proj.headingDeg + 28);
          desiredHeading = proj.commandedHeadingDeg;
          desiredDepth = Math.max(4, proj.depthMeters - 22);
          events.push({
            id: `ev-cloak-evade-${elapsedSec}-${proj.id}`,
            timestamp: elapsedSec,
            type: 'radio_message',
            position: { ...proj.position },
            message: isSpaceDomain
              ? '⚡ PHASE-CLOAK EVASION! Incoming hostile missile lost sensor lock and veered wide!'
              : '🔇 CATERPILLAR MHD EVASION! Incoming hostile torpedo lost acoustic sonar lock and veered wide!',
            severity: 'success',
          });
        } else {
          const distToPlayer = horizontalDistanceMeters(proj.position, player.position);
          const bearingToPlayer = computeBearingDeg(proj.position, player.position);
          const coneAngle = Math.abs(shortestAngleDeltaDeg(proj.headingDeg, bearingToPlayer));
          const lockRange = player.silentRunning ? 1100 : 3800;
          if (distToPlayer < lockRange && coneAngle < 95) {
            desiredHeading = bearingToPlayer;
            desiredDepth = player.depthMeters;
          }
        }
      }

      const speedMps = proj.speedKnots * KNOTS_TO_WORLD_MPS;
      const turnRate = (isSpaceDomain ? 62 : 30) * dt;
      const deltaH = shortestAngleDeltaDeg(proj.headingDeg, desiredHeading);
      proj.headingDeg = normalizeHeading(
        proj.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), turnRate),
      );

      if (isSpaceDomain) {
        // True 3D zero-gravity vector pursuit so Quantum Torpedoes hit targets at ANY orbital altitude
        const locked =
          proj.ownerId === 'player'
            ? vessels.find((v) => v.id === proj.targetId && !v.destroyed)
            : player;
        const targetY = -desiredDepth;
        const dy = targetY - proj.position.y;
        const horizDist = locked
          ? Math.max(1, horizontalDistanceMeters(proj.position, locked.position))
          : 120;
        const pitchRad = Math.atan2(dy, horizDist);
        proj.pitchDeg = Math.max(-55, Math.min(55, (pitchRad * 180) / Math.PI));

        const rad = (proj.headingDeg * Math.PI) / 180;
        const horizSpeed = Math.cos(pitchRad) * speedMps;
        proj.position.x += Math.sin(rad) * horizSpeed * dt;
        proj.position.z -= Math.cos(rad) * horizSpeed * dt;
        proj.position.y += Math.sin(pitchRad) * speedMps * dt;
        proj.depthMeters = -proj.position.y;
      } else {
        const depthDiff = desiredDepth - proj.depthMeters;
        const vertStep = Math.sign(depthDiff) * Math.min(Math.abs(depthDiff), 18 * dt);
        proj.depthMeters = Math.max(2, proj.depthMeters + vertStep);
        proj.position.y = -proj.depthMeters;
        proj.pitchDeg = Math.max(-25, Math.min(25, -depthDiff * 0.9));

        const rad = (proj.headingDeg * Math.PI) / 180;
        proj.position.x += Math.sin(rad) * speedMps * dt;
        proj.position.z -= Math.cos(rad) * speedMps * dt;
      }
    } else {
      // VLS Missiles: Naval Sub-Harpoon/Tomahawk vs. Space Hyper-Dart/Nova-9
      let target = vessels.find((v) => v.id === proj.targetId && !v.destroyed) ?? null;
      if (!target && proj.seekerActive) {
        target = acquireSeekerTarget(proj, vessels, isSpaceDomain, 5500, 80);
        if (target) {
          proj.targetId = target.id;
        }
      }

      if (isSpaceDomain) {
        // Space VLS Missile: Full 3D hypersonic orbital homing directly into target starship hull!
        const missileMps = proj.weaponType === 'tomahawk_strike' ? 168 : 190;
        let pitchRad = 0;

        if (target) {
          const bearing = computeBearingDeg(proj.position, target.position);
          const deltaH = shortestAngleDeltaDeg(proj.headingDeg, bearing);
          const turnRate = 95 * dt;
          proj.headingDeg = normalizeHeading(
            proj.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), turnRate),
          );

          const horizDist = Math.max(1, horizontalDistanceMeters(proj.position, target.position));
          const targetY = -target.depthMeters;
          const dy = targetY - proj.position.y;
          pitchRad = Math.atan2(dy, horizDist);
          if (horizDist < 260) {
            proj.phase = 'terminal_dive';
          }
        }

        proj.pitchDeg = Math.max(-65, Math.min(65, (pitchRad * 180) / Math.PI));
        const rad = (proj.headingDeg * Math.PI) / 180;
        const horizSpeed = Math.cos(pitchRad) * missileMps;
        proj.position.x += Math.sin(rad) * horizSpeed * dt;
        proj.position.z -= Math.cos(rad) * horizSpeed * dt;
        proj.position.y += Math.sin(pitchRad) * missileMps * dt;
        proj.depthMeters = -proj.position.y;
      } else if (proj.phase === 'underwater_launch') {
        proj.position.y += 26 * dt;
        proj.depthMeters = Math.max(0, -proj.position.y);
        proj.pitchDeg = 84;
        if (proj.position.y >= 0) {
          proj.phase = 'broach_climb';
          proj.speedKnots = 175;
          events.push({
            id: `ev-broach-${elapsedSec}-${proj.id}`,
            timestamp: elapsedSec,
            type: 'missile_broach',
            position: { x: proj.position.x, y: 0, z: proj.position.z },
            message:
              proj.weaponType === 'tomahawk_strike'
                ? 'VLS Tomahawk breached surface — booster ignited!'
                : 'UGM-84 Sub-Harpoon breached surface — sea-skimming!',
            severity: 'info',
          });
        }
      } else if (proj.phase === 'broach_climb') {
        proj.position.y += 32 * dt;
        proj.pitchDeg = 35;
        if (target && target.depthMeters < 10) {
          const bearing = computeBearingDeg(proj.position, target.position);
          const deltaH = shortestAngleDeltaDeg(proj.headingDeg, bearing);
          proj.headingDeg = normalizeHeading(
            proj.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), 55 * dt),
          );
        }
        const rad = (proj.headingDeg * Math.PI) / 180;
        proj.position.x += Math.sin(rad) * 65 * dt;
        proj.position.z -= Math.cos(rad) * 65 * dt;
        if (proj.position.y >= 26) {
          proj.phase = 'sea_skim';
        }
      } else {
        // Naval sea-skimming cruise & terminal dive
        if (target && target.depthMeters < 10) {
          const bearing = computeBearingDeg(proj.position, target.position);
          const deltaH = shortestAngleDeltaDeg(proj.headingDeg, bearing);
          proj.headingDeg = normalizeHeading(
            proj.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), 60 * dt),
          );
          const dist = horizontalDistanceMeters(proj.position, target.position);
          if (dist < 240) {
            proj.phase = 'terminal_dive';
          }
        }
        const cruiseAlt = proj.phase === 'terminal_dive' ? 3.5 : 10.5;
        const altDiff = cruiseAlt - proj.position.y;
        proj.position.y += Math.sign(altDiff) * Math.min(Math.abs(altDiff), 38 * dt);
        proj.pitchDeg = proj.phase === 'terminal_dive' ? -14 : 0;

        const rad = (proj.headingDeg * Math.PI) / 180;
        const missileMps = 148;
        proj.position.x += Math.sin(rad) * missileMps * dt;
        proj.position.z -= Math.cos(rad) * missileMps * dt;
      }
    }

    // Impact detection once armed (swept 3D segment check prevents tunneling)
    if (proj.armingDelaySec > 0) continue;

    if (proj.ownerId === 'player') {
      for (const v of vessels) {
        if (v.destroyed) continue;
        const bp = VESSEL_BLUEPRINTS[v.blueprintId];
        const vCenter: Vec3 = { x: v.position.x, y: -v.depthMeters, z: v.position.z };
        const closest = closestPointOnSegment(prevPos, proj.position, vCenter);
        const hitRadius = Math.max(isSpaceDomain ? 24 : 18, bp.lengthMeters * 0.45);
        const horizDist = Math.hypot(closest.x - vCenter.x, closest.z - vCenter.z);
        const vertDist = Math.abs(closest.y - vCenter.y);
        const vertTolerance = isSpaceDomain ? 28 : 22;

        if (horizDist <= hitRadius && vertDist <= vertTolerance) {
          proj.exploded = true;
          proj.position = { ...closest };
          v.hull = Math.max(0, v.hull - proj.damage);
          v.detected = true;
          v.classified = true;
          v.sonarQuality = 100;

          if (v.hull <= 0 && v.aiState !== 'sinking') {
            v.aiState = 'sinking';
            v.destroyed = true;
            v.speedKnots *= 0.25;
            events.push({
              id: `ev-sunk-${elapsedSec}-${v.id}`,
              timestamp: elapsedSec,
              type: 'vessel_sunk',
              position: { ...vCenter },
              magnitude: bp.category === 'carrier' ? 2.1 : 1.5,
              message: isSpaceDomain
                ? `${v.name} (${v.hullNumber}) reactor core breached — hulk neutralized! (+${bp.bountyCredits} CR)`
                : `${v.name} (${v.hullNumber}) hull broken — sinking! (+${bp.bountyCredits} CR)`,
              severity: 'success',
            });
          } else {
            events.push({
              id: `ev-hit-${elapsedSec}-${proj.id}`,
              timestamp: elapsedSec,
              type: 'explosion_hit',
              position: { ...closest },
              magnitude: 1.15,
              message: `Direct hit on ${v.classified ? v.name : 'Contact'}!`,
              severity: 'info',
            });
          }
          break;
        }
      }
    } else {
      // Enemy torpedo/missile vs Player: if player re-engaged Phase-Cloak (Space) or MHD Caterpillar Drive (Naval) in time, hostile weapons CANNOT hit!
      const playerStealthed = isSpaceDomain
        ? player.cloaked
        : player.caterpillarDrive || player.silentRunning;
      if (playerStealthed) continue;
      const pCenter: Vec3 = { x: player.position.x, y: -player.depthMeters, z: player.position.z };
      const closest = closestPointOnSegment(prevPos, proj.position, pCenter);
      const horizDist = Math.hypot(closest.x - pCenter.x, closest.z - pCenter.z);
      const vertDist = Math.abs(closest.y - pCenter.y);
      if (horizDist <= 20 && vertDist <= 16) {
        proj.exploded = true;
        proj.position = { ...closest };
        if (!invulnerablePlayer) {
          player.hullIntegrity = Math.max(0, player.hullIntegrity - proj.damage);
        }
        events.push({
          id: `ev-player-hit-${elapsedSec}-${proj.id}`,
          timestamp: elapsedSec,
          type: 'explosion_hit',
          position: { ...pCenter },
          magnitude: 1.35,
          message: isSpaceDomain
            ? 'QUANTUM TORPEDO IMPACT ON HULL! Emergency damage control engaged!'
            : 'TORPEDO IMPACT ON HULL! Emergency damage control engaged!',
          severity: 'critical',
        });
      }
    }
  }

  return events;
}
