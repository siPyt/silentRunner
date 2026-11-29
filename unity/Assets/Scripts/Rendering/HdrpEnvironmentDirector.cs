using System.Collections.Generic;
using SilentRunning.Core;
using Unity.Mathematics;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace SilentRunning.Rendering
{
    /// <summary>
    /// Drives the gritty, physically based Unity 2022.3 HDRP Environment:
    /// - GPU FFT Ocean WaterSurface (North Atlantic swells, whitecap foam, underwater meniscus & caustics)
    /// - Physically Based Sky + Volumetric Overcast/Storm Clouds + Volumetric Sea-Fog
    /// - Desaturated Cold-War ACES Color Grading + 35mm Film Grain + FLIR Thermal Optics
    /// - Sculpted 3D Mainland Fjord Coastline & Hardened Bunkers (Naval)
    /// - 2K NASA Textured Planets, Moons, Visible 3D Earth & Asteroid Belt (Space)
    /// </summary>
    public class HdrpEnvironmentDirector : MonoBehaviour
    {
        private Volume _globalVolume;
        private VolumeProfile _profile;
        private Light _sunLight;
        private HDAdditionalLightData _sunHdData;
        private WaterSurface _oceanWater;

        private GameObject _navalWorldRoot;
        private GameObject _spaceWorldRoot;
        private readonly List<Transform> _cityClusters = new List<Transform>();
        private Transform _rotatingPlanet;
        private Transform _rotatingClouds;

        private VisualEnvironment _visEnv;
        private PhysicallyBasedSky _pbSky;
        private VolumetricClouds _volClouds;
        private Fog _fog;
        private WaterRendering _waterRendering;
        private Exposure _exposure;
        private Tonemapping _tonemapping;
        private ColorAdjustments _colorAdjust;
        private FilmGrain _filmGrain;
        private Vignette _vignette;
        private Bloom _bloom;
        private ScreenSpaceAmbientOcclusion _ssao;
        private ScreenSpaceReflection _ssr;

        private TheaterDomain _currentDomain = TheaterDomain.Naval;
        private TimeOfDayPreset _currentWeather = TimeOfDayPreset.OvercastDay;
        private bool _flirActive;

        public void Initialize()
        {
            SetupDirectionalSunLight();
            SetupGlobalHdrpVolume();
        }

        private void SetupDirectionalSunLight()
        {
            var existingSun = RenderSettings.sun;
            if (existingSun != null)
            {
                _sunLight = existingSun;
            }
            else
            {
                var sunGo = new GameObject("HDRP_PhysicalSun");
                sunGo.transform.SetParent(transform, false);
                _sunLight = sunGo.AddComponent<Light>();
                _sunLight.type = LightType.Directional;
            }

            _sunHdData = _sunLight.GetComponent<HDAdditionalLightData>();
            if (_sunHdData == null)
                _sunHdData = _sunLight.gameObject.AddComponent<HDAdditionalLightData>();

            _sunLight.shadows = LightShadows.Soft;
            _sunLight.color = new Color(0.95f, 0.96f, 0.98f);
            _sunLight.intensity = 92000f; // Physical Lux
            _sunHdData.EnableShadows(true);
            _sunLight.transform.rotation = Quaternion.Euler(22f, -145f, 0f);
        }

        private void SetupGlobalHdrpVolume()
        {
            var volGo = new GameObject("HDRP_GlobalAtmosphereVolume");
            volGo.transform.SetParent(transform, false);
            _globalVolume = volGo.AddComponent<Volume>();
            _globalVolume.isGlobal = true;
            _globalVolume.priority = 10f;

            _profile = ScriptableObject.CreateInstance<VolumeProfile>();
            _globalVolume.sharedProfile = _profile;

            _visEnv = _profile.Add<VisualEnvironment>(true);
            _visEnv.skyType.Override((int)SkyType.PhysicallyBased);
            _visEnv.skyAmbientMode.Override(SkyAmbientMode.Dynamic);
            _visEnv.windSpeed.Override(42f);
            _visEnv.windOrientation.Override(35f);

            _pbSky = _profile.Add<PhysicallyBasedSky>(true);

            _volClouds = _profile.Add<VolumetricClouds>(true);
            _volClouds.enable.Override(true);
            _volClouds.cloudControl.Override(VolumetricClouds.CloudControl.Simple);
            _volClouds.cloudPreset = VolumetricClouds.CloudPresets.Overcast;
            _volClouds.bottomAltitude.Override(950f);
            _volClouds.altitudeRange.Override(2400f);

            _fog = _profile.Add<Fog>(true);
            _fog.enabled.Override(true);
            _fog.enableVolumetricFog.Override(true);
            _fog.meanFreePath.Override(1950f);
            _fog.baseHeight.Override(12f);
            _fog.maximumHeight.Override(240f);
            _fog.maxFogDistance.Override(9500f);
            _fog.albedo.Override(new Color(0.56f, 0.62f, 0.67f));

            _waterRendering = _profile.Add<WaterRendering>(true);
            _waterRendering.enable.Override(true);

            _exposure = _profile.Add<Exposure>(true);
            _exposure.mode.Override(ExposureMode.Automatic);
            _exposure.limitMin.Override(-4.2f);
            _exposure.limitMax.Override(14.5f);
            _exposure.compensation.Override(0.28f);

            _tonemapping = _profile.Add<Tonemapping>(true);
            _tonemapping.mode.Override(TonemappingMode.ACES);

            // Gritty Cold-War Cinema Color Grading (Das Boot / Hunt for Red October / The Expanse)
            _colorAdjust = _profile.Add<ColorAdjustments>(true);
            _colorAdjust.contrast.Override(22f);
            _colorAdjust.saturation.Override(-24f);
            _colorAdjust.colorFilter.Override(new Color(0.90f, 0.96f, 1.0f));

            _filmGrain = _profile.Add<FilmGrain>(true);
            _filmGrain.type.Override(FilmGrainLookup.Medium3);
            _filmGrain.intensity.Override(0.30f);
            _filmGrain.response.Override(0.75f);

            _vignette = _profile.Add<Vignette>(true);
            _vignette.intensity.Override(0.28f);
            _vignette.smoothness.Override(0.45f);

            _bloom = _profile.Add<Bloom>(true);
            _bloom.threshold.Override(1.1f);
            _bloom.intensity.Override(0.26f);

            _ssao = _profile.Add<ScreenSpaceAmbientOcclusion>(true);
            _ssao.intensity.Override(1.45f);
            _ssao.radius.Override(1.8f);

            var contactShadows = _profile.Add<ContactShadows>(true);
            contactShadows.enable.Override(true);
            contactShadows.length.Override(0.45f);
            contactShadows.maxDistance.Override(260f);

            var ssgi = _profile.Add<GlobalIllumination>(true);
            ssgi.enable.Override(true);

            _ssr = _profile.Add<ScreenSpaceReflection>(true);
            _ssr.enabled.Override(true);
            _ssr.enabledTransparent.Override(true);
        }

        public void ConfigureSector(SectorDefinition sector)
        {
            _currentDomain = sector.Domain;
            if (_navalWorldRoot != null) Destroy(_navalWorldRoot);
            if (_spaceWorldRoot != null) Destroy(_spaceWorldRoot);
            _cityClusters.Clear();
            _oceanWater = null;
            _rotatingPlanet = null;
            _rotatingClouds = null;

            if (sector.Domain == TheaterDomain.Naval)
            {
                BuildNavalHdrpEnvironment(sector);
                ApplyWeatherPreset(sector.DefaultWeather);
            }
            else
            {
                BuildSpaceHdrpEnvironment(sector);
            }
        }

        public void ApplyWeatherPreset(TimeOfDayPreset weather)
        {
            _currentWeather = weather;
            if (_currentDomain == TheaterDomain.Space) return;

            switch (weather)
            {
                case TimeOfDayPreset.OvercastDay:
                    _sunLight.transform.rotation = Quaternion.Euler(24f, -145f, 0f);
                    _sunLight.intensity = 82000f;
                    _sunLight.color = new Color(0.92f, 0.95f, 0.99f);
                    _volClouds.cloudPreset = VolumetricClouds.CloudPresets.Overcast;
                    _fog.meanFreePath.Override(2100f);
                    if (_oceanWater != null) _oceanWater.largeWindSpeed = 36f;
                    break;
                case TimeOfDayPreset.DawnMist:
                    _sunLight.transform.rotation = Quaternion.Euler(6.5f, -110f, 0f);
                    _sunLight.intensity = 34000f;
                    _sunLight.color = new Color(1.0f, 0.78f, 0.60f);
                    _volClouds.cloudPreset = VolumetricClouds.CloudPresets.Cloudy;
                    _fog.meanFreePath.Override(1350f);
                    if (_oceanWater != null) _oceanWater.largeWindSpeed = 28f;
                    break;
                case TimeOfDayPreset.DuskSquall:
                    _sunLight.transform.rotation = Quaternion.Euler(4.0f, 125f, 0f);
                    _sunLight.intensity = 28000f;
                    _sunLight.color = new Color(1.0f, 0.65f, 0.45f);
                    _volClouds.cloudPreset = VolumetricClouds.CloudPresets.Stormy;
                    _fog.meanFreePath.Override(1450f);
                    if (_oceanWater != null) _oceanWater.largeWindSpeed = 42f;
                    break;
                case TimeOfDayPreset.NightWatch:
                    _sunLight.transform.rotation = Quaternion.Euler(35f, -160f, 0f);
                    _sunLight.intensity = 4200f; // Crisp Full-Moon Atlantic silver-cobalt illumination so ships, swells & sub stay clearly visible!
                    _sunLight.color = new Color(0.76f, 0.88f, 1.0f);
                    _volClouds.cloudPreset = VolumetricClouds.CloudPresets.Cloudy;
                    _fog.meanFreePath.Override(3200f);
                    if (_oceanWater != null) _oceanWater.largeWindSpeed = 30f;
                    break;
                case TimeOfDayPreset.ArcticStorm:
                    _sunLight.transform.rotation = Quaternion.Euler(14f, -150f, 0f);
                    _sunLight.intensity = 42000f;
                    _sunLight.color = new Color(0.78f, 0.84f, 0.90f);
                    _volClouds.cloudPreset = VolumetricClouds.CloudPresets.Stormy;
                    _fog.meanFreePath.Override(920f);
                    if (_oceanWater != null)
                    {
                        _oceanWater.largeWindSpeed = 54f;
                        _oceanWater.largeChaos = 0.95f;
                        _oceanWater.simulationFoamAmount = 0.75f;
                    }
                    break;
            }
        }

        public void SetFlirThermalMode(bool active)
        {
            _flirActive = active;
            if (active)
            {
                _colorAdjust.saturation.Override(-100f);
                _colorAdjust.contrast.Override(56f);
                _colorAdjust.colorFilter.Override(new Color(0.68f, 1.0f, 0.76f)); // AN/BVS-1 phosphor FLIR tint
                _filmGrain.intensity.Override(0.55f);
            }
            else
            {
                _colorAdjust.saturation.Override(_currentDomain == TheaterDomain.Space ? -16f : -24f);
                _colorAdjust.contrast.Override(22f);
                _colorAdjust.colorFilter.Override(new Color(0.90f, 0.96f, 1.0f));
                _filmGrain.intensity.Override(0.30f);
            }
        }

        private void BuildNavalHdrpEnvironment(SectorDefinition sector)
        {
            _navalWorldRoot = new GameObject("NavalHdrpEnvironment");
            _navalWorldRoot.transform.SetParent(transform, false);

            _visEnv.skyType.Override((int)SkyType.PhysicallyBased);
            _volClouds.enable.Override(true);
            _fog.enabled.Override(true);
            _waterRendering.enable.Override(true);

            // 1. HDRP Native GPU FFT Ocean WaterSurface
            var waterGo = new GameObject("HDRP_NorthAtlantic_Ocean");
            waterGo.transform.SetParent(_navalWorldRoot.transform, false);
            waterGo.transform.position = Vector3.zero;
            _oceanWater = waterGo.AddComponent<WaterSurface>();
            _oceanWater.surfaceType = WaterSurfaceType.OceanSeaLake;
            _oceanWater.geometryType = WaterGeometryType.Infinite;
            _oceanWater.cpuSimulation = true;
            _oceanWater.largeWindSpeed = 38f;
            _oceanWater.largeWindOrientationValue = 32f;
            _oceanWater.largeChaos = 0.86f;
            _oceanWater.ripples = true;
            _oceanWater.ripplesWindSpeed = 9.5f;
            _oceanWater.foam = true;
            _oceanWater.simulationFoamAmount = 0.56f;
            _oceanWater.simulationFoamDrag = 0.32f;
            _oceanWater.caustics = true;
            _oceanWater.causticsResolution = WaterSurface.WaterCausticsResolution.Caustics512;
            _oceanWater.underWater = true;
            _oceanWater.volumeDepth = 540f;
            // Cold, dark, gritty North Atlantic / Barents sea absorption & scattering
            _oceanWater.refractionColor = new Color(0.015f, 0.095f, 0.135f);
            _oceanWater.scatteringColor = new Color(0.012f, 0.115f, 0.125f);
            _oceanWater.absorptionDistance = 7.5f;
            _oceanWater.maxRefractionDistance = 1.6f;

            // 2. Deep Ocean Seabed Trench
            var seaFloor = GameObject.CreatePrimitive(PrimitiveType.Plane);
            seaFloor.name = "AbyssalSeabed";
            seaFloor.transform.SetParent(_navalWorldRoot.transform, false);
            seaFloor.transform.position = new Vector3(0f, -sector.SeaFloorDepth, 0f);
            seaFloor.transform.localScale = new Vector3(1400f, 1f, 1400f);
            Destroy(seaFloor.GetComponent<Collider>());
            seaFloor.GetComponent<Renderer>().sharedMaterial = PbrMaterialVault.GetFjordCoastlineRock();

            // 3. Gritty 3D Sculpted Mainland Fjord Mountain Coastline (+Z North Horizon)
            BuildMainlandFjordCoastline(sector);
        }

        private void BuildMainlandFjordCoastline(SectorDefinition sector)
        {
            const int segX = 110;
            const int segZ = 38;
            const float width = 9000f;
            const float depth = 2200f;

            var mesh = new Mesh { name = "MainlandFjordMesh" };
            var verts = new Vector3[(segX + 1) * (segZ + 1)];
            var uvs = new Vector2[(segX + 1) * (segZ + 1)];
            var tris = new int[segX * segZ * 6];

            for (int z = 0; z <= segZ; z++)
            {
                float fz = z / (float)segZ; // 0 = southern surf shoreline, 1 = deep inland mountains
                for (int x = 0; x <= segX; x++)
                {
                    float fx = x / (float)segX;
                    float wx = (fx - 0.5f) * width;
                    float wz = fz * depth;

                    float headland = Mathf.Sin(wx * 0.0017f) * 145f + Mathf.Cos(wx * 0.0041f + 1.2f) * 75f;
                    float inland = Mathf.Clamp((wz + headland - 180f) / depth, -0.15f, 1f);

                    float h = -32f;
                    if (inland > 0f)
                    {
                        float coastalShelf = Mathf.Min(1f, inland * 5.4f) * 28f;
                        float ridge = Mathf.Pow(Mathf.Max(0f, inland - 0.14f), 1.42f) *
                                      (340f + 140f * Mathf.PerlinNoise(fx * 6.5f + 2.1f, fz * 4.5f + 5.7f) +
                                       75f * Mathf.PerlinNoise(fx * 18f, fz * 14f));
                        h = coastalShelf + ridge;
                    }
                    else
                    {
                        h = inland * 210f;
                    }

                    int idx = z * (segX + 1) + x;
                    verts[idx] = new Vector3(wx, h, wz);
                    uvs[idx] = new Vector2(fx, fz);
                }
            }

            int ti = 0;
            for (int z = 0; z < segZ; z++)
            {
                for (int x = 0; x < segX; x++)
                {
                    int i0 = z * (segX + 1) + x;
                    int i1 = i0 + 1;
                    int i2 = i0 + segX + 1;
                    int i3 = i2 + 1;
                    tris[ti++] = i0; tris[ti++] = i2; tris[ti++] = i1;
                    tris[ti++] = i1; tris[ti++] = i2; tris[ti++] = i3;
                }
            }

            mesh.vertices = verts;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();

            var coastGo = new GameObject("MainlandCoastlineTerrain");
            coastGo.transform.SetParent(_navalWorldRoot.transform, false);
            coastGo.transform.position = new Vector3(0f, 0f, 3550f);
            var mf = coastGo.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            var mr = coastGo.AddComponent<MeshRenderer>();
            mr.sharedMaterial = PbrMaterialVault.GetFjordCoastlineRock();

            // Build Fortified Naval Bases, ICBM Silos & Industrial Port Clusters at Strategic Strike Coordinates
            var concreteMat = PbrMaterialVault.GetSuperstructureDeckSteel();
            var rustTankMat = PbrMaterialVault.GetMerchantRustedHull();
            var amberSodium = PbrMaterialVault.GetEmissiveUnlit("port_sodium_amber", new Color(2.4f, 1.45f, 0.55f));
            var beaconRed = PbrMaterialVault.GetEmissiveUnlit("mast_beacon_red", new Color(3.2f, 0.25f, 0.15f));

            foreach (var st in sector.StrategicTargets)
            {
                var baseRoot = new GameObject("MainlandBase_" + st.Id);
                baseRoot.transform.SetParent(_navalWorldRoot.transform, false);
                baseRoot.transform.position = st.Position;

                for (int b = 0; b < 16; b++)
                {
                    float bw = 18f + (b % 4) * 9f;
                    float bh = 24f + ((b * 17) % 72);
                    float bd = 18f + ((b + 2) % 3) * 10f;
                    var block = GameObject.CreatePrimitive(b % 5 == 0 ? PrimitiveType.Cylinder : PrimitiveType.Cube);
                    Destroy(block.GetComponent<Collider>());
                    block.transform.SetParent(baseRoot.transform, false);
                    float ox = ((b % 4) - 1.5f) * 56f;
                    float oz = (b / 4 - 1.5f) * 52f;
                    block.transform.localPosition = new Vector3(ox, bh * 0.45f, oz);
                    block.transform.localScale = new Vector3(bw, bh, bd);
                    block.GetComponent<Renderer>().sharedMaterial = b % 5 == 0 ? rustTankMat : concreteMat;

                    // Industrial sodium-vapor bunker light strip
                    if (b % 3 == 0)
                    {
                        var lamp = GameObject.CreatePrimitive(PrimitiveType.Cube);
                        Destroy(lamp.GetComponent<Collider>());
                        lamp.transform.SetParent(baseRoot.transform, false);
                        lamp.transform.localPosition = new Vector3(ox, bh * 0.82f, oz - bd * 0.52f);
                        lamp.transform.localScale = new Vector3(bw * 0.65f, 1.8f, 0.8f);
                        lamp.GetComponent<Renderer>().sharedMaterial = amberSodium;
                    }
                }

                // Radome & Tall Radio Mast Warning Beacon
                var radome = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(radome.GetComponent<Collider>());
                radome.transform.SetParent(baseRoot.transform, false);
                radome.transform.localPosition = new Vector3(0f, 22f, -55f);
                radome.transform.localScale = Vector3.one * 34f;
                radome.GetComponent<Renderer>().sharedMaterial = concreteMat;

                var beacon = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(beacon.GetComponent<Collider>());
                beacon.transform.SetParent(baseRoot.transform, false);
                beacon.transform.localPosition = new Vector3(0f, 108f, 0f);
                beacon.transform.localScale = Vector3.one * 6.5f;
                beacon.GetComponent<Renderer>().sharedMaterial = beaconRed;

                _cityClusters.Add(baseRoot.transform);
            }
        }

        private void BuildSpaceHdrpEnvironment(SectorDefinition sector)
        {
            _spaceWorldRoot = new GameObject("SpaceHdrpEnvironment");
            _spaceWorldRoot.transform.SetParent(transform, false);

            // Hard-sci-fi vacuum lighting (The Expanse style: stark solar shadows, zero atmospheric haze)
            _volClouds.enable.Override(false);
            _fog.enabled.Override(false);
            _waterRendering.enable.Override(false);
            _sunLight.transform.rotation = Quaternion.Euler(18f, -132f, 0f);
            _sunLight.intensity = 115000f;
            _sunLight.color = new Color(1.0f, 0.98f, 0.94f);

            // 1. 2K ESO/NASA Milky Way Inverted Panorama Dome
            var skyDome = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            skyDome.name = "MilkyWayBackdrop";
            Destroy(skyDome.GetComponent<Collider>());
            skyDome.transform.SetParent(_spaceWorldRoot.transform, false);
            skyDome.transform.localScale = new Vector3(-15000f, 15000f, 15000f);
            var skyR = skyDome.GetComponent<Renderer>();
            skyR.sharedMaterial = PbrMaterialVault.GetMilkyWayUnlit();
            skyR.shadowCastingMode = ShadowCastingMode.Off;

            // 2. Primary 2K NASA Planet Sphere
            bool isEarth = sector.PlanetTextureName == "earth_atmos_2048";
            bool isGiant = sector.PlanetTextureName == "2k_jupiter" || sector.PlanetTextureName == "2k_saturn" || sector.PlanetTextureName == "2k_neptune";
            float planetRadius = isGiant ? 1080f : 720f;
            Vector3 planetCenter = new Vector3(-1350f, 380f, 4600f);

            var planetGo = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            planetGo.name = "PrimaryPlanet_" + sector.PlanetTextureName;
            Destroy(planetGo.GetComponent<Collider>());
            planetGo.transform.SetParent(_spaceWorldRoot.transform, false);
            planetGo.transform.position = planetCenter;
            planetGo.transform.localScale = Vector3.one * (planetRadius * 2f);
            planetGo.GetComponent<Renderer>().sharedMaterial =
                PbrMaterialVault.GetPlanetMaterial(sector.PlanetTextureName, Color.white, isEarth);
            _rotatingPlanet = planetGo.transform;

            if (isEarth)
            {
                var cloudGo = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                cloudGo.name = "EarthCloudCanopy_2K";
                Destroy(cloudGo.GetComponent<Collider>());
                cloudGo.transform.SetParent(_spaceWorldRoot.transform, false);
                cloudGo.transform.position = planetCenter;
                cloudGo.transform.localScale = Vector3.one * (planetRadius * 2.024f);
                var cloudR = cloudGo.GetComponent<Renderer>();
                cloudR.sharedMaterial = PbrMaterialVault.GetEarthCloudsMaterial();
                cloudR.shadowCastingMode = ShadowCastingMode.Off;
                _rotatingClouds = cloudGo.transform;
            }

            if (sector.HasRings)
            {
                var ringGo = new GameObject("PlanetaryIceRings");
                ringGo.transform.SetParent(_spaceWorldRoot.transform, false);
                ringGo.transform.position = planetCenter;
                ringGo.transform.rotation = Quaternion.Euler(16f, 0f, 14f);
                var rMf = ringGo.AddComponent<MeshFilter>();
                rMf.sharedMesh = BuildPlanetaryAnnularRingMesh(planetRadius * 1.32f, planetRadius * 2.42f, 64);
                var rMr = ringGo.AddComponent<MeshRenderer>();
                rMr.sharedMaterial = PbrMaterialVault.GetSaturnRingsMaterial();
                rMr.shadowCastingMode = ShadowCastingMode.Off;
            }

            // 3. Colonized 3D Moons with Geodesic Colony Domes & Rotating Orbital Spacedock Rings
            foreach (var moon in sector.Moons)
            {
                var moonGo = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                moonGo.name = "Moon_" + moon.Name;
                Destroy(moonGo.GetComponent<Collider>());
                moonGo.transform.SetParent(_spaceWorldRoot.transform, false);
                moonGo.transform.position = moon.WorldPosition;
                moonGo.transform.localScale = Vector3.one * (moon.Radius * 2f);
                moonGo.GetComponent<Renderer>().sharedMaterial =
                    PbrMaterialVault.GetPlanetMaterial("moon_1024", moon.Tint, false);

                // Illuminated Colony Bio-Dome cluster facing combat zone (-Z)
                var domeLightMat = PbrMaterialVault.GetEmissiveUnlit("colony_dome_amber", new Color(2.2f, 1.6f, 0.7f));
                for (int d = 0; d < 4; d++)
                {
                    var dome = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                    Destroy(dome.GetComponent<Collider>());
                    dome.transform.SetParent(moonGo.transform, false);
                    dome.transform.localPosition = new Vector3((d - 1.5f) * 0.09f, 0.05f * (d % 2), -0.49f);
                    dome.transform.localScale = Vector3.one * 0.085f;
                    dome.GetComponent<Renderer>().sharedMaterial = domeLightMat;
                }
            }

            // 4. Visible 3D Earth Globe in Outer Sectors so Earth can always be targeted & nuked!
            if (!isEarth)
            {
                var remoteEarth = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                remoteEarth.name = "InnerSystem_EarthGlobe";
                Destroy(remoteEarth.GetComponent<Collider>());
                remoteEarth.transform.SetParent(_spaceWorldRoot.transform, false);
                remoteEarth.transform.position = new Vector3(2250f, 480f, 4400f);
                remoteEarth.transform.localScale = Vector3.one * 480f;
                remoteEarth.GetComponent<Renderer>().sharedMaterial =
                    PbrMaterialVault.GetPlanetMaterial("earth_atmos_2048", Color.white, true);
            }

            // 5. Gritty Craggy 3D Asteroid Rubble Field
            var rockMat = PbrMaterialVault.GetPlanetMaterial("moon_1024", new Color(0.45f, 0.44f, 0.42f), false);
            var rng = new System.Random(42);
            for (int i = 0; i < 68; i++)
            {
                var rock = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(rock.GetComponent<Collider>());
                rock.transform.SetParent(_spaceWorldRoot.transform, false);
                float ang = (float)(rng.NextDouble() * Mathf.PI * 2.0);
                float dist = 340f + (float)(rng.NextDouble() * 2300.0);
                float ry = (float)(rng.NextDouble() * 260.0 - 130.0);
                rock.transform.position = new Vector3(Mathf.Cos(ang) * dist, ry, Mathf.Sin(ang) * dist + 700f);
                rock.transform.rotation = Quaternion.Euler(i * 23f, i * 41f, i * 17f);
                float rs = 5f + (i % 6) * 4.5f;
                rock.transform.localScale = new Vector3(rs * 1.45f, rs * 0.82f, rs * 1.1f);
                rock.GetComponent<Renderer>().sharedMaterial = rockMat;
            }
        }

        public void ScorchNuclearImpactSite(Vector3 worldPos)
        {
            Transform parent = _currentDomain == TheaterDomain.Space
                ? (_spaceWorldRoot != null ? _spaceWorldRoot.transform : transform)
                : (_navalWorldRoot != null ? _navalWorldRoot.transform : transform);

            if (_currentDomain == TheaterDomain.Naval)
            {
                var charredMat = PbrMaterialVault.GetSolidMetal("charred_ruin", new Color(0.05f, 0.05f, 0.05f), 0.1f, 0.15f, new Color(3.5f, 0.7f, 0.1f));
                foreach (var cluster in _cityClusters)
                {
                    if (cluster != null && Vector3.Distance(cluster.position, worldPos) < 550f)
                    {
                        foreach (Renderer r in cluster.GetComponentsInChildren<Renderer>())
                        {
                            r.transform.localScale = new Vector3(r.transform.localScale.x, r.transform.localScale.y * 0.38f, r.transform.localScale.z);
                            r.sharedMaterial = charredMat;
                        }
                    }
                }
            }

            if (_currentDomain == TheaterDomain.Space)
            {
                // Only place a spherical magma scar when hitting near a Moon/Planet surface (never in empty fleet space!)
                if (worldPos.magnitude < 950f) return;
                var sphereScar = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                sphereScar.name = "MoltenPlanetaryScar";
                Destroy(sphereScar.GetComponent<Collider>());
                sphereScar.transform.SetParent(parent, false);
                sphereScar.transform.position = worldPos;
                sphereScar.transform.LookAt(Vector3.zero);
                sphereScar.transform.localScale = new Vector3(92f, 92f, 18f);
                sphereScar.GetComponent<Renderer>().sharedMaterial =
                    PbrMaterialVault.GetEmissiveUnlit("molten_crater_magma", new Color(6.5f, 1.8f, 0.35f));
                return;
            }

            // Naval Mainland Molten Incandescent Nuclear Crater Scar
            var scar = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            scar.name = "MoltenNuclearCrater";
            Destroy(scar.GetComponent<Collider>());
            scar.transform.SetParent(parent, false);
            scar.transform.position = worldPos;
            scar.transform.localScale = new Vector3(280f, 1.5f, 280f);
            scar.GetComponent<Renderer>().sharedMaterial =
                PbrMaterialVault.GetEmissiveUnlit("molten_crater_magma", new Color(6.5f, 1.8f, 0.35f));
        }

        public float SampleApproximateWaveHeight(float x, float z, float timeSec)
        {
            if (_currentDomain == TheaterDomain.Space) return 0f;
            if (_oceanWater != null)
            {
                var wsp = new WaterSearchParameters
                {
                    startPosition = new float3(x, 0f, z),
                    targetPosition = new float3(x, 0f, z),
                    error = 0.05f,
                    maxIterations = 6
                };
                if (_oceanWater.FindWaterSurfaceHeight(wsp, out var wsr) && wsr.error < 50f)
                {
                    return wsr.height;
                }
            }
            float amp = _currentWeather == TimeOfDayPreset.ArcticStorm ? 2.15f : 0.95f;
            return (Mathf.Sin(x * 0.045f + timeSec * 1.35f) * 0.55f +
                    Mathf.Cos(z * 0.038f - timeSec * 1.15f) * 0.45f) * amp;
        }

        private static Mesh BuildPlanetaryAnnularRingMesh(float innerRadius, float outerRadius, int segs)
        {
            var mesh = new Mesh { name = "PlanetaryRadialRings" };
            var verts = new Vector3[(segs + 1) * 2];
            var uvs = new Vector2[(segs + 1) * 2];
            var tris = new int[segs * 12];

            for (int i = 0; i <= segs; i++)
            {
                float frac = i / (float)segs;
                float ang = frac * Mathf.PI * 2f;
                float cx = Mathf.Cos(ang);
                float cz = Mathf.Sin(ang);

                verts[i * 2] = new Vector3(cx * innerRadius, 0f, cz * innerRadius);
                uvs[i * 2] = new Vector2(0f, frac);
                verts[i * 2 + 1] = new Vector3(cx * outerRadius, 0f, cz * outerRadius);
                uvs[i * 2 + 1] = new Vector2(1f, frac);
            }

            int t = 0;
            for (int i = 0; i < segs; i++)
            {
                int a = i * 2;
                int b = a + 1;
                int c = a + 2;
                int d = a + 3;
                // Top face (+Y)
                tris[t++] = a; tris[t++] = c; tris[t++] = b;
                tris[t++] = b; tris[t++] = c; tris[t++] = d;
                // Bottom face (-Y)
                tris[t++] = a; tris[t++] = b; tris[t++] = c;
                tris[t++] = b; tris[t++] = d; tris[t++] = c;
            }

            mesh.vertices = verts;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private void Update()
        {
            if (_rotatingPlanet != null)
                _rotatingPlanet.Rotate(Vector3.up, Time.deltaTime * 0.65f, Space.World);
            if (_rotatingClouds != null)
                _rotatingClouds.Rotate(Vector3.up, Time.deltaTime * 0.92f, Space.World);

            // Dynamic Arctic Storm Sheet-Lightning Flashes illuminating storm swells & warships!
            if (_currentDomain == TheaterDomain.Naval && _currentWeather == TimeOfDayPreset.ArcticStorm && _sunLight != null)
            {
                float bolt = Time.time % 9.5f;
                float flash = ((bolt > 0.12f && bolt < 0.20f) || (bolt > 0.26f && bolt < 0.31f))
                    ? 1.0f
                    : Mathf.Max(0f, 1f - Mathf.Abs(bolt - 0.31f) * 4.5f) * 0.35f;
                _sunLight.intensity = 42000f + flash * 68000f;
            }
        }
    }
}
