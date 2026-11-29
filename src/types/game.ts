/**
 * Core Domain Types for Silent Running — Modern 3D Submarine Combat
 */

export type TheaterDomain = 'naval' | 'space';

export type SubmarineClassId = 'virginia' | 'seawolf' | 'astute';

export type GameMode =
  | 'open_world'
  | 'real_world'
  | 'classified_orders'
  | 'ww3_mission'
  | 'sandbox';

export type CameraViewMode = 'orbit' | 'periscope' | 'sonar' | 'world_map' | 'weapon';

export type PeriscopeSensorMode = 'optical' | 'flir';

export type TimeOfDay = 'dawn' | 'day' | 'sunset' | 'night' | 'storm';

export type ThrottleSetting =
  | 'BACK_FULL'
  | 'ALL_STOP'
  | 'AHEAD_1_3'
  | 'AHEAD_2_3'
  | 'AHEAD_STD'
  | 'AHEAD_FULL'
  | 'FLANK';

export type VesselCategory = 'civilian' | 'warship' | 'carrier' | 'submarine';

export type VesselBlueprintId =
  | 'container_ship'
  | 'supertanker'
  | 'lng_carrier'
  | 'mega_yacht'
  | 'troop_transport'
  | 'asw_frigate'
  | 'guided_destroyer'
  | 'kirov_battlecruiser'
  | 'aircraft_carrier'
  | 'akula_ssn'
  | 'borei_ssbn';

export type WeaponType =
  | 'mk48_torpedo'
  | 'ugm84_harpoon'
  | 'tomahawk_strike'
  | 'trident_nuke';

export type DefconLevel = 5 | 4 | 3 | 2 | 1;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SubmarineBlueprint {
  readonly id: SubmarineClassId;
  readonly name: string;
  readonly hullCode: string;
  readonly nation: string;
  readonly description: string;
  readonly lengthMeters: number;
  readonly beamMeters: number;
  readonly maxSpeedKnots: number;
  readonly testDepthMeters: number;
  readonly crushDepthMeters: number;
  readonly torpedoTubeCount: number;
  readonly vlsCellCount: number;
  readonly baseNoiseDb: number;
  readonly maxHullIntegrity: number;
  readonly reloadSeconds: number;
  readonly unlockCostCredits: number;
}

export interface SubmarineUpgrades {
  hullCoatingLevel: number; // 0..3 (-noise & active ping reflection)
  propulsorLevel: number; // 0..3 (+speed & cavitation depth margin)
  sonarArrayLevel: number; // 0..3 (+passive gain & classification speed)
  weaponsBayLevel: number; // 0..3 (+reload speed & decoy capacity)
}

export interface TorpedoTubeState {
  readonly index: number;
  loadedWeapon: 'mk48_torpedo';
  reloadRemainingSec: number;
  ready: boolean;
}

export interface PlayerSubmarineState {
  classId: SubmarineClassId;
  position: Vec3; // x=East(m), y=Elevation(m, negative underwater), z=North(m)
  headingDeg: number; // 0 = North (+z? Standard naval: 0=North(-z or +z), we use 0=+Z North, 90=+X East)
  targetHeadingDeg: number;
  rudderInput: number; // -1 (port) .. +1 (starboard)
  speedKnots: number;
  targetSpeedKnots: number;
  throttle: ThrottleSetting;
  depthMeters: number; // positive = meters below surface
  targetDepthMeters: number;
  pitchDeg: number;
  rollDeg: number;
  hullIntegrity: number;
  maxHullIntegrity: number;
  silentRunning: boolean;
  caterpillarDrive: boolean;
  cloaked: boolean;
  cloakEnergyPct: number;
  cloakCooldownSec: number;
  cavitating: boolean;
  periscopeRaised: boolean;
  radiatedNoiseDb: number;
  batteryReservePct: number;
  torpedoReserve: number;
  harpoonReserve: number;
  tomahawkReserve: number;
  nuclearReserve: number;
  decoyReserve: number;
  tubes: TorpedoTubeState[];
  vlsCooldownSec: number;
  nuclearCooldownSec: number;
  decoyCooldownSec: number;
  activePingCooldownSec: number;
  lastActivePingTime: number;
}

export interface VesselBlueprint {
  readonly id: VesselBlueprintId;
  readonly name: string;
  readonly classification: string;
  readonly category: VesselCategory;
  readonly tonnageTons: number;
  readonly bountyCredits: number;
  readonly lengthMeters: number;
  readonly beamMeters: number;
  readonly draftMeters: number;
  readonly cruiseSpeedKnots: number;
  readonly maxSpeedKnots: number;
  readonly maxHull: number;
  readonly baseNoiseDb: number;
  readonly armedWithTorpedoes: boolean;
  readonly hasActiveSonar: boolean;
  readonly heatGenerated: number;
  readonly defaultDepthMeters: number;
}

export type VesselAiState = 'patrol' | 'investigate' | 'attack' | 'evade' | 'sinking';

export interface WorldVessel {
  id: string;
  blueprintId: VesselBlueprintId;
  name: string;
  hullNumber: string;
  category: VesselCategory;
  faction: 'hostile' | 'neutral_shipping' | 'escort';
  position: Vec3;
  headingDeg: number;
  targetHeadingDeg: number;
  speedKnots: number;
  depthMeters: number;
  targetDepthMeters: number;
  pitchDeg: number;
  rollDeg: number;
  hull: number;
  maxHull: number;
  aiState: VesselAiState;
  aiTimerSec: number;
  fireCooldownSec: number;
  pingCooldownSec: number;
  lastPingTime: number;
  sinkingProgress: number; // 0..1 when destroyed
  destroyed: boolean;
  isMissionTarget: boolean;
  // Player's sonar tracking state on this contact:
  sonarQuality: number; // 0..100
  classified: boolean;
  detected: boolean;
  bearingDeg: number;
  rangeMeters: number;
}

export interface ActiveProjectile {
  id: string;
  weaponType: WeaponType;
  ownerId: 'player' | string;
  targetId: string | null;
  targetPosition?: Vec3;
  targetLabel?: string;
  launchOrigin?: Vec3;
  position: Vec3;
  velocity: Vec3;
  headingDeg: number;
  commandedHeadingDeg: number;
  pitchDeg: number;
  speedKnots: number;
  depthMeters: number;
  targetDepthMeters: number;
  wireIntact: boolean;
  seekerActive: boolean;
  phase:
    | 'underwater_launch'
    | 'broach_climb'
    | 'sea_skim'
    | 'terminal_dive'
    | 'torpedo_run'
    | 'ballistic_boost'
    | 'mirv_reentry';
  fuelRemainingSec: number;
  armingDelaySec: number;
  damage: number;
  exploded: boolean;
}

export interface AcousticDecoy {
  id: string;
  ownerId: 'player' | string;
  position: Vec3;
  depthMeters: number;
  remainingSec: number;
  noiseDb: number;
}

export interface CombatEvent {
  id: string;
  timestamp: number;
  type:
    | 'torpedo_launch'
    | 'missile_launch'
    | 'missile_broach'
    | 'nuclear_launch'
    | 'nuclear_detonation'
    | 'explosion_hit'
    | 'vessel_sunk'
    | 'active_ping'
    | 'decoy_deployed'
    | 'incoming_torpedo'
    | 'defcon_change'
    | 'radio_message';
  position?: Vec3;
  magnitude?: number;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
}

export type LandTargetKind = 'coastal_city' | 'military_base' | 'moon_colony' | 'planet_capital';

export interface StrategicLandTargetDefinition {
  readonly id: string;
  readonly name: string;
  readonly categoryLabel: string;
  readonly kind: LandTargetKind;
  readonly position: Vec3;
  readonly surfaceNormal?: Vec3;
  readonly bountyCredits: number;
  readonly strategicTonnage: number;
}

export interface LandStrikeTarget extends StrategicLandTargetDefinition {
  destroyed: boolean;
  hitCount: number;
}

export interface PlanetVisualConfig {
  planetName: string;
  primaryColor: string;
  secondaryColor: string;
  atmosphereColor: string;
  hasRings?: boolean;
  ringColor?: string;
  moons: Array<{
    name: string;
    colonyName: string;
    color: string;
    radius: number;
  }>;
}

export interface TheaterSector {
  readonly id: string;
  readonly domain?: TheaterDomain;
  readonly name: string;
  readonly subtitle: string;
  readonly coordinatesLabel: string;
  readonly waterDepthMeters: number;
  readonly thermoclineDepthMeters: number;
  readonly defaultTimeOfDay: TimeOfDay;
  readonly shippingDensity: 'moderate' | 'heavy' | 'warzone';
  readonly description: string;
  readonly orbitAuLabel?: string;
  readonly planetVisual?: PlanetVisualConfig;
  readonly strategicTargets?: StrategicLandTargetDefinition[];
}

export interface MissionObjective {
  id: string;
  description: string;
  targetBlueprintIds?: VesselBlueprintId[];
  requiredCount: number;
  currentCount: number;
  completed: boolean;
  optional?: boolean;
}

export interface WW3MissionDefinition {
  readonly id: string;
  readonly domain?: TheaterDomain;
  readonly codeName: string;
  readonly title: string;
  readonly theaterId: string;
  readonly difficulty: 'MODERATE' | 'HIGH' | 'EXTREME';
  readonly rewardCredits: number;
  readonly timeOfDay: TimeOfDay;
  readonly briefing: string;
  readonly intelSummary: string[];
  readonly spawns: Array<{
    blueprintId: VesselBlueprintId;
    name: string;
    hullNumber: string;
    offsetX: number;
    offsetZ: number;
    headingDeg: number;
    isMissionTarget: boolean;
  }>;
  readonly surviveMinutes?: number;
}

export type TacticalOrderKind = 'hunt_cargo' | 'hunt_warship' | 'nuke_city_close';

export interface ActiveTacticalOrder {
  id: string;
  sequenceNumber: number;
  kind: TacticalOrderKind;
  precedence: 'FLASH // IMMEDIATE' | 'EMERGENCY ACTION MESSAGE';
  issuer: string;
  authCode: string;
  title: string;
  directiveText: string;
  targetVesselId?: string;
  targetLandId?: string;
  targetName: string;
  maxLaunchRangeMeters?: number;
  currentRangeMeters: number;
  bearingDeg: number;
  inLaunchBasket: boolean;
  rewardCredits: number;
  completed: boolean;
}

export interface SandboxSettings {
  infiniteAmmo: boolean;
  invulnerable: boolean;
  aiAggression: 'passive' | 'realistic' | 'hostile';
  timeOfDay: TimeOfDay;
}

export interface GlobalConvoyContact {
  id: string;
  name: string;
  classification: string;
  kind: 'convoy' | 'task_force' | 'patrol_sub' | 'tanker_line';
  faction: 'hostile' | 'neutral_shipping';
  lat: number;
  lon: number;
  headingDeg: number;
  speedKnots: number;
  vesselBlueprints: VesselBlueprintId[];
  intercepted: boolean;
}

export interface WorldGlobeState {
  lat: number;
  lon: number;
  regionId: string;
  regionName: string;
  nearestCoastKm: number;
  coastalBearingDeg: number;
  waypointLat: number | null;
  waypointLon: number | null;
  waypointLabel: string | null;
  distanceToWaypointNm: number;
  globalConvoys: GlobalConvoyContact[];
}

export interface WorldSnapshot {
  domain: TheaterDomain;
  mode: GameMode;
  missionId?: string;
  sector: TheaterSector;
  globe: WorldGlobeState;
  elapsedSec: number;
  paused: boolean;
  timeOfDay: TimeOfDay;
  thermoclineDepthMeters: number;
  seaFloorDepthMeters: number;
  defcon: DefconLevel;
  heatScore: number; // 0..100 escalates DEFCON
  player: PlayerSubmarineState;
  vessels: WorldVessel[];
  landTargets: LandStrikeTarget[];
  projectiles: ActiveProjectile[];
  decoys: AcousticDecoy[];
  selectedTargetId: string | null;
  selectedLandTargetId: string | null;
  followedProjectileId: string | null;
  objectives: MissionObjective[];
  activeOrder: ActiveTacticalOrder | null;
  ordersCompleted: number;
  missionStatus: 'active' | 'victory' | 'failed';
  sessionTonnageSunk: number;
  sessionShipsSunk: number;
  sessionCreditsEarned: number;
  recentEvents: CombatEvent[];
  sandbox: SandboxSettings;
}

export interface CareerProfile {
  commanderName: string;
  credits: number;
  totalTonnageSunk: number;
  totalShipsSunk: number;
  selectedSubClass: SubmarineClassId;
  unlockedSubs: SubmarineClassId[];
  completedMissions: string[];
  upgrades: Record<SubmarineClassId, SubmarineUpgrades>;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}
