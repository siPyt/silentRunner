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
  PlayerSubmarineState,
  WorldVessel,
} from '@/types/game';

let projectileSeq = 1;

export function spawnPlayerTorpedo(
  player: PlayerSubmarineState,
  target: WorldVessel | null,
  infiniteAmmo: boolean,
  reloadSeconds: number,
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
    headingDeg: player.headingDeg,
    commandedHeadingDeg: heading,
    pitchDeg: 0,
    speedKnots: 54,
    depthMeters: player.depthMeters,
    targetDepthMeters: target ? target.depthMeters + 3 : player.depthMeters,
    wireIntact: true,
    seekerActive: true,
    phase: 'torpedo_run',
    fuelRemainingSec: 95,
    armingDelaySec: 1.6,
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
      if (player.harpoonReserve <= 0) return { projectile: null, reason: 'No Harpoons remaining' };
      player.harpoonReserve -= 1;
    } else {
      if (player.tomahawkReserve <= 0)
        return { projectile: null, reason: 'No Tomahawks remaining' };
      player.tomahawkReserve -= 1;
    }
  }

  player.vlsCooldownSec = 2.2;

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
        y: -player.depthMeters + 3,
        z: player.position.z,
      },
      velocity: { x: 0, y: 18, z: 0 },
      headingDeg: launchBearing,
      commandedHeadingDeg: launchBearing,
      pitchDeg: 85,
      speedKnots: 38,
      depthMeters: Math.max(0, player.depthMeters - 3),
      targetDepthMeters: 0,
      wireIntact: false,
      seekerActive: true,
      phase: isSpaceDomain ? 'sea_skim' : 'underwater_launch',
      fuelRemainingSec: 75,
      armingDelaySec: 1.0,
      damage: weaponType === 'tomahawk_strike' ? 165 : 105,
      exploded: false,
    },
  };
}

export function spawnEnemyTorpedo(
  vessel: WorldVessel,
  player: PlayerSubmarineState,
): ActiveProjectile {
  const bearing = computeBearingDeg(vessel.position, player.position);
  const rad = (bearing * Math.PI) / 180;
  const startDepth = vessel.category === 'submarine' ? vessel.depthMeters : 8;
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
    speedKnots: 47,
    depthMeters: startDepth,
    targetDepthMeters: player.depthMeters,
    wireIntact: false,
    seekerActive: true,
    phase: 'torpedo_run',
    fuelRemainingSec: 70,
    armingDelaySec: 2.2,
    damage: 34,
    exploded: false,
  };
}

/**
 * Steps all active torpedoes and VLS cruise missiles, handling wire-breaks,
 * acoustic decoy seduction, underwater broaching, sea-skimming, and target impacts.
 */
export function stepProjectiles(params: {
  projectiles: ActiveProjectile[];
  player: PlayerSubmarineState;
  vessels: WorldVessel[];
  decoys: AcousticDecoy[];
  invulnerablePlayer: boolean;
  elapsedSec: number;
  dt: number;
}): CombatEvent[] {
  const events: CombatEvent[] = [];
  const { projectiles, player, vessels, decoys, invulnerablePlayer, elapsedSec, dt } = params;

  for (const proj of projectiles) {
    if (proj.exploded) continue;

    proj.fuelRemainingSec -= dt;
    proj.armingDelaySec = Math.max(0, proj.armingDelaySec - dt);
    if (proj.fuelRemainingSec <= 0) {
      proj.exploded = true;
      continue;
    }

    if (proj.weaponType === 'mk48_torpedo') {
      // Wire integrity check for player torpedoes
      if (proj.ownerId === 'player' && proj.wireIntact) {
        if (Math.abs(player.speedKnots) > 25) {
          proj.wireIntact = false;
        }
      }

      // Determine guidance target (decoy seduction check first)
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
        if (horizontalDistanceMeters(proj.position, seducingDecoy.position) < 18) {
          proj.exploded = true;
          seducingDecoy.remainingSec = 0;
          events.push({
            id: `ev-decoy-hit-${elapsedSec}-${proj.id}`,
            timestamp: elapsedSec,
            type: 'explosion_hit',
            position: { ...proj.position },
            magnitude: 0.7,
            message: 'Torpedo seduced and detonated on acoustic decoy!',
            severity: 'success',
          });
          continue;
        }
      } else if (proj.ownerId === 'player') {
        const lockedVessel = vessels.find((v) => v.id === proj.targetId && !v.destroyed);
        if (lockedVessel && (proj.wireIntact || proj.seekerActive)) {
          const distToTarget = horizontalDistanceMeters(proj.position, lockedVessel.position);
          const bearingToTarget = computeBearingDeg(proj.position, lockedVessel.position);
          const coneAngle = Math.abs(shortestAngleDeltaDeg(proj.headingDeg, bearingToTarget));
          if (proj.wireIntact || (distToTarget < 1900 && coneAngle < 75)) {
            desiredHeading = bearingToTarget;
            desiredDepth =
              lockedVessel.category === 'submarine' ? lockedVessel.depthMeters : 4.5;
          }
        }
      } else if (proj.targetId === 'player') {
        const distToPlayer = horizontalDistanceMeters(proj.position, player.position);
        const bearingToPlayer = computeBearingDeg(proj.position, player.position);
        const coneAngle = Math.abs(shortestAngleDeltaDeg(proj.headingDeg, bearingToPlayer));
        const lockRange = player.silentRunning ? 980 : 1750;
        if (distToPlayer < lockRange && coneAngle < 70) {
          desiredHeading = bearingToPlayer;
          desiredDepth = player.depthMeters;
        }
      }

      // Turn & dive torpedo
      const turnRate = 28 * dt;
      const deltaH = shortestAngleDeltaDeg(proj.headingDeg, desiredHeading);
      proj.headingDeg = normalizeHeading(
        proj.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), turnRate),
      );

      const depthDiff = desiredDepth - proj.depthMeters;
      const vertStep = Math.sign(depthDiff) * Math.min(Math.abs(depthDiff), 14 * dt);
      proj.depthMeters = Math.max(2, proj.depthMeters + vertStep);
      proj.position.y = -proj.depthMeters;
      proj.pitchDeg = Math.max(-25, Math.min(25, -depthDiff * 0.9));

      const rad = (proj.headingDeg * Math.PI) / 180;
      const speedMps = proj.speedKnots * KNOTS_TO_WORLD_MPS;
      proj.position.x += Math.sin(rad) * speedMps * dt;
      proj.position.z -= Math.cos(rad) * speedMps * dt;
    } else {
      // VLS Sub-Harpoon / Tactical Tomahawk multi-stage trajectory
      const target = vessels.find((v) => v.id === proj.targetId && !v.destroyed);
      if (proj.phase === 'underwater_launch') {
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
        const rad = (proj.headingDeg * Math.PI) / 180;
        proj.position.x += Math.sin(rad) * 65 * dt;
        proj.position.z -= Math.cos(rad) * 65 * dt;
        if (proj.position.y >= 26) {
          proj.phase = 'sea_skim';
        }
      } else {
        // Sea-skimming cruise & terminal dive
        if (target && target.depthMeters < 10) {
          const bearing = computeBearingDeg(proj.position, target.position);
          const deltaH = shortestAngleDeltaDeg(proj.headingDeg, bearing);
          proj.headingDeg = normalizeHeading(
            proj.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), 48 * dt),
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

    // Impact detection once armed
    if (proj.armingDelaySec > 0) continue;

    if (proj.ownerId === 'player') {
      for (const v of vessels) {
        if (v.destroyed) continue;
        const bp = VESSEL_BLUEPRINTS[v.blueprintId];
        const hitRadius = Math.max(16, bp.lengthMeters * 0.42);
        const horizDist = horizontalDistanceMeters(proj.position, v.position);
        const vertDist = Math.abs(proj.position.y - -v.depthMeters);
        if (horizDist <= hitRadius && vertDist <= 22) {
          proj.exploded = true;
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
              position: { ...v.position },
              magnitude: bp.category === 'carrier' ? 2.1 : 1.5,
              message: `${v.name} (${v.hullNumber}) hull broken — sinking! (+${bp.bountyCredits} CR)`,
              severity: 'success',
            });
          } else {
            events.push({
              id: `ev-hit-${elapsedSec}-${proj.id}`,
              timestamp: elapsedSec,
              type: 'explosion_hit',
              position: { ...proj.position },
              magnitude: 1.15,
              message: `Direct hit on ${v.classified ? v.name : 'Contact'}!`,
              severity: 'info',
            });
          }
          break;
        }
      }
    } else {
      // Enemy torpedo vs Player submarine
      const horizDist = horizontalDistanceMeters(proj.position, player.position);
      const vertDist = Math.abs(proj.position.y - -player.depthMeters);
      if (horizDist <= 20 && vertDist <= 14) {
        proj.exploded = true;
        if (!invulnerablePlayer) {
          player.hullIntegrity = Math.max(0, player.hullIntegrity - proj.damage);
        }
        events.push({
          id: `ev-player-hit-${elapsedSec}-${proj.id}`,
          timestamp: elapsedSec,
          type: 'explosion_hit',
          position: { ...player.position, y: -player.depthMeters },
          magnitude: 1.35,
          message: 'TORPEDO IMPACT ON HULL! Emergency damage control engaged!',
          severity: 'critical',
        });
      }
    }
  }

  return events;
}
