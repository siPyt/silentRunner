import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import {
  KNOTS_TO_WORLD_MPS,
  normalizeHeading,
  shortestAngleDeltaDeg,
} from '@/game/physics';
import {
  computeBearingDeg,
  horizontalDistanceMeters,
  isAcrossThermocline,
} from '@/game/sonar';
import { spawnEnemyTorpedo } from '@/game/weapons';
import type {
  ActiveProjectile,
  CombatEvent,
  PlayerSubmarineState,
  WorldVessel,
} from '@/types/game';

/**
 * Steps AI navigation, threat awareness, active sonar pinging, and ASW torpedo counter-fire
 * for all civilian and military vessels in the world.
 */
export function stepWorldVesselsAi(params: {
  vessels: WorldVessel[];
  player: PlayerSubmarineState;
  projectiles: ActiveProjectile[];
  thermoclineDepthMeters: number;
  aiAggression: 'passive' | 'realistic' | 'hostile';
  isSpaceDomain?: boolean;
  elapsedSec: number;
  dt: number;
}): CombatEvent[] {
  const events: CombatEvent[] = [];
  const {
    vessels,
    player,
    projectiles,
    thermoclineDepthMeters,
    aiAggression,
    isSpaceDomain = false,
    elapsedSec,
    dt,
  } = params;

  for (const v of vessels) {
    const bp = VESSEL_BLUEPRINTS[v.blueprintId];

    // Sinking hull animation progression
    if (v.destroyed || v.aiState === 'sinking') {
      v.sinkingProgress = Math.min(1, v.sinkingProgress + dt * 0.065);
      v.speedKnots = Math.max(0, v.speedKnots - dt * 1.8);
      if (v.category === 'submarine') {
        v.depthMeters += dt * 9.5;
        v.position.y = -v.depthMeters;
      }
      const rad = (v.headingDeg * Math.PI) / 180;
      v.position.x += Math.sin(rad) * v.speedKnots * KNOTS_TO_WORLD_MPS * dt;
      v.position.z -= Math.cos(rad) * v.speedKnots * KNOTS_TO_WORLD_MPS * dt;
      continue;
    }

    v.aiTimerSec -= dt;
    v.fireCooldownSec = Math.max(0, v.fireCooldownSec - dt);
    v.pingCooldownSec = Math.max(0, v.pingCooldownSec - dt);

    const distToPlayer = horizontalDistanceMeters(v.position, player.position);
    const crossLayer = isAcrossThermocline(
      v.depthMeters,
      player.depthMeters,
      thermoclineDepthMeters,
    );

    // Check if enemy vessel detects the player submarine / stealth cruiser:
    // - Space Mode: Phase-Cloak (`player.cloaked`) makes hull optically & gravimetrically undetectable.
    // - Naval Mode: MHD Caterpillar Drive (`player.caterpillarDrive`) eliminates screw cavitation & drops
    //   signature into ambient sea noise so NO enemy passive/active sonar can detect or target you!
    // The moment you open weapon shutters/tubes to fire, stealth drops and enemies lock & return fire!
    const playerStealthed = isSpaceDomain
      ? player.cloaked
      : player.caterpillarDrive ||
        (player.silentRunning && !player.cavitating && player.depthMeters >= 10);

    const playerVisualExposed = isSpaceDomain
      ? !player.cloaked && distToPlayer < 4600
      : !player.caterpillarDrive &&
        (player.depthMeters < 10 || (player.periscopeRaised && distToPlayer < 1600));
    const acousticDetectionRange =
      (player.radiatedNoiseDb - 76) * 58 * (crossLayer ? 0.45 : 1.0);
    const sensesPlayer =
      !playerStealthed &&
      (aiAggression === 'hostile' ||
        (aiAggression === 'realistic' &&
          (playerVisualExposed || distToPlayer < acousticDetectionRange)));

    if (aiAggression !== 'passive') {
      if (v.category === 'civilian') {
        if (!playerStealthed && playerVisualExposed && distToPlayer < 1800) {
          v.aiState = 'evade';
          v.targetHeadingDeg = normalizeHeading(
            computeBearingDeg(player.position, v.position) + 25,
          );
          v.speedKnots = bp.maxSpeedKnots;
        }
      } else {
        // Warships, Carriers & Enemy Submarines
        if (playerStealthed) {
          if (v.aiState === 'attack') {
            v.aiState = 'investigate';
            v.aiTimerSec = 8;
          }
        } else if (sensesPlayer && distToPlayer < 5800) {
          v.aiState = v.category === 'carrier' || !bp.armedWithTorpedoes ? 'evade' : 'attack';
        } else if (v.aiState === 'attack' && distToPlayer > 7200) {
          v.aiState = 'patrol';
        }
      }
    } else {
      v.aiState = 'patrol';
    }

    // Behavior per AI state
    if (v.aiState === 'patrol') {
      v.speedKnots = bp.cruiseSpeedKnots;
      if (v.aiTimerSec <= 0) {
        v.aiTimerSec = 18 + Math.random() * 20;
        v.targetHeadingDeg = normalizeHeading(v.headingDeg + (Math.random() - 0.5) * 28);
      }
    } else if (v.aiState === 'investigate') {
      v.speedKnots = bp.cruiseSpeedKnots * 1.18;
      if (v.aiTimerSec <= 0) {
        v.aiTimerSec = 10;
        v.targetHeadingDeg = computeBearingDeg(v.position, player.position);
      }
    } else if (v.aiState === 'evade') {
      v.speedKnots = bp.maxSpeedKnots;
      v.targetHeadingDeg = normalizeHeading(computeBearingDeg(player.position, v.position) + 20);
    } else if (v.aiState === 'attack') {
      v.speedKnots = Math.min(bp.maxSpeedKnots, bp.cruiseSpeedKnots * 1.32);
      const bearingToSub = computeBearingDeg(v.position, player.position);
      // Maintain standoff ASW firing geometry (~950m - 3400m)
      v.targetHeadingDeg =
        distToPlayer < 780 ? normalizeHeading(bearingToSub + 75) : bearingToSub;

      if (v.category === 'submarine') {
        v.targetDepthMeters = Math.max(45, Math.min(240, player.depthMeters));
      }

      // Periodic hostile Active Sonar Ping
      if (bp.hasActiveSonar && v.pingCooldownSec <= 0 && distToPlayer < 5400) {
        v.pingCooldownSec = 16 + Math.random() * 8;
        v.lastPingTime = elapsedSec;
        events.push({
          id: `ev-enemy-ping-${elapsedSec}-${v.id}`,
          timestamp: elapsedSec,
          type: 'active_ping',
          position: { ...v.position, y: -v.depthMeters },
          message: `ACTIVE SONAR PING detected from ${v.classified ? v.name : 'Hostile Warship'} (${Math.round(distToPlayer)}m)!`,
          severity: 'warning',
        });
      }

      // Launch ASW Torpedo / Orbital Counter-Fire Missile if within range & solution
      if (
        bp.armedWithTorpedoes &&
        v.fireCooldownSec <= 0 &&
        distToPlayer <= 4800 &&
        distToPlayer >= (isSpaceDomain ? 140 : 280) &&
        sensesPlayer
      ) {
        v.fireCooldownSec = 24 + Math.random() * 10;
        const enemyTorp = spawnEnemyTorpedo(v, player, isSpaceDomain);
        projectiles.push(enemyTorp);
        events.push({
          id: `ev-incoming-torp-${elapsedSec}-${enemyTorp.id}`,
          timestamp: elapsedSec,
          type: 'incoming_torpedo',
          position: { ...v.position },
          message: isSpaceDomain
            ? `ALERT! ${v.classified ? v.name : 'Hostile Warship'} launched Quantum Torpedo on intercept!`
            : `CONN, SONAR! Transient — ${v.classified ? v.name : 'Hostile'} launched torpedo in the water!`,
          severity: 'critical',
        });
      }
    }

    // Smooth steering & movement
    const turnRate = (v.category === 'civilian' ? 3.2 : 6.8) * dt;
    const deltaH = shortestAngleDeltaDeg(v.headingDeg, v.targetHeadingDeg);
    v.headingDeg = normalizeHeading(
      v.headingDeg + Math.sign(deltaH) * Math.min(Math.abs(deltaH), turnRate),
    );
    v.rollDeg = -Math.sign(deltaH) * Math.min(6, Math.abs(deltaH) * 0.25);

    if (v.category === 'submarine') {
      const dDiff = v.targetDepthMeters - v.depthMeters;
      v.depthMeters += Math.sign(dDiff) * Math.min(Math.abs(dDiff), 4.5 * dt);
      v.position.y = -v.depthMeters;
    }

    const rad = (v.headingDeg * Math.PI) / 180;
    const moveMps = v.speedKnots * KNOTS_TO_WORLD_MPS;
    v.position.x += Math.sin(rad) * moveMps * dt;
    v.position.z -= Math.cos(rad) * moveMps * dt;
  }

  return events;
}
