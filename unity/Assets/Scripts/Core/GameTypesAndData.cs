using System;
using System.Collections.Generic;
using UnityEngine;

namespace SilentRunning.Core
{
    public enum TheaterDomain { Naval, Space }
    public enum GameMode { OpenWorld, Mission, Sandbox }
    public enum CameraStation { BridgeOrbit, Periscope, SonarMap, WorldMap, WeaponCam }
    public enum TimeOfDayPreset { OvercastDay, DawnMist, DuskSquall, NightWatch, ArcticStorm }

    public enum ThrottleSetting
    {
        BackFull = 0,
        AllStop = 1,
        AheadOneThird = 2,
        AheadTwoThirds = 3,
        AheadStandard = 4,
        AheadFull = 5,
        Flank = 6
    }

    public enum SubmarineClassId { Virginia, Seawolf, Astute }
    public enum VesselCategory { Civilian, Warship, Carrier, Submarine }

    public enum VesselBlueprintId
    {
        ContainerShip,
        Supertanker,
        LngCarrier,
        MegaYacht,
        TroopTransport,
        AswFrigate,
        GuidedDestroyer,
        KirovBattlecruiser,
        AircraftCarrier,
        AkulaSsn,
        BoreiSsbn
    }

    public enum WeaponKind
    {
        Mk48Torpedo,
        HarpoonMissile,
        TomahawkMissile,
        TridentNuclearSlbm
    }

    public enum LandTargetKind
    {
        CoastalCity,
        MilitaryBase,
        MoonColony,
        PlanetCapital
    }

    [Serializable]
    public class SubmarineSpec
    {
        public SubmarineClassId Id;
        public string NavalName;
        public string NavalHullCode;
        public string SpaceName;
        public string SpaceHullCode;
        public string Description;
        public float LengthMeters;
        public float BeamMeters;
        public float MaxSpeedKnots;
        public float TestDepthMeters;
        public float CrushDepthMeters;
        public int TorpedoTubes;
        public int VlsCells;
        public float BaseNoiseDb;
        public float MaxHull;
        public float ReloadSeconds;
    }

    [Serializable]
    public class VesselSpec
    {
        public VesselBlueprintId Id;
        public string NavalName;
        public string SpaceName;
        public string Classification;
        public VesselCategory Category;
        public int Tonnage;
        public int BountyCredits;
        public float LengthMeters;
        public float BeamMeters;
        public float CruiseSpeedKnots;
        public float MaxSpeedKnots;
        public float MaxHull;
        public float BaseNoiseDb;
        public bool ArmedWithTorpedoes;
        public bool HasActiveSonar;
        public int HeatGenerated;
        public float DefaultDepthMeters;
    }

    [Serializable]
    public class StrategicStrikeTarget
    {
        public string Id;
        public string Name;
        public string CategoryLabel;
        public LandTargetKind Kind;
        public Vector3 Position;
        public int BountyCredits;
        public int StrategicTonnage;
        public bool Destroyed;
    }

    [Serializable]
    public class MoonSpec
    {
        public string Name;
        public string ColonyName;
        public Color Tint;
        public float Radius;
        public Vector3 WorldPosition;
    }

    [Serializable]
    public class SectorDefinition
    {
        public string Id;
        public TheaterDomain Domain;
        public string Name;
        public string Subtitle;
        public string Coordinates;
        public float SeaFloorDepth;
        public float ThermoclineDepth;
        public TimeOfDayPreset DefaultWeather;
        public string PlanetTextureName;
        public bool HasRings;
        public Color AtmosphereColor;
        public List<MoonSpec> Moons = new List<MoonSpec>();
        public List<StrategicStrikeTarget> StrategicTargets = new List<StrategicStrikeTarget>();
    }

    [Serializable]
    public class MissionSpawnEntry
    {
        public VesselBlueprintId Blueprint;
        public string Name;
        public string HullNumber;
        public Vector2 OffsetXZ;
        public float HeadingDeg;
        public bool IsPrimaryTarget;
    }

    [Serializable]
    public class CampaignMissionSpec
    {
        public string Id;
        public TheaterDomain Domain;
        public string CodeName;
        public string Title;
        public string SectorId;
        public string Briefing;
        public int RewardCredits;
        public TimeOfDayPreset Weather;
        public List<MissionSpawnEntry> Spawns = new List<MissionSpawnEntry>();
    }

    public static class SilentRunningCatalog
    {
        public static readonly Dictionary<SubmarineClassId, SubmarineSpec> Submarines =
            new Dictionary<SubmarineClassId, SubmarineSpec>
            {
                [SubmarineClassId.Virginia] = new SubmarineSpec
                {
                    Id = SubmarineClassId.Virginia,
                    NavalName = "USS Virginia (Block V)",
                    NavalHullCode = "SSN-774",
                    SpaceName = "UNSS Eidolon (Block V)",
                    SpaceHullCode = "SSV-774",
                    Description = "Pump-jet fast attack boat with 4x 533mm torpedo tubes, VPM cruise missile module, and Trident tactical SLBM cells.",
                    LengthMeters = 115f,
                    BeamMeters = 10.4f,
                    MaxSpeedKnots = 34f,
                    TestDepthMeters = 360f,
                    CrushDepthMeters = 490f,
                    TorpedoTubes = 4,
                    VlsCells = 12,
                    BaseNoiseDb = 91f,
                    MaxHull = 100f,
                    ReloadSeconds = 9.5f
                },
                [SubmarineClassId.Seawolf] = new SubmarineSpec
                {
                    Id = SubmarineClassId.Seawolf,
                    NavalName = "USS Seawolf",
                    NavalHullCode = "SSN-21",
                    SpaceName = "UNSS Reaper",
                    SpaceHullCode = "SSV-21",
                    Description = "Heavy HY-100 steel deep-ocean hunter-killer built for Arctic bastion warfare with 6 rapid-reload tubes.",
                    LengthMeters = 108f,
                    BeamMeters = 12.2f,
                    MaxSpeedKnots = 38f,
                    TestDepthMeters = 480f,
                    CrushDepthMeters = 620f,
                    TorpedoTubes = 6,
                    VlsCells = 10,
                    BaseNoiseDb = 88f,
                    MaxHull = 135f,
                    ReloadSeconds = 8.0f
                },
                [SubmarineClassId.Astute] = new SubmarineSpec
                {
                    Id = SubmarineClassId.Astute,
                    NavalName = "HMS Astute",
                    NavalHullCode = "S119",
                    SpaceName = "HMSS Specter",
                    SpaceHullCode = "SSV-119",
                    Description = "Ultra-quiet fleet attack boat wrapped in 39,000 acoustic tiles with Type 2076 flank sonar arrays.",
                    LengthMeters = 97f,
                    BeamMeters = 11.3f,
                    MaxSpeedKnots = 32f,
                    TestDepthMeters = 340f,
                    CrushDepthMeters = 460f,
                    TorpedoTubes = 5,
                    VlsCells = 10,
                    BaseNoiseDb = 84f,
                    MaxHull = 108f,
                    ReloadSeconds = 9.0f
                }
            };

        public static readonly Dictionary<VesselBlueprintId, VesselSpec> Vessels =
            new Dictionary<VesselBlueprintId, VesselSpec>
            {
                [VesselBlueprintId.ContainerShip] = new VesselSpec
                {
                    Id = VesselBlueprintId.ContainerShip,
                    NavalName = "ULCS Container Freighter",
                    SpaceName = "Interplanetary Ore Hauler",
                    Classification = "MERCHANT CARGO",
                    Category = VesselCategory.Civilian,
                    Tonnage = 98000,
                    BountyCredits = 450,
                    LengthMeters = 152f,
                    BeamMeters = 24f,
                    CruiseSpeedKnots = 16f,
                    MaxSpeedKnots = 21f,
                    MaxHull = 110f,
                    BaseNoiseDb = 138f,
                    ArmedWithTorpedoes = false,
                    HasActiveSonar = false,
                    HeatGenerated = 14,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.Supertanker] = new VesselSpec
                {
                    Id = VesselBlueprintId.Supertanker,
                    NavalName = "VLCC Crude Supertanker",
                    SpaceName = "Helium-3 Spherical Tanker",
                    Classification = "HEAVY TANKER",
                    Category = VesselCategory.Civilian,
                    Tonnage = 260000,
                    BountyCredits = 780,
                    LengthMeters = 186f,
                    BeamMeters = 31f,
                    CruiseSpeedKnots = 13f,
                    MaxSpeedKnots = 16f,
                    MaxHull = 155f,
                    BaseNoiseDb = 144f,
                    ArmedWithTorpedoes = false,
                    HasActiveSonar = false,
                    HeatGenerated = 20,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.LngCarrier] = new VesselSpec
                {
                    Id = VesselBlueprintId.LngCarrier,
                    NavalName = "Cryogenic LNG Carrier",
                    SpaceName = "Cryo-Methane Colony Tanker",
                    Classification = "LNG CARRIER",
                    Category = VesselCategory.Civilian,
                    Tonnage = 135000,
                    BountyCredits = 640,
                    LengthMeters = 162f,
                    BeamMeters = 26f,
                    CruiseSpeedKnots = 16f,
                    MaxSpeedKnots = 19f,
                    MaxHull = 120f,
                    BaseNoiseDb = 136f,
                    ArmedWithTorpedoes = false,
                    HasActiveSonar = false,
                    HeatGenerated = 18,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.MegaYacht] = new VesselSpec
                {
                    Id = VesselBlueprintId.MegaYacht,
                    NavalName = "Command Mega-Yacht",
                    SpaceName = "Centrifuge Star-Liner",
                    Classification = "AUXILIARY VIP",
                    Category = VesselCategory.Civilian,
                    Tonnage = 14500,
                    BountyCredits = 520,
                    LengthMeters = 74f,
                    BeamMeters = 13f,
                    CruiseSpeedKnots = 19f,
                    MaxSpeedKnots = 26f,
                    MaxHull = 75f,
                    BaseNoiseDb = 122f,
                    ArmedWithTorpedoes = false,
                    HasActiveSonar = false,
                    HeatGenerated = 12,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.TroopTransport] = new VesselSpec
                {
                    Id = VesselBlueprintId.TroopTransport,
                    NavalName = "Amphibious Assault LPD",
                    SpaceName = "Armored Colony Drop Ship",
                    Classification = "AMPHIBIOUS LPD",
                    Category = VesselCategory.Warship,
                    Tonnage = 38000,
                    BountyCredits = 950,
                    LengthMeters = 142f,
                    BeamMeters = 23f,
                    CruiseSpeedKnots = 18f,
                    MaxSpeedKnots = 24f,
                    MaxHull = 165f,
                    BaseNoiseDb = 134f,
                    ArmedWithTorpedoes = false,
                    HasActiveSonar = true,
                    HeatGenerated = 24,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.AswFrigate] = new VesselSpec
                {
                    Id = VesselBlueprintId.AswFrigate,
                    NavalName = "Gorshkov ASW Frigate",
                    SpaceName = "LIDAR Picket Corvette",
                    Classification = "FFG ESCORT",
                    Category = VesselCategory.Warship,
                    Tonnage = 5400,
                    BountyCredits = 880,
                    LengthMeters = 106f,
                    BeamMeters = 14.5f,
                    CruiseSpeedKnots = 20f,
                    MaxSpeedKnots = 30f,
                    MaxHull = 115f,
                    BaseNoiseDb = 126f,
                    ArmedWithTorpedoes = true,
                    HasActiveSonar = true,
                    HeatGenerated = 22,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.GuidedDestroyer] = new VesselSpec
                {
                    Id = VesselBlueprintId.GuidedDestroyer,
                    NavalName = "Udaloy / Type-055 Destroyer",
                    SpaceName = "Spinal Railgun Destroyer",
                    Classification = "DDG HUNTER",
                    Category = VesselCategory.Warship,
                    Tonnage = 11500,
                    BountyCredits = 1250,
                    LengthMeters = 132f,
                    BeamMeters = 17.5f,
                    CruiseSpeedKnots = 21f,
                    MaxSpeedKnots = 32f,
                    MaxHull = 175f,
                    BaseNoiseDb = 129f,
                    ArmedWithTorpedoes = true,
                    HasActiveSonar = true,
                    HeatGenerated = 28,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.KirovBattlecruiser] = new VesselSpec
                {
                    Id = VesselBlueprintId.KirovBattlecruiser,
                    NavalName = "Kirov Nuclear Battlecruiser",
                    SpaceName = "Heavy Plasma Dreadnought",
                    Classification = "CGN CAPITAL",
                    Category = VesselCategory.Warship,
                    Tonnage = 28000,
                    BountyCredits = 1950,
                    LengthMeters = 174f,
                    BeamMeters = 24f,
                    CruiseSpeedKnots = 20f,
                    MaxSpeedKnots = 31f,
                    MaxHull = 260f,
                    BaseNoiseDb = 135f,
                    ArmedWithTorpedoes = true,
                    HasActiveSonar = true,
                    HeatGenerated = 36,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.AircraftCarrier] = new VesselSpec
                {
                    Id = VesselBlueprintId.AircraftCarrier,
                    NavalName = "Fleet Strike Aircraft Carrier",
                    SpaceName = "System Fleet Star-Carrier",
                    Classification = "CVN FLAGSHIP",
                    Category = VesselCategory.Carrier,
                    Tonnage = 95000,
                    BountyCredits = 2800,
                    LengthMeters = 218f,
                    BeamMeters = 48f,
                    CruiseSpeedKnots = 20f,
                    MaxSpeedKnots = 30f,
                    MaxHull = 330f,
                    BaseNoiseDb = 141f,
                    ArmedWithTorpedoes = false,
                    HasActiveSonar = true,
                    HeatGenerated = 48,
                    DefaultDepthMeters = 0f
                },
                [VesselBlueprintId.AkulaSsn] = new VesselSpec
                {
                    Id = VesselBlueprintId.AkulaSsn,
                    NavalName = "Akula-II Hunter SSN",
                    SpaceName = "Cloaked Void Wolf SSV",
                    Classification = "SSN HUNTER",
                    Category = VesselCategory.Submarine,
                    Tonnage = 12700,
                    BountyCredits = 1550,
                    LengthMeters = 96f,
                    BeamMeters = 11.8f,
                    CruiseSpeedKnots = 12f,
                    MaxSpeedKnots = 33f,
                    MaxHull = 125f,
                    BaseNoiseDb = 96f,
                    ArmedWithTorpedoes = true,
                    HasActiveSonar = true,
                    HeatGenerated = 30,
                    DefaultDepthMeters = 75f
                },
                [VesselBlueprintId.BoreiSsbn] = new VesselSpec
                {
                    Id = VesselBlueprintId.BoreiSsbn,
                    NavalName = "Borei Strategic Boomer SSBN",
                    SpaceName = "Planet-Buster Missile Cruiser",
                    Classification = "SSBN BOOMER",
                    Category = VesselCategory.Submarine,
                    Tonnage = 24000,
                    BountyCredits = 2200,
                    LengthMeters = 136f,
                    BeamMeters = 13.5f,
                    CruiseSpeedKnots = 10f,
                    MaxSpeedKnots = 28f,
                    MaxHull = 190f,
                    BaseNoiseDb = 94f,
                    ArmedWithTorpedoes = true,
                    HasActiveSonar = true,
                    HeatGenerated = 45,
                    DefaultDepthMeters = 135f
                }
            };

        public static List<SectorDefinition> BuildNavalSectors()
        {
            return new List<SectorDefinition>
            {
                new SectorDefinition
                {
                    Id = "giuk_gap",
                    Domain = TheaterDomain.Naval,
                    Name = "NORTH ATLANTIC — GIUK GAP",
                    Subtitle = "Greenland-Iceland-UK Cold-Water Bastion",
                    Coordinates = "63°18'N  14°42'W",
                    SeaFloorDepth = 440f,
                    ThermoclineDepth = 105f,
                    DefaultWeather = TimeOfDayPreset.OvercastDay,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "giuk_hq", Name = "Severomorsk Fleet Citadel", CategoryLabel = "MAINLAND NAVAL BASE", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 3400, StrategicTonnage = 260000 },
                        new StrategicStrikeTarget { Id = "giuk_silos", Name = "Kola ICBM Silo Complex", CategoryLabel = "STRATEGIC MISSILE FIELD", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3900, StrategicTonnage = 310000 },
                        new StrategicStrikeTarget { Id = "giuk_port", Name = "Murmansk Industrial Port", CategoryLabel = "MAINLAND PORT CITY", Kind = LandTargetKind.CoastalCity, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 3000, StrategicTonnage = 230000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "english_channel",
                    Domain = TheaterDomain.Naval,
                    Name = "ENGLISH CHANNEL — BRITAIN & FRANCE",
                    Subtitle = "Portsmouth, Dover & Cherbourg Shallow Choke Point",
                    Coordinates = "50°11'N  001°27'W",
                    SeaFloorDepth = 88f,
                    ThermoclineDepth = 42f,
                    DefaultWeather = TimeOfDayPreset.DawnMist,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "uk_portsmouth", Name = "Portsmouth Fleet Naval Base", CategoryLabel = "BRITISH CHANNEL HQ", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 3400, StrategicTonnage = 270000 },
                        new StrategicStrikeTarget { Id = "fr_cherbourg", Name = "Cherbourg Nuclear Sub Arsenal", CategoryLabel = "FRENCH CHANNEL ARSENAL", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3450, StrategicTonnage = 275000 },
                        new StrategicStrikeTarget { Id = "uk_dover", Name = "Dover Strait Radar Citadel", CategoryLabel = "CHANNEL RADAR", Kind = LandTargetKind.CoastalCity, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 2950, StrategicTonnage = 225000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "bay_of_biscay",
                    Domain = TheaterDomain.Naval,
                    Name = "BAY OF BISCAY — FRENCH ATLANTIC COAST",
                    Subtitle = "Brest Submarine Pens, St-Nazaire & La Rochelle",
                    Coordinates = "47°27'N  004°51'W",
                    SeaFloorDepth = 420f,
                    ThermoclineDepth = 95f,
                    DefaultWeather = TimeOfDayPreset.DuskSquall,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "fr_brest", Name = "Brest Ile Longue Sub Pens", CategoryLabel = "ATLANTIC SUB PENS", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 3900, StrategicTonnage = 315000 },
                        new StrategicStrikeTarget { Id = "fr_stnazaire", Name = "Saint-Nazaire Heavy Shipyard", CategoryLabel = "CARRIER DRYDOCK", Kind = LandTargetKind.CoastalCity, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3300, StrategicTonnage = 260000 },
                        new StrategicStrikeTarget { Id = "fr_larochelle", Name = "La Rochelle Fuel Depot", CategoryLabel = "BISCAY BUNKER PORT", Kind = LandTargetKind.CoastalCity, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 3050, StrategicTonnage = 235000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "north_atlantic_convoy",
                    Domain = TheaterDomain.Naval,
                    Name = "MID-ATLANTIC — TRANSATLANTIC CONVOY LANES",
                    Subtitle = "Halifax & Norfolk to Britain & France Corridor",
                    Coordinates = "51°24'N  024°30'W",
                    SeaFloorDepth = 540f,
                    ThermoclineDepth = 115f,
                    DefaultWeather = TimeOfDayPreset.OvercastDay,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "uk_plymouth", Name = "Plymouth Devonport Sub Yard", CategoryLabel = "WESTERN APPROACHES", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 3250, StrategicTonnage = 255000 },
                        new StrategicStrikeTarget { Id = "fr_brest_atl", Name = "Brest Atlantic Bastion", CategoryLabel = "FRENCH SUB PENS", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3900, StrategicTonnage = 315000 },
                        new StrategicStrikeTarget { Id = "is_keflavik", Name = "Keflavik GIUK SOSUS Hub", CategoryLabel = "GIUK ARRAY", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 3350, StrategicTonnage = 250000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "barents_arctic",
                    Domain = TheaterDomain.Naval,
                    Name = "ARCTIC CIRCLE — BARENTS BASTION",
                    Subtitle = "Heavy Storm Swells & Northern Fleet Stronghold",
                    Coordinates = "73°10'N  36°15'E",
                    SeaFloorDepth = 490f,
                    ThermoclineDepth = 120f,
                    DefaultWeather = TimeOfDayPreset.ArcticStorm,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "arc_vault", Name = "Novaya Zemlya Warhead Vault", CategoryLabel = "NUCLEAR CITADEL", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 4200, StrategicTonnage = 340000 },
                        new StrategicStrikeTarget { Id = "arc_gadz", Name = "Gadzhiyevo Sub Pens", CategoryLabel = "SSBN BASTION", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 3700, StrategicTonnage = 290000 },
                        new StrategicStrikeTarget { Id = "arc_radar", Name = "Vorkuta OTH Radar Array", CategoryLabel = "STRATEGIC RADAR", Kind = LandTargetKind.CoastalCity, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3300, StrategicTonnage = 250000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "west_pacific",
                    Domain = TheaterDomain.Naval,
                    Name = "WESTERN PACIFIC — FIRST ISLAND CHAIN",
                    Subtitle = "Deep Trench Carrier & Merchant Chokepoint",
                    Coordinates = "21°45'N  120°50'E",
                    SeaFloorDepth = 420f,
                    ThermoclineDepth = 95f,
                    DefaultWeather = TimeOfDayPreset.DawnMist,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "pac_yulin", Name = "Yulin Cavern Sub Base", CategoryLabel = "UNDERGROUND PEN", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 3700, StrategicTonnage = 290000 },
                        new StrategicStrikeTarget { Id = "pac_asbm", Name = "Coastal ASBM Battery", CategoryLabel = "MISSILE FORTRESS", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3500, StrategicTonnage = 270000 },
                        new StrategicStrikeTarget { Id = "pac_port", Name = "Zhanjiang Naval Shipyard", CategoryLabel = "MAINLAND SHIPYARD", Kind = LandTargetKind.CoastalCity, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 3200, StrategicTonnage = 250000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "oman_approaches",
                    Domain = TheaterDomain.Naval,
                    Name = "ARABIAN SEA — HORMUZ APPROACHES",
                    Subtitle = "Global Supertanker Corridor",
                    Coordinates = "25°12'N  57°30'E",
                    SeaFloorDepth = 310f,
                    ThermoclineDepth = 75f,
                    DefaultWeather = TimeOfDayPreset.DuskSquall,
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "gulf_port", Name = "Bandar Strategic Port", CategoryLabel = "MAINLAND TERMINAL", Kind = LandTargetKind.CoastalCity, Position = new Vector3(110f, 32f, 3850f), BountyCredits = 3100, StrategicTonnage = 240000 },
                        new StrategicStrikeTarget { Id = "gulf_bunk", Name = "Zagros Command Bunker", CategoryLabel = "HARDENED SILOS", Kind = LandTargetKind.MilitaryBase, Position = new Vector3(1560f, 38f, 3760f), BountyCredits = 3500, StrategicTonnage = 260000 },
                        new StrategicStrikeTarget { Id = "gulf_ref", Name = "Jask Oil Megaport", CategoryLabel = "REFINERY COMPLEX", Kind = LandTargetKind.CoastalCity, Position = new Vector3(-1520f, 28f, 3720f), BountyCredits = 2950, StrategicTonnage = 220000 }
                    }
                }
            };
        }

        public static List<SectorDefinition> BuildSpaceSectors()
        {
            return new List<SectorDefinition>
            {
                new SectorDefinition
                {
                    Id = "sol_earth_luna",
                    Domain = TheaterDomain.Space,
                    Name = "EARTH–LUNA CISLUNAR CORRIDOR",
                    Subtitle = "1.00 AU • Shackleton Crater & Orbital Defense Ring",
                    Coordinates = "1.00 AU • TERRA–LUNA",
                    SeaFloorDepth = 450f,
                    ThermoclineDepth = 110f,
                    DefaultWeather = TimeOfDayPreset.OvercastDay,
                    PlanetTextureName = "earth_atmos_2048",
                    HasRings = false,
                    AtmosphereColor = new Color(0.28f, 0.58f, 0.92f),
                    Moons = new List<MoonSpec>
                    {
                        new MoonSpec { Name = "Luna", ColonyName = "Shackleton Crater Dome", Tint = new Color(0.76f, 0.78f, 0.80f), Radius = 145f, WorldPosition = new Vector3(780f, 110f, 1850f) }
                    },
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "earth_cap", Name = "Earth — Eurasian Command Spire", CategoryLabel = "EARTH CAPITAL", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(-1145f, 320f, 3910f), BountyCredits = 4600, StrategicTonnage = 500000 },
                        new StrategicStrikeTarget { Id = "earth_grid", Name = "Earth — Atlantic Defense Grid", CategoryLabel = "EARTH ORBITAL TETHER", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(-1040f, 485f, 3955f), BountyCredits = 4200, StrategicTonnage = 450000 },
                        new StrategicStrikeTarget { Id = "luna_dome", Name = "Luna — Shackleton Naval Dome", CategoryLabel = "LUNAR COLONY", Kind = LandTargetKind.MoonColony, Position = new Vector3(725f, 102f, 1712f), BountyCredits = 3500, StrategicTonnage = 310000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "sol_mars",
                    Domain = TheaterDomain.Space,
                    Name = "MARS — PHOBOS & DEIMOS SHIPYARDS",
                    Subtitle = "1.52 AU • MCRN Fleet Anchorage & Olympus Tether",
                    Coordinates = "1.52 AU • MARS SECTOR",
                    SeaFloorDepth = 460f,
                    ThermoclineDepth = 110f,
                    DefaultWeather = TimeOfDayPreset.DuskSquall,
                    PlanetTextureName = "2k_mars",
                    HasRings = false,
                    AtmosphereColor = new Color(0.82f, 0.42f, 0.22f),
                    Moons = new List<MoonSpec>
                    {
                        new MoonSpec { Name = "Phobos", ColonyName = "Phobos Fleet Garrison", Tint = new Color(0.64f, 0.60f, 0.56f), Radius = 98f, WorldPosition = new Vector3(780f, 110f, 1850f) },
                        new MoonSpec { Name = "Deimos", ColonyName = "Deimos LIDAR Outpost", Tint = new Color(0.55f, 0.52f, 0.49f), Radius = 68f, WorldPosition = new Vector3(-920f, -135f, 2480f) }
                    },
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "mars_phobos", Name = "Phobos — Fleet Garrison Dome", CategoryLabel = "MOON SHIPYARD", Kind = LandTargetKind.MoonColony, Position = new Vector3(742f, 104f, 1756f), BountyCredits = 3500, StrategicTonnage = 290000 },
                        new StrategicStrikeTarget { Id = "mars_deimos", Name = "Deimos — Deep LIDAR Relay", CategoryLabel = "MOON OUTPOST", Kind = LandTargetKind.MoonColony, Position = new Vector3(-895f, -132f, 2415f), BountyCredits = 3200, StrategicTonnage = 260000 },
                        new StrategicStrikeTarget { Id = "mars_olympus", Name = "Mars — Olympus Mons Citadel", CategoryLabel = "MARS CAPITAL", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(-1145f, 320f, 3910f), BountyCredits = 4300, StrategicTonnage = 460000 },
                        new StrategicStrikeTarget { Id = "mars_earth", Name = "Earth — Terran High Command", CategoryLabel = "EARTH MAINLAND", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(2140f, 455f, 4185f), BountyCredits = 5000, StrategicTonnage = 520000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "sol_jupiter",
                    Domain = TheaterDomain.Space,
                    Name = "JUPITER — EUROPA, GANYMEDE & IO",
                    Subtitle = "5.20 AU • Radiation Belt Bastion & Sub-Ice Vaults",
                    Coordinates = "5.20 AU • JOVIAN SYSTEM",
                    SeaFloorDepth = 500f,
                    ThermoclineDepth = 120f,
                    DefaultWeather = TimeOfDayPreset.DawnMist,
                    PlanetTextureName = "2k_jupiter",
                    HasRings = false,
                    AtmosphereColor = new Color(0.85f, 0.65f, 0.42f),
                    Moons = new List<MoonSpec>
                    {
                        new MoonSpec { Name = "Europa", ColonyName = "Conamara Ice Citadel", Tint = new Color(0.82f, 0.88f, 0.94f), Radius = 132f, WorldPosition = new Vector3(780f, 110f, 1850f) },
                        new MoonSpec { Name = "Ganymede", ColonyName = "Ganymede Orbital Domes", Tint = new Color(0.72f, 0.74f, 0.76f), Radius = 158f, WorldPosition = new Vector3(-920f, -135f, 2480f) }
                    },
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "jup_europa", Name = "Europa — Conamara Ice Colony", CategoryLabel = "MOON CITADEL", Kind = LandTargetKind.MoonColony, Position = new Vector3(730f, 103f, 1724f), BountyCredits = 3700, StrategicTonnage = 330000 },
                        new StrategicStrikeTarget { Id = "jup_gany", Name = "Ganymede — Agri-Dome Capital", CategoryLabel = "MOON METROPOLIS", Kind = LandTargetKind.MoonColony, Position = new Vector3(-865f, -128f, 2328f), BountyCredits = 3900, StrategicTonnage = 360000 },
                        new StrategicStrikeTarget { Id = "jup_earth", Name = "Earth — Terran High Command", CategoryLabel = "EARTH MAINLAND", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(2140f, 455f, 4185f), BountyCredits = 5000, StrategicTonnage = 520000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "sol_saturn",
                    Domain = TheaterDomain.Space,
                    Name = "SATURN — TITAN & CASSINI RINGS",
                    Subtitle = "9.58 AU • Helium-3 Ring Refineries & Kraken Docks",
                    Coordinates = "9.58 AU • SATURN RINGS",
                    SeaFloorDepth = 480f,
                    ThermoclineDepth = 105f,
                    DefaultWeather = TimeOfDayPreset.OvercastDay,
                    PlanetTextureName = "2k_saturn",
                    HasRings = true,
                    AtmosphereColor = new Color(0.88f, 0.78f, 0.50f),
                    Moons = new List<MoonSpec>
                    {
                        new MoonSpec { Name = "Titan", ColonyName = "Titan Kraken Spacedock", Tint = new Color(0.86f, 0.62f, 0.28f), Radius = 162f, WorldPosition = new Vector3(780f, 110f, 1850f) },
                        new MoonSpec { Name = "Enceladus", ColonyName = "Enceladus Cryo-Array", Tint = new Color(0.90f, 0.95f, 1.00f), Radius = 90f, WorldPosition = new Vector3(-920f, -135f, 2480f) }
                    },
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "sat_titan", Name = "Titan — Kraken Mare Colony", CategoryLabel = "MOON SPACEDOCK", Kind = LandTargetKind.MoonColony, Position = new Vector3(718f, 102f, 1695f), BountyCredits = 3900, StrategicTonnage = 360000 },
                        new StrategicStrikeTarget { Id = "sat_encel", Name = "Enceladus — Cryo Plume Base", CategoryLabel = "MOON BASE", Kind = LandTargetKind.MoonColony, Position = new Vector3(-888f, -130f, 2394f), BountyCredits = 3500, StrategicTonnage = 300000 },
                        new StrategicStrikeTarget { Id = "sat_aerostat", Name = "Saturn — He-3 Cloud Aerostat", CategoryLabel = "PLANET CITADEL", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(-1045f, 295f, 3565f), BountyCredits = 4400, StrategicTonnage = 440000 },
                        new StrategicStrikeTarget { Id = "sat_earth", Name = "Earth — Terran High Command", CategoryLabel = "EARTH MAINLAND", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(2140f, 455f, 4185f), BountyCredits = 5000, StrategicTonnage = 520000 }
                    }
                },
                new SectorDefinition
                {
                    Id = "sol_neptune",
                    Domain = TheaterDomain.Space,
                    Name = "OUTER RIM — NEPTUNE & TRITON CITADEL",
                    Subtitle = "30.07 AU • Deep Kuiper Strategic Frontier",
                    Coordinates = "30.07 AU • NEPTUNE",
                    SeaFloorDepth = 520f,
                    ThermoclineDepth = 125f,
                    DefaultWeather = TimeOfDayPreset.ArcticStorm,
                    PlanetTextureName = "2k_neptune",
                    HasRings = true,
                    AtmosphereColor = new Color(0.22f, 0.55f, 0.92f),
                    Moons = new List<MoonSpec>
                    {
                        new MoonSpec { Name = "Triton", ColonyName = "Triton Cryo-Warhead Bastion", Tint = new Color(0.74f, 0.86f, 0.95f), Radius = 138f, WorldPosition = new Vector3(780f, 110f, 1850f) }
                    },
                    StrategicTargets = new List<StrategicStrikeTarget>
                    {
                        new StrategicStrikeTarget { Id = "nep_triton", Name = "Triton — Cryo-Warhead Fortress", CategoryLabel = "MOON BASTION", Kind = LandTargetKind.MoonColony, Position = new Vector3(728f, 103f, 1718f), BountyCredits = 4200, StrategicTonnage = 380000 },
                        new StrategicStrikeTarget { Id = "nep_spire", Name = "Neptune — Diamond Core Spire", CategoryLabel = "PLANET CITADEL", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(-1045f, 295f, 3565f), BountyCredits = 4500, StrategicTonnage = 460000 },
                        new StrategicStrikeTarget { Id = "nep_earth", Name = "Earth — Terran High Command", CategoryLabel = "EARTH MAINLAND", Kind = LandTargetKind.PlanetCapital, Position = new Vector3(2140f, 455f, 4185f), BountyCredits = 5200, StrategicTonnage = 550000 }
                    }
                }
            };
        }

        public static List<CampaignMissionSpec> BuildMissions(TheaterDomain domain)
        {
            if (domain == TheaterDomain.Space)
            {
                return new List<CampaignMissionSpec>
                {
                    new CampaignMissionSpec
                    {
                        Id = "sol_op_eclipse",
                        Domain = TheaterDomain.Space,
                        CodeName = "OP LUNAR ECLIPSE",
                        Title = "Shackleton Boomer Intercept",
                        SectorId = "sol_earth_luna",
                        RewardCredits = 2800,
                        Weather = TimeOfDayPreset.OvercastDay,
                        Briefing = "A hostile Planet-Buster Missile Cruiser is slipping past Luna to strike Earth. Maintain Phase Cloak and destroy the cruiser before launch.",
                        Spawns = new List<MissionSpawnEntry>
                        {
                            new MissionSpawnEntry { Blueprint = VesselBlueprintId.BoreiSsbn, Name = "OBS Deimos Hammer", HullNumber = "SBC-554", OffsetXZ = new Vector2(220f, 1550f), HeadingDeg = 195f, IsPrimaryTarget = true },
                            new MissionSpawnEntry { Blueprint = VesselBlueprintId.AkulaSsn, Name = "OBS Nightshade", HullNumber = "SSV-335", OffsetXZ = new Vector2(-360f, 1250f), HeadingDeg = 185f, IsPrimaryTarget = false },
                            new MissionSpawnEntry { Blueprint = VesselBlueprintId.AswFrigate, Name = "MCR Scipio", HullNumber = "FFG-461", OffsetXZ = new Vector2(420f, 1320f), HeadingDeg = 190f, IsPrimaryTarget = false }
                        }
                    },
                    new CampaignMissionSpec
                    {
                        Id = "sol_op_titan",
                        Domain = TheaterDomain.Space,
                        CodeName = "OP KRAKEN SIEGE",
                        Title = "Saturn Star-Carrier Strike",
                        SectorId = "sol_saturn",
                        RewardCredits = 4800,
                        Weather = TimeOfDayPreset.DuskSquall,
                        Briefing = "Enemy System Fleet Star-Carrier Sovereign is staging off Titan's rings escorted by two Spinal Railgun Destroyers. Shatter the flagship.",
                        Spawns = new List<MissionSpawnEntry>
                        {
                            new MissionSpawnEntry { Blueprint = VesselBlueprintId.AircraftCarrier, Name = "SCV Sovereign", HullNumber = "SCV-18", OffsetXZ = new Vector2(0f, 1920f), HeadingDeg = 140f, IsPrimaryTarget = true },
                            new MissionSpawnEntry { Blueprint = VesselBlueprintId.GuidedDestroyer, Name = "SNV Tharsis", HullNumber = "DDG-106", OffsetXZ = new Vector2(-460f, 1450f), HeadingDeg = 140f, IsPrimaryTarget = false },
                            new MissionSpawnEntry { Blueprint = VesselBlueprintId.GuidedDestroyer, Name = "SNV Hellas", HullNumber = "DDG-107", OffsetXZ = new Vector2(460f, 1520f), HeadingDeg = 140f, IsPrimaryTarget = false }
                        }
                    }
                };
            }

            return new List<CampaignMissionSpec>
            {
                new CampaignMissionSpec
                {
                    Id = "op_polar_spear",
                    Domain = TheaterDomain.Naval,
                    CodeName = "OP POLAR SPEAR",
                    Title = "GIUK Boomer Intercept",
                    SectorId = "giuk_gap",
                    RewardCredits = 2600,
                    Weather = TimeOfDayPreset.OvercastDay,
                    Briefing = "FLASH TRAFFIC: Borei SSBN K-554 Imperator is attempting to break south through the GIUK Gap under escort. Stay below the 105m thermocline and sink her.",
                    Spawns = new List<MissionSpawnEntry>
                    {
                        new MissionSpawnEntry { Blueprint = VesselBlueprintId.BoreiSsbn, Name = "K-554 Imperator", HullNumber = "SSBN-554", OffsetXZ = new Vector2(280f, 2150f), HeadingDeg = 195f, IsPrimaryTarget = true },
                        new MissionSpawnEntry { Blueprint = VesselBlueprintId.AkulaSsn, Name = "K-335 Gepard", HullNumber = "SSN-335", OffsetXZ = new Vector2(-420f, 1750f), HeadingDeg = 185f, IsPrimaryTarget = false },
                        new MissionSpawnEntry { Blueprint = VesselBlueprintId.AswFrigate, Name = "RFS Kasatonov", HullNumber = "FFG-461", OffsetXZ = new Vector2(480f, 1850f), HeadingDeg = 190f, IsPrimaryTarget = false }
                    }
                },
                new CampaignMissionSpec
                {
                    Id = "op_silent_apocalypse",
                    Domain = TheaterDomain.Naval,
                    CodeName = "OP SILENT APOCALYPSE",
                    Title = "Arctic DEFCON 1 Showdown",
                    SectorId = "barents_arctic",
                    RewardCredits = 6500,
                    Weather = TimeOfDayPreset.ArcticStorm,
                    Briefing = "DEFCON 1: Under violent Barents storm swells, Kirov Battlecruiser Admiral Nakhimov is shielding command boomer Yuri Dolgorukiy. Sink both capital units.",
                    Spawns = new List<MissionSpawnEntry>
                    {
                        new MissionSpawnEntry { Blueprint = VesselBlueprintId.KirovBattlecruiser, Name = "RFS Admiral Nakhimov", HullNumber = "CGN-080", OffsetXZ = new Vector2(-240f, 2350f), HeadingDeg = 205f, IsPrimaryTarget = true },
                        new MissionSpawnEntry { Blueprint = VesselBlueprintId.BoreiSsbn, Name = "K-535 Yuri Dolgorukiy", HullNumber = "SSBN-535", OffsetXZ = new Vector2(320f, 2650f), HeadingDeg = 205f, IsPrimaryTarget = true },
                        new MissionSpawnEntry { Blueprint = VesselBlueprintId.GuidedDestroyer, Name = "RFS Severomorsk", HullNumber = "DDG-619", OffsetXZ = new Vector2(520f, 1950f), HeadingDeg = 200f, IsPrimaryTarget = false }
                    }
                }
            };
        }
    }
}
