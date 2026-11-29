import { stepWorldVesselsAi } from '@/game/ai';
import {
  SOLAR_SYSTEM_SECTORS,
  SOLAR_WAR_MISSIONS,
  SPACE_VESSEL_NAMES,
} from '@/game/data/solarSystem';
import {
  getEffectiveSubStats,
  SUBMARINE_BLUEPRINTS,
  type EffectiveSubStats,
} from '@/game/data/submarines';
import { THEATER_SECTORS, WW3_MISSIONS } from '@/game/data/theatersAndMissions';
import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import {
  buildDynamicSectorForLatLon,
  createInitialGlobalConvoys,
  formatNavalLatLon,
  geographicBearingDeg,
  haversineDistanceKm,
  isCoordinateOnLand,
  SECTOR_INITIAL_COORDS,
  snapToNavigableOcean,
} from '@/game/data/worldGlobeData';
import {
  normalizeHeading,
  stepPlayerSubmarinePhysics,
  THROTTLE_ORDER,
} from '@/game/physics';
import {
  applyPlayerActiveSonarPing,
  computeBearingDeg,
  horizontalDistanceMeters,
  updatePlayerSonarContacts,
} from '@/game/sonar';
import {
  spawnPlayerNuclearMissile,
  spawnPlayerTorpedo,
  spawnPlayerVlsMissile,
  stepProjectiles,
} from '@/game/weapons';
import type {
  ActiveProjectile,
  ActiveTacticalOrder,
  CombatEvent,
  DefconLevel,
  GameMode,
  GlobalConvoyContact,
  MissionObjective,
  PlayerSubmarineState,
  SubmarineClassId,
  SubmarineUpgrades,
  TheaterDomain,
  ThrottleSetting,
  TimeOfDay,
  VesselBlueprintId,
  WorldGlobeState,
  WorldSnapshot,
  WorldVessel,
} from '@/types/game';

const AUTH_PHONETICS = [
  'FOXTROT',
  'DELTA',
  'ZULU',
  'SIERRA',
  'YANKEE',
  'VICTOR',
  'KILO',
  'OMEGA',
] as const;

const HVT_NAVAL_CARGO_MANIFESTS: Array<{
  bp: VesselBlueprintId;
  name: string;
  hull: string;
  cargo: string;
}> = [
  {
    bp: 'container_ship',
    name: 'MV Severnaya Dvina',
    hull: 'CNT-409',
    cargo: 'weapons-grade gas centrifuges & solid-fuel boosters',
  },
  {
    bp: 'supertanker',
    name: 'MT Volgograd Meridian',
    hull: 'VLCC-882',
    cargo: 'classified Northern Fleet replenishment bunker crude',
  },
  {
    bp: 'lng_carrier',
    name: 'MV Kronstadt Cryo',
    hull: 'LNG-317',
    cargo: 'pressurized tritium & liquid deuterium warhead stock',
  },
  {
    bp: 'troop_transport',
    name: 'RFS Nikopol',
    hull: 'LPD-514',
    cargo: 'mechanized naval spetsnaz brigade & mobile SAM battery',
  },
];

const HVT_SPACE_CARGO_MANIFESTS: Array<{
  bp: VesselBlueprintId;
  name: string;
  hull: string;
  cargo: string;
}> = [
  {
    bp: 'container_ship',
    name: 'CSV Kronos Heavy Haul',
    hull: 'ORB-914',
    cargo: 'refined Jovian Helium-3 & orbital railgun capacitor banks',
  },
  {
    bp: 'supertanker',
    name: 'CSV Ganymede Sovereign',
    hull: 'CRYO-507',
    cargo: 'magnetic-bottle antimatter propellant cores',
  },
  {
    bp: 'lng_carrier',
    name: 'CSV Enceladus Meridian',
    hull: 'CRYO-628',
    cargo: 'weapons-grade lithium-deuteride fusion warhead stages',
  },
  {
    bp: 'troop_transport',
    name: 'MCRV Valiant Drop-Carrier',
    hull: 'LPD-771',
    cargo: 'orbital drop-marine shock battalion & point-defense grid',
  },
];

let vesselSeq = 100;

const MERCHANT_SHIP_NAMES = [
  'MV Atlantic Horizon',
  'MV Pacific Sovereign',
  'MT Nordic Meridian',
  'MV Maersk Vanguard',
  'MT Caspian Star',
  'MV Emerald Express',
  'MY Solaris Crown',
  'MV Baltic Pioneer',
];

const WARSHIP_NAMES = [
  'RFS Admiral Gorshkov',
  'DDG Severomorsk',
  'FFG Stoikiy',
  'DDG Harbin',
  'SSN Vepr',
  'CGN Pyotr Velikiy',
];

const SPACE_MERCHANT_NAMES = [
  'CSV Shackleton Haul',
  'CSV Ganymede Star',
  'CSV Titan Cryo-One',
  'CSV Ceres Prosperity',
  'SLV Europa Crown',
  'CSV Enceladus Ice',
];

const SPACE_WARSHIP_NAMES = [
  'MCR Scipio',
  'UNN Hyperion',
  'JNV Callisto Lance',
  'OBS Leviathan',
  'SSV Void Stalker',
  'SNV Cassini Shield',
];

export interface EngineStartConfig {
  domain?: TheaterDomain;
  mode: GameMode;
  subClassId: SubmarineClassId;
  upgrades: SubmarineUpgrades;
  theaterId?: string;
  missionId?: string;
  initialLat?: number;
  initialLon?: number;
}

/**
 * Deterministic modern submarine & deep-space stealth combat simulation engine.
 */
export class GameWorldEngine {
  private state: WorldSnapshot;
  private readonly subStats: EffectiveSubStats;
  private openWorldSpawnTimerSec = 14;
  private nextOrderTimerSec = 0;
  private inertialNavTimerSec = 0;

  constructor(config: EngineStartConfig) {
    const domain: TheaterDomain = config.domain ?? 'naval';
    const blueprint = SUBMARINE_BLUEPRINTS[config.subClassId];
    this.subStats = getEffectiveSubStats(blueprint, config.upgrades);

    const allMissions = domain === 'space' ? SOLAR_WAR_MISSIONS : WW3_MISSIONS;
    const allSectors = domain === 'space' ? SOLAR_SYSTEM_SECTORS : THEATER_SECTORS;

    const mission =
      config.mode === 'ww3_mission'
        ? allMissions.find((m) => m.id === config.missionId) ?? allMissions[0]!
        : undefined;

    const baseSector =
      allSectors.find(
        (s) =>
          s.id ===
          (mission
            ? mission.theaterId
            : config.theaterId ??
              (domain === 'space'
                ? 'sol_saturn_titan'
                : config.mode === 'real_world'
                  ? 'english_channel'
                  : 'giuk_gap')),
      ) ?? allSectors[0]!;

    const rawStartCoords =
      domain === 'naval' && config.initialLat !== undefined && config.initialLon !== undefined
        ? snapToNavigableOcean(config.initialLat, config.initialLon)
        : SECTOR_INITIAL_COORDS[baseSector.id] ?? { lat: 50.18, lon: -1.45 };

    const dynInfo =
      domain === 'naval'
        ? buildDynamicSectorForLatLon(rawStartCoords.lat, rawStartCoords.lon)
        : null;

    // If custom global coordinates were selected (or Real World mode without a static mission), synthesize dynamic regional sector
    const sector =
      domain === 'naval' &&
      !mission &&
      (config.initialLat !== undefined || config.mode === 'real_world') &&
      dynInfo
        ? dynInfo.sector
        : baseSector;

    const startDepth = domain === 'space' ? 35 : config.mode === 'ww3_mission' ? 28 : 12;

    const player: PlayerSubmarineState = {
      classId: config.subClassId,
      position: { x: 0, y: -startDepth, z: 0 },
      headingDeg: 0,
      targetHeadingDeg: 0,
      rudderInput: 0,
      speedKnots: 10,
      targetSpeedKnots: 10,
      throttle: 'AHEAD_1_3',
      depthMeters: startDepth,
      targetDepthMeters: startDepth,
      pitchDeg: 0,
      rollDeg: 0,
      hullIntegrity: blueprint.maxHullIntegrity,
      maxHullIntegrity: blueprint.maxHullIntegrity,
      silentRunning: false,
      caterpillarDrive:
        domain === 'naval' &&
        (config.mode === 'classified_orders' || config.mode === 'real_world'),
      cloaked: domain === 'space',
      cloakEnergyPct: 100,
      cloakCooldownSec: 0,
      cavitating: false,
      periscopeRaised: domain === 'space' || startDepth <= 20,
      radiatedNoiseDb: this.subStats.baseNoiseDb,
      batteryReservePct: 100,
      torpedoReserve: blueprint.torpedoTubeCount * 4,
      harpoonReserve: Math.ceil(blueprint.vlsCellCount * 0.6),
      tomahawkReserve: Math.floor(blueprint.vlsCellCount * 0.4),
      nuclearReserve: 4,
      decoyReserve: this.subStats.maxDecoys,
      tubes: Array.from({ length: blueprint.torpedoTubeCount }, (_, idx) => ({
        index: idx + 1,
        loadedWeapon: 'mk48_torpedo' as const,
        reloadRemainingSec: 0,
        ready: true,
      })),
      vlsCooldownSec: 0,
      nuclearCooldownSec: 0,
      decoyCooldownSec: 0,
      activePingCooldownSec: 0,
      lastActivePingTime: -99,
    };

    const initialTimeOfDay: TimeOfDay = mission ? mission.timeOfDay : sector.defaultTimeOfDay;

    const initialLandTargets = (sector.strategicTargets ?? []).map((st) => ({
      ...st,
      position: { ...st.position },
      surfaceNormal: st.surfaceNormal ? { ...st.surfaceNormal } : undefined,
      destroyed: false,
      hitCount: 0,
    }));

    const globe: WorldGlobeState = {
      lat: rawStartCoords.lat,
      lon: rawStartCoords.lon,
      regionId: sector.id,
      regionName: sector.name,
      nearestCoastKm: dynInfo?.nearestCoastKm ?? 120,
      coastalBearingDeg: dynInfo?.coastalBearingDeg ?? 0,
      waypointLat: null,
      waypointLon: null,
      waypointLabel: null,
      distanceToWaypointNm: 0,
      globalConvoys: createInitialGlobalConvoys(),
    };

    this.state = {
      domain,
      mode: config.mode,
      missionId: mission?.id,
      sector,
      globe,
      elapsedSec: 0,
      paused: false,
      timeOfDay: initialTimeOfDay,
      thermoclineDepthMeters: sector.thermoclineDepthMeters,
      seaFloorDepthMeters: sector.waterDepthMeters,
      defcon: config.mode === 'ww3_mission' ? 2 : 5,
      heatScore: config.mode === 'ww3_mission' ? 65 : 0,
      player,
      vessels: [],
      landTargets: initialLandTargets,
      projectiles: [],
      decoys: [],
      selectedTargetId: null,
      selectedLandTargetId: initialLandTargets[0]?.id ?? null,
      followedProjectileId: null,
      objectives: [],
      activeOrder: null,
      ordersCompleted: 0,
      missionStatus: 'active',
      sessionTonnageSunk: 0,
      sessionShipsSunk: 0,
      sessionCreditsEarned: 0,
      recentEvents: [],
      sandbox: {
        infiniteAmmo: config.mode === 'sandbox',
        invulnerable: false,
        aiAggression: 'realistic',
        timeOfDay: initialTimeOfDay,
      },
    };

    if (config.mode === 'ww3_mission' && mission) {
      this.populateMission(mission.id);
    } else if (
      config.mode === 'open_world' ||
      config.mode === 'real_world' ||
      config.mode === 'classified_orders'
    ) {
      this.populateInitialOpenWorld();
      if (config.mode === 'classified_orders') {
        this.issueNextClassifiedOrder();
      }
    } else {
      this.populateStarterSandboxTargets();
    }

    // Run an initial sonar pass so nearby contacts initialize cleanly
    updatePlayerSonarContacts(
      this.state.player,
      this.state.vessels,
      this.state.thermoclineDepthMeters,
      this.subStats.sonarGainBonusDb + 12,
      1.5,
    );
    const firstDetected = this.state.vessels.find((v) => v.detected) ?? this.state.vessels[0];
    if (firstDetected) {
      this.state.selectedTargetId = firstDetected.id;
    }
  }

  private populateMission(missionId: string): void {
    const pool = this.state.domain === 'space' ? SOLAR_WAR_MISSIONS : WW3_MISSIONS;
    const mission = pool.find((m) => m.id === missionId) ?? pool[0]!;
    let targetTotal = 0;
    let spawnIdx = 0;
    for (const sp of mission.spawns) {
      const bp = VESSEL_BLUEPRINTS[sp.blueprintId];
      if (sp.isMissionTarget) targetTotal++;
      const spawnDepth =
        this.state.domain === 'space'
          ? bp.defaultDepthMeters > 0
            ? bp.defaultDepthMeters
            : 28 + (spawnIdx % 4) * 18
          : bp.defaultDepthMeters;
      spawnIdx++;
      this.state.vessels.push({
        id: `vessel-${vesselSeq++}`,
        blueprintId: sp.blueprintId,
        name: sp.name,
        hullNumber: sp.hullNumber,
        category: bp.category,
        faction: 'hostile',
        position: { x: sp.offsetX, y: -spawnDepth, z: sp.offsetZ },
        headingDeg: sp.headingDeg,
        targetHeadingDeg: sp.headingDeg,
        speedKnots: bp.cruiseSpeedKnots,
        depthMeters: spawnDepth,
        targetDepthMeters: spawnDepth,
        pitchDeg: 0,
        rollDeg: 0,
        hull: bp.maxHull,
        maxHull: bp.maxHull,
        aiState: 'patrol',
        aiTimerSec: 12,
        fireCooldownSec: 8,
        pingCooldownSec: 10,
        lastPingTime: -99,
        sinkingProgress: 0,
        destroyed: false,
        isMissionTarget: sp.isMissionTarget,
        sonarQuality: sp.isMissionTarget ? 35 : 30,
        classified: false,
        detected: true,
        bearingDeg: 0,
        rangeMeters: Math.hypot(sp.offsetX, sp.offsetZ),
      });
    }

    const objectives: MissionObjective[] = [
      {
        id: 'obj-primary',
        description: `Sink designated primary mission target${targetTotal > 1 ? 's' : ''}`,
        requiredCount: targetTotal,
        currentCount: 0,
        completed: false,
      },
    ];
    this.state.objectives = objectives;
    this.pushEvent({
      type: 'radio_message',
      message: `${mission.codeName}: Weapons free. Stay quiet and prosecute primary targets.`,
      severity: 'info',
    });
  }

  private populateInitialOpenWorld(): void {
    const initialTraffic: Array<{
      bp: VesselBlueprintId;
      x: number;
      z: number;
      heading: number;
    }> = [
      { bp: 'container_ship', x: -180, z: -780, heading: 95 },
      { bp: 'supertanker', x: 260, z: -1150, heading: 268 },
      { bp: 'mega_yacht', x: -420, z: -640, heading: 72 },
      { bp: 'lng_carrier', x: 640, z: -1580, heading: 255 },
      { bp: 'asw_frigate', x: 140, z: -1750, heading: 265 },
    ];
    for (const item of initialTraffic) {
      this.spawnVesselAt(item.bp, item.x, item.z, item.heading, false);
    }
    this.pushEvent({
      type: 'radio_message',
      message: `OPEN OCEAN PATROL (${this.state.sector.name}): Free hunt authorized. Watch DEFCON escalation.`,
      severity: 'info',
    });
  }

  private populateStarterSandboxTargets(): void {
    this.spawnVesselAt('container_ship', -210, -720, 90, false);
    this.spawnVesselAt('supertanker', 240, -980, 270, false);
    this.spawnVesselAt('guided_destroyer', 0, -1450, 180, false);
    this.pushEvent({
      type: 'radio_message',
      message:
        'SANDBOX RANGE ACTIVE: Tap [SPAWN SHIPS] anytime to drop Carriers, Tankers, Yachts, or Submarines!',
      severity: 'info',
    });
  }

  spawnSandboxVessel(blueprintId: VesselBlueprintId, count = 1): void {
    const clampedCount = Math.max(1, Math.min(5, count));
    const player = this.state.player;
    const baseRad = (player.headingDeg * Math.PI) / 180;

    for (let i = 0; i < clampedCount; i++) {
      const spreadAngle = baseRad + (i - (clampedCount - 1) / 2) * 0.24;
      const dist = 760 + i * 220;
      const x = player.position.x + Math.sin(spreadAngle) * dist;
      const z = player.position.z - Math.cos(spreadAngle) * dist;
      const heading = normalizeHeading(player.headingDeg + 90);
      const spawned = this.spawnVesselAt(blueprintId, x, z, heading, false);
      spawned.sonarQuality = 100;
      spawned.detected = true;
      spawned.classified = true;
      this.state.selectedTargetId = spawned.id;
    }

    const bp = VESSEL_BLUEPRINTS[blueprintId];
    this.pushEvent({
      type: 'radio_message',
      message: `Spawned ${clampedCount}x ${bp.name} ahead of bow.`,
      severity: 'info',
    });
  }

  spawnCarrierStrikeGroup(): void {
    const p = this.state.player;
    const rad = (p.headingDeg * Math.PI) / 180;
    const centerX = p.position.x + Math.sin(rad) * 1450;
    const centerZ = p.position.z - Math.cos(rad) * 1450;

    const cv = this.spawnVesselAt('aircraft_carrier', centerX, centerZ, 120, false);
    this.spawnVesselAt('guided_destroyer', centerX - 380, centerZ + 280, 120, false);
    this.spawnVesselAt('asw_frigate', centerX + 380, centerZ + 260, 120, false);
    this.spawnVesselAt('kirov_battlecruiser', centerX, centerZ - 420, 120, false);
    cv.sonarQuality = 100;
    cv.detected = true;
    cv.classified = true;
    this.state.selectedTargetId = cv.id;

    this.pushEvent({
      type: 'radio_message',
      message: 'Full Carrier Strike Group spawned 2.4 km off your bow!',
      severity: 'warning',
    });
  }

  private spawnVesselAt(
    blueprintId: VesselBlueprintId,
    x: number,
    z: number,
    headingDeg: number,
    hostileAlerted: boolean,
  ): WorldVessel {
    const bp = VESSEL_BLUEPRINTS[blueprintId];
    const isCiv = bp.category === 'civilian';
    const isSpace = this.state.domain === 'space';
    const pool = isSpace
      ? isCiv
        ? SPACE_MERCHANT_NAMES
        : SPACE_WARSHIP_NAMES
      : isCiv
        ? MERCHANT_SHIP_NAMES
        : WARSHIP_NAMES;
    const label = isSpace
      ? `${pool[vesselSeq % pool.length]} (${SPACE_VESSEL_NAMES[blueprintId].name})`
      : pool[vesselSeq % pool.length] ?? bp.name;
    const defaultDep = isSpace ? 25 + (vesselSeq % 5) * 18 : bp.defaultDepthMeters;
    const vessel: WorldVessel = {
      id: `vessel-${vesselSeq++}`,
      blueprintId,
      name: label,
      hullNumber: `${bp.id.slice(0, 3).toUpperCase()}-${vesselSeq}`,
      category: bp.category,
      faction: isCiv ? 'neutral_shipping' : 'hostile',
      position: { x, y: -defaultDep, z },
      headingDeg,
      targetHeadingDeg: headingDeg,
      speedKnots: bp.cruiseSpeedKnots,
      depthMeters: defaultDep,
      targetDepthMeters: defaultDep,
      pitchDeg: 0,
      rollDeg: 0,
      hull: bp.maxHull,
      maxHull: bp.maxHull,
      aiState: hostileAlerted ? 'investigate' : 'patrol',
      aiTimerSec: 15,
      fireCooldownSec: 9,
      pingCooldownSec: 6,
      lastPingTime: -99,
      sinkingProgress: 0,
      destroyed: false,
      isMissionTarget: false,
      sonarQuality: 32,
      classified: false,
      detected: true,
      bearingDeg: Math.round(computeBearingDeg(this.state.player.position, { x, y: 0, z })),
      rangeMeters: Math.round(horizontalDistanceMeters(this.state.player.position, { x, y: 0, z })),
    };
    this.state.vessels.push(vessel);
    return vessel;
  }

  getSnapshot(): WorldSnapshot {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.state.paused = paused;
  }

  setThrottle(throttle: ThrottleSetting): void {
    this.state.player.throttle = throttle;
  }

  stepThrottle(delta: 1 | -1): void {
    const idx = THROTTLE_ORDER.indexOf(this.state.player.throttle);
    const nextIdx = Math.max(0, Math.min(THROTTLE_ORDER.length - 1, idx + delta));
    this.state.player.throttle = THROTTLE_ORDER[nextIdx]!;
  }

  setRudderInput(rudder: number): void {
    this.state.player.rudderInput = Math.max(-1, Math.min(1, rudder));
  }

  setTargetHeading(headingDeg: number): void {
    this.state.player.rudderInput = 0;
    this.state.player.targetHeadingDeg = normalizeHeading(headingDeg);
  }

  setTargetDepth(depthMeters: number): void {
    const maxSafe = Math.max(30, this.state.seaFloorDepthMeters - 12);
    this.state.player.targetDepthMeters = Math.max(0, Math.min(maxSafe, Math.round(depthMeters)));
  }

  adjustTargetDepth(deltaMeters: number): void {
    this.setTargetDepth(this.state.player.targetDepthMeters + deltaMeters);
  }

  crashDive(): void {
    const emergencyDepth = Math.min(
      this.state.seaFloorDepthMeters - 20,
      this.state.thermoclineDepthMeters + 40,
    );
    this.setTargetDepth(emergencyDepth);
    if (this.state.domain === 'space') {
      if (this.state.player.cloakCooldownSec <= 0) {
        this.state.player.cloaked = true;
      }
      this.pushEvent({
        type: 'radio_message',
        message:
          this.state.player.cloakCooldownSec > 0
            ? `EVASIVE THRUSTERS! Cloak emitter recycling (${this.state.player.cloakCooldownSec.toFixed(1)}s)...`
            : `EMERGENCY PHASE CLOAK ENGAGED — Dropping into ${this.state.thermoclineDepthMeters}m radiation shadow!`,
        severity: 'warning',
      });
      return;
    }
    this.state.player.periscopeRaised = false;
    if (this.state.player.cloakCooldownSec <= 0) {
      this.state.player.caterpillarDrive = true;
      this.state.player.cloaked = false;
    }
    if (this.state.player.throttle === 'ALL_STOP' || this.state.player.throttle === 'BACK_FULL') {
      this.state.player.throttle = 'AHEAD_STD';
    }
    this.pushEvent({
      type: 'radio_message',
      message: `CRASH DIVE! Retracting masts & engaging MHD Caterpillar Drive — diving beneath ${this.state.thermoclineDepthMeters}m thermal layer to ${emergencyDepth}m!`,
      severity: 'warning',
    });
  }

  toggleCloak(): boolean {
    if (this.state.domain !== 'space') {
      return this.toggleCaterpillarDrive();
    }
    if (!this.state.player.cloaked && this.state.player.cloakCooldownSec > 0) {
      this.pushEvent({
        type: 'radio_message',
        message: `Weapons bay transient settling — Phase-Cloak ready in ${this.state.player.cloakCooldownSec.toFixed(1)}s!`,
        severity: 'warning',
      });
      return false;
    }
    this.state.player.cloaked = !this.state.player.cloaked;
    this.pushEvent({
      type: 'radio_message',
      message: this.state.player.cloaked
        ? 'ACTIVE PHASE CLOAK ENGAGED: Permanent hull masking active — undetectable until weapons fire.'
        : 'CLOAK DISENGAGED: Hull signature exposed to active sensors.',
      severity: 'info',
    });
    return this.state.player.cloaked;
  }

  /**
   * Engages or disengages Red October-style Magnetohydrodynamic (MHD) Caterpillar Drive in Naval Mode:
   * - Decouples external 7-blade screw and jets seawater silently through internal superconducting tunnels.
   * - Zero cavitation bubbles & ambient-sea-floor noise — completely undetectable by passive/active sonar!
   * - Never wears off on its own, drops on weapons launch shutter transient (3.2s), and breaks torpedo homing locks when re-engaged!
   */
  toggleCaterpillarDrive(): boolean {
    if (this.state.domain === 'space') {
      return this.toggleCloak();
    }
    if (!this.state.player.caterpillarDrive && this.state.player.cloakCooldownSec > 0) {
      this.pushEvent({
        type: 'radio_message',
        message: `Torpedo shutter transient settling — MHD Caterpillar Drive ready in ${this.state.player.cloakCooldownSec.toFixed(1)}s!`,
        severity: 'warning',
      });
      return false;
    }
    this.state.player.caterpillarDrive = !this.state.player.caterpillarDrive;
    this.state.player.cloaked = false;
    this.pushEvent({
      type: 'radio_message',
      message: this.state.player.caterpillarDrive
        ? '🔇 MHD CATERPILLAR DRIVE ENGAGED: Main screw decoupled — zero cavitation, undetectable on sonar until weapons fire!'
        : 'CATERPILLAR DRIVE SECURED: Main pump-jet rotor engaged (acoustic signature exposed).',
      severity: 'info',
    });
    return this.state.player.caterpillarDrive;
  }

  toggleSilentRunning(): boolean {
    return this.toggleCaterpillarDrive();
  }

  /**
   * Firing ANY weapon automatically drops Phase-Cloak (Space) or MHD Caterpillar Drive (Naval),
   * exposes the vessel to enemy sensors/sonar, triggers immediate hostile counter-fire, and starts a 3.2s transient!
   */
  private breakStealthOnWeaponsRelease(): void {
    const p = this.state.player;
    const wasStealthed = p.cloaked || p.caterpillarDrive || p.silentRunning;
    p.cloaked = false;
    p.caterpillarDrive = false;
    p.silentRunning = false;
    p.cloakCooldownSec = 3.2;

    let alertedHostiles = 0;
    for (const v of this.state.vessels) {
      if (v.destroyed || v.category === 'civilian') continue;
      const dist = horizontalDistanceMeters(v.position, p.position);
      if (dist <= 5600) {
        v.aiState = 'attack';
        v.targetHeadingDeg = computeBearingDeg(v.position, p.position);
        v.fireCooldownSec = Math.min(v.fireCooldownSec, 1.35);
        alertedHostiles++;
      }
    }

    if (wasStealthed || alertedHostiles > 0) {
      this.pushEvent({
        type: 'radio_message',
        message:
          this.state.domain === 'space'
            ? `⚠ WEAPONS RELEASE DE-CLOAKED HULL! ${alertedHostiles > 0 ? `${alertedHostiles} hostile(s) locking return fire — re-engage CLOAK in 3.2s to evade!` : 'Cloak emitter recycling (3.2s).'}`
            : `⚠ WEAPONS SHUTTER TRANSIENT! Caterpillar Drive dropped — ${alertedHostiles > 0 ? `${alertedHostiles} escort(s) locking sonar bearing! Re-engage CATERPILLAR [K] in 3.2s to evade!` : 'MHD tunnel baffles recycling (3.2s).'}`,
        severity: 'warning',
      });
    }
  }

  togglePeriscope(): { raised: boolean; warning?: string } {
    if (this.state.domain === 'space') {
      this.state.player.periscopeRaised = true;
      return { raised: true };
    }
    if (!this.state.player.periscopeRaised && this.state.player.depthMeters > 23) {
      this.setTargetDepth(16);
      return {
        raised: false,
        warning: 'Ascending to 16m periscope depth — mast will raise above 22m.',
      };
    }
    this.state.player.periscopeRaised = !this.state.player.periscopeRaised;
    return { raised: this.state.player.periscopeRaised };
  }

  selectTarget(vesselId: string | null): void {
    this.state.selectedTargetId = vesselId;
  }

  selectLandTarget(landTargetId: string | null): void {
    this.state.selectedLandTargetId = landTargetId;
  }

  cycleLandTarget(): void {
    const list = this.state.landTargets;
    if (list.length === 0) return;
    // Allow cycling through all Mainland/Moon/Earth targets PLUS 'FLEET' (currently locked vessel)
    const options = [...list.map((l) => l.id), '__FLEET__'];
    const current = this.state.selectedLandTargetId ?? list[0]!.id;
    const idx = options.indexOf(current);
    this.state.selectedLandTargetId = options[(idx + 1) % options.length]!;
  }

  cycleSelectedTarget(): WorldVessel | null {
    const candidates = this.state.vessels.filter((v) => !v.destroyed && v.detected);
    if (candidates.length === 0) {
      this.state.selectedTargetId = null;
      return null;
    }
    const currentIdx = candidates.findIndex((c) => c.id === this.state.selectedTargetId);
    const next = candidates[(currentIdx + 1) % candidates.length]!;
    this.state.selectedTargetId = next.id;
    return next;
  }

  triggerActivePing(): boolean {
    if (this.state.player.activePingCooldownSec > 0) return false;
    this.state.player.activePingCooldownSec = 6.0;
    this.state.player.lastActivePingTime = this.state.elapsedSec;
    const count = applyPlayerActiveSonarPing(this.state.player, this.state.vessels);
    this.pushEvent({
      type: 'active_ping',
      position: { ...this.state.player.position, y: -this.state.player.depthMeters },
      message: `ACTIVE SONAR PING transmitted — ${count} contact(s) illuminated! (Own position exposed)`,
      severity: 'info',
    });
    return true;
  }

  private resolveActiveOrNearestTarget(): WorldVessel | null {
    const selected = this.state.vessels.find(
      (v) => v.id === this.state.selectedTargetId && !v.destroyed,
    );
    if (selected) return selected;

    // Auto-acquire detected live contact aligned closest to player bow + range
    let best: WorldVessel | null = null;
    let bestScore = Infinity;
    for (const v of this.state.vessels) {
      if (v.destroyed || !v.detected) continue;
      const d = horizontalDistanceMeters(this.state.player.position, v.position);
      const brg = computeBearingDeg(this.state.player.position, v.position);
      const dAngle = Math.abs((((brg - this.state.player.headingDeg + 540) % 360) - 180));
      const score = d + dAngle * 22;
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    if (best) {
      this.state.selectedTargetId = best.id;
    }
    return best;
  }

  fireTorpedo(): ActiveProjectile | null {
    const isSpace = this.state.domain === 'space';
    const target = this.resolveActiveOrNearestTarget();
    const proj = spawnPlayerTorpedo(
      this.state.player,
      target,
      this.state.sandbox.infiniteAmmo,
      this.subStats.reloadSeconds,
      isSpace,
    );
    if (!proj) return null;

    this.state.projectiles.push(proj);
    this.state.followedProjectileId = proj.id;
    this.breakStealthOnWeaponsRelease();
    this.pushEvent({
      type: 'torpedo_launch',
      position: { ...proj.position },
      message: isSpace
        ? `Tube fired! Quantum Phase-Torpedo locked onto ${target?.classified ? target.name : `BRG ${Math.round(proj.commandedHeadingDeg)}°`}.`
        : `Tube fired! Mk-48 ADCAP wire-guided torpedo running toward ${target?.classified ? target.name : `BRG ${Math.round(proj.commandedHeadingDeg)}°`}.`,
      severity: 'info',
    });
    return proj;
  }

  fireVlsMissile(weaponType: 'ugm84_harpoon' | 'tomahawk_strike'): {
    projectile: ActiveProjectile | null;
    reason?: string;
  } {
    const isSpace = this.state.domain === 'space';
    const target = this.resolveActiveOrNearestTarget();
    const res = spawnPlayerVlsMissile(
      this.state.player,
      weaponType,
      target,
      this.state.sandbox.infiniteAmmo,
      isSpace,
    );
    if (res.projectile) {
      this.state.projectiles.push(res.projectile);
      this.state.followedProjectileId = res.projectile.id;
      this.breakStealthOnWeaponsRelease();
      this.pushEvent({
        type: 'missile_launch',
        position: { ...res.projectile.position },
        message: isSpace
          ? weaponType === 'tomahawk_strike'
            ? 'VLS bay launched Nova-9 Antimatter Cruise Missile!'
            : 'VLS bay launched Hyper-Dart Hypersonic ASM!'
          : weaponType === 'tomahawk_strike'
            ? 'VLS cell launched BGM-109 Maritime Strike Tomahawk!'
            : 'VLS capsule launched UGM-84 Sub-Harpoon!',
        severity: 'info',
      });
    } else if (res.reason) {
      this.pushEvent({
        type: 'radio_message',
        message: res.reason,
        severity: 'warning',
      });
    }
    return res;
  }

  fireNuclearMissile(explicitTargetId?: string): {
    projectile: ActiveProjectile | null;
    reason?: string;
  } {
    const isSpace = this.state.domain === 'space';
    const chosenId = explicitTargetId ?? this.state.selectedLandTargetId;

    let targetPos = { x: 0, y: 20, z: -3900 };
    let targetLabel = isSpace ? 'Planetary Colony' : 'Mainland Strategic Base';
    let resolvedId: string | null = null;

    if (chosenId === '__FLEET__') {
      const fleetShip =
        this.resolveActiveOrNearestTarget() ??
        this.state.vessels.find((v) => !v.destroyed) ??
        null;
      if (fleetShip) {
        targetPos = {
          x: fleetShip.position.x,
          y: -fleetShip.depthMeters,
          z: fleetShip.position.z,
        };
        targetLabel = fleetShip.classified ? fleetShip.name : 'Hostile Task Group';
        resolvedId = fleetShip.id;
      }
    } else {
      const land =
        this.state.landTargets.find((lt) => lt.id === chosenId) ??
        this.state.landTargets.find((lt) => !lt.destroyed) ??
        this.state.landTargets[0];
      if (land) {
        // Enforce Close-Approach EAM Launch Basket ONLY when executing an active Classified Nuclear Order (outside Sandbox)
        const order = this.state.activeOrder;
        if (
          this.state.mode !== 'sandbox' &&
          order &&
          !order.completed &&
          order.kind === 'nuke_city_close' &&
          order.targetLandId === land.id &&
          order.maxLaunchRangeMeters
        ) {
          const distToCity = horizontalDistanceMeters(this.state.player.position, land.position);
          if (distToCity > order.maxLaunchRangeMeters) {
            const msg = `EAM LAUNCH BASKET INTERLOCK: Advance within ${(order.maxLaunchRangeMeters / 1000).toFixed(1)} km of ${land.name} (currently ${(distToCity / 1000).toFixed(2)} km) to bypass ABM defenses!`;
            this.pushEvent({
              type: 'radio_message',
              message: msg,
              severity: 'warning',
            });
            return { projectile: null, reason: msg };
          }
        }
        targetPos = { ...land.position };
        targetLabel = land.name;
        resolvedId = land.id;
        this.state.selectedLandTargetId = land.id;
      }
    }

    const res = spawnPlayerNuclearMissile({
      player: this.state.player,
      targetPos,
      targetLabel,
      targetId: resolvedId,
      infiniteAmmo: this.state.sandbox.infiniteAmmo,
      isSpaceDomain: isSpace,
    });

    if (res.projectile) {
      this.state.projectiles.push(res.projectile);
      this.state.followedProjectileId = res.projectile.id;
      this.breakStealthOnWeaponsRelease();
      this.pushEvent({
        type: 'nuclear_launch',
        position: { ...res.projectile.position },
        message: isSpace
          ? `☢ STRATEGIC LAUNCH! Planet-Cracker Thermonuclear MIRV inbound to ${targetLabel}!`
          : `☢ STRATEGIC SLBM LAUNCH! Trident II D5 Thermonuclear Missile inbound to ${targetLabel}!`,
        severity: 'critical',
      });
    } else if (res.reason) {
      this.pushEvent({
        type: 'radio_message',
        message: res.reason,
        severity: 'warning',
      });
    }
    return res;
  }

  steerWireTorpedoes(deltaDeg: number): number {
    let steered = 0;
    for (const p of this.state.projectiles) {
      if (p.ownerId === 'player' && p.weaponType === 'mk48_torpedo' && p.wireIntact && !p.exploded) {
        p.targetId = null; // manual bearing override
        p.commandedHeadingDeg = normalizeHeading(p.commandedHeadingDeg + deltaDeg);
        steered++;
      }
    }
    return steered;
  }

  deployDecoy(): boolean {
    const p = this.state.player;
    if (p.decoyCooldownSec > 0) return false;
    if (!this.state.sandbox.infiniteAmmo && p.decoyReserve <= 0) return false;

    if (!this.state.sandbox.infiniteAmmo) {
      p.decoyReserve -= 1;
    }
    p.decoyCooldownSec = 5.0;

    const rad = (p.headingDeg * Math.PI) / 180;
    this.state.decoys.push({
      id: `decoy-${this.state.elapsedSec}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: 'player',
      position: {
        x: p.position.x - Math.sin(rad) * 18,
        y: -p.depthMeters,
        z: p.position.z + Math.cos(rad) * 18,
      },
      depthMeters: p.depthMeters,
      remainingSec: 26,
      noiseDb: 165,
    });

    this.pushEvent({
      type: 'decoy_deployed',
      position: { ...p.position, y: -p.depthMeters },
      message: 'Acoustic Decoy Countermeasure deployed astern!',
      severity: 'info',
    });
    return true;
  }

  updateSandboxSettings(patch: Partial<WorldSnapshot['sandbox']>): void {
    this.state.sandbox = { ...this.state.sandbox, ...patch };
    if (patch.timeOfDay) {
      this.state.timeOfDay = patch.timeOfDay;
    }
  }

  /**
   * Advances simulation state by `dt` seconds.
   */
  step(rawDt: number): void {
    if (this.state.paused || this.state.missionStatus !== 'active') return;
    const dt = Math.min(0.1, Math.max(0.001, rawDt));
    this.state.elapsedSec += dt;

    const blueprint = SUBMARINE_BLUEPRINTS[this.state.player.classId];

    // 1. Player Submarine Hydrodynamics & Crush Depth
    stepPlayerSubmarinePhysics(
      this.state.player,
      blueprint,
      this.subStats,
      this.state.seaFloorDepthMeters,
      this.state.sandbox.invulnerable,
      dt,
    );

    // 2. Passive Sonar & Visual Periscope Tracking
    updatePlayerSonarContacts(
      this.state.player,
      this.state.vessels,
      this.state.thermoclineDepthMeters,
      this.subStats.sonarGainBonusDb,
      dt,
    );

    // 3. World Vessel AI, Escort Active Sonar & Counter-Fire
    const aiEvents = stepWorldVesselsAi({
      vessels: this.state.vessels,
      player: this.state.player,
      projectiles: this.state.projectiles,
      thermoclineDepthMeters: this.state.thermoclineDepthMeters,
      aiAggression: this.state.sandbox.aiAggression,
      isSpaceDomain: this.state.domain === 'space',
      elapsedSec: this.state.elapsedSec,
      dt,
    });
    for (const ev of aiEvents) {
      this.recordCombatEvent(ev);
    }

    // 4. Projectiles & Impacts
    const previouslyDestroyedIds = new Set(
      this.state.vessels.filter((v) => v.destroyed).map((v) => v.id),
    );

    const previouslyDestroyedLandIds = new Set(
      this.state.landTargets.filter((lt) => lt.destroyed).map((lt) => lt.id),
    );

    const weaponEvents = stepProjectiles({
      projectiles: this.state.projectiles,
      player: this.state.player,
      vessels: this.state.vessels,
      landTargets: this.state.landTargets,
      decoys: this.state.decoys,
      invulnerablePlayer: this.state.sandbox.invulnerable,
      isSpaceDomain: this.state.domain === 'space',
      elapsedSec: this.state.elapsedSec,
      dt,
    });

    for (const ev of weaponEvents) {
      this.recordCombatEvent(ev);
      if (ev.type === 'nuclear_detonation') {
        // Immediate DEFCON 1 escalation upon any nuclear detonation!
        this.escalateOpenWorldHeat(100);
      }
    }

    // Reward newly obliterated Mainland / Moon / Earth Strategic Targets
    for (const lt of this.state.landTargets) {
      if (lt.destroyed && !previouslyDestroyedLandIds.has(lt.id)) {
        this.state.sessionCreditsEarned += lt.bountyCredits;
        this.state.sessionTonnageSunk += lt.strategicTonnage;
        if (this.state.selectedLandTargetId === lt.id) {
          const nextIntact = this.state.landTargets.find((cand) => !cand.destroyed);
          if (nextIntact) {
            this.state.selectedLandTargetId = nextIntact.id;
          }
        }
      }
    }

    // Process newly sunk vessels -> rewards, DEFCON escalation, mission objectives
    for (const v of this.state.vessels) {
      if (v.destroyed && !previouslyDestroyedIds.has(v.id)) {
        const bp = VESSEL_BLUEPRINTS[v.blueprintId];
        this.state.sessionShipsSunk += 1;
        this.state.sessionTonnageSunk += bp.tonnageTons;
        this.state.sessionCreditsEarned += bp.bountyCredits;

        // Alert nearby escorts to investigate explosion locus
        for (const other of this.state.vessels) {
          if (!other.destroyed && other.category !== 'civilian') {
            if (horizontalDistanceMeters(other.position, v.position) < 6500) {
              other.aiState = 'attack';
              other.targetHeadingDeg = computeBearingDeg(other.position, this.state.player.position);
            }
          }
        }

        if (this.state.mode === 'open_world' || this.state.mode === 'real_world') {
          this.escalateOpenWorldHeat(bp.heatGenerated);
        }

        if (this.state.selectedTargetId === v.id) {
          this.cycleSelectedTarget();
        }
      }
    }

    // Cleanup expired projectiles & decoys
    this.state.projectiles = this.state.projectiles.filter((p) => !p.exploded);
    if (
      this.state.followedProjectileId &&
      !this.state.projectiles.some((p) => p.id === this.state.followedProjectileId)
    ) {
      this.state.followedProjectileId = null;
    }

    for (const d of this.state.decoys) {
      d.remainingSec -= dt;
    }
    this.state.decoys = this.state.decoys.filter((d) => d.remainingSec > 0);

    // 5. Open-World / Real-World Dynamic Traffic, Inertial Globe Nav & Classified EAM Orders Director
    if (
      this.state.mode === 'open_world' ||
      this.state.mode === 'real_world' ||
      this.state.mode === 'classified_orders'
    ) {
      this.stepOpenWorldDirector(dt);
    }
    if (this.state.domain === 'naval') {
      this.stepInertialGlobalPosition(dt);
    }
    this.stepClassifiedOrders(dt);

    // 6. Check Player Defeat or WW3 Mission Victory
    if (this.state.player.hullIntegrity <= 0) {
      this.state.missionStatus = 'failed';
      this.pushEvent({
        type: 'radio_message',
        message: 'HULL BREACH CRITICAL — Submarine lost with all hands.',
        severity: 'critical',
      });
      return;
    }

    if (this.state.mode === 'ww3_mission') {
      const sunkMissionTargets = this.state.vessels.filter(
        (v) => v.isMissionTarget && v.destroyed,
      ).length;
      const primaryObj = this.state.objectives[0];
      if (primaryObj) {
        primaryObj.currentCount = sunkMissionTargets;
        if (sunkMissionTargets >= primaryObj.requiredCount && !primaryObj.completed) {
          primaryObj.completed = true;
          const allMissions =
            this.state.domain === 'space' ? SOLAR_WAR_MISSIONS : WW3_MISSIONS;
          const mission = allMissions.find((m) => m.id === this.state.missionId);
          const bonus = mission?.rewardCredits ?? 2500;
          this.state.sessionCreditsEarned += bonus;
          this.state.missionStatus = 'victory';
          this.pushEvent({
            type: 'radio_message',
            message: `MISSION ACCOMPLISHED! All primary WW3 targets neutralized (+${bonus} CR Command Bonus).`,
            severity: 'success',
          });
        }
      }
    }
  }

  private escalateOpenWorldHeat(addedHeat: number): void {
    const oldDefcon = this.state.defcon;
    this.state.heatScore = Math.min(100, this.state.heatScore + addedHeat);

    const newDefcon: DefconLevel =
      this.state.heatScore >= 80
        ? 1
        : this.state.heatScore >= 58
          ? 2
          : this.state.heatScore >= 36
            ? 3
            : this.state.heatScore >= 16
              ? 4
              : 5;

    if (newDefcon < oldDefcon) {
      this.state.defcon = newDefcon;
      this.pushEvent({
        type: 'defcon_change',
        message: `REGIONAL ESCALATION: Naval Command raised alert to DEFCON ${newDefcon}! Hunter-killer units dispatched!`,
        severity: 'warning',
      });

      // Dispatch immediate naval response group around 2.8 - 3.6 km out
      const angle = Math.random() * Math.PI * 2;
      const rx = this.state.player.position.x + Math.sin(angle) * 3100;
      const rz = this.state.player.position.z + Math.cos(angle) * 3100;
      const inboundHeading = computeBearingDeg({ x: rx, y: 0, z: rz }, this.state.player.position);

      if (newDefcon === 4) {
        this.spawnVesselAt('asw_frigate', rx, rz, inboundHeading, true);
      } else if (newDefcon === 3) {
        this.spawnVesselAt('guided_destroyer', rx, rz, inboundHeading, true);
      } else if (newDefcon === 2) {
        this.spawnVesselAt('guided_destroyer', rx, rz, inboundHeading, true);
        this.spawnVesselAt('akula_ssn', rx + 380, rz - 320, inboundHeading, true);
      } else {
        this.spawnVesselAt('kirov_battlecruiser', rx, rz, inboundHeading, true);
        this.spawnVesselAt('akula_ssn', rx - 420, rz + 300, inboundHeading, true);
      }
    }
  }

  private stepOpenWorldDirector(dt: number): void {
    // Slowly cool heat if running silently on Caterpillar Drive & not firing
    if (
      (this.state.player.caterpillarDrive || this.state.player.silentRunning) &&
      this.state.heatScore > 0
    ) {
      this.state.heatScore = Math.max(0, this.state.heatScore - dt * 0.35);
    }

    this.openWorldSpawnTimerSec -= dt;
    if (this.openWorldSpawnTimerSec > 0) return;
    this.openWorldSpawnTimerSec = 26;

    // Despawn ships that steamed > 9.5 km away (never despawn active EAM order targets!)
    this.state.vessels = this.state.vessels.filter(
      (v) =>
        v.id === this.state.activeOrder?.targetVesselId ||
        v.isMissionTarget ||
        ((!v.destroyed || v.sinkingProgress < 1) &&
          horizontalDistanceMeters(v.position, this.state.player.position) < 9500),
    );

    const activeCount = this.state.vessels.filter((v) => !v.destroyed).length;
    if (activeCount < 7) {
      const pool: VesselBlueprintId[] = [
        'container_ship',
        'supertanker',
        'lng_carrier',
        'mega_yacht',
        'troop_transport',
        'asw_frigate',
        'guided_destroyer',
        'aircraft_carrier',
      ];
      const pick = pool[Math.floor(Math.random() * pool.length)]!;
      const angle = Math.random() * Math.PI * 2;
      const dist = 2600 + Math.random() * 1400;
      const sx = this.state.player.position.x + Math.sin(angle) * dist;
      const sz = this.state.player.position.z + Math.cos(angle) * dist;
      const crossHeading = normalizeHeading((angle * 180) / Math.PI + 115);
      this.spawnVesselAt(pick, sx, sz, crossHeading, this.state.defcon <= 2);
    }
  }

  /**
   * Crash Dive-Style Real-World Global Ocean Navigation:
   * Plots a great-circle/coastal course to any sea coordinate around the real globe
   * (Atlantic, Great Britain, English Channel, Bay of Biscay / France, Norway, Med, Pacific).
   */
  plotGlobalCourse(
    targetLat: number,
    targetLon: number,
    label?: string,
  ): { lat: number; lon: number; bearingDeg: number; distanceNm: number } {
    const snapped = snapToNavigableOcean(targetLat, targetLon);
    const g = this.state.globe;
    const brg = geographicBearingDeg(g.lat, g.lon, snapped.lat, snapped.lon);
    const distKm = haversineDistanceKm(g.lat, g.lon, snapped.lat, snapped.lon);
    const distNm = distKm / 1.852;

    g.waypointLat = snapped.lat;
    g.waypointLon = snapped.lon;
    g.waypointLabel = label ?? formatNavalLatLon(snapped.lat, snapped.lon);
    g.distanceToWaypointNm = Math.round(distNm);

    this.setTargetHeading(brg);
    if (
      this.state.player.throttle === 'ALL_STOP' ||
      this.state.player.throttle === 'BACK_FULL'
    ) {
      this.state.player.throttle = 'AHEAD_STD';
    }

    this.pushEvent({
      type: 'radio_message',
      message: `🗺 NAVIGATOR: Course ${String(Math.round(brg)).padStart(3, '0')}° plotted to ${g.waypointLabel} (${Math.round(distNm)} NM).`,
      severity: 'info',
    });

    return { lat: snapped.lat, lon: snapped.lon, bearingDeg: brg, distanceNm: distNm };
  }

  clearGlobalWaypoint(): void {
    this.state.globe.waypointLat = null;
    this.state.globe.waypointLon = null;
    this.state.globe.waypointLabel = null;
    this.state.globe.distanceToWaypointNm = 0;
  }

  /**
   * Advances high-speed Crash Dive-style strategic ocean chart transit (`transitMinutes` of simulated ocean cruise):
   * - Steers the submarine along its plotted waypoint (automatically rounding headlands like Cornwall & Brittany!).
   * - Moves global shipping convoys & naval task groups along their Atlantic, British, French & global routes.
   * - Dynamically updates regional bathymetry, thermocline, weather, coordinates, and coastal cities when crossing oceans!
   * - Detects hydrophone contact when passing within 38 NM of a live convoy so you can drop straight into 3D combat!
   */
  stepGlobalChartTransit(transitMinutes: number): {
    interceptedConvoy: GlobalConvoyContact | null;
    regionChanged: boolean;
    arrivedWaypoint: boolean;
  } {
    const g = this.state.globe;
    const hours = Math.max(0.001, transitMinutes / 60);

    // 1. Advance Global Convoys along maritime sea lanes
    for (const c of g.globalConvoys) {
      const cNm = c.speedKnots * hours;
      const cRad = (c.headingDeg * Math.PI) / 180;
      const dLat = (Math.cos(cRad) * cNm) / 60;
      const cosLat = Math.max(0.22, Math.cos((c.lat * Math.PI) / 180));
      const dLon = (Math.sin(cRad) * cNm) / (60 * cosLat);
      const candLat = Math.max(-64, Math.min(78, c.lat + dLat));
      const candLon = ((((c.lon + dLon + 180) % 360) + 360) % 360) - 180;

      if (isCoordinateOnLand(candLat, candLon)) {
        // Reverse/turn convoy cleanly along sea lane when reaching destination port approach
        c.headingDeg = normalizeHeading(c.headingDeg + 165);
        c.intercepted = false;
      } else {
        c.lat = candLat;
        c.lon = candLon;
      }
    }

    // 2. Steer & Advance Player Submarine across the Real Globe
    let cruiseKnots = Math.max(18, Math.abs(this.state.player.speedKnots));
    if (g.waypointLat !== null && g.waypointLon !== null) {
      const distKm = haversineDistanceKm(g.lat, g.lon, g.waypointLat, g.waypointLon);
      const distNm = distKm / 1.852;
      if (distNm <= 3.0) {
        g.lat = g.waypointLat;
        g.lon = g.waypointLon;
        const arrivedLabel = g.waypointLabel;
        this.clearGlobalWaypoint();
        const regionChanged = this.syncSectorWithGlobalPosition(true);
        this.pushEvent({
          type: 'radio_message',
          message: `⚓ ARRIVED ON STATION: ${arrivedLabel ?? this.state.sector.name} (${this.state.sector.coordinatesLabel}).`,
          severity: 'info',
        });
        return { interceptedConvoy: null, regionChanged, arrivedWaypoint: true };
      }

      const desiredBrg = geographicBearingDeg(g.lat, g.lon, g.waypointLat, g.waypointLon);
      this.state.player.headingDeg = desiredBrg;
      this.state.player.targetHeadingDeg = desiredBrg;
      cruiseKnots = Math.max(22, cruiseKnots);
    }

    const stepNm = Math.min(
      g.waypointLat !== null && g.waypointLon !== null
        ? haversineDistanceKm(g.lat, g.lon, g.waypointLat, g.waypointLon) / 1.852
        : Infinity,
      cruiseKnots * hours,
    );

    // Coastal headland avoidance: test direct bearing first, then port/starboard coastal hugging angles!
    const tryOffsets = [0, -25, 25, -52, 52, -85, 85, -125, 125];
    let moved = false;
    for (const offDeg of tryOffsets) {
      const testHdg = normalizeHeading(this.state.player.headingDeg + offDeg);
      const rad = (testHdg * Math.PI) / 180;
      const dLat = (Math.cos(rad) * stepNm) / 60;
      const cosLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
      const dLon = (Math.sin(rad) * stepNm) / (60 * cosLat);
      const nextLat = Math.max(-68, Math.min(80, g.lat + dLat));
      const nextLon = ((((g.lon + dLon + 180) % 360) + 360) % 360) - 180;

      if (!isCoordinateOnLand(nextLat, nextLon)) {
        g.lat = nextLat;
        g.lon = nextLon;
        this.state.player.headingDeg = testHdg;
        moved = true;
        break;
      }
    }

    if (!moved) {
      const safe = snapToNavigableOcean(g.lat, g.lon);
      g.lat = safe.lat;
      g.lon = safe.lon;
    }

    if (g.waypointLat !== null && g.waypointLon !== null) {
      g.distanceToWaypointNm = Math.round(
        haversineDistanceKm(g.lat, g.lon, g.waypointLat, g.waypointLon) / 1.852,
      );
    }

    const regionChanged = this.syncSectorWithGlobalPosition(false);

    // 3. Check Hydrophone Convoy Intercept (within 40 NM ~ 74 km)
    for (const c of g.globalConvoys) {
      if (c.intercepted) continue;
      const dNm = haversineDistanceKm(g.lat, g.lon, c.lat, c.lon) / 1.852;
      if (dNm <= 40) {
        this.interceptGlobalConvoy(c.id);
        return { interceptedConvoy: c, regionChanged, arrivedWaypoint: false };
      }
    }

    return { interceptedConvoy: null, regionChanged, arrivedWaypoint: false };
  }

  /**
   * Relocates the submarine to a chosen ocean coordinate on the Real-World Chart and refreshes
   * local 3D bathymetry, weather, regional traffic, and nearest real-world coastal ports/cities.
   */
  relocateToGlobalCoordinates(targetLat: number, targetLon: number, label?: string): void {
    const safe = snapToNavigableOcean(targetLat, targetLon);
    this.state.globe.lat = safe.lat;
    this.state.globe.lon = safe.lon;
    this.clearGlobalWaypoint();

    this.state.player.position = { x: 0, y: -this.state.player.depthMeters, z: 0 };
    this.state.projectiles = [];
    this.state.decoys = [];

    this.syncSectorWithGlobalPosition(true);
    this.refreshLocalOceanTraffic();

    this.pushEvent({
      type: 'radio_message',
      message: `🌍 OCEAN PATROL STATION: ${label ?? this.state.sector.name} (${this.state.sector.coordinatesLabel}) — Floor ${this.state.seaFloorDepthMeters}m.`,
      severity: 'info',
    });
  }

  /**
   * Moves directly to a Global Convoy contact on the World Chart and spawns its exact ships in 3D!
   */
  interceptGlobalConvoy(convoyId: string): boolean {
    const convoy = this.state.globe.globalConvoys.find((c) => c.id === convoyId);
    if (!convoy) return false;

    convoy.intercepted = true;
    const safe = snapToNavigableOcean(convoy.lat, convoy.lon);
    this.state.globe.lat = safe.lat;
    this.state.globe.lon = safe.lon;
    this.clearGlobalWaypoint();

    this.state.player.position = { x: 0, y: -Math.min(24, this.state.seaFloorDepthMeters - 20), z: 0 };
    this.state.player.depthMeters = -this.state.player.position.y;
    this.state.player.targetDepthMeters = this.state.player.depthMeters;
    this.state.projectiles = [];
    this.syncSectorWithGlobalPosition(true);

    // Keep mission/order targets, clear stale background traffic, and materialize the intercepted convoy off the bow!
    this.state.vessels = this.state.vessels.filter(
      (v) => v.isMissionTarget || v.id === this.state.activeOrder?.targetVesselId,
    );

    convoy.vesselBlueprints.forEach((bpId, idx) => {
      const offsetX = (idx - 1) * 340;
      const offsetZ = -1350 - idx * 290;
      const spawned = this.spawnVesselAt(bpId, offsetX, offsetZ, convoy.headingDeg, false);
      spawned.detected = true;
      spawned.sonarQuality = Math.max(68, spawned.sonarQuality);
      spawned.classified = true;
      if (idx === 0) {
        spawned.name = convoy.name;
        this.state.selectedTargetId = spawned.id;
      }
    });

    this.pushEvent({
      type: 'radio_message',
      message: `🔊 CONVOY INTERCEPTED: ${convoy.name} sighted 1.4 km off bow at ${this.state.sector.coordinatesLabel}!`,
      severity: 'warning',
    });
    return true;
  }

  private stepInertialGlobalPosition(dt: number): void {
    this.inertialNavTimerSec += dt;
    if (this.inertialNavTimerSec < 2.0) return;
    const elapsed = this.inertialNavTimerSec;
    this.inertialNavTimerSec = 0;

    const hours = elapsed / 3600;
    const distNm = this.state.player.speedKnots * hours;
    if (Math.abs(distNm) < 1e-5) return;

    const g = this.state.globe;
    const rad = (this.state.player.headingDeg * Math.PI) / 180;
    const dLat = (Math.cos(rad) * distNm) / 60;
    const cosLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
    const dLon = (Math.sin(rad) * distNm) / (60 * cosLat);
    const candLat = Math.max(-68, Math.min(80, g.lat + dLat));
    const candLon = ((((g.lon + dLon + 180) % 360) + 360) % 360) - 180;

    if (!isCoordinateOnLand(candLat, candLon)) {
      g.lat = candLat;
      g.lon = candLon;
      this.syncSectorWithGlobalPosition(false);
    }
  }

  private syncSectorWithGlobalPosition(forceRebuildLandTargets: boolean): boolean {
    if (this.state.domain !== 'naval' || this.state.mode === 'ww3_mission') return false;

    const g = this.state.globe;
    const prevRegionId = g.regionId;
    const dyn = buildDynamicSectorForLatLon(g.lat, g.lon);
    g.regionId = dyn.sector.id;
    g.regionName = dyn.sector.name;
    g.nearestCoastKm = dyn.nearestCoastKm;
    g.coastalBearingDeg = dyn.coastalBearingDeg;

    const regionChanged = prevRegionId !== dyn.sector.id;
    this.state.sector = dyn.sector;
    this.state.seaFloorDepthMeters = dyn.sector.waterDepthMeters;
    this.state.thermoclineDepthMeters = dyn.sector.thermoclineDepthMeters;

    // Clamp player depth safely if entering shallow shelf waters (like the 88m English Channel!)
    const maxSafe = Math.max(30, this.state.seaFloorDepthMeters - 12);
    if (this.state.player.depthMeters > maxSafe) {
      this.state.player.depthMeters = maxSafe;
      this.state.player.position.y = -maxSafe;
    }
    if (this.state.player.targetDepthMeters > maxSafe) {
      this.state.player.targetDepthMeters = maxSafe;
    }

    if (regionChanged || forceRebuildLandTargets) {
      if (regionChanged) {
        this.state.timeOfDay = dyn.sector.defaultTimeOfDay;
      }
      const prevDestroyed = new Set(
        this.state.landTargets.filter((lt) => lt.destroyed).map((lt) => lt.id),
      );
      this.state.landTargets = (dyn.sector.strategicTargets ?? []).map((st) => ({
        ...st,
        position: { ...st.position },
        destroyed: prevDestroyed.has(st.id),
        hitCount: prevDestroyed.has(st.id) ? 1 : 0,
      }));
      this.state.selectedLandTargetId = this.state.landTargets[0]?.id ?? '__FLEET__';
    }

    return regionChanged;
  }

  private refreshLocalOceanTraffic(): void {
    this.state.vessels = this.state.vessels.filter(
      (v) => v.isMissionTarget || v.id === this.state.activeOrder?.targetVesselId,
    );
    const sample: Array<{ bp: VesselBlueprintId; x: number; z: number; hdg: number }> = [
      { bp: 'container_ship', x: -220, z: -860, hdg: 88 },
      { bp: 'supertanker', x: 280, z: -1240, hdg: 265 },
      { bp: 'lng_carrier', x: 610, z: -1620, hdg: 252 },
      { bp: 'asw_frigate', x: 130, z: -1780, hdg: 260 },
    ];
    for (const s of sample) {
      const v = this.spawnVesselAt(s.bp, s.x, s.z, s.hdg, false);
      v.detected = true;
    }
    this.state.selectedTargetId = this.state.vessels[0]?.id ?? null;
  }

  /**
   * Issues a new authentic VLF Emergency Action Message (Naval) or Quantum Tightbeam Directive (Space):
   * - 'hunt_cargo': Intercept & sink a specific named contraband cargo vessel guarded by an escort warship.
   * - 'nuke_city_close': Infiltrate undetected inside a 2.6 km Launch Basket of a specific City / Moon Colony and nuke it.
   * - 'hunt_warship': Hunt down & destroy a rogue SSBN / Dreadnought command vessel.
   */
  requestNewOrder(
    preferredKind?: 'hunt_cargo' | 'nuke_city_close' | 'hunt_warship',
  ): ActiveTacticalOrder {
    return this.issueNextClassifiedOrder(preferredKind);
  }

  private issueNextClassifiedOrder(
    preferredKind?: 'hunt_cargo' | 'nuke_city_close' | 'hunt_warship',
  ): ActiveTacticalOrder {
    this.nextOrderTimerSec = 0;
    const isSpace = this.state.domain === 'space';
    const seq = (this.state.ordersCompleted ?? 0) + 1;
    const p1 = AUTH_PHONETICS[(seq * 3) % AUTH_PHONETICS.length]!;
    const p2 = AUTH_PHONETICS[(seq * 5 + 2) % AUTH_PHONETICS.length]!;
    const authCode = `${p1}-${(seq * 7) % 9 + 1}-${p2}-${(seq * 3 + 4) % 9 + 1}`;
    const issuer = isSpace
      ? 'UNSC SOLAR HIGH COMMAND // TIGHTBEAM LASER'
      : 'COMSUBLANT // VLF ELF RELAY CUTLER';

    const intactCities = this.state.landTargets.filter((lt) => !lt.destroyed);
    let kind: 'hunt_cargo' | 'nuke_city_close' | 'hunt_warship' =
      preferredKind ??
      (seq % 3 === 2 && intactCities.length > 0
        ? 'nuke_city_close'
        : seq % 3 === 0
          ? 'hunt_warship'
          : 'hunt_cargo');

    if (kind === 'nuke_city_close' && intactCities.length === 0) {
      // Restore strategic target reconstruction if all cities were previously hit so nuke orders stay playable
      for (const lt of this.state.landTargets) {
        lt.destroyed = false;
      }
      if (this.state.landTargets.length === 0) {
        kind = 'hunt_cargo';
      }
    }

    if (kind === 'nuke_city_close') {
      const moonOrCityCandidates = this.state.landTargets.filter(
        (lt) => !lt.destroyed && (!isSpace || lt.kind === 'moon_colony'),
      );
      const fallbackIntact = this.state.landTargets.filter((lt) => !lt.destroyed);
      const pool = moonOrCityCandidates.length > 0 ? moonOrCityCandidates : fallbackIntact;
      const city = pool[(seq - 1) % Math.max(1, pool.length)] ?? this.state.landTargets[0]!;
      const rng = Math.round(horizontalDistanceMeters(this.state.player.position, city.position));
      const basketMeters = isSpace
        ? Math.min(2650, Math.max(1650, Math.round(rng * 0.82)))
        : 2650;

      // Ensure player has at least 1 nuclear warhead to execute the EAM!
      if (this.state.player.nuclearReserve <= 0) {
        this.state.player.nuclearReserve = 2;
      }

      // Position a coastal / orbital picket warship guarding the approach vector to the city!
      const guardX = city.position.x * 0.68 + this.state.player.position.x * 0.32;
      const guardZ = city.position.z * 0.68 + this.state.player.position.z * 0.32;
      const guardHdg = computeBearingDeg({ x: guardX, y: 0, z: guardZ }, this.state.player.position);
      this.spawnVesselAt('guided_destroyer', guardX, guardZ, guardHdg, false);

      const brg = Math.round(computeBearingDeg(this.state.player.position, city.position));
      this.state.selectedLandTargetId = city.id;

      const order: ActiveTacticalOrder = {
        id: `eam-${seq}-${Math.round(this.state.elapsedSec)}`,
        sequenceNumber: seq,
        kind: 'nuke_city_close',
        precedence: 'EMERGENCY ACTION MESSAGE',
        issuer,
        authCode,
        title: `STRATEGIC NUCLEAR STRIKE: ${city.name.toUpperCase()}`,
        directiveText: isSpace
          ? `INFILTRATE UNDETECTED WITHIN ${(basketMeters / 1000).toFixed(1)} KM OF ${city.name.toUpperCase()} TO BYPASS ORBITAL LASER GRID, RELEASE PLANET-CRACKER MIRV, AND RE-CLOAK BEFORE PICKET RETURN FIRE.`
          : `PENETRATE COASTAL ASW SCREEN WITHIN ${(basketMeters / 1000).toFixed(1)} KM OF ${city.name.toUpperCase()}, ASCEND ABOVE 68M LAUNCH DEPTH, EXECUTE TRIDENT II D5 NUCLEAR STRIKE, AND RE-ENGAGE STEALTH.`,
        targetLandId: city.id,
        targetName: city.name,
        maxLaunchRangeMeters: basketMeters,
        currentRangeMeters: rng,
        bearingDeg: brg,
        inLaunchBasket: rng <= basketMeters,
        rewardCredits: 3200,
        completed: false,
      };
      this.state.activeOrder = order;
      this.pushEvent({
        type: 'radio_message',
        message: `📡 EAM RECEIVED [${authCode}]: Close within ${(basketMeters / 1000).toFixed(1)} km of ${city.name} and execute thermonuclear strike!`,
        severity: 'critical',
      });
      return order;
    }

    if (kind === 'hunt_warship') {
      const angle = ((this.state.player.headingDeg + (seq % 2 === 0 ? 28 : -28)) * Math.PI) / 180;
      const dist = 2350;
      const tx = this.state.player.position.x + Math.sin(angle) * dist;
      const tz = this.state.player.position.z - Math.cos(angle) * dist;
      const crossHdg = normalizeHeading(this.state.player.headingDeg + 105);

      const hvtBp: VesselBlueprintId = seq % 2 === 0 ? 'borei_ssbn' : 'kirov_battlecruiser';
      const hvt = this.spawnVesselAt(hvtBp, tx, tz, crossHdg, false);
      hvt.name = isSpace
        ? hvtBp === 'borei_ssbn'
          ? 'MCRN Phantom-IV Siege Cruiser'
          : 'OBS Kronos Command Dreadnought'
        : hvtBp === 'borei_ssbn'
          ? 'K-554 Imperator Aleksandr III (SSBN)'
          : 'CGN Admiral Nakhimov';
      hvt.hullNumber = isSpace ? `DRD-${700 + seq}` : `SSBN-${810 + seq}`;
      hvt.isMissionTarget = true;
      hvt.detected = true;
      hvt.classified = true;
      hvt.sonarQuality = 92;

      // Escort frigate screening the flagship
      this.spawnVesselAt('asw_frigate', tx + 340, tz + 240, crossHdg, false);
      this.state.selectedTargetId = hvt.id;

      const brg = Math.round(computeBearingDeg(this.state.player.position, hvt.position));
      const order: ActiveTacticalOrder = {
        id: `eam-${seq}-${Math.round(this.state.elapsedSec)}`,
        sequenceNumber: seq,
        kind: 'hunt_warship',
        precedence: 'FLASH // IMMEDIATE',
        issuer,
        authCode,
        title: `HUNTER-KILLER INTERCEPT: ${hvt.name.toUpperCase()}`,
        directiveText: isSpace
          ? `STALK & DESTROY HOSTILE CAPITAL VESSEL '${hvt.name.toUpperCase()}' (${hvt.hullNumber}) ON BEARING ${String(brg).padStart(3, '0')}°. RE-ENGAGE PHASE-CLOAK AFTER LAUNCH TO EVADE ESCORT SALVOS.`
          : `LOCATE & SINK '${hvt.name.toUpperCase()}' (${hvt.hullNumber}) ON BEARING ${String(brg).padStart(3, '0')}° BEFORE IT LAUNCHES STRATEGIC WARHEADS.`,
        targetVesselId: hvt.id,
        targetName: `${hvt.name} (${hvt.hullNumber})`,
        currentRangeMeters: dist,
        bearingDeg: brg,
        inLaunchBasket: true,
        rewardCredits: 2750,
        completed: false,
      };
      this.state.activeOrder = order;
      this.pushEvent({
        type: 'radio_message',
        message: `📡 FLASH ORDER [${authCode}]: Hunt down & destroy ${hvt.name} (${hvt.hullNumber}) — BRG ${String(brg).padStart(3, '0')}°!`,
        severity: 'warning',
      });
      return order;
    }

    // Default ('hunt_cargo'): Realistic Contraband Cargo Ship Interdiction with Armed Escort!
    const manifests = isSpace ? HVT_SPACE_CARGO_MANIFESTS : HVT_NAVAL_CARGO_MANIFESTS;
    const manifest = manifests[(seq - 1) % manifests.length]!;
    const angle = ((this.state.player.headingDeg + (seq % 2 === 1 ? -22 : 26)) * Math.PI) / 180;
    const dist = 2150;
    const cx = this.state.player.position.x + Math.sin(angle) * dist;
    const cz = this.state.player.position.z - Math.cos(angle) * dist;
    const convoyHdg = normalizeHeading(this.state.player.headingDeg + 95);

    const cargoShip = this.spawnVesselAt(manifest.bp, cx, cz, convoyHdg, false);
    cargoShip.name = manifest.name;
    cargoShip.hullNumber = manifest.hull;
    cargoShip.isMissionTarget = true;
    cargoShip.detected = true;
    cargoShip.classified = true;
    cargoShip.sonarQuality = 96;

    // Armed escort destroyer steaming 380m off the cargo ship's beam (fires back when you uncloak!)
    const escort = this.spawnVesselAt('guided_destroyer', cx - 360, cz + 220, convoyHdg, false);
    escort.detected = true;
    this.state.selectedTargetId = cargoShip.id;

    const brg = Math.round(computeBearingDeg(this.state.player.position, cargoShip.position));
    const order: ActiveTacticalOrder = {
      id: `eam-${seq}-${Math.round(this.state.elapsedSec)}`,
      sequenceNumber: seq,
      kind: 'hunt_cargo',
      precedence: 'FLASH // IMMEDIATE',
      issuer,
      authCode,
      title: `INTERDICT CARGO VESSEL: ${manifest.name.toUpperCase()} (${manifest.hull})`,
      directiveText: isSpace
        ? `INTERCEPT & DESTROY CONTRABAND TRANSPORT '${manifest.name.toUpperCase()}' (${manifest.hull}) HAULING ${manifest.cargo.toUpperCase()}. DESTROYER ESCORT PRESENT — CLOAK AFTER FIRING TO EVADE RETURN MISSILES.`
        : `HUNT DOWN & SINK CONTRABAND VESSEL '${manifest.name.toUpperCase()}' (${manifest.hull}) CARRYING ${manifest.cargo.toUpperCase()}. DESTROYER ESCORT SCREENING — RE-ENGAGE STEALTH AFTER TORPEDO LAUNCH.`,
      targetVesselId: cargoShip.id,
      targetName: `${manifest.name} (${manifest.hull})`,
      currentRangeMeters: dist,
      bearingDeg: brg,
      inLaunchBasket: true,
      rewardCredits: 2200,
      completed: false,
    };
    this.state.activeOrder = order;
    this.pushEvent({
      type: 'radio_message',
      message: `📡 FLASH ORDER [${authCode}]: Hunt down & destroy ${manifest.name} (${manifest.hull}) — BRG ${String(brg).padStart(3, '0')}°!`,
      severity: 'info',
    });
    return order;
  }

  private stepClassifiedOrders(dt: number): void {
    if (this.nextOrderTimerSec > 0) {
      this.nextOrderTimerSec -= dt;
      if (this.nextOrderTimerSec <= 0) {
        this.issueNextClassifiedOrder();
      }
      return;
    }

    const order = this.state.activeOrder;
    if (!order || order.completed) return;

    if (order.kind === 'nuke_city_close' && order.targetLandId) {
      const city = this.state.landTargets.find((lt) => lt.id === order.targetLandId);
      if (!city) return;
      order.currentRangeMeters = Math.round(
        horizontalDistanceMeters(this.state.player.position, city.position),
      );
      order.bearingDeg = Math.round(computeBearingDeg(this.state.player.position, city.position));
      order.inLaunchBasket = order.currentRangeMeters <= (order.maxLaunchRangeMeters ?? 2650);

      if (city.destroyed) {
        order.completed = true;
        this.state.ordersCompleted += 1;
        this.state.sessionCreditsEarned += order.rewardCredits;
        this.nextOrderTimerSec = 7.0;
        this.pushEvent({
          type: 'radio_message',
          message: `✔ EAM ORDER COMPLETE: ${city.name} obliterated! (+${order.rewardCredits} CR Command Bounty) — Next dispatch in 7s.`,
          severity: 'success',
        });
      }
    } else if (order.targetVesselId) {
      const ship = this.state.vessels.find((v) => v.id === order.targetVesselId);
      if (!ship || ship.destroyed) {
        order.completed = true;
        this.state.ordersCompleted += 1;
        this.state.sessionCreditsEarned += order.rewardCredits;
        this.nextOrderTimerSec = 6.5;
        this.pushEvent({
          type: 'radio_message',
          message: `✔ FLASH ORDER COMPLETE: ${order.targetName} confirmed destroyed! (+${order.rewardCredits} CR Command Bounty) — Next dispatch in 6s.`,
          severity: 'success',
        });
        return;
      }
      order.currentRangeMeters = Math.round(
        horizontalDistanceMeters(this.state.player.position, ship.position),
      );
      order.bearingDeg = Math.round(computeBearingDeg(this.state.player.position, ship.position));
      order.inLaunchBasket = true;
    }
  }

  private pushEvent(params: {
    type: CombatEvent['type'];
    message: string;
    severity: CombatEvent['severity'];
    position?: CombatEvent['position'];
    magnitude?: number;
  }): void {
    this.recordCombatEvent({
      id: `ev-${this.state.elapsedSec.toFixed(2)}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: this.state.elapsedSec,
      ...params,
    });
  }

  private recordCombatEvent(event: CombatEvent): void {
    this.state.recentEvents = [event, ...this.state.recentEvents].slice(0, 14);
  }
}
