using System;
using System.Collections.Generic;
using System.Linq;
using SilentRunning.Core;
using UnityEngine;

namespace SilentRunning.Simulation
{
    public class TorpedoTubeRuntime
    {
        public int Index;
        public bool Ready = true;
        public float ReloadRemaining;
    }

    public class PlayerSubRuntime
    {
        public SubmarineClassId ClassId;
        public Vector3 Position;
        public float HeadingDeg;
        public float TargetHeadingDeg;
        public float RudderInput;
        public float SpeedKnots;
        public ThrottleSetting Throttle = ThrottleSetting.AheadOneThird;
        public float DepthMeters = 14f;
        public float TargetDepthMeters = 14f;
        public float PitchDeg;
        public float RollDeg;
        public float Hull;
        public float MaxHull;
        public bool SilentRunning;
        public bool CaterpillarDrive;
        public bool Cloaked;
        public float CloakEnergyPct = 100f;
        public float CloakCooldownSec;
        public bool Cavitating;
        public bool PeriscopeRaised = true;
        public int RadiatedNoiseDb = 92;

        public int TorpedoReserve;
        public int HarpoonReserve;
        public int TomahawkReserve;
        public int NuclearReserve = 4;
        public int DecoyReserve = 8;
        public float VlsCooldown;
        public float NuclearCooldown;
        public float DecoyCooldown;
        public float PingCooldown;
        public List<TorpedoTubeRuntime> Tubes = new List<TorpedoTubeRuntime>();
    }

    public class WorldVesselRuntime
    {
        public string Id;
        public VesselBlueprintId BlueprintId;
        public string Name;
        public string HullNumber;
        public VesselCategory Category;
        public Vector3 Position;
        public float HeadingDeg;
        public float TargetHeadingDeg;
        public float SpeedKnots;
        public float DepthMeters;
        public float TargetDepthMeters;
        public float Hull;
        public float MaxHull;
        public bool IsMissionTarget;
        public bool Destroyed;
        public float SinkingProgress;
        public string AiMode = "patrol";
        public float AiTimer = 14f;
        public float FireCooldown = 10f;
        public float PingCooldown = 12f;

        public float SonarQuality = 35f;
        public bool Detected = true;
        public bool Classified;
        public float BearingDeg;
        public float RangeMeters;
    }

    public class ActiveProjectileRuntime
    {
        public string Id;
        public WeaponKind Kind;
        public bool PlayerOwned;
        public string TargetId;
        public Vector3 TargetPosition;
        public string TargetLabel;
        public Vector3 LaunchOrigin;
        public float BallisticProgress;

        public Vector3 Position;
        public float HeadingDeg;
        public float CommandedHeadingDeg;
        public float PitchDeg;
        public float SpeedKnots;
        public float DepthMeters;
        public float TargetDepthMeters;
        public bool WireIntact;
        public string Phase;
        public float FuelSec = 85f;
        public float ArmingSec = 1.0f;
        public float Damage;
        public bool Exploded;
    }

    public class DecoyRuntime
    {
        public string Id;
        public Vector3 Position;
        public float DepthMeters;
        public float RemainingSec = 25f;
    }

    public struct SimCombatEvent
    {
        public string Type; // torpedo_launch, missile_launch, missile_broach, nuclear_launch, nuclear_detonation, hit, sunk, ping, incoming_torpedo, radio
        public Vector3 Position;
        public float Magnitude;
        public string Message;
        public bool Critical;
    }

    /// <summary>
    /// Complete C# Naval & Space Submarine Combat Simulation Engine.
    /// World Coordinates: +Z = 000° North, +X = 090° East, +Y = Elevation (-DepthMeters).
    /// </summary>
    public class SilentRunningSimEngine
    {
        private const float KnotsToMps = 0.78f;
        private static readonly float[] ThrottleRatios = { -0.35f, 0f, 0.25f, 0.48f, 0.68f, 0.86f, 1.0f };

        public TheaterDomain Domain { get; private set; }
        public GameMode Mode { get; private set; }
        public SectorDefinition Sector { get; private set; }
        public CampaignMissionSpec ActiveMission { get; private set; }

        public PlayerSubRuntime Player { get; private set; }
        public List<WorldVesselRuntime> Vessels { get; } = new List<WorldVesselRuntime>();
        public List<StrategicStrikeTarget> LandTargets { get; } = new List<StrategicStrikeTarget>();
        public List<ActiveProjectileRuntime> Projectiles { get; } = new List<ActiveProjectileRuntime>();
        public List<DecoyRuntime> Decoys { get; } = new List<DecoyRuntime>();
        public Queue<SimCombatEvent> PendingEvents { get; } = new Queue<SimCombatEvent>();

        public string SelectedVesselId { get; set; }
        public string SelectedLandTargetId { get; set; }
        public string FollowedProjectileId { get; set; }

        public float ElapsedSec { get; private set; }
        public int Defcon { get; private set; } = 5;
        public int HeatScore { get; private set; }
        public int ShipsSunk { get; private set; }
        public int TonnageSunk { get; private set; }
        public int CreditsEarned { get; private set; }
        public bool InfiniteAmmo { get; set; }
        public bool Invulnerable { get; set; }
        public string MissionStatus { get; private set; } = "active"; // active, victory, failed
        public string LastRadioBanner { get; private set; } = "ALL SYSTEMS NOMINAL — STANDING BY.";

        private int _seq = 1;
        private float _spawnDirectorTimer = 22f;

        public void StartSession(
            TheaterDomain domain,
            GameMode mode,
            SubmarineClassId subClass,
            SectorDefinition sector,
            CampaignMissionSpec mission = null)
        {
            Domain = domain;
            Mode = mode;
            Sector = sector;
            ActiveMission = mission;
            ElapsedSec = 0f;
            MissionStatus = "active";
            ShipsSunk = 0;
            TonnageSunk = 0;
            CreditsEarned = 0;
            HeatScore = mode == GameMode.Mission ? 65 : 0;
            Defcon = mode == GameMode.Mission ? 2 : 5;
            InfiniteAmmo = mode == GameMode.Sandbox;

            Vessels.Clear();
            LandTargets.Clear();
            Projectiles.Clear();
            Decoys.Clear();
            PendingEvents.Clear();

            var spec = SilentRunningCatalog.Submarines[subClass];
            float startDep = domain == TheaterDomain.Space ? 32f : (mode == GameMode.Mission ? 58f : 13f);
            Player = new PlayerSubRuntime
            {
                ClassId = subClass,
                Position = new Vector3(0f, -startDep, 0f),
                HeadingDeg = 0f,
                TargetHeadingDeg = 0f,
                SpeedKnots = 8f,
                Throttle = ThrottleSetting.AheadOneThird,
                DepthMeters = startDep,
                TargetDepthMeters = startDep,
                Hull = spec.MaxHull,
                MaxHull = spec.MaxHull,
                Cloaked = domain == TheaterDomain.Space,
                CloakEnergyPct = 100f,
                PeriscopeRaised = domain == TheaterDomain.Space || startDep <= 20f,
                TorpedoReserve = spec.TorpedoTubes * 4,
                HarpoonReserve = Mathf.CeilToInt(spec.VlsCells * 0.6f),
                TomahawkReserve = Mathf.Max(4, Mathf.FloorToInt(spec.VlsCells * 0.4f)),
                NuclearReserve = 4,
                DecoyReserve = 8
            };
            for (int i = 0; i < spec.TorpedoTubes; i++)
                Player.Tubes.Add(new TorpedoTubeRuntime { Index = i + 1, Ready = true });

            foreach (var st in sector.StrategicTargets)
            {
                LandTargets.Add(new StrategicStrikeTarget
                {
                    Id = st.Id,
                    Name = st.Name,
                    CategoryLabel = st.CategoryLabel,
                    Kind = st.Kind,
                    Position = st.Position,
                    BountyCredits = st.BountyCredits,
                    StrategicTonnage = st.StrategicTonnage,
                    Destroyed = false
                });
            }
            SelectedLandTargetId = LandTargets.FirstOrDefault()?.Id;

            if (mode == GameMode.Mission && mission != null)
            {
                int idx = 0;
                foreach (var sp in mission.Spawns)
                {
                    var v = SpawnVessel(sp.Blueprint, sp.OffsetXZ.x, sp.OffsetXZ.y, sp.HeadingDeg, sp.Name, sp.HullNumber, idx++);
                    v.IsMissionTarget = sp.IsPrimaryTarget;
                }
                Emit("radio", Vector3.zero, 1f, $"{mission.CodeName}: Weapons free. Prosecute primary targets.", false);
            }
            else if (mode == GameMode.OpenWorld)
            {
                SpawnVessel(VesselBlueprintId.ContainerShip, -190f, 820f, 95f, null, null, 0);
                SpawnVessel(VesselBlueprintId.Supertanker, 260f, 1180f, 268f, null, null, 1);
                SpawnVessel(VesselBlueprintId.LngCarrier, 580f, 1560f, 255f, null, null, 2);
                SpawnVessel(VesselBlueprintId.AswFrigate, 120f, 1740f, 265f, null, null, 3);
                SpawnVessel(VesselBlueprintId.GuidedDestroyer, -420f, 1980f, 110f, null, null, 4);
                Emit("radio", Vector3.zero, 1f, $"PATROL SECTOR {sector.Name}: Weapons free. Watch DEFCON escalation.", false);
            }
            else
            {
                SpawnVessel(VesselBlueprintId.ContainerShip, -220f, 760f, 90f, null, null, 0);
                SpawnVessel(VesselBlueprintId.Supertanker, 240f, 1020f, 270f, null, null, 1);
                SpawnVessel(VesselBlueprintId.KirovBattlecruiser, 0f, 1520f, 180f, null, null, 2);
                Emit("radio", Vector3.zero, 1f, "SANDBOX PROVING GROUNDS: Infinite ordnance & live Fleet Spawner active.", false);
            }

            StepSonarTracking(1.2f);
            SelectedVesselId = Vessels.FirstOrDefault()?.Id;
        }

        public WorldVesselRuntime SpawnVessel(
            VesselBlueprintId bpId,
            float x,
            float z,
            float headingDeg,
            string customName = null,
            string customHull = null,
            int depthSeed = 0)
        {
            var spec = SilentRunningCatalog.Vessels[bpId];
            float dep = Domain == TheaterDomain.Space
                ? 24f + ((depthSeed + _seq) % 5) * 18f
                : spec.DefaultDepthMeters;

            string vName = customName ?? (Domain == TheaterDomain.Space ? spec.SpaceName : spec.NavalName);
            string vHull = customHull ?? $"{bpId.ToString().Substring(0, 3).ToUpperInvariant()}-{100 + _seq}";

            var v = new WorldVesselRuntime
            {
                Id = "v-" + (_seq++),
                BlueprintId = bpId,
                Name = vName,
                HullNumber = vHull,
                Category = spec.Category,
                Position = new Vector3(x, -dep, z),
                HeadingDeg = NormalizeDeg(headingDeg),
                TargetHeadingDeg = NormalizeDeg(headingDeg),
                SpeedKnots = spec.CruiseSpeedKnots,
                DepthMeters = dep,
                TargetDepthMeters = dep,
                Hull = spec.MaxHull,
                MaxHull = spec.MaxHull,
                Detected = true,
                Classified = Mode == GameMode.Sandbox,
                SonarQuality = Mode == GameMode.Sandbox ? 100f : 38f
            };
            UpdateBearingAndRange(v);
            Vessels.Add(v);
            return v;
        }

        public void SpawnCarrierStrikeGroupAhead()
        {
            float rad = Player.HeadingDeg * Mathf.Deg2Rad;
            float cx = Player.Position.x + Mathf.Sin(rad) * 1450f;
            float cz = Player.Position.z + Mathf.Cos(rad) * 1450f;

            var cv = SpawnVessel(VesselBlueprintId.AircraftCarrier, cx, cz, 125f, null, null, 1);
            SpawnVessel(VesselBlueprintId.GuidedDestroyer, cx - 360f, cz - 260f, 125f, null, null, 2);
            SpawnVessel(VesselBlueprintId.AswFrigate, cx + 360f, cz - 240f, 125f, null, null, 3);
            SpawnVessel(VesselBlueprintId.KirovBattlecruiser, cx, cz + 420f, 125f, null, null, 4);
            SelectedVesselId = cv.Id;
            Emit("radio", cv.Position, 1f, "Carrier Strike Group spawned 1.45 km off your bow!", true);
        }

        public void Step(float rawDt)
        {
            if (MissionStatus != "active") return;
            float dt = Mathf.Clamp(rawDt, 0.001f, 0.1f);
            ElapsedSec += dt;

            StepPlayerPhysics(dt);
            StepSonarTracking(dt);
            StepVesselAi(dt);
            StepProjectilesAndImpacts(dt);

            for (int i = Decoys.Count - 1; i >= 0; i--)
            {
                Decoys[i].RemainingSec -= dt;
                if (Decoys[i].RemainingSec <= 0f) Decoys.RemoveAt(i);
            }

            Projectiles.RemoveAll(p => p.Exploded);
            if (FollowedProjectileId != null && !Projectiles.Any(p => p.Id == FollowedProjectileId))
                FollowedProjectileId = null;

            if (Mode == GameMode.OpenWorld)
            {
                _spawnDirectorTimer -= dt;
                if (_spawnDirectorTimer <= 0f && Vessels.Count(v => !v.Destroyed) < 9)
                {
                    _spawnDirectorTimer = 26f;
                    float ang = UnityEngine.Random.Range(-65f, 65f) * Mathf.Deg2Rad;
                    float bx = Player.Position.x + Mathf.Sin(ang) * 2400f;
                    float bz = Player.Position.z + Mathf.Cos(ang) * 2400f;
                    var pool = Defcon <= 2
                        ? new[] { VesselBlueprintId.GuidedDestroyer, VesselBlueprintId.AkulaSsn, VesselBlueprintId.KirovBattlecruiser }
                        : new[] { VesselBlueprintId.ContainerShip, VesselBlueprintId.Supertanker, VesselBlueprintId.AswFrigate };
                    SpawnVessel(pool[UnityEngine.Random.Range(0, pool.Length)], bx, bz, UnityEngine.Random.Range(0f, 360f));
                }
            }

            if (Player.Hull <= 0f)
            {
                MissionStatus = "failed";
                Emit("radio", Player.Position, 2f, "CRITICAL HULL BREACH — VESSEL LOST WITH ALL HANDS.", true);
                return;
            }

            if (Mode == GameMode.Mission && ActiveMission != null)
            {
                int req = Vessels.Count(v => v.IsMissionTarget);
                int sunk = Vessels.Count(v => v.IsMissionTarget && v.Destroyed);
                if (req > 0 && sunk >= req)
                {
                    CreditsEarned += ActiveMission.RewardCredits;
                    MissionStatus = "victory";
                    Emit("radio", Player.Position, 1.5f, $"MISSION ACCOMPLISHED — ALL PRIMARY TARGETS NEUTRALIZED (+{ActiveMission.RewardCredits} CR).", false);
                }
            }
        }

        private void StepPlayerPhysics(float dt)
        {
            var spec = SilentRunningCatalog.Submarines[Player.ClassId];
            ThrottleSetting effThrottle = Player.SilentRunning && (int)Player.Throttle > (int)ThrottleSetting.AheadOneThird
                ? ThrottleSetting.AheadOneThird
                : Player.Throttle;

            float desiredSpeed = Player.CaterpillarDrive
                ? Mathf.Clamp(ThrottleRatios[(int)Player.Throttle] * spec.MaxSpeedKnots, -spec.MaxSpeedKnots * 0.3f, spec.MaxSpeedKnots * 0.82f)
                : ThrottleRatios[(int)effThrottle] * spec.MaxSpeedKnots;
            Player.SpeedKnots = Mathf.MoveTowards(Player.SpeedKnots, desiredSpeed, 3.2f * dt);

            float flow = Mathf.Clamp(Mathf.Abs(Player.SpeedKnots) / 15f, 0.25f, 1.15f);
            float maxTurn = 10.5f * flow;

            if (Mathf.Abs(Player.RudderInput) > 0.04f)
            {
                Player.HeadingDeg = NormalizeDeg(Player.HeadingDeg + Player.RudderInput * maxTurn * dt);
                Player.TargetHeadingDeg = Player.HeadingDeg;
                Player.RollDeg = Mathf.Lerp(Player.RollDeg, -Player.RudderInput * 11f * flow, dt * 3f);
            }
            else
            {
                float dH = Mathf.DeltaAngle(Player.HeadingDeg, Player.TargetHeadingDeg);
                float step = Mathf.Sign(dH) * Mathf.Min(Mathf.Abs(dH), maxTurn * dt);
                Player.HeadingDeg = NormalizeDeg(Player.HeadingDeg + step);
                Player.RollDeg = Mathf.Lerp(Player.RollDeg, Mathf.Abs(dH) > 1f ? -Mathf.Sign(dH) * 7.5f * flow : 0f, dt * 3f);
            }

            float maxFloor = Mathf.Max(40f, Sector.SeaFloorDepth - 12f);
            Player.TargetDepthMeters = Mathf.Clamp(Player.TargetDepthMeters, 0f, maxFloor);
            float depErr = Player.TargetDepthMeters - Player.DepthMeters;
            float desiredPitch = Mathf.Clamp(depErr * 0.48f, -24f, 24f); // +Pitch = nose down in Unity Euler X
            Player.PitchDeg = Mathf.Lerp(Player.PitchDeg, desiredPitch, dt * 2.4f);

            float ballast = Mathf.Clamp(depErr * 0.30f, -2.8f, 2.8f);
            float lift = Mathf.Sin(Player.PitchDeg * Mathf.Deg2Rad) * Mathf.Abs(Player.SpeedKnots) * KnotsToMps * 0.55f;
            Player.DepthMeters = Mathf.Clamp(Player.DepthMeters + (ballast + lift) * dt, 0f, maxFloor);
            Player.Position.y = -Player.DepthMeters;

            if (Domain == TheaterDomain.Naval && Player.DepthMeters > 23f)
                Player.PeriscopeRaised = false;

            float rad = Player.HeadingDeg * Mathf.Deg2Rad;
            float fwdMps = Player.SpeedKnots * KnotsToMps;
            Player.Position.x += Mathf.Sin(rad) * fwdMps * dt;
            Player.Position.z += Mathf.Cos(rad) * fwdMps * dt;

            // Indefinite Space Phase-Cloak / Naval MHD Caterpillar Drive (never wears off unless firing weapons!)
            Player.CloakEnergyPct = 100f;
            Player.CloakCooldownSec = Mathf.Max(0f, Player.CloakCooldownSec - dt);

            float cavThresh = 11.5f + Player.DepthMeters * 0.07f;
            Player.Cavitating = Player.CaterpillarDrive ? false : Mathf.Abs(Player.SpeedKnots) > cavThresh;
            float quietMod = (Player.SilentRunning ? -8f : 0f) + (Player.CaterpillarDrive ? -34f : 0f) + (Player.Cloaked ? -26f : 0f);
            float spdNoise = Player.CaterpillarDrive ? Mathf.Min(3.5f, Mathf.Abs(Player.SpeedKnots) * 0.12f) : Mathf.Pow(Mathf.Abs(Player.SpeedKnots), 1.3f) * 0.65f;
            Player.RadiatedNoiseDb = Mathf.Max(48, Mathf.RoundToInt(spec.BaseNoiseDb + quietMod + spdNoise + (Player.Cavitating ? 28f : 0f)));

            if (Player.DepthMeters > spec.TestDepthMeters && !Invulnerable)
            {
                float crushRatio = (Player.DepthMeters - spec.TestDepthMeters) / Mathf.Max(1f, spec.CrushDepthMeters - spec.TestDepthMeters);
                Player.Hull = Mathf.Max(0f, Player.Hull - (2.0f + crushRatio * 14f) * dt);
            }

            Player.VlsCooldown = Mathf.Max(0f, Player.VlsCooldown - dt);
            Player.NuclearCooldown = Mathf.Max(0f, Player.NuclearCooldown - dt);
            Player.DecoyCooldown = Mathf.Max(0f, Player.DecoyCooldown - dt);
            Player.PingCooldown = Mathf.Max(0f, Player.PingCooldown - dt);

            foreach (var t in Player.Tubes)
            {
                if (!t.Ready && (InfiniteAmmo || Player.TorpedoReserve > 0))
                {
                    t.ReloadRemaining = Mathf.Max(0f, t.ReloadRemaining - dt);
                    if (t.ReloadRemaining <= 0f) t.Ready = true;
                }
            }
        }

        private void StepSonarTracking(float dt)
        {
            foreach (var v in Vessels)
            {
                if (v.Destroyed) continue;
                UpdateBearingAndRange(v);
                var spec = SilentRunningCatalog.Vessels[v.BlueprintId];
                bool acrossLayer = (Player.DepthMeters < Sector.ThermoclineDepth) != (v.DepthMeters < Sector.ThermoclineDepth);
                float snr = spec.BaseNoiseDb - 20f * Mathf.Log10(Mathf.Max(10f, v.RangeMeters)) - (acrossLayer ? 12f : 0f) - (Player.Cavitating ? 16f : 0f);
                if (snr > 46f || v.RangeMeters < 1600f)
                {
                    v.Detected = true;
                    v.SonarQuality = Mathf.Min(100f, v.SonarQuality + Mathf.Clamp(snr - 42f, 4f, 22f) * dt);
                    if (v.SonarQuality >= 58f) v.Classified = true;
                }
            }
        }

        private void StepVesselAi(float dt)
        {
            foreach (var v in Vessels)
            {
                var spec = SilentRunningCatalog.Vessels[v.BlueprintId];
                if (v.Destroyed)
                {
                    v.SinkingProgress = Mathf.Min(1f, v.SinkingProgress + dt * 0.08f);
                    v.SpeedKnots = Mathf.Max(0f, v.SpeedKnots - dt * 2.0f);
                    float sRad = v.HeadingDeg * Mathf.Deg2Rad;
                    v.Position.x += Mathf.Sin(sRad) * v.SpeedKnots * KnotsToMps * dt;
                    v.Position.z += Mathf.Cos(sRad) * v.SpeedKnots * KnotsToMps * dt;
                    continue;
                }

                v.AiTimer -= dt;
                v.FireCooldown = Mathf.Max(0f, v.FireCooldown - dt);
                v.PingCooldown = Mathf.Max(0f, v.PingCooldown - dt);

                float dist = HorizontalDist(v.Position, Player.Position);
                bool playerStealthed = Domain == TheaterDomain.Space
                    ? Player.Cloaked
                    : (Player.CaterpillarDrive || (Player.SilentRunning && !Player.Cavitating && Player.DepthMeters >= 10f));
                bool visualSpotted = Domain == TheaterDomain.Space
                    ? (!Player.Cloaked && dist < 4400f)
                    : (!Player.CaterpillarDrive && Player.DepthMeters < 9f && dist < 1650f);
                float detectRange = (Player.RadiatedNoiseDb - 76f) * 56f;
                bool sensesPlayer = !playerStealthed && (visualSpotted || dist < detectRange);

                if (playerStealthed && v.AiMode == "attack")
                    v.AiMode = "patrol";
                else if (spec.Category != VesselCategory.Civilian && sensesPlayer && dist < 5200f)
                    v.AiMode = spec.ArmedWithTorpedoes ? "attack" : "evade";

                if (v.AiMode == "patrol")
                {
                    v.SpeedKnots = spec.CruiseSpeedKnots;
                    if (v.AiTimer <= 0f)
                    {
                        v.AiTimer = UnityEngine.Random.Range(16f, 32f);
                        v.TargetHeadingDeg = NormalizeDeg(v.HeadingDeg + UnityEngine.Random.Range(-25f, 25f));
                    }
                }
                else if (v.AiMode == "evade")
                {
                    v.SpeedKnots = spec.MaxSpeedKnots;
                    v.TargetHeadingDeg = NormalizeDeg(BearingDeg(Player.Position, v.Position) + 22f);
                }
                else if (v.AiMode == "attack")
                {
                    v.SpeedKnots = Mathf.Min(spec.MaxSpeedKnots, spec.CruiseSpeedKnots * 1.32f);
                    float brgToSub = BearingDeg(v.Position, Player.Position);
                    v.TargetHeadingDeg = dist < 760f ? NormalizeDeg(brgToSub + 75f) : brgToSub;

                    if (spec.HasActiveSonar && v.PingCooldown <= 0f && dist < 4800f)
                    {
                        v.PingCooldown = 18f;
                        Emit("ping", v.Position, 1f, $"HOSTILE ACTIVE PING FROM {(v.Classified ? v.Name : "WARSHIP")} ({Mathf.RoundToInt(dist)}m)!", true);
                    }

                    if (spec.ArmedWithTorpedoes && v.FireCooldown <= 0f && dist < 3400f && dist > 340f)
                    {
                        v.FireCooldown = 26f;
                        SpawnEnemyTorpedo(v);
                    }
                }

                float turn = (spec.Category == VesselCategory.Civilian ? 3.5f : 7.2f) * dt;
                float dH = Mathf.DeltaAngle(v.HeadingDeg, v.TargetHeadingDeg);
                v.HeadingDeg = NormalizeDeg(v.HeadingDeg + Mathf.Sign(dH) * Mathf.Min(Mathf.Abs(dH), turn));

                float rad = v.HeadingDeg * Mathf.Deg2Rad;
                v.Position.x += Mathf.Sin(rad) * v.SpeedKnots * KnotsToMps * dt;
                v.Position.z += Mathf.Cos(rad) * v.SpeedKnots * KnotsToMps * dt;
                v.Position.y = -v.DepthMeters;
            }
        }

        private void StepProjectilesAndImpacts(float dt)
        {
            bool isSpace = Domain == TheaterDomain.Space;

            foreach (var p in Projectiles)
            {
                if (p.Exploded) continue;
                p.FuelSec -= dt;
                p.ArmingSec = Mathf.Max(0f, p.ArmingSec - dt);
                if (p.FuelSec <= 0f) { p.Exploded = true; continue; }

                Vector3 prev = p.Position;

                if (p.Kind == WeaponKind.TridentNuclearSlbm)
                {
                    var liveFleet = Vessels.FirstOrDefault(v => v.Id == p.TargetId && !v.Destroyed);
                    if (liveFleet != null) p.TargetPosition = liveFleet.Position;

                    if (!isSpace && p.Phase == "underwater_launch")
                    {
                        p.Position.y += 34f * dt;
                        p.PitchDeg = -86f;
                        if (p.Position.y >= 0f)
                        {
                            p.Phase = "ballistic_boost";
                            p.LaunchOrigin = new Vector3(p.Position.x, 0f, p.Position.z);
                            p.BallisticProgress = 0f;
                            Emit("missile_broach", p.LaunchOrigin, 1.8f, "TRIDENT II D5 SLBM BROACHED OCEAN — BOOSTER IGNITED!", true);
                        }
                        continue;
                    }

                    float chord = Mathf.Max(180f, Vector3.Distance(p.LaunchOrigin, p.TargetPosition));
                    float progressRate = isSpace
                        ? 1f / Mathf.Clamp(chord / 780f, 2.4f, 5.0f)
                        : 520f / chord;
                    p.BallisticProgress = Mathf.Min(1f, p.BallisticProgress + progressRate * dt);

                    float arcPeak = isSpace ? Mathf.Min(85f, chord * 0.035f) : Mathf.Clamp(chord * 0.23f, 320f, 940f);
                    float lift = 4f * p.BallisticProgress * (1f - p.BallisticProgress) * arcPeak;
                    Vector3 nextPos = Vector3.Lerp(p.LaunchOrigin, p.TargetPosition, p.BallisticProgress) + Vector3.up * lift;

                    Vector3 delta = nextPos - prev;
                    float hSpan = Mathf.Sqrt(delta.x * delta.x + delta.z * delta.z);
                    if (hSpan > 0.001f) p.HeadingDeg = NormalizeDeg(Mathf.Atan2(delta.x, delta.z) * Mathf.Rad2Deg);
                    p.PitchDeg = -Mathf.Atan2(delta.y, Mathf.Max(0.1f, hSpan)) * Mathf.Rad2Deg;
                    p.Position = nextPos;

                    if (p.BallisticProgress >= 1f)
                    {
                        p.Exploded = true;
                        p.Position = p.TargetPosition;
                        DetonateNuclearWarhead(p);
                    }
                    continue;
                }

                if (p.Kind == WeaponKind.Mk48Torpedo)
                {
                    float desiredHdg = p.CommandedHeadingDeg;
                    float desiredDep = p.TargetDepthMeters;

                    var decoy = Decoys.FirstOrDefault(d => p.PlayerOwned == false && HorizontalDist(p.Position, d.Position) < 900f);
                    if (decoy != null)
                    {
                        desiredHdg = BearingDeg(p.Position, decoy.Position);
                        desiredDep = decoy.DepthMeters;
                        if (Vector3.Distance(p.Position, decoy.Position) < 22f)
                        {
                            p.Exploded = true;
                            decoy.RemainingSec = 0f;
                            Emit("hit", p.Position, 0.8f, "Incoming torpedo seduced and detonated on decoy!", false);
                            continue;
                        }
                    }
                    else if (p.PlayerOwned)
                    {
                        var vTarget = ResolveBestTargetForProjectile(p);
                        if (vTarget != null)
                        {
                            desiredHdg = BearingDeg(p.Position, vTarget.Position);
                            desiredDep = isSpace || vTarget.Category == VesselCategory.Submarine ? vTarget.DepthMeters : 4.5f;
                        }
                    }
                    else
                    {
                        bool stealthed = Domain == TheaterDomain.Space ? Player.Cloaked : (Player.CaterpillarDrive || Player.SilentRunning);
                        if (stealthed)
                        {
                            p.TargetId = null;
                            desiredHdg = NormalizeDeg(p.HeadingDeg + 26f);
                        }
                        else if (p.TargetId == "player" && HorizontalDist(p.Position, Player.Position) < 3600f)
                        {
                            desiredHdg = BearingDeg(p.Position, Player.Position);
                            desiredDep = Player.DepthMeters;
                        }
                    }

                    float speedMps = (isSpace ? 76f : 54f) * KnotsToMps;
                    float dH = Mathf.DeltaAngle(p.HeadingDeg, desiredHdg);
                    p.HeadingDeg = NormalizeDeg(p.HeadingDeg + Mathf.Sign(dH) * Mathf.Min(Mathf.Abs(dH), (isSpace ? 64f : 32f) * dt));

                    if (isSpace)
                    {
                        Vector3 tPos = p.PlayerOwned
                            ? (Vessels.FirstOrDefault(v => v.Id == p.TargetId && !v.Destroyed)?.Position ?? new Vector3(p.Position.x, -desiredDep, p.Position.z))
                            : Player.Position;
                        float hDist = Mathf.Max(1f, HorizontalDist(p.Position, tPos));
                        float pitchRad = Mathf.Atan2(tPos.y - p.Position.y, hDist);
                        p.PitchDeg = -pitchRad * Mathf.Rad2Deg;
                        float rad = p.HeadingDeg * Mathf.Deg2Rad;
                        p.Position.x += Mathf.Sin(rad) * Mathf.Cos(pitchRad) * speedMps * dt;
                        p.Position.z += Mathf.Cos(rad) * Mathf.Cos(pitchRad) * speedMps * dt;
                        p.Position.y += Mathf.Sin(pitchRad) * speedMps * dt;
                        p.DepthMeters = -p.Position.y;
                    }
                    else
                    {
                        p.DepthMeters = Mathf.MoveTowards(p.DepthMeters, desiredDep, 18f * dt);
                        p.Position.y = -p.DepthMeters;
                        float rad = p.HeadingDeg * Mathf.Deg2Rad;
                        p.Position.x += Mathf.Sin(rad) * speedMps * dt;
                        p.Position.z += Mathf.Cos(rad) * speedMps * dt;
                    }
                }
                else
                {
                    // VLS Anti-Ship / Space Hypersonic Missiles
                    var vTarget = ResolveBestTargetForProjectile(p);
                    if (isSpace)
                    {
                        float mps = p.Kind == WeaponKind.TomahawkMissile ? 170f : 192f;
                        float pitchRad = 0f;
                        if (vTarget != null)
                        {
                            float brg = BearingDeg(p.Position, vTarget.Position);
                            float dH = Mathf.DeltaAngle(p.HeadingDeg, brg);
                            p.HeadingDeg = NormalizeDeg(p.HeadingDeg + Mathf.Sign(dH) * Mathf.Min(Mathf.Abs(dH), 95f * dt));
                            float hDist = Mathf.Max(1f, HorizontalDist(p.Position, vTarget.Position));
                            pitchRad = Mathf.Atan2(vTarget.Position.y - p.Position.y, hDist);
                        }
                        p.PitchDeg = -pitchRad * Mathf.Rad2Deg;
                        float rad = p.HeadingDeg * Mathf.Deg2Rad;
                        p.Position.x += Mathf.Sin(rad) * Mathf.Cos(pitchRad) * mps * dt;
                        p.Position.z += Mathf.Cos(rad) * Mathf.Cos(pitchRad) * mps * dt;
                        p.Position.y += Mathf.Sin(pitchRad) * mps * dt;
                    }
                    else if (p.Phase == "underwater_launch")
                    {
                        p.Position.y += 28f * dt;
                        p.PitchDeg = -84f;
                        if (p.Position.y >= 0f)
                        {
                            p.Phase = "sea_skim";
                            Emit("missile_broach", new Vector3(p.Position.x, 0f, p.Position.z), 1.1f, "VLS Cruise Missile broached surface — sea-skimming!", false);
                        }
                    }
                    else
                    {
                        if (vTarget != null && vTarget.DepthMeters < 10f)
                        {
                            float brg = BearingDeg(p.Position, vTarget.Position);
                            float dH = Mathf.DeltaAngle(p.HeadingDeg, brg);
                            p.HeadingDeg = NormalizeDeg(p.HeadingDeg + Mathf.Sign(dH) * Mathf.Min(Mathf.Abs(dH), 62f * dt));
                        }
                        float alt = (vTarget != null && HorizontalDist(p.Position, vTarget.Position) < 220f) ? 3.5f : 10.5f;
                        p.Position.y = Mathf.MoveTowards(p.Position.y, alt, 38f * dt);
                        p.PitchDeg = 0f;
                        float rad = p.HeadingDeg * Mathf.Deg2Rad;
                        p.Position.x += Mathf.Sin(rad) * 152f * dt;
                        p.Position.z += Mathf.Cos(rad) * 152f * dt;
                    }
                }

                if (p.ArmingSec > 0f) continue;

                // Swept 3D Segment Collision Check (prevents high-speed tunneling!)
                if (p.PlayerOwned)
                {
                    foreach (var v in Vessels)
                    {
                        if (v.Destroyed) continue;
                        var spec = SilentRunningCatalog.Vessels[v.BlueprintId];
                        Vector3 closest = ClosestPointOnSegment(prev, p.Position, v.Position);
                        float hitRad = Mathf.Max(22f, spec.LengthMeters * 0.44f);
                        float hDist = HorizontalDist(closest, v.Position);
                        float vDist = Mathf.Abs(closest.y - v.Position.y);
                        if (hDist <= hitRad && vDist <= 28f)
                        {
                            p.Exploded = true;
                            p.Position = closest;
                            ApplyDamageToVessel(v, p.Damage, closest);
                            break;
                        }
                    }
                }
                else
                {
                    bool stealthed = Domain == TheaterDomain.Space ? Player.Cloaked : (Player.CaterpillarDrive || Player.SilentRunning);
                    if (stealthed) continue;
                    Vector3 closest = ClosestPointOnSegment(prev, p.Position, Player.Position);
                    if (HorizontalDist(closest, Player.Position) <= 20f && Mathf.Abs(closest.y - Player.Position.y) <= 16f)
                    {
                        p.Exploded = true;
                        if (!Invulnerable) Player.Hull = Mathf.Max(0f, Player.Hull - p.Damage);
                        Emit("hit", Player.Position, 1.35f, "TORPEDO IMPACT ON HULL! Emergency damage control!", true);
                    }
                }
            }
        }

        private void DetonateNuclearWarhead(ActiveProjectileRuntime p)
        {
            var land = LandTargets.FirstOrDefault(lt => lt.Id == p.TargetId);
            if (land != null && !land.Destroyed)
            {
                land.Destroyed = true;
                CreditsEarned += land.BountyCredits;
                TonnageSunk += land.StrategicTonnage;
            }

            int vaporized = 0;
            foreach (var v in Vessels)
            {
                if (v.Destroyed) continue;
                float d = Vector3.Distance(v.Position, p.TargetPosition);
                if (d <= 850f)
                {
                    float dmg = p.Damage * (1f - (d / 1000f) * 0.6f);
                    bool wasAlive = !v.Destroyed;
                    ApplyDamageToVessel(v, dmg, v.Position, suppressEvent: true);
                    if (wasAlive && v.Destroyed) vaporized++;
                }
            }

            HeatScore = 100;
            Defcon = 1;
            string note = vaporized > 0 ? $" ({vaporized} nearby warship(s) vaporized!)" : "";
            Emit("nuclear_detonation", p.TargetPosition, 5.0f, $"THERMONUCLEAR DETONATION ON {p.TargetLabel.ToUpperInvariant()}!{note} — DEFCON 1!", true);
        }

        private void ApplyDamageToVessel(WorldVesselRuntime v, float dmg, Vector3 hitPos, bool suppressEvent = false)
        {
            var spec = SilentRunningCatalog.Vessels[v.BlueprintId];
            v.Hull = Mathf.Max(0f, v.Hull - dmg);
            v.Detected = true;
            v.Classified = true;
            v.SonarQuality = 100f;

            if (v.Hull <= 0f && !v.Destroyed)
            {
                v.Destroyed = true;
                ShipsSunk++;
                TonnageSunk += spec.Tonnage;
                CreditsEarned += spec.BountyCredits;
                HeatScore = Mathf.Min(100, HeatScore + spec.HeatGenerated);
                Defcon = HeatScore >= 80 ? 1 : HeatScore >= 60 ? 2 : HeatScore >= 40 ? 3 : HeatScore >= 20 ? 4 : 5;

                if (!suppressEvent)
                    Emit("sunk", v.Position, spec.Category == VesselCategory.Carrier ? 2.2f : 1.5f, $"{v.Name} ({v.HullNumber}) destroyed! (+{spec.BountyCredits} CR)", false);

                if (SelectedVesselId == v.Id)
                    SelectedVesselId = Vessels.FirstOrDefault(o => !o.Destroyed)?.Id;
            }
            else if (!suppressEvent)
            {
                Emit("hit", hitPos, 1.15f, $"Direct hit on {v.Name}!", false);
            }
        }

        public bool ToggleStealthCloak()
        {
            if (Domain == TheaterDomain.Space)
            {
                if (!Player.Cloaked && Player.CloakCooldownSec > 0f)
                {
                    Emit("radio", Player.Position, 0.5f, $"Weapons transient settling — Phase-Cloak ready in {Player.CloakCooldownSec:F1}s!", true);
                    return false;
                }
                Player.Cloaked = !Player.Cloaked;
                Emit("radio", Player.Position, 0.5f, Player.Cloaked ? "ACTIVE PHASE-CLOAK ENGAGED — Undetectable until weapons fire!" : "CLOAK DISENGAGED — Signature exposed.", false);
                return Player.Cloaked;
            }

            if (!Player.CaterpillarDrive && Player.CloakCooldownSec > 0f)
            {
                Emit("radio", Player.Position, 0.5f, $"Shutter transient settling — MHD Caterpillar Drive ready in {Player.CloakCooldownSec:F1}s!", true);
                return false;
            }
            Player.CaterpillarDrive = !Player.CaterpillarDrive;
            Player.Cloaked = false;
            Emit("radio", Player.Position, 0.5f, Player.CaterpillarDrive ? "MHD CATERPILLAR DRIVE ENGAGED — Zero cavitation, undetectable on sonar until weapons fire!" : "CATERPILLAR DRIVE SECURED — Main rotor engaged.", false);
            return Player.CaterpillarDrive;
        }

        public void RelocateToSector(SectorDefinition nextSector)
        {
            Sector = nextSector;
            Player.Position = new Vector3(0f, -Mathf.Min(Player.DepthMeters, nextSector.SeaFloorDepth - 18f), 0f);
            Player.DepthMeters = -Player.Position.y;
            Player.TargetDepthMeters = Player.DepthMeters;
            Projectiles.Clear();
            Decoys.Clear();
            LandTargets.Clear();
            foreach (var st in nextSector.StrategicTargets)
            {
                LandTargets.Add(new StrategicStrikeTarget
                {
                    Id = st.Id,
                    Name = st.Name,
                    CategoryLabel = st.CategoryLabel,
                    Kind = st.Kind,
                    Position = st.Position,
                    BountyCredits = st.BountyCredits,
                    StrategicTonnage = st.StrategicTonnage,
                    Destroyed = false
                });
            }
            SelectedLandTargetId = LandTargets.FirstOrDefault()?.Id;
            Vessels.Clear();
            SpawnVessel(VesselBlueprintId.ContainerShip, -190f, 820f, 95f, null, null, 0);
            SpawnVessel(VesselBlueprintId.Supertanker, 260f, 1180f, 268f, null, null, 1);
            SpawnVessel(VesselBlueprintId.AswFrigate, 120f, 1740f, 265f, null, null, 2);
            SpawnVessel(VesselBlueprintId.GuidedDestroyer, -420f, 1980f, 110f, null, null, 3);
            SelectedVesselId = Vessels.FirstOrDefault()?.Id;
            Emit("radio", Player.Position, 1f, $"WORLD OCEAN TRANSIT -> {nextSector.Name} [{nextSector.Coordinates}] (Floor {nextSector.SeaFloorDepth}m).", false);
        }

        private void BreakStealthOnWeaponLaunch()
        {
            Player.Cloaked = false;
            Player.CaterpillarDrive = false;
            Player.SilentRunning = false;
            Player.CloakCooldownSec = 3.2f;
            foreach (var v in Vessels)
            {
                if (v.Destroyed || v.Category == VesselCategory.Civilian) continue;
                if (HorizontalDist(v.Position, Player.Position) < 5400f)
                {
                    v.AiMode = "attack";
                    v.FireCooldown = Mathf.Min(v.FireCooldown, 1.4f);
                }
            }
        }

        public ActiveProjectileRuntime FireTorpedo()
        {
            var tube = Player.Tubes.FirstOrDefault(t => t.Ready);
            if (tube == null) return null;
            if (!InfiniteAmmo)
            {
                if (Player.TorpedoReserve <= 0) return null;
                Player.TorpedoReserve--;
                tube.Ready = false;
                tube.ReloadRemaining = SilentRunningCatalog.Submarines[Player.ClassId].ReloadSeconds;
            }

            var target = ResolveSelectedOrBowTarget();
            float hdg = target != null ? BearingDeg(Player.Position, target.Position) : Player.HeadingDeg;
            float bowRad = Player.HeadingDeg * Mathf.Deg2Rad;

            var proj = new ActiveProjectileRuntime
            {
                Id = "torp-" + (_seq++),
                Kind = WeaponKind.Mk48Torpedo,
                PlayerOwned = true,
                TargetId = target?.Id,
                Position = Player.Position + new Vector3(Mathf.Sin(bowRad) * 22f, 0f, Mathf.Cos(bowRad) * 22f),
                HeadingDeg = Domain == TheaterDomain.Space ? hdg : Player.HeadingDeg,
                CommandedHeadingDeg = hdg,
                DepthMeters = Player.DepthMeters,
                TargetDepthMeters = target != null ? target.DepthMeters : Player.DepthMeters,
                WireIntact = true,
                Phase = "torpedo_run",
                ArmingSec = 0.55f,
                Damage = 115f
            };
            Projectiles.Add(proj);
            FollowedProjectileId = proj.Id;
            BreakStealthOnWeaponLaunch();
            Emit("torpedo_launch", proj.Position, 1f, Domain == TheaterDomain.Space ? "Quantum Phase-Torpedo launched! (Hull uncloaked)" : "Tube fired — Mk-48 ADCAP running! (Stealth dropped)", false);
            return proj;
        }

        public ActiveProjectileRuntime FireVlsMissile(WeaponKind kind)
        {
            if (Player.VlsCooldown > 0f) return null;
            if (Domain == TheaterDomain.Naval && Player.DepthMeters > 55f)
            {
                Player.TargetDepthMeters = 42f;
                Emit("radio", Player.Position, 1f, "Ascending to 42m VLS launch depth...", false);
                return null;
            }

            if (!InfiniteAmmo)
            {
                if (kind == WeaponKind.HarpoonMissile)
                {
                    if (Player.HarpoonReserve <= 0) return null;
                    Player.HarpoonReserve--;
                }
                else
                {
                    if (Player.TomahawkReserve <= 0) return null;
                    Player.TomahawkReserve--;
                }
            }

            Player.VlsCooldown = 1.8f;
            var target = ResolveSelectedOrBowTarget();
            float brg = target != null ? BearingDeg(Player.Position, target.Position) : Player.HeadingDeg;

            var proj = new ActiveProjectileRuntime
            {
                Id = "vls-" + (_seq++),
                Kind = kind,
                PlayerOwned = true,
                TargetId = target?.Id,
                Position = Player.Position + Vector3.up * 3.5f,
                HeadingDeg = brg,
                CommandedHeadingDeg = brg,
                DepthMeters = Player.DepthMeters,
                Phase = Domain == TheaterDomain.Space ? "space_cruise" : "underwater_launch",
                ArmingSec = 0.45f,
                Damage = kind == WeaponKind.TomahawkMissile ? 165f : 110f
            };
            Projectiles.Add(proj);
            FollowedProjectileId = proj.Id;
            BreakStealthOnWeaponLaunch();
            Emit("missile_launch", proj.Position, 1f, Domain == TheaterDomain.Space ? "VLS Orbital Strike Missile launched! (Hull uncloaked)" : "VLS capsule launched! (Stealth dropped)", false);
            return proj;
        }

        public ActiveProjectileRuntime FireNuclearStrike(string explicitTargetId = null)
        {
            if (Player.NuclearCooldown > 0f) return null;
            if (Domain == TheaterDomain.Naval && Player.DepthMeters > 68f)
            {
                Player.TargetDepthMeters = 42f;
                Emit("radio", Player.Position, 1f, "Ascending above 68m SLBM launch depth...", true);
                return null;
            }
            if (!InfiniteAmmo)
            {
                if (Player.NuclearReserve <= 0) return null;
                Player.NuclearReserve--;
            }

            Player.NuclearCooldown = 4.0f;
            string tid = explicitTargetId ?? SelectedLandTargetId;
            Vector3 dest = new Vector3(0f, 30f, 3850f);
            string label = "STRATEGIC TARGET";

            if (tid == "__FLEET__")
            {
                var ship = ResolveSelectedOrBowTarget();
                if (ship != null)
                {
                    dest = ship.Position;
                    label = ship.Name;
                    tid = ship.Id;
                }
            }
            else
            {
                var lt = LandTargets.FirstOrDefault(l => l.Id == tid) ?? LandTargets.FirstOrDefault(l => !l.Destroyed) ?? LandTargets.FirstOrDefault();
                if (lt != null)
                {
                    dest = lt.Position;
                    label = lt.Name;
                    tid = lt.Id;
                    SelectedLandTargetId = lt.Id;
                }
            }

            Vector3 startPos = Player.Position + Vector3.up * 4.2f;
            var proj = new ActiveProjectileRuntime
            {
                Id = "nuke-" + (_seq++),
                Kind = WeaponKind.TridentNuclearSlbm,
                PlayerOwned = true,
                TargetId = tid,
                TargetPosition = dest,
                TargetLabel = label,
                LaunchOrigin = startPos,
                Position = startPos,
                HeadingDeg = BearingDeg(startPos, dest),
                Phase = Domain == TheaterDomain.Space ? "ballistic_boost" : "underwater_launch",
                ArmingSec = 0.3f,
                Damage = 850f
            };
            Projectiles.Add(proj);
            FollowedProjectileId = proj.Id;
            BreakStealthOnWeaponLaunch();
            Emit("nuclear_launch", startPos, 2.5f, $"STRATEGIC NUCLEAR LAUNCH -> {label.ToUpperInvariant()}! (Hull uncloaked)", true);
            return proj;
        }

        public bool DeployDecoy()
        {
            if (Player.DecoyCooldown > 0f || (!InfiniteAmmo && Player.DecoyReserve <= 0)) return false;
            if (!InfiniteAmmo) Player.DecoyReserve--;
            Player.DecoyCooldown = 4.5f;
            float rad = Player.HeadingDeg * Mathf.Deg2Rad;
            Decoys.Add(new DecoyRuntime
            {
                Id = "decoy-" + (_seq++),
                Position = Player.Position - new Vector3(Mathf.Sin(rad) * 20f, 0f, Mathf.Cos(rad) * 20f),
                DepthMeters = Player.DepthMeters
            });
            Emit("radio", Player.Position, 0.5f, Domain == TheaterDomain.Space ? "Holo-ECM Decoy deployed astern!" : "Acoustic Decoy deployed astern!", false);
            return true;
        }

        public void TriggerActivePing()
        {
            if (Player.PingCooldown > 0f) return;
            Player.PingCooldown = 5.5f;
            foreach (var v in Vessels.Where(v => !v.Destroyed))
            {
                v.Detected = true;
                v.SonarQuality = Mathf.Min(100f, v.SonarQuality + 48f);
                if (v.SonarQuality >= 58f) v.Classified = true;
            }
            Emit("ping", Player.Position, 1f, Domain == TheaterDomain.Space ? "ACTIVE LIDAR SWEEP — Contacts locked!" : "ACTIVE SONAR PING — Contacts illuminated!", false);
        }

        private void SpawnEnemyTorpedo(WorldVesselRuntime v)
        {
            float brg = BearingDeg(v.Position, Player.Position);
            float rad = brg * Mathf.Deg2Rad;
            float dep = Domain == TheaterDomain.Space || v.Category == VesselCategory.Submarine ? v.DepthMeters : 8f;
            Projectiles.Add(new ActiveProjectileRuntime
            {
                Id = "etorp-" + (_seq++),
                Kind = WeaponKind.Mk48Torpedo,
                PlayerOwned = false,
                TargetId = "player",
                Position = new Vector3(v.Position.x + Mathf.Sin(rad) * 28f, -dep, v.Position.z + Mathf.Cos(rad) * 28f),
                HeadingDeg = brg,
                CommandedHeadingDeg = brg,
                DepthMeters = dep,
                TargetDepthMeters = Player.DepthMeters,
                Phase = "torpedo_run",
                ArmingSec = 2.0f,
                Damage = 32f
            });
            Emit("incoming_torpedo", v.Position, 1.5f, $"CONN, SONAR! Hostile torpedo launched by {(v.Classified ? v.Name : "Warship")}!", true);
        }

        private WorldVesselRuntime ResolveSelectedOrBowTarget()
        {
            var sel = Vessels.FirstOrDefault(v => v.Id == SelectedVesselId && !v.Destroyed);
            if (sel != null) return sel;

            WorldVesselRuntime best = null;
            float bestScore = float.MaxValue;
            foreach (var v in Vessels)
            {
                if (v.Destroyed) continue;
                float d = HorizontalDist(Player.Position, v.Position);
                float offBow = Mathf.Abs(Mathf.DeltaAngle(Player.HeadingDeg, BearingDeg(Player.Position, v.Position)));
                float score = d + offBow * 22f;
                if (score < bestScore) { bestScore = score; best = v; }
            }
            if (best != null) SelectedVesselId = best.Id;
            return best;
        }

        private WorldVesselRuntime ResolveBestTargetForProjectile(ActiveProjectileRuntime p)
        {
            var locked = Vessels.FirstOrDefault(v => v.Id == p.TargetId && !v.Destroyed);
            if (locked != null) return locked;

            WorldVesselRuntime best = null;
            float bestScore = float.MaxValue;
            foreach (var v in Vessels)
            {
                if (v.Destroyed) continue;
                if (Domain == TheaterDomain.Naval && p.Kind != WeaponKind.Mk48Torpedo && v.DepthMeters > 10f) continue;
                float d = HorizontalDist(p.Position, v.Position);
                float off = Mathf.Abs(Mathf.DeltaAngle(p.HeadingDeg, BearingDeg(p.Position, v.Position)));
                if (d < 4500f && off < 80f && d + off * 18f < bestScore)
                {
                    bestScore = d + off * 18f;
                    best = v;
                }
            }
            if (best != null) p.TargetId = best.Id;
            return best;
        }

        private void UpdateBearingAndRange(WorldVesselRuntime v)
        {
            v.RangeMeters = HorizontalDist(Player.Position, v.Position);
            v.BearingDeg = BearingDeg(Player.Position, v.Position);
        }

        private void Emit(string type, Vector3 pos, float mag, string msg, bool crit)
        {
            LastRadioBanner = msg;
            PendingEvents.Enqueue(new SimCombatEvent
            {
                Type = type,
                Position = pos,
                Magnitude = mag,
                Message = msg,
                Critical = crit
            });
        }

        public static float NormalizeDeg(float d) => ((d % 360f) + 360f) % 360f;

        public static float BearingDeg(Vector3 from, Vector3 to)
        {
            float dx = to.x - from.x;
            float dz = to.z - from.z;
            return NormalizeDeg(Mathf.Atan2(dx, dz) * Mathf.Rad2Deg);
        }

        public static float HorizontalDist(Vector3 a, Vector3 b)
        {
            float dx = a.x - b.x;
            float dz = a.z - b.z;
            return Mathf.Sqrt(dx * dx + dz * dz);
        }

        private static Vector3 ClosestPointOnSegment(Vector3 a, Vector3 b, Vector3 p)
        {
            Vector3 ab = b - a;
            float lenSq = ab.sqrMagnitude;
            if (lenSq < 0.0001f) return a;
            float t = Mathf.Clamp01(Vector3.Dot(p - a, ab) / lenSq);
            return a + ab * t;
        }
    }
}
