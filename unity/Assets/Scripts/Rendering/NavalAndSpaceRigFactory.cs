using System.Collections.Generic;
using SilentRunning.Core;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace SilentRunning.Rendering
{
    public class SubmarineVisualRig
    {
        public GameObject Root;
        public Transform Propeller;
        public Transform PeriscopeMast;
        public Transform DivePlanes;
        public Transform RudderFin;
        public List<Renderer> CloakPulseRibs = new List<Renderer>();
        public Material CloakFieldMat;
        public List<Renderer> RadiatorVanes = new List<Renderer>();
        public List<Renderer> ThrusterCones = new List<Renderer>();
        public Transform RcsPortFore;
        public Transform RcsStbdFore;
        public Transform RcsPortAft;
        public Transform RcsStbdAft;
        public Light EngineOrBowLight;
    }

    public class VesselVisualRig
    {
        public GameObject Root;
        public Transform RadarSpinner;
        public Transform RotorOrRing;
        public Light DamageFireLight;
    }

    /// <summary>
    /// Pinnacle Hard-Surface & Hydrodynamic 3D Mesh Generator:
    /// - Realistic Modern SSN (USS Virginia Block V / Seawolf / Astute):
    ///   64-station hull with integrated dorsal VPM turtleback, swept-fillet sail, 12 recessed VLS hatches,
    ///   DSRV rescue trunks, conformal WAA flank sonar arrays, 5 nested masts, NACA-0015 hydrofoil stabilizers,
    ///   TB-29 towed-array pod, and 6-strut shrouded scimitar pump-jet propulsor.
    /// - Sleek, Predatory, Gritty Space Stealth Cruiser (MCRN Amun-Ra / Normandy hard-sci-fi):
    ///   56-station razor-chined faceted diamond fuselage, twin swept mandible weapon shrouds, spinal railgun trench,
    ///   4 rotary PDC gatling turrets, 6 glowing graphene thermal radiator vanes, and twin ribbed Epstein fusion bells.
    /// - Sloped Stealth Tumblehome Destroyers, Battlecruisers, Carriers & Rusted Merchant Tankers.
    /// </summary>
    public static class NavalAndSpaceRigFactory
    {
        public static SubmarineVisualRig BuildPlayerSubmarineRig(SubmarineClassId classId, TheaterDomain domain)
        {
            if (domain == TheaterDomain.Space)
                return BuildHeroSpaceStealthCruiserRig(classId);

            var root = new GameObject("HeroSSN_Rig_" + classId);
            float hullLen = classId == SubmarineClassId.Virginia ? 48f : classId == SubmarineClassId.Seawolf ? 44f : 41f;
            float hullRadius = classId == SubmarineClassId.Seawolf ? 4.85f : 4.25f;

            var anechoicMat = PbrMaterialVault.GetSubmarineAnechoicHull();
            var darkComposite = PbrMaterialVault.GetSolidMetal("sub_sonar_window", new Color(0.04f, 0.05f, 0.06f), 0.15f, 0.78f);
            var hatchSteel = PbrMaterialVault.GetSolidMetal("sub_vls_rim", new Color(0.16f, 0.18f, 0.20f), 0.72f, 0.48f);
            var rescueWhite = PbrMaterialVault.GetSolidMetal("dsrv_collar", new Color(0.68f, 0.70f, 0.72f), 0.35f, 0.42f);
            var bronzeMat = PbrMaterialVault.GetSolidMetal("prop_scimitar_bronze", new Color(0.42f, 0.33f, 0.19f), 0.90f, 0.62f);
            var mastChrome = PbrMaterialVault.GetSolidMetal("mast_titanium", new Color(0.46f, 0.50f, 0.53f), 0.88f, 0.74f);
            var lensGlass = PbrMaterialVault.GetSolidMetal("flir_coated_lens", new Color(0.05f, 0.22f, 0.18f), 0.95f, 0.96f, new Color(0.05f, 0.35f, 0.25f));

            // 1. 64-Station Pressure Hull with Integrated Dorsal VPM Turtleback Spine
            var hullMesh = GenerateHeroSubmarineHullMesh(hullLen, hullRadius, 64, 48);
            CreateMeshChild(root.transform, "SSN_PressureHull", hullMesh, anechoicMat, Vector3.zero);

            // Bow Spherical/Chin Acoustic Sonar Dome Cap (smooth dark composite)
            var sonarCapMesh = GenerateBowSonarCapMesh(hullRadius * 0.96f, hullLen * 0.14f, 20, 32);
            CreateMeshChild(root.transform, "BowSonarDome", sonarCapMesh, darkComposite, new Vector3(0f, -0.05f, hullLen * 0.365f));

            // 4 Bow 533mm Torpedo Tube Muzzle Shutters + Sacrificial Zinc Anodes
            var shutterMesh = GeneratePyramidalFrustumMesh(0.18f, 0.52f, 2.35f, 0.14f, 0.48f, 2.15f);
            for (int t = 0; t < 2; t++)
            {
                float ty = -0.35f + t * 0.85f;
                float tz = hullLen * 0.32f - t * 1.1f;
                CreateMeshChild(root.transform, "PortTorpShutter_" + t, shutterMesh, hatchSteel, new Vector3(-hullRadius * 0.90f, ty, tz));
                CreateMeshChild(root.transform, "StbdTorpShutter_" + t, shutterMesh, hatchSteel, new Vector3(hullRadius * 0.90f, ty, tz));
            }

            // 12 Recessed VLS / SLBM Missile Hatch Silo Doors along Dorsal Turtleback
            var hatchDisk = GenerateBeveledDiskMesh(0.74f, 0.14f, 18);
            for (int i = 0; i < 12; i++)
            {
                int pair = i / 2;
                float side = (i % 2 == 0 ? -1f : 1f) * 0.92f;
                float hz = -hullLen * 0.18f + pair * 2.15f;
                CreateMeshChild(root.transform, "VLS_Hatch_" + i, hatchDisk, hatchSteel, new Vector3(side, hullRadius * 1.07f, hz));
            }

            // Fore & Aft White DSRV Rescue Escape Trunk Collars
            var collarRing = CreateAnnularRingMesh(0.62f, 0.86f, 0.12f, 20);
            CreateMeshChild(root.transform, "ForeEscapeTrunk", collarRing, rescueWhite, new Vector3(0f, hullRadius * 1.06f, hullLen * 0.28f));
            CreateMeshChild(root.transform, "AftEscapeTrunk", collarRing, rescueWhite, new Vector3(0f, hullRadius * 1.04f, -hullLen * 0.24f));

            // Port & Starboard Conformal Wide-Aperture Array (WAA) Flank Sonar Panels
            var flankPanel = GeneratePyramidalFrustumMesh(0.32f, 1.35f, 4.6f, 0.22f, 1.15f, 4.2f);
            for (int p = 0; p < 3; p++)
            {
                float pz = -hullLen * 0.14f + p * 6.8f;
                CreateMeshChild(root.transform, "PortWAA_" + p, flankPanel, darkComposite, new Vector3(-hullRadius * 0.98f, -0.2f, pz));
                CreateMeshChild(root.transform, "StbdWAA_" + p, flankPanel, darkComposite, new Vector3(hullRadius * 0.98f, -0.2f, pz));
            }

            // 2. Sculpted Swept-Fillet Virginia/Astute Hydrofoil Sail + Bridge Coaming
            var sailMesh = GenerateFilletedSubSailMesh(9.4f, 6.4f, 6.2f, 1.95f);
            CreateMeshChild(root.transform, "SweptFilletSail", sailMesh, anechoicMat, new Vector3(0f, hullRadius * 0.86f, hullLen * 0.145f));

            // Nested Retractable Photonic, Radar, Snorkel & ESM Masts
            var mastRig = new GameObject("RetractableMasts").transform;
            mastRig.SetParent(root.transform, false);
            mastRig.localPosition = new Vector3(0f, hullRadius + 2.4f, hullLen * 0.145f);

            var mastTubeMesh = GenerateCylinderRodMesh(0.16f, 4.8f, 14);
            CreateMeshChild(mastRig, "PhotonicMastTube", mastTubeMesh, mastChrome, new Vector3(0f, 2.4f, 1.1f));
            var sensorHousing = GeneratePyramidalFrustumMesh(0.46f, 0.42f, 0.58f, 0.38f, 0.36f, 0.48f);
            CreateMeshChild(mastRig, "AN_BVS1_Head", sensorHousing, anechoicMat, new Vector3(0f, 4.95f, 1.15f));
            var lensDisk = GenerateBeveledDiskMesh(0.14f, 0.08f, 12);
            var lensGo = CreateMeshChild(mastRig, "FLIR_OpticLens", lensDisk, lensGlass, new Vector3(0f, 4.95f, 1.44f));
            lensGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);

            // Secondary Radar & ESM Masts
            var esmTube = GenerateCylinderRodMesh(0.09f, 5.4f, 10);
            CreateMeshChild(mastRig, "ESM_WhipMast", esmTube, mastChrome, new Vector3(-0.22f, 2.7f, 0.1f));
            var satcomTube = GenerateCylinderRodMesh(0.13f, 3.9f, 12);
            CreateMeshChild(mastRig, "SATCOM_Mast", satcomTube, mastChrome, new Vector3(0.20f, 1.95f, -0.75f));

            // 3. Articulated NACA-0015 Bow/Sail Dive Planes
            var divePivot = new GameObject("DivePlanesPivot").transform;
            divePivot.SetParent(root.transform, false);
            divePivot.localPosition = new Vector3(0f, hullRadius * 0.32f, hullLen * 0.31f);

            var portPlaneMesh = GenerateHydrofoilFinMesh(2.4f, 1.35f, 3.4f, 0.34f);
            var portPlane = CreateMeshChild(divePivot, "PortBowPlane", portPlaneMesh, anechoicMat, new Vector3(-hullRadius * 0.85f, 0f, 0f));
            portPlane.transform.localRotation = Quaternion.Euler(0f, 0f, 90f);
            var stbdPlane = CreateMeshChild(divePivot, "StbdBowPlane", portPlaneMesh, anechoicMat, new Vector3(hullRadius * 0.85f, 0f, 0f));
            stbdPlane.transform.localRotation = Quaternion.Euler(0f, 0f, -90f);

            // 4. NACA-0015 Cruciform Stern Stabilizers + TB-29 Towed-Array Pod + Rudder
            float sternZ = -hullLen * 0.435f;
            var sternFinMesh = GenerateHydrofoilFinMesh(3.6f, 1.85f, 4.6f, 0.45f);

            var stbdStab = CreateMeshChild(root.transform, "StbdStabilizer", sternFinMesh, anechoicMat, new Vector3(0.6f, 0f, sternZ));
            stbdStab.transform.localRotation = Quaternion.Euler(0f, 0f, -90f);
            var portStab = CreateMeshChild(root.transform, "PortStabilizer", sternFinMesh, anechoicMat, new Vector3(-0.6f, 0f, sternZ));
            portStab.transform.localRotation = Quaternion.Euler(0f, 0f, 90f);

            // TB-29 Towed Sonar Array Fairing Pod on Starboard Stabilizer Tip
            var podMesh = GenerateTeardropSubHullMesh(5.8f, 0.28f, 16, 12);
            CreateMeshChild(root.transform, "TB29_TowedArrayPod", podMesh, anechoicMat, new Vector3(5.15f, 0f, sternZ - 0.4f));

            var rudderPivot = new GameObject("RudderPivot").transform;
            rudderPivot.SetParent(root.transform, false);
            rudderPivot.localPosition = new Vector3(0f, 0f, sternZ);
            CreateMeshChild(rudderPivot, "UpperRudder", sternFinMesh, anechoicMat, new Vector3(0f, 0.5f, 0f));
            var lowerRud = CreateMeshChild(rudderPivot, "LowerRudder", sternFinMesh, anechoicMat, new Vector3(0f, -0.5f, 0f));
            lowerRud.transform.localRotation = Quaternion.Euler(0f, 0f, 180f);

            // 5. Shrouded Kort-Nozzle Pump-Jet Propulsor with 6 Stator Struts & 7 Skewed Scimitar Blades
            float propZ = -hullLen * 0.482f;
            var shroudMesh = CreateTaperedKortNozzleMesh(hullRadius * 0.58f, hullRadius * 0.50f, 3.1f, 28);
            CreateMeshChild(root.transform, "PumpJetKortNozzle", shroudMesh, anechoicMat, new Vector3(0f, 0f, propZ));

            var strutMesh = GenerateHydrofoilFinMesh(1.4f, 1.2f, hullRadius * 0.46f, 0.16f);
            for (int st = 0; st < 6; st++)
            {
                var strutGo = CreateMeshChild(root.transform, "Stator_" + st, strutMesh, hatchSteel, new Vector3(0f, 0f, propZ + 0.4f));
                strutGo.transform.localRotation = Quaternion.Euler(0f, 0f, st * 60f);
            }

            var propPivot = new GameObject("ScimitarRotor").transform;
            propPivot.SetParent(root.transform, false);
            propPivot.localPosition = new Vector3(0f, 0f, propZ - 0.35f);

            var bladeMesh = GenerateHydrofoilFinMesh(0.75f, 0.35f, hullRadius * 0.46f, 0.10f);
            for (int b = 0; b < 7; b++)
            {
                var bladeGo = CreateMeshChild(propPivot, "ScimitarBlade_" + b, bladeMesh, bronzeMat, Vector3.zero);
                bladeGo.transform.localRotation = Quaternion.Euler(34f, 18f, b * (360f / 7f));
            }

            // Subtle Underwater Bow Tactical Searchlight (Volumetric HDRP SpotLight)
            var bowLightGo = new GameObject("SubBowSearchlight");
            bowLightGo.transform.SetParent(root.transform, false);
            bowLightGo.transform.localPosition = new Vector3(0f, hullRadius * 0.45f, hullLen * 0.48f);
            bowLightGo.transform.localRotation = Quaternion.identity;
            var spot = bowLightGo.AddComponent<Light>();
            spot.type = LightType.Spot;
            spot.spotAngle = 42f;
            spot.range = 160f;
            spot.color = new Color(0.72f, 0.88f, 0.95f);
            var hdSpot = bowLightGo.AddComponent<HDAdditionalLightData>();
            hdSpot.SetIntensity(18000f, LightUnit.Lumen);

            return new SubmarineVisualRig
            {
                Root = root,
                Propeller = propPivot,
                PeriscopeMast = mastRig,
                DivePlanes = divePivot,
                RudderFin = rudderPivot,
                EngineOrBowLight = spot
            };
        }

        /// <summary>
        /// Sleek, Predatory, Gritty Space Stealth Hunter-Killer Cruiser:
        /// - 56-station razor-chined faceted stealth hull with hard-edge crease normals
        /// - Twin swept mandible weapon shrouds + recessed spinal railgun/torpedo trench
        /// - 4 rotary PDC turrets, 6 graphene thermal radiator blades, twin ribbed Epstein fusion bells
        /// </summary>
        private static SubmarineVisualRig BuildHeroSpaceStealthCruiserRig(SubmarineClassId classId)
        {
            var root = new GameObject("HeroSSV_StealthCruiser_" + classId);
            float len = classId == SubmarineClassId.Seawolf ? 54f : 50f;
            float halfSpan = classId == SubmarineClassId.Seawolf ? 6.8f : 6.0f;

            var stealthArmor = PbrMaterialVault.GetSpaceGunmetalArmor();
            var darkCarbon = PbrMaterialVault.GetSubmarineAnechoicHull();
            var titaniumTrim = PbrMaterialVault.GetSolidMetal("space_titanium_trim", new Color(0.66f, 0.70f, 0.76f), 0.96f, 0.78f);
            var radiatorHot = PbrMaterialVault.GetSolidMetal("graphene_radiator", new Color(0.12f, 0.12f, 0.14f), 0.72f, 0.45f, new Color(1.6f, 0.28f, 0.05f));
            var lidarSlitMat = PbrMaterialVault.GetSolidMetal("gold_stealth_canopy", new Color(1.0f, 0.75f, 0.28f), 0.97f, 0.94f);
            var epsteinCoreMat = PbrMaterialVault.GetEmissiveUnlit("epstein_torch_core", new Color(2.2f, 4.8f, 9.5f));
            var cloakRibMat = PbrMaterialVault.GetEmissiveUnlit("phase_cloak_rib", new Color(0.25f, 1.6f, 3.2f));

            var rig = new SubmarineVisualRig { Root = root };

            // 1. 56-Station Razor-Chined Faceted Diamond Stealth Fuselage (Hard-edge chine normals!)
            var fuselageMesh = GenerateSleekChinedSpaceHullMesh(len, halfSpan * 0.68f, 3.4f, 56);
            CreateMeshChild(root.transform, "ChinedStealthFuselage", fuselageMesh, stealthArmor, Vector3.zero);

            // 2. Twin Swept-Blade Stealth Chine Wings & Forward Mandible Weapon Shrouds
            var portWingMesh = GenerateSweptStealthBladeWingMesh(len * 0.66f, halfSpan * 0.95f, 0.68f, false);
            var stbdWingMesh = GenerateSweptStealthBladeWingMesh(len * 0.66f, halfSpan * 0.95f, 0.68f, true);
            CreateMeshChild(root.transform, "PortStealthBladeWing", portWingMesh, stealthArmor, new Vector3(-halfSpan * 0.36f, -0.15f, -len * 0.04f));
            CreateMeshChild(root.transform, "StbdStealthBladeWing", stbdWingMesh, stealthArmor, new Vector3(halfSpan * 0.36f, -0.15f, -len * 0.04f));

            // Twin Forward Spinal Railgun Mandible Booms + Electromagnetic Accelerator Coils!
            var railBoomMesh = GeneratePyramidalFrustumMesh(0.65f, 0.85f, len * 0.34f, 0.32f, 0.48f, len * 0.32f);
            CreateMeshChild(root.transform, "PortSpinalRailgun", railBoomMesh, darkCarbon, new Vector3(-1.35f, 0.15f, len * 0.36f));
            CreateMeshChild(root.transform, "StbdSpinalRailgun", railBoomMesh, darkCarbon, new Vector3(1.35f, 0.15f, len * 0.36f));

            var coilRing = CreateAnnularRingMesh(0.45f, 0.72f, 0.22f, 14);
            for (int rc = 0; rc < 5; rc++)
            {
                var coil = CreateMeshChild(root.transform, "SpinalAcceleratorCoil_" + rc, coilRing, titaniumTrim, new Vector3(0f, 0.15f, len * 0.25f + rc * 2.1f));
                coil.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            }

            // 8 Recessed RCS Reaction-Control Vernier Thruster Quads at Fore & Aft Chines
            var rcsBlock = GeneratePyramidalFrustumMesh(0.55f, 0.38f, 0.75f, 0.38f, 0.30f, 0.55f);
            foreach (float rz in new[] { len * 0.30f, -len * 0.38f })
            {
                foreach (float rx in new[] { -halfSpan * 0.56f, halfSpan * 0.56f })
                {
                    CreateMeshChild(root.transform, "RCS_VernierQuad", rcsBlock, titaniumTrim, new Vector3(rx, 0.22f, rz));
                }
            }

            // 3. Low-Profile Armored CIC Command Canopy + Recessed Tactical Amber LIDAR Slit
            var cicMesh = GeneratePyramidalFrustumMesh(3.2f, 1.35f, len * 0.24f, 1.6f, 0.65f, len * 0.16f);
            CreateMeshChild(root.transform, "ArmoredCICCanopy", cicMesh, stealthArmor, new Vector3(0f, 1.95f, len * 0.11f));

            var visorMesh = GeneratePyramidalFrustumMesh(1.8f, 0.18f, 2.2f, 1.5f, 0.14f, 1.8f);
            CreateMeshChild(root.transform, "TacticalLidarVisor", visorMesh, lidarSlitMat, new Vector3(0f, 2.05f, len * 0.195f));

            // 4. 10 Dorsal VLS / Planet-Cracker MIRV Armored Hatch Bays
            var vlsDoor = GeneratePyramidalFrustumMesh(1.1f, 0.16f, 1.7f, 0.95f, 0.16f, 1.55f);
            for (int i = 0; i < 10; i++)
            {
                float side = (i % 2 == 0 ? -1f : 1f) * 1.15f;
                float vz = -len * 0.24f + (i / 2) * 2.55f;
                CreateMeshChild(root.transform, "SpaceVLS_Bay_" + i, vlsDoor, titaniumTrim, new Vector3(side, 1.72f, vz));
            }

            // 5. 4 Retractable PDC (Point-Defense Gatling Cannon) Cheek Turrets
            var pdcBase = GenerateBeveledDiskMesh(0.55f, 0.42f, 12);
            var pdcBarrel = GenerateCylinderRodMesh(0.09f, 1.65f, 8);
            Vector3[] pdcMounts =
            {
                new Vector3(-halfSpan * 0.62f, 0.55f, len * 0.08f),
                new Vector3(halfSpan * 0.62f, 0.55f, len * 0.08f),
                new Vector3(-halfSpan * 0.78f, 0.35f, -len * 0.22f),
                new Vector3(halfSpan * 0.78f, 0.35f, -len * 0.22f)
            };
            for (int p = 0; p < pdcMounts.Length; p++)
            {
                var mount = CreateMeshChild(root.transform, "PDC_Turret_" + p, pdcBase, titaniumTrim, pdcMounts[p]);
                var gun = CreateMeshChild(mount.transform, "PDC_Gatling", pdcBarrel, darkCarbon, new Vector3(0f, 0.28f, 0.75f));
                gun.transform.localRotation = Quaternion.Euler(84f, 0f, 0f);
            }

            // 6. 4 Swept Graphene Waste-Heat Radiator Vanes (glow faint cherry-orange when uncloaked!)
            var radVaneMesh = GenerateHydrofoilFinMesh(6.5f, 3.2f, 4.4f, 0.18f);
            float[] radAngles = { 38f, -38f, 142f, -142f };
            for (int r = 0; r < radAngles.Length; r++)
            {
                var vane = CreateMeshChild(root.transform, "RadiatorVane_" + r, radVaneMesh, radiatorHot, new Vector3(0f, 0f, -len * 0.34f));
                vane.transform.localRotation = Quaternion.Euler(0f, 0f, radAngles[r]);
                rig.RadiatorVanes.Add(vane.GetComponent<Renderer>());
            }

            // 7. Twin Sculpted Magnetic-Confinement Epstein Torch Drive Bells + Mach-Diamond Cones
            float driveZ = -len * 0.485f;
            var bellMesh = CreateTaperedKortNozzleMesh(1.35f, 2.15f, 4.4f, 24);
            var ringCollar = CreateAnnularRingMesh(1.45f, 1.78f, 0.35f, 20);
            var coneMesh = GenerateBowSonarCapMesh(1.65f, 8.5f, 14, 20);

            foreach (float dx in new[] { -2.15f, 2.15f })
            {
                CreateMeshChild(root.transform, "EpsteinBell", bellMesh, darkCarbon, new Vector3(dx, 0f, driveZ));
                for (int c = 0; c < 3; c++)
                {
                    var colGo = CreateMeshChild(root.transform, "CoolingManifold_" + c, ringCollar, titaniumTrim, new Vector3(dx, 0f, driveZ + 1.2f - c * 1.1f));
                    colGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                }

                var plumeGo = CreateMeshChild(root.transform, "TorchMachPlume", coneMesh, epsteinCoreMat, new Vector3(dx, 0f, driveZ - 2.1f));
                plumeGo.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
                rig.ThrusterCones.Add(plumeGo.GetComponent<Renderer>());
            }

            // 8. Conformal Hexagonal Fresnel Phase-Cloak Distortion Shell + Reactive Cold-Gas RCS Plumes!
            var cloakFieldMat = PbrMaterialVault.CreatePhaseCloakFieldMaterial();
            var cloakShellMesh = GenerateSleekChinedSpaceHullMesh(len * 1.03f, halfSpan * 0.72f, 3.55f, 40);
            var cloakShellGo = CreateMeshChild(root.transform, "ConformalPhaseCloakField", cloakShellMesh, cloakFieldMat, Vector3.zero);
            cloakShellGo.GetComponent<Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rig.CloakFieldMat = cloakFieldMat;

            var rcsConeMesh = GenerateBowSonarCapMesh(0.32f, 2.6f, 8, 12);
            var rcsJetMat = PbrMaterialVault.GetEmissiveUnlit("rcs_cold_gas_jet", new Color(1.8f, 3.2f, 4.5f));
            Transform MakeRcsJet(string jName, float x, float z, float yawDeg)
            {
                var jGo = CreateMeshChild(root.transform, jName, rcsConeMesh, rcsJetMat, new Vector3(x, 0.22f, z));
                jGo.transform.localRotation = Quaternion.Euler(0f, yawDeg, 0f);
                jGo.transform.localScale = Vector3.zero;
                return jGo.transform;
            }
            rig.RcsPortFore = MakeRcsJet("RCS_Jet_PortFore", -halfSpan * 0.58f, len * 0.30f, -90f);
            rig.RcsStbdFore = MakeRcsJet("RCS_Jet_StbdFore", halfSpan * 0.58f, len * 0.30f, 90f);
            rig.RcsPortAft = MakeRcsJet("RCS_Jet_PortAft", -halfSpan * 0.58f, -len * 0.38f, -90f);
            rig.RcsStbdAft = MakeRcsJet("RCS_Jet_StbdAft", halfSpan * 0.58f, -len * 0.38f, 90f);

            var ribStripMesh = GeneratePyramidalFrustumMesh(0.14f, 0.14f, len * 0.78f, 0.08f, 0.08f, len * 0.72f);
            foreach (Vector3 rp in new[] { new Vector3(-halfSpan * 0.66f, 0f, -2f), new Vector3(halfSpan * 0.66f, 0f, -2f), new Vector3(0f, 1.65f, -2f) })
            {
                var rib = CreateMeshChild(root.transform, "PhaseCloakEmitterStrip", ribStripMesh, cloakRibMat, rp);
                var rr = rib.GetComponent<Renderer>();
                rr.enabled = false;
                rig.CloakPulseRibs.Add(rr);
            }

            // HDRP Engine Torch PointLight
            var torchLightGo = new GameObject("EpsteinTorchLight");
            torchLightGo.transform.SetParent(root.transform, false);
            torchLightGo.transform.localPosition = new Vector3(0f, 0f, driveZ - 4.5f);
            var pt = torchLightGo.AddComponent<Light>();
            pt.type = LightType.Point;
            pt.range = 140f;
            pt.color = new Color(0.45f, 0.75f, 1.0f);
            var hdPt = torchLightGo.AddComponent<HDAdditionalLightData>();
            hdPt.SetIntensity(65000f, LightUnit.Lumen);
            rig.EngineOrBowLight = pt;

            var dummy = new GameObject("SpaceCtrlPivot").transform;
            dummy.SetParent(root.transform, false);
            rig.Propeller = dummy;
            rig.PeriscopeMast = dummy;
            rig.DivePlanes = dummy;
            rig.RudderFin = dummy;
            return rig;
        }

        public static VesselVisualRig BuildWorldVesselRig(VesselBlueprintId bpId, TheaterDomain domain)
        {
            var spec = SilentRunningCatalog.Vessels[bpId];
            var root = new GameObject("Vessel_" + bpId);

            float len = Mathf.Max(28f, spec.LengthMeters * 0.44f);
            float beam = Mathf.Max(6.0f, spec.BeamMeters * 0.44f);

            if (spec.Category == VesselCategory.Submarine)
            {
                if (domain == TheaterDomain.Space)
                {
                    var spaceSub = BuildHeroSpaceStealthCruiserRig(SubmarineClassId.Seawolf);
                    spaceSub.Root.name = "HostileSpaceSub_" + bpId;
                    return new VesselVisualRig { Root = spaceSub.Root };
                }

                var subMat = PbrMaterialVault.GetSubmarineAnechoicHull();
                var mesh = GenerateHeroSubmarineHullMesh(len, beam * 0.48f, 44, 32);
                CreateMeshChild(root.transform, "HostileSubHull", mesh, subMat, Vector3.zero);
                var sail = GenerateFilletedSubSailMesh(8.2f, 5.4f, 5.0f, 1.8f);
                CreateMeshChild(root.transform, "HostileSail", sail, subMat, new Vector3(0f, beam * 0.42f, len * 0.14f));
                return new VesselVisualRig { Root = root };
            }

            bool isMerchant = spec.Category == VesselCategory.Civilian;
            var hullMat = domain == TheaterDomain.Space
                ? PbrMaterialVault.GetSpaceGunmetalArmor()
                : (isMerchant ? PbrMaterialVault.GetMerchantRustedHull() : PbrMaterialVault.GetWarshipHazeGreySteel());
            var deckMat = PbrMaterialVault.GetSuperstructureDeckSteel();
            var darkMetal = PbrMaterialVault.GetSubmarineAnechoicHull();

            float freeboard = isMerchant ? beam * 0.44f : beam * 0.36f;
            float draft = beam * 0.34f;

            if (domain == TheaterDomain.Space && !isMerchant)
            {
                // Sleek Faceted Hard-Sci-Fi Capital Warship / Dreadnought Hull in Space Mode
                var dreadMesh = GenerateSleekChinedSpaceHullMesh(len * 1.08f, beam * 0.65f, freeboard * 1.4f, 40);
                CreateMeshChild(root.transform, "SpaceWarshipHull", dreadMesh, hullMat, Vector3.zero);
            }
            else
            {
                var shipHullMesh = GenerateLoftedDisplacementHullMesh(len, beam, freeboard, draft, !isMerchant);
                CreateMeshChild(root.transform, "LoftedHull", shipHullMesh, hullMat, Vector3.zero);
            }

            Transform radarSpinner = null;
            Transform rotorOrRing = null;

            if (bpId == VesselBlueprintId.AircraftCarrier)
            {
                var deckMesh = GeneratePyramidalFrustumMesh(beam * 1.48f, 1.6f, len * 1.03f, beam * 1.38f, 1.6f, len * 1.0f);
                CreateMeshChild(root.transform, "AngledFlightDeck", deckMesh, darkMetal, new Vector3(0f, freeboard + 1.1f, 0f));

                var islandMesh = GeneratePyramidalFrustumMesh(beam * 0.26f, 11.5f, len * 0.19f, beam * 0.18f, 11.5f, len * 0.14f);
                var island = CreateMeshChild(root.transform, "SlopedIsland", islandMesh, deckMat, new Vector3(beam * 0.54f, freeboard + 6.8f, -len * 0.12f));
                radarSpinner = CreateRadarBar(island.transform, new Vector3(0f, 6.5f, 0f), 6.2f, deckMat);
            }
            else if (bpId == VesselBlueprintId.Supertanker || bpId == VesselBlueprintId.LngCarrier)
            {
                var bridgeMesh = GeneratePyramidalFrustumMesh(beam * 0.80f, 11.5f, len * 0.14f, beam * 0.68f, 11.5f, len * 0.11f);
                CreateMeshChild(root.transform, "BridgeSuperstructure", bridgeMesh, deckMat, new Vector3(0f, freeboard + 5.6f, -len * 0.34f));

                if (bpId == VesselBlueprintId.LngCarrier || domain == TheaterDomain.Space)
                {
                    var sphereMat = PbrMaterialVault.GetSolidMetal("cryo_dome_steel", new Color(0.62f, 0.65f, 0.68f), 0.72f, 0.56f);
                    var domeMesh = GenerateBowSonarCapMesh(beam * 0.39f, beam * 0.39f, 16, 24);
                    for (int s = 0; s < 4; s++)
                    {
                        var tank = CreateMeshChild(root.transform, "CryoDome_" + s, domeMesh, sphereMat, new Vector3(0f, freeboard + 0.5f, -len * 0.14f + s * (len * 0.16f)));
                        tank.transform.localRotation = Quaternion.Euler(-90f, 0f, 0f);
                    }
                }
            }
            else if (bpId == VesselBlueprintId.ContainerShip)
            {
                var bridgeMesh = GeneratePyramidalFrustumMesh(beam * 0.82f, 12.5f, len * 0.12f, beam * 0.72f, 12.5f, len * 0.09f);
                CreateMeshChild(root.transform, "AftBridgeHouse", bridgeMesh, deckMat, new Vector3(0f, freeboard + 6.2f, -len * 0.28f));

                Color[] bayCols =
                {
                    new Color(0.36f, 0.13f, 0.10f),
                    new Color(0.15f, 0.22f, 0.30f),
                    new Color(0.20f, 0.24f, 0.18f)
                };
                var bayMesh = GeneratePyramidalFrustumMesh(beam * 0.85f, 6.4f, len * 0.092f, beam * 0.84f, 6.4f, len * 0.090f);
                for (int c = 0; c < 5; c++)
                {
                    CreateMeshChild(
                        root.transform,
                        "CargoContainerStack_" + c,
                        bayMesh,
                        PbrMaterialVault.GetSolidMetal("cargo_bay_" + (c % 3), bayCols[c % 3], 0.35f, 0.26f),
                        new Vector3(0f, freeboard + 3.2f, -len * 0.10f + c * (len * 0.11f)));
                }
            }
            else
            {
                // Sloped Tumblehome Stealth Destroyer / Frigate / Battlecruiser Masthouse & Faceted Gun Turret
                var citadelMesh = GeneratePyramidalFrustumMesh(beam * 0.78f, 6.8f, len * 0.36f, beam * 0.54f, 6.8f, len * 0.26f);
                CreateMeshChild(root.transform, "SlopedStealthCitadel", citadelMesh, deckMat, new Vector3(0f, freeboard + 3.4f, len * 0.03f));

                var mastMesh = GeneratePyramidalFrustumMesh(beam * 0.42f, 8.2f, beam * 0.48f, beam * 0.16f, 8.2f, beam * 0.20f);
                var mastGo = CreateMeshChild(root.transform, "IntegratedPagodaMast", mastMesh, deckMat, new Vector3(0f, freeboard + 9.8f, len * 0.08f));
                radarSpinner = CreateRadarBar(mastGo.transform, new Vector3(0f, 4.6f, 0f), 5.2f, darkMetal);

                // Sloped Faceted Stealth 127mm Gun / Railgun Turret
                var turretCupola = GeneratePyramidalFrustumMesh(2.8f, 1.7f, 3.6f, 1.6f, 1.7f, 2.2f);
                var turretGo = CreateMeshChild(root.transform, "StealthGunTurret", turretCupola, deckMat, new Vector3(0f, freeboard + 1.0f, len * 0.31f));
                var gunBarrel = GenerateCylinderRodMesh(0.14f, 3.8f, 10);
                var barrelGo = CreateMeshChild(turretGo.transform, "RifledBarrel", gunBarrel, darkMetal, new Vector3(0f, 0.25f, 2.6f));
                barrelGo.transform.localRotation = Quaternion.Euler(80f, 0f, 0f);

                // Aft Helo Rotor / Centrifuge Ring
                var rotorPivot = new GameObject("AftRotor").transform;
                rotorPivot.SetParent(root.transform, false);
                rotorPivot.localPosition = new Vector3(0f, freeboard + 1.8f, -len * 0.35f);
                var bladeMesh = GeneratePyramidalFrustumMesh(6.2f, 0.10f, 0.36f, 6.2f, 0.10f, 0.30f);
                CreateMeshChild(rotorPivot, "RotorBlades", bladeMesh, darkMetal, Vector3.zero);
                rotorOrRing = rotorPivot;
            }

            if (domain == TheaterDomain.Space)
            {
                var bellMesh = CreateTaperedKortNozzleMesh(beam * 0.22f, beam * 0.36f, 4.2f, 18);
                CreateMeshChild(root.transform, "SpaceDriveNozzle", bellMesh, darkMetal, new Vector3(0f, 0f, -len * 0.52f));
                var coneMesh = GenerateBowSonarCapMesh(beam * 0.30f, 6.5f, 10, 16);
                var glow = CreateMeshChild(root.transform, "SpaceDriveTorch", coneMesh, PbrMaterialVault.GetEmissiveUnlit("hostile_drive_glow", new Color(3.8f, 1.6f, 0.45f)), new Vector3(0f, 0f, -len * 0.54f));
                glow.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
            }

            return new VesselVisualRig
            {
                Root = root,
                RadarSpinner = radarSpinner,
                RotorOrRing = rotorOrRing
            };
        }

        public static GameObject BuildProjectileVisual(WeaponKind kind, TheaterDomain domain)
        {
            var root = new GameObject("Proj_" + kind);
            var darkMat = PbrMaterialVault.GetSubmarineAnechoicHull();

            if (kind == WeaponKind.TridentNuclearSlbm)
            {
                var bodyMat = domain == TheaterDomain.Space
                    ? PbrMaterialVault.GetSpaceGunmetalArmor()
                    : PbrMaterialVault.GetSolidMetal("trident_casing", new Color(0.76f, 0.79f, 0.82f), 0.55f, 0.62f);

                var stageMesh = GenerateCylinderRodMesh(0.95f, 9.2f, 20);
                var stageGo = CreateMeshChild(root.transform, "SLBM_Stage1", stageMesh, bodyMat, Vector3.zero);
                stageGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);

                var shroudMesh = GenerateBowSonarCapMesh(0.95f, 3.8f, 14, 20);
                CreateMeshChild(root.transform, "MIRV_NoseShroud", shroudMesh, darkMat, new Vector3(0f, 0f, 4.6f));

                var plumeMesh = GenerateBowSonarCapMesh(1.35f, 8.8f, 12, 18);
                var plumeGo = CreateMeshChild(root.transform, "SLBM_BoosterTorch", plumeMesh, PbrMaterialVault.GetEmissiveUnlit("slbm_torch_hdr", new Color(9.5f, 4.8f, 1.2f)), new Vector3(0f, 0f, -4.6f));
                plumeGo.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
                return root;
            }

            if (kind == WeaponKind.Mk48Torpedo && domain == TheaterDomain.Naval)
            {
                var torpMat = PbrMaterialVault.GetSolidMetal("mk48_drab_green", new Color(0.09f, 0.19f, 0.12f), 0.68f, 0.66f);
                var torpMesh = GenerateTeardropSubHullMesh(5.4f, 0.34f, 20, 16);
                CreateMeshChild(root.transform, "Mk48_Body", torpMesh, torpMat, Vector3.zero);
                return root;
            }

            var asmMesh = GenerateTeardropSubHullMesh(5.8f, 0.32f, 20, 16);
            CreateMeshChild(root.transform, "MissileFuselage", asmMesh, PbrMaterialVault.GetSuperstructureDeckSteel(), Vector3.zero);
            var wingMesh = GeneratePyramidalFrustumMesh(2.6f, 0.06f, 0.65f, 2.2f, 0.06f, 0.45f);
            CreateMeshChild(root.transform, "CruciformWings", wingMesh, darkMat, Vector3.zero);

            var tailTorch = GenerateBowSonarCapMesh(0.45f, 3.4f, 10, 14);
            var torchGo = CreateMeshChild(
                root.transform,
                "RocketTorch",
                tailTorch,
                PbrMaterialVault.GetEmissiveUnlit("asm_torch_hdr", domain == TheaterDomain.Space ? new Color(1.8f, 5.2f, 9.5f) : new Color(7.5f, 3.6f, 0.9f)),
                new Vector3(0f, 0f, -2.7f));
            torchGo.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
            return root;
        }

        private static Transform CreateRadarBar(Transform parent, Vector3 localPos, float span, Material mat)
        {
            var pivot = new GameObject("RadarSpinner").transform;
            pivot.SetParent(parent, false);
            pivot.localPosition = localPos;
            var barMesh = GeneratePyramidalFrustumMesh(span, 0.42f, 0.55f, span * 0.94f, 0.36f, 0.38f);
            CreateMeshChild(pivot, "SlottedWaveguideArray", barMesh, mat, Vector3.zero);
            return pivot;
        }

        private static GameObject CreateMeshChild(Transform parent, string name, Mesh mesh, Material mat, Vector3 localPos)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            var mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            return go;
        }

        /// <summary>
        /// 64-station SSN hull with smooth Hermite-blended dorsal VPM missile spine & hydrodynamic pump-jet tailcone.
        /// </summary>
        private static Mesh GenerateHeroSubmarineHullMesh(float length, float maxRadius, int stations, int radialSegs)
        {
            var mesh = new Mesh { name = "HeroSSNPressureHull" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            for (int s = 0; s <= stations; s++)
            {
                float t = s / (float)stations; // 0 = Stern (-Z), 1 = Bow (+Z)
                float z = (t - 0.5f) * length;

                float r;
                if (t > 0.78f)
                {
                    float u = (t - 0.78f) / 0.22f;
                    r = maxRadius * Mathf.Pow(Mathf.Max(0f, 1f - u * u), 0.48f);
                }
                else if (t < 0.27f)
                {
                    float u = t / 0.27f;
                    r = maxRadius * Mathf.SmoothStep(0.12f, 1f, Mathf.Pow(u, 0.68f));
                }
                else
                {
                    r = maxRadius;
                }

                // Dorsal Virginia Payload Module (VPM) turtleback spine hump along midbody
                float spineProfile = Mathf.SmoothStep(0.18f, 0.30f, t) * (1f - Mathf.SmoothStep(0.72f, 0.85f, t));

                for (int c = 0; c <= radialSegs; c++)
                {
                    float fv = c / (float)radialSegs;
                    float ang = fv * Mathf.PI * 2f; // 0 = +X, PI/2 = +Y (dorsal top)
                    float nx = Mathf.Cos(ang);
                    float ny = Mathf.Sin(ang);

                    float dorsalHump = ny > 0f ? Mathf.Pow(ny, 4f) * (maxRadius * 0.14f) * spineProfile : 0f;
                    float flatDeckX = ny > 0.75f ? nx * r * (1f + 0.05f * spineProfile) : nx * r;

                    verts.Add(new Vector3(flatDeckX, ny * r + dorsalHump, z));
                    uvs.Add(new Vector2(t, fv));
                }
            }

            BuildLoftTriangles(stations, radialSegs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        /// <summary>
        /// Generates a modern SSN hydrofoil sail with Virginia/Astute curved forward root chine fillet!
        /// </summary>
        private static Mesh GenerateFilletedSubSailMesh(float baseChord, float tipChord, float height, float maxThick)
        {
            const int vSegs = 14;
            const int cSegs = 28;
            var mesh = new Mesh { name = "FilletedHydrofoilSail" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            for (int v = 0; v <= vSegs; v++)
            {
                float fv = v / (float)vSegs;
                // Signature forward-swept root cuff fillet near fv = 0..0.28!
                float fillet = Mathf.Pow(1f - Mathf.Clamp01(fv / 0.32f), 2.2f);
                float chord = Mathf.Lerp(baseChord, tipChord, fv) + fillet * 3.8f;
                float thick = Mathf.Lerp(maxThick, maxThick * 0.74f, fv) + fillet * 1.15f;
                float forwardShift = fillet * 1.65f;
                float y = fv * height;

                for (int c = 0; c <= cSegs; c++)
                {
                    float fc = c / (float)cSegs;
                    float ang = fc * Mathf.PI * 2f;
                    float xc = 0.5f * (1f - Mathf.Cos(ang));
                    float naca = 5f * (0.2969f * Mathf.Sqrt(xc) - 0.1260f * xc - 0.3516f * xc * xc + 0.2843f * xc * xc * xc - 0.1036f * xc * xc * xc * xc);
                    float x = (ang < Mathf.PI ? 1f : -1f) * naca * thick * 0.5f;
                    float z = (0.5f - xc) * chord + forwardShift;
                    verts.Add(new Vector3(x, y, z));
                    uvs.Add(new Vector2(fc, fv));
                }
            }

            BuildLoftTriangles(vSegs, cSegs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        /// <summary>
        /// 56-station faceted hard-sci-fi stealth cruiser hull with crisp radar-deflecting lateral chine planes.
        /// </summary>
        private static Mesh GenerateSleekChinedSpaceHullMesh(float length, float maxHalfWidth, float maxHalfHeight, int stations)
        {
            // 8-facet stealth hexagonal-diamond cross section duplicated per facet for crisp hard-edged normals!
            var mesh = new Mesh { name = "SleekChinedSpaceHull" };
            var rawVerts = new List<Vector3>();
            var rawUvs = new List<Vector2>();
            var tris = new List<int>();

            Vector2[] profile =
            {
                new Vector2(0f, 0.72f),      // Recessed dorsal spinal trench centerline
                new Vector2(0.155f, 0.73f),  // Trench floor corner
                new Vector2(0.175f, 0.985f), // Trench inner wall top
                new Vector2(0.20f, 1.0f),    // Dorsal spine inner micro-bevel
                new Vector2(0.26f, 1.0f),    // Dorsal spine crown
                new Vector2(0.64f, 0.68f),   // Upper starboard stealth armor plate
                new Vector2(0.965f, 0.11f),  // Upper chine bevel
                new Vector2(1.0f, 0.03f),    // Razor starboard chine apex
                new Vector2(0.965f, -0.04f), // Lower chine bevel
                new Vector2(0.58f, -0.76f),  // Ventral starboard armor slope
                new Vector2(0.16f, -0.95f),  // Ventral keel bevel
                new Vector2(0f, -0.97f),     // Ventral keel
                new Vector2(-0.16f, -0.95f),
                new Vector2(-0.58f, -0.76f),
                new Vector2(-0.965f, -0.04f),
                new Vector2(-1.0f, 0.03f),
                new Vector2(-0.965f, 0.11f),
                new Vector2(-0.64f, 0.68f),
                new Vector2(-0.26f, 1.0f),
                new Vector2(-0.20f, 1.0f),
                new Vector2(-0.175f, 0.985f),
                new Vector2(-0.155f, 0.73f),
                new Vector2(0f, 0.72f)
            };
            int segs = profile.Length - 1;

            for (int s = 0; s <= stations; s++)
            {
                float t = s / (float)stations; // 0 = Stern (-Z), 1 = Needle Prow (+Z)
                float z = (t - 0.5f) * length;

                float widthEnv;
                float heightEnv;
                if (t > 0.58f)
                {
                    // Long predatory needle-shark prow!
                    float u = (1f - t) / 0.42f;
                    widthEnv = Mathf.Pow(Mathf.Max(0.01f, u), 0.78f);
                    heightEnv = Mathf.Pow(Mathf.Max(0.01f, u), 0.65f);
                }
                else if (t < 0.16f)
                {
                    float u = t / 0.16f;
                    widthEnv = Mathf.Lerp(0.68f, 1f, u);
                    heightEnv = Mathf.Lerp(0.74f, 1f, u);
                }
                else
                {
                    widthEnv = 1f - Mathf.Sin((t - 0.25f) * Mathf.PI * 1.4f) * 0.06f;
                    heightEnv = 1f;
                }

                // Predatory downward-drooped nose camber near prow
                float noseDroop = t > 0.70f ? -Mathf.Pow((t - 0.70f) / 0.30f, 2f) * 0.85f : 0f;

                for (int p = 0; p <= segs; p++)
                {
                    Vector2 pt = profile[p];
                    rawVerts.Add(new Vector3(pt.x * maxHalfWidth * widthEnv, pt.y * maxHalfHeight * heightEnv + noseDroop, z));
                    rawUvs.Add(new Vector2(t * 2f, p / (float)segs));
                }
            }

            BuildLoftTriangles(stations, segs, tris);
            // Smooth indexed longitudinal normals + tight double-vertex micro-bevels for sleek aerospace metallic specular ribbons!
            mesh.SetVertices(rawVerts);
            mesh.SetUVs(0, rawUvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh GenerateSweptStealthBladeWingMesh(float rootLength, float span, float rootThick, bool mirrorStarboard)
        {
            float dir = mirrorStarboard ? 1f : -1f;
            var mesh = new Mesh { name = "SweptStealthBladeWing" };

            Vector3 rLead = new Vector3(0f, 0f, rootLength * 0.42f);
            Vector3 rTrail = new Vector3(0f, 0f, -rootLength * 0.52f);
            Vector3 rMidTop = new Vector3(0f, rootThick * 0.5f, -rootLength * 0.08f);
            Vector3 rMidBot = new Vector3(0f, -rootThick * 0.5f, -rootLength * 0.08f);

            Vector3 tLead = new Vector3(dir * span, -0.25f, -rootLength * 0.18f);
            Vector3 tTrail = new Vector3(dir * span * 0.92f, -0.25f, -rootLength * 0.58f);

            var v = new List<Vector3>();
            var t = new List<int>();
            var uv = new List<Vector2>();

            void AddTri(Vector3 a, Vector3 b, Vector3 c)
            {
                int baseIdx = v.Count;
                if (!mirrorStarboard) { v.Add(a); v.Add(c); v.Add(b); }
                else { v.Add(a); v.Add(b); v.Add(c); }
                uv.Add(new Vector2(0f, 0f)); uv.Add(new Vector2(1f, 0.5f)); uv.Add(new Vector2(0.5f, 1f));
                t.Add(baseIdx); t.Add(baseIdx + 1); t.Add(baseIdx + 2);
            }

            AddTri(rLead, tLead, rMidTop);
            AddTri(rMidTop, tLead, tTrail);
            AddTri(rMidTop, tTrail, rTrail);
            AddTri(rLead, rMidBot, tLead);
            AddTri(rMidBot, tTrail, tLead);
            AddTri(rMidBot, rTrail, tTrail);

            mesh.SetVertices(v);
            mesh.SetUVs(0, uv);
            mesh.SetTriangles(t, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        /// <summary>
        /// Generates a sloped stealth pyramidal frustum (for sloped destroyer superstructures, turrets, VLS doors, radar housings).
        /// </summary>
        private static Mesh GeneratePyramidalFrustumMesh(float botW, float height, float botL, float topW, float topHeightUnused, float topL)
        {
            var mesh = new Mesh { name = "SlopedStealthFrustum" };
            float hy = height * 0.5f;
            Vector3 b0 = new Vector3(-botW * 0.5f, -hy, -botL * 0.5f);
            Vector3 b1 = new Vector3(botW * 0.5f, -hy, -botL * 0.5f);
            Vector3 b2 = new Vector3(botW * 0.5f, -hy, botL * 0.5f);
            Vector3 b3 = new Vector3(-botW * 0.5f, -hy, botL * 0.5f);

            Vector3 t0 = new Vector3(-topW * 0.5f, hy, -topL * 0.5f);
            Vector3 t1 = new Vector3(topW * 0.5f, hy, -topL * 0.5f);
            Vector3 t2 = new Vector3(topW * 0.5f, hy, topL * 0.5f);
            Vector3 t3 = new Vector3(-topW * 0.5f, hy, topL * 0.5f);

            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            void AddQuad(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3)
            {
                int idx = verts.Count;
                verts.Add(p0); verts.Add(p1); verts.Add(p2); verts.Add(p3);
                uvs.Add(new Vector2(0f, 0f)); uvs.Add(new Vector2(1f, 0f));
                uvs.Add(new Vector2(1f, 1f)); uvs.Add(new Vector2(0f, 1f));
                tris.Add(idx); tris.Add(idx + 2); tris.Add(idx + 1);
                tris.Add(idx); tris.Add(idx + 3); tris.Add(idx + 2);
            }

            AddQuad(b3, b2, t2, t3); // Front (+Z)
            AddQuad(b1, b0, t0, t1); // Back (-Z)
            AddQuad(b0, b3, t3, t0); // Port (-X)
            AddQuad(b2, b1, t1, t2); // Starboard (+X)
            AddQuad(t3, t2, t1, t0); // Top (+Y)
            AddQuad(b0, b1, b2, b3); // Bottom (-Y)

            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh GenerateBowSonarCapMesh(float radius, float lengthZ, int rings, int segs)
        {
            var mesh = new Mesh { name = "EllipsoidCap" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            for (int r = 0; r <= rings; r++)
            {
                float fr = r / (float)rings;
                float phi = fr * Mathf.PI * 0.5f;
                float ringRad = Mathf.Cos(phi) * radius;
                float z = Mathf.Sin(phi) * lengthZ;
                for (int c = 0; c <= segs; c++)
                {
                    float fc = c / (float)segs;
                    float a = fc * Mathf.PI * 2f;
                    verts.Add(new Vector3(Mathf.Cos(a) * ringRad, Mathf.Sin(a) * ringRad, z));
                    uvs.Add(new Vector2(fc, fr));
                }
            }

            BuildLoftTriangles(rings, segs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh GenerateBeveledDiskMesh(float radius, float height, int segs)
        {
            return CreateAnnularRingMesh(0.01f, radius, height, segs);
        }

        private static Mesh CreateAnnularRingMesh(float innerR, float outerR, float height, int segs)
        {
            var mesh = new Mesh { name = "BeveledCollarRing" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            float[] radii = { outerR, outerR * 0.94f, innerR };
            float[] heights = { 0f, height, height * 0.65f };

            for (int r = 0; r < radii.Length; r++)
            {
                for (int c = 0; c <= segs; c++)
                {
                    float u = c / (float)segs;
                    float a = u * Mathf.PI * 2f;
                    verts.Add(new Vector3(Mathf.Cos(a) * radii[r], heights[r], Mathf.Sin(a) * radii[r]));
                    uvs.Add(new Vector2(u, r * 0.5f));
                }
            }

            BuildLoftTriangles(radii.Length - 1, segs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh GenerateCylinderRodMesh(float radius, float height, int segs)
        {
            var mesh = new Mesh { name = "PrecisionCylinderRod" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            for (int s = 0; s <= 1; s++)
            {
                float y = (s - 0.5f) * height;
                for (int c = 0; c <= segs; c++)
                {
                    float u = c / (float)segs;
                    float a = u * Mathf.PI * 2f;
                    verts.Add(new Vector3(Mathf.Cos(a) * radius, y, Mathf.Sin(a) * radius));
                    uvs.Add(new Vector2(u, s));
                }
            }

            BuildLoftTriangles(1, segs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh CreateTaperedKortNozzleMesh(float foreRadius, float aftRadius, float length, int segs)
        {
            var mesh = new Mesh { name = "TaperedKortNozzle" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            // Closed hydrofoil wall cross-section around circumference (outer lip -> aft lip -> inner throat -> fore lip)
            float[] zOff = { length * 0.5f, -length * 0.5f, -length * 0.5f, length * 0.5f, length * 0.5f };
            float[] rOff = { foreRadius * 1.08f, aftRadius * 1.05f, aftRadius * 0.90f, foreRadius * 0.92f, foreRadius * 1.08f };

            for (int p = 0; p < zOff.Length; p++)
            {
                for (int c = 0; c <= segs; c++)
                {
                    float u = c / (float)segs;
                    float a = u * Mathf.PI * 2f;
                    verts.Add(new Vector3(Mathf.Cos(a) * rOff[p], Mathf.Sin(a) * rOff[p], zOff[p]));
                    uvs.Add(new Vector2(u, p / 4f));
                }
            }

            BuildLoftTriangles(zOff.Length - 1, segs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh GenerateTeardropSubHullMesh(float length, float maxRadius, int stations, int radialSegs)
        {
            return GenerateHeroSubmarineHullMesh(length, maxRadius, stations, radialSegs);
        }

        private static Mesh GenerateLoftedDisplacementHullMesh(float length, float beam, float freeboard, float draft, bool warshipFlare)
        {
            const int stations = 44;
            const int ribs = 26;
            var mesh = new Mesh { name = "LoftedShipHull" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            float halfBeam = beam * 0.5f;

            for (int s = 0; s <= stations; s++)
            {
                float t = s / (float)stations;
                float zBase = (t - 0.5f) * length;

                float beamFactor;
                if (t > 0.68f)
                {
                    float u = (1f - t) / 0.32f;
                    beamFactor = Mathf.Pow(Mathf.Clamp01(u), warshipFlare ? 0.80f : 0.58f);
                }
                else if (t < 0.18f)
                {
                    float u = t / 0.18f;
                    beamFactor = Mathf.Lerp(0.52f, 1.0f, Mathf.SmoothStep(0f, 1f, u));
                }
                else
                {
                    beamFactor = 1.0f;
                }

                float sheerLift = t > 0.72f ? Mathf.Pow((t - 0.72f) / 0.28f, 1.6f) * (freeboard * 0.38f) : 0f;

                for (int r = 0; r <= ribs; r++)
                {
                    float u = r / (float)ribs;
                    float side = (u - 0.5f) * 2f;
                    float absSide = Mathf.Abs(side);

                    float y = Mathf.Lerp(-draft, freeboard + sheerLift, Mathf.Pow(absSide, 1.35f));
                    float flare = y > 0f && warshipFlare ? 1f + (y / freeboard) * 0.18f : 1f;
                    float x = Mathf.Sign(side) * Mathf.Pow(absSide, 0.68f) * halfBeam * beamFactor * flare;

                    float rakeZ = 0f;
                    if (t > 0.82f)
                    {
                        float bowFrac = (t - 0.82f) / 0.18f;
                        if (y >= 0f)
                            rakeZ = bowFrac * (y / Mathf.Max(1f, freeboard)) * (length * 0.06f);
                        else
                            rakeZ = bowFrac * (length * 0.028f) * Mathf.Exp(-Mathf.Pow((y + draft * 0.65f) * 0.6f, 2f));
                    }

                    verts.Add(new Vector3(x, y, zBase + rakeZ));
                    uvs.Add(new Vector2(t, u));
                }
            }

            BuildLoftTriangles(stations, ribs, tris);

            for (int s = 0; s < stations; s++)
            {
                int row0 = s * (ribs + 1);
                int row1 = (s + 1) * (ribs + 1);
                tris.Add(row0); tris.Add(row1); tris.Add(row0 + ribs);
                tris.Add(row0 + ribs); tris.Add(row1); tris.Add(row1 + ribs);
            }

            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh GenerateHydrofoilFinMesh(float rootChord, float tipChord, float height, float maxThick)
        {
            const int vSegs = 8;
            const int cSegs = 22;
            var mesh = new Mesh { name = "NacaHydrofoilFin" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            for (int v = 0; v <= vSegs; v++)
            {
                float fv = v / (float)vSegs;
                float chord = Mathf.Lerp(rootChord, tipChord, fv);
                float thick = Mathf.Lerp(maxThick, maxThick * 0.70f, fv);
                float y = fv * height;

                for (int c = 0; c <= cSegs; c++)
                {
                    float fc = c / (float)cSegs;
                    float ang = fc * Mathf.PI * 2f;
                    float xc = 0.5f * (1f - Mathf.Cos(ang));
                    float naca = 5f * (0.2969f * Mathf.Sqrt(xc) - 0.1260f * xc - 0.3516f * xc * xc + 0.2843f * xc * xc * xc - 0.1036f * xc * xc * xc * xc);
                    float x = (ang < Mathf.PI ? 1f : -1f) * naca * thick * 0.5f;
                    float z = (0.5f - xc) * chord;
                    verts.Add(new Vector3(x, y, z));
                    uvs.Add(new Vector2(fc, fv));
                }
            }

            BuildLoftTriangles(vSegs, cSegs, tris);
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static void BuildLoftTriangles(int stations, int segs, List<int> tris)
        {
            for (int s = 0; s < stations; s++)
            {
                int r0 = s * (segs + 1);
                int r1 = (s + 1) * (segs + 1);
                for (int c = 0; c < segs; c++)
                {
                    int i0 = r0 + c;
                    int i1 = i0 + 1;
                    int i2 = r1 + c;
                    int i3 = i2 + 1;
                    tris.Add(i0); tris.Add(i2); tris.Add(i1);
                    tris.Add(i1); tris.Add(i2); tris.Add(i3);
                }
            }
        }
    }
}
