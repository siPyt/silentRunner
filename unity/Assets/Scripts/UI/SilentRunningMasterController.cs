using System.Collections.Generic;
using System.Linq;
using SilentRunning.Core;
using SilentRunning.Rendering;
using SilentRunning.Simulation;
using UnityEngine;

namespace SilentRunning.UI
{
    /// <summary>
    /// Master Runtime Scene, Camera, 3D Rig Synchronizer & Gritty Military Fire-Control HUD.
    /// Aesthetic: Matte gunmetal-charcoal AN/BQQ-10 & MCRN CIC consoles with phosphor-green
    /// and tungsten-amber instrumentation (Das Boot / Cold Waters / The Expanse).
    /// </summary>
    public class SilentRunningMasterController : MonoBehaviour
    {
        private SilentRunningSimEngine _sim;
        private HdrpEnvironmentDirector _env;
        private VolumetricVfxDirector _vfx;
        private NavalAudioSynth _audio;
        private Camera _cam;

        private bool _inCombat;
        private TheaterDomain _menuDomain = TheaterDomain.Naval;
        private GameMode _menuMode = GameMode.OpenWorld;
        private SubmarineClassId _menuSub = SubmarineClassId.Virginia;
        private int _selectedSectorIdx;
        private int _selectedMissionIdx;

        private SubmarineVisualRig _playerRig;
        private SubmarineClassId? _builtSubClass;
        private TheaterDomain? _builtDomain;
        private readonly Dictionary<string, VesselVisualRig> _vesselRigs = new Dictionary<string, VesselVisualRig>();
        private readonly Dictionary<string, GameObject> _projMeshes = new Dictionary<string, GameObject>();

        private CameraStation _station = CameraStation.BridgeOrbit;
        private float _orbitYaw = 18f;
        private float _orbitPitch = 12f;
        private float _orbitDist = 38f;
        private float _periscopeBrg;
        private float _periscopeElev;
        private int _periscopeZoom = 1;
        private bool _flirOn;
        private int _timeScale = 1;
        private bool _nukePickerOpen;
        private bool _spawnerOpen;

        private Vector3? _nukeWitnessPos;
        private float _nukeWitnessTimer;
        private Vector3? _strikeWitnessPos;
        private float _strikeWitnessTimer;
        private float _camShakeTimer;
        private float _vfxTrailTimer;
        private Light _subKeyFillLight;
        private Light _subRimSilhouetteLight;

        // Cached procedural UI styles & textures
        private bool _stylesReady;
        private Texture2D _panelTex;
        private Texture2D _btnTex;
        private Texture2D _btnActiveTex;
        private Texture2D _btnDangerTex;
        private Texture2D _amberTex;
        private Texture2D _phosphorTex;
        private Texture2D _crimsonTex;
        private GUIStyle _panelStyle;
        private GUIStyle _btnStyle;
        private GUIStyle _btnActiveStyle;
        private GUIStyle _btnDangerStyle;
        private GUIStyle _monoLabel;
        private GUIStyle _headerLabel;

        private void Start()
        {
            Application.targetFrameRate = 60;
            _cam = Camera.main;
            if (_cam == null)
            {
                var camGo = new GameObject("Main Camera");
                camGo.tag = "MainCamera";
                _cam = camGo.AddComponent<Camera>();
                camGo.AddComponent<AudioListener>();
            }
            _cam.nearClipPlane = 0.6f;
            _cam.farClipPlane = 18000f;
            _cam.fieldOfView = 44f;

            _sim = new SilentRunningSimEngine();

            var envGo = new GameObject("HdrpEnvironmentDirector");
            _env = envGo.AddComponent<HdrpEnvironmentDirector>();
            _env.Initialize();

            var vfxGo = new GameObject("VolumetricVfxDirector");
            _vfx = vfxGo.AddComponent<VolumetricVfxDirector>();

            var audioGo = new GameObject("NavalAudioSynth");
            audioGo.AddComponent<AudioSource>();
            _audio = audioGo.AddComponent<NavalAudioSynth>();

            // Camera-relative HDRP moonlight & underwater rim/fill lights so dark anechoic submarines never vanish at night!
            var keyGo = new GameObject("SubNightKeyLight");
            _subKeyFillLight = keyGo.AddComponent<Light>();
            _subKeyFillLight.type = LightType.Point;
            _subKeyFillLight.range = 190f;
            _subKeyFillLight.color = new Color(0.58f, 0.84f, 0.98f);
            keyGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>()
                .SetIntensity(65000f, UnityEngine.Rendering.HighDefinition.LightUnit.Lumen);

            var rimGo = new GameObject("SubNightRimLight");
            _subRimSilhouetteLight = rimGo.AddComponent<Light>();
            _subRimSilhouetteLight.type = LightType.Point;
            _subRimSilhouetteLight.range = 180f;
            _subRimSilhouetteLight.color = new Color(0.75f, 0.90f, 1.0f);
            rimGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>()
                .SetIntensity(58000f, UnityEngine.Rendering.HighDefinition.LightUnit.Lumen);

            RefreshMenuShowroom();
        }

        private void RefreshMenuShowroom()
        {
            ClearAllCombatRigs();
            var sectors = _menuDomain == TheaterDomain.Space
                ? SilentRunningCatalog.BuildSpaceSectors()
                : SilentRunningCatalog.BuildNavalSectors();
            _selectedSectorIdx = Mathf.Clamp(_selectedSectorIdx, 0, sectors.Count - 1);
            _env.ConfigureSector(sectors[_selectedSectorIdx]);

            _playerRig = NavalAndSpaceRigFactory.BuildPlayerSubmarineRig(_menuSub, _menuDomain);
            _playerRig.Root.transform.position = _menuDomain == TheaterDomain.Space
                ? new Vector3(0f, 0f, 0f)
                : new Vector3(0f, -2.2f, 0f); // Awash showcase on North Atlantic swells!
            _builtSubClass = _menuSub;
            _builtDomain = _menuDomain;
        }

        private void LaunchCombatDeployment()
        {
            ClearAllCombatRigs();
            var sectors = _menuDomain == TheaterDomain.Space
                ? SilentRunningCatalog.BuildSpaceSectors()
                : SilentRunningCatalog.BuildNavalSectors();
            var missions = SilentRunningCatalog.BuildMissions(_menuDomain);

            CampaignMissionSpec mission = _menuMode == GameMode.Mission
                ? missions[Mathf.Clamp(_selectedMissionIdx, 0, missions.Count - 1)]
                : null;
            SectorDefinition sector = mission != null
                ? (sectors.FirstOrDefault(s => s.Id == mission.SectorId) ?? sectors[0])
                : sectors[Mathf.Clamp(_selectedSectorIdx, 0, sectors.Count - 1)];

            _env.ConfigureSector(sector);
            if (mission != null) _env.ApplyWeatherPreset(mission.Weather);

            _sim.StartSession(_menuDomain, _menuMode, _menuSub, sector, mission);
            _playerRig = NavalAndSpaceRigFactory.BuildPlayerSubmarineRig(_menuSub, _menuDomain);
            _builtSubClass = _menuSub;
            _builtDomain = _menuDomain;

            _station = CameraStation.BridgeOrbit;
            _orbitYaw = 14f;
            _orbitPitch = _menuDomain == TheaterDomain.Space ? 15f : 22f;
            _orbitDist = 66f;
            _timeScale = 1;
            _flirOn = false;
            _env.SetFlirThermalMode(false);
            _inCombat = true;
        }

        private void ClearAllCombatRigs()
        {
            if (_playerRig?.Root != null) Destroy(_playerRig.Root);
            _playerRig = null;
            foreach (var kv in _vesselRigs) if (kv.Value?.Root != null) Destroy(kv.Value.Root);
            _vesselRigs.Clear();
            foreach (var kv in _projMeshes) if (kv.Value != null) Destroy(kv.Value);
            _projMeshes.Clear();
        }

        private void Update()
        {
            float realDt = Mathf.Min(0.05f, Time.deltaTime);

            if (!_inCombat)
            {
                // Live HDRP Showroom Camera slowly orbiting the hero Submarine or Space Stealth Cruiser!
                if (_playerRig?.Root != null)
                {
                    float t = Time.time * 0.22f;
                    float r = 56f;
                    float camY = _menuDomain == TheaterDomain.Space ? 12f : 11.5f;
                    _cam.transform.position = new Vector3(Mathf.Sin(t) * r, camY, Mathf.Cos(t) * r);
                    _cam.transform.LookAt(_playerRig.Root.transform.position + Vector3.up * 1.5f);
                    if (_playerRig.Propeller != null)
                        _playerRig.Propeller.Rotate(0f, 0f, realDt * 140f, Space.Self);
                }
                return;
            }

            HandleCombatInput();

            for (int s = 0; s < _timeScale; s++)
                _sim.Step(realDt);

            ProcessCombatEvents();
            SyncVisualRigs(realDt);
            UpdateCombatCamera(realDt);
        }

        private void HandleCombatInput()
        {
            var p = _sim.Player;
            if (Input.GetKeyDown(KeyCode.W) || Input.GetKeyDown(KeyCode.UpArrow))
                p.Throttle = (ThrottleSetting)Mathf.Min(6, (int)p.Throttle + 1);
            if (Input.GetKeyDown(KeyCode.S) || Input.GetKeyDown(KeyCode.DownArrow))
                p.Throttle = (ThrottleSetting)Mathf.Max(0, (int)p.Throttle - 1);

            if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) p.RudderInput = -1f;
            else if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) p.RudderInput = 1f;
            else p.RudderInput = 0f;

            if (Input.GetKeyDown(KeyCode.Q)) p.TargetDepthMeters = Mathf.Max(0f, p.TargetDepthMeters - 15f);
            if (Input.GetKeyDown(KeyCode.E)) p.TargetDepthMeters += 15f;
            if (Input.GetKeyDown(KeyCode.X))
            {
                p.TargetDepthMeters = _sim.Sector.ThermoclineDepth + 55f;
                if (_sim.Domain == TheaterDomain.Space) p.Cloaked = true;
                else if (p.CloakCooldownSec <= 0f) p.CaterpillarDrive = true;
            }
            if (Input.GetKeyDown(KeyCode.Z) || Input.GetKeyDown(KeyCode.K))
            {
                _sim.ToggleStealthCloak();
            }
            if (Input.GetKeyDown(KeyCode.M) || Input.GetKeyDown(KeyCode.Alpha5))
            {
                if (_sim.Domain == TheaterDomain.Naval)
                    SwitchStation(_station == CameraStation.WorldMap ? CameraStation.BridgeOrbit : CameraStation.WorldMap);
            }

            if (Input.GetKeyDown(KeyCode.Space)) _sim.FireTorpedo();
            if (Input.GetKeyDown(KeyCode.H)) _sim.FireVlsMissile(WeaponKind.HarpoonMissile);
            if (Input.GetKeyDown(KeyCode.T)) _sim.FireVlsMissile(WeaponKind.TomahawkMissile);
            if (Input.GetKeyDown(KeyCode.N)) TriggerNuclearLaunch();
            if (Input.GetKeyDown(KeyCode.P)) _sim.TriggerActivePing();
            if (Input.GetKeyDown(KeyCode.C)) _sim.DeployDecoy();
            if (Input.GetKeyDown(KeyCode.Tab)) CycleVesselTarget();

            if (Input.GetKeyDown(KeyCode.Alpha1)) SwitchStation(CameraStation.BridgeOrbit);
            if (Input.GetKeyDown(KeyCode.Alpha2)) SwitchStation(CameraStation.Periscope);
            if (Input.GetKeyDown(KeyCode.Alpha3)) SwitchStation(CameraStation.SonarMap);
            if (Input.GetKeyDown(KeyCode.Alpha4)) SwitchStation(CameraStation.WeaponCam);

            // Right-mouse or Left-mouse drag camera orbit / periscope pan
            if ((Input.GetMouseButton(1) || Input.GetMouseButton(0)) && GUIUtility.hotControl == 0 && _station != CameraStation.SonarMap)
            {
                float mx = Input.GetAxis("Mouse X");
                float my = Input.GetAxis("Mouse Y");
                if (_station == CameraStation.Periscope)
                {
                    float sens = _periscopeZoom == 12 ? 0.35f : _periscopeZoom == 4 ? 0.85f : 1.8f;
                    _periscopeBrg = SilentRunningSimEngine.NormalizeDeg(_periscopeBrg + mx * sens);
                    _periscopeElev = Mathf.Clamp(_periscopeElev + my * sens * 0.65f, -20f, 28f);
                }
                else
                {
                    _orbitYaw += mx * 3.2f;
                    _orbitPitch = Mathf.Clamp(_orbitPitch - my * 2.4f, -35f, 68f);
                }
            }

            float scroll = Input.mouseScrollDelta.y;
            if (Mathf.Abs(scroll) > 0.01f && _station == CameraStation.BridgeOrbit)
            {
                _orbitDist = Mathf.Clamp(_orbitDist - scroll * 5.5f, 15f, 320f);
            }
        }

        private void TriggerNuclearLaunch(string targetId = null)
        {
            var proj = _sim.FireNuclearStrike(targetId);
            if (proj != null)
            {
                _nukePickerOpen = false;
                SwitchStation(CameraStation.WeaponCam);
            }
        }

        private void SwitchStation(CameraStation next)
        {
            _station = next;
            if (next == CameraStation.Periscope)
            {
                if (_sim.Domain == TheaterDomain.Naval && _sim.Player.DepthMeters > 22f)
                    _sim.Player.TargetDepthMeters = 15f;
                _sim.Player.PeriscopeRaised = true;
                var sel = _sim.Vessels.FirstOrDefault(v => v.Id == _sim.SelectedVesselId && !v.Destroyed);
                _periscopeBrg = sel != null ? sel.BearingDeg : _sim.Player.HeadingDeg;
                ApplyPeriscopeFov();
            }
            else
            {
                _cam.fieldOfView = 44f;
                if (_flirOn)
                {
                    _flirOn = false;
                    _env.SetFlirThermalMode(false);
                }
            }
        }

        private void ApplyPeriscopeFov()
        {
            _cam.fieldOfView = _periscopeZoom == 12 ? 6.2f : _periscopeZoom == 4 ? 15.5f : 44f;
        }

        private void CycleVesselTarget()
        {
            var live = _sim.Vessels.Where(v => !v.Destroyed && v.Detected).ToList();
            if (live.Count == 0) return;
            int idx = live.FindIndex(v => v.Id == _sim.SelectedVesselId);
            _sim.SelectedVesselId = live[(idx + 1) % live.Count].Id;
        }

        private void ProcessCombatEvents()
        {
            while (_sim.PendingEvents.Count > 0)
            {
                var ev = _sim.PendingEvents.Dequeue();
                switch (ev.Type)
                {
                    case "torpedo_launch":
                        _audio.PlayTorpedoLaunch();
                        break;
                    case "missile_launch":
                        _audio.PlayMissileLaunch();
                        break;
                    case "missile_broach":
                        _audio.PlayMissileLaunch();
                        _vfx.SpawnBroachWaterPlume(ev.Position, ev.Magnitude);
                        break;
                    case "nuclear_launch":
                        _audio.PlayNuclearLaunch();
                        break;
                    case "nuclear_detonation":
                        _timeScale = 1;
                        _audio.PlayNuclearDetonation();
                        _vfx.SpawnNuclearDetonation(ev.Position, _sim.Domain);
                        _env.ScorchNuclearImpactSite(ev.Position);
                        _nukeWitnessPos = ev.Position;
                        _nukeWitnessTimer = 7.0f;
                        _camShakeTimer = 3.5f;
                        break;
                    case "hit":
                    case "sunk":
                        _audio.PlayExplosion(ev.Magnitude);
                        _vfx.SpawnConventionalExplosion(ev.Position, ev.Magnitude * 1.45f, _sim.Domain);
                        _camShakeTimer = Mathf.Max(_camShakeTimer, ev.Type == "sunk" ? 1.1f : 0.65f);
                        if (ev.Type == "sunk" || SilentRunningSimEngine.HorizontalDist(ev.Position, _sim.Player.Position) > 48f)
                        {
                            _strikeWitnessPos = ev.Position;
                            _strikeWitnessTimer = ev.Type == "sunk" ? 4.2f : 3.0f;
                        }
                        break;
                    case "ping":
                        _audio.PlayPing();
                        break;
                    case "incoming_torpedo":
                        _timeScale = 1;
                        _audio.PlayAlarm();
                        break;
                }
            }
        }

        private void SyncVisualRigs(float dt)
        {
            var p = _sim.Player;
            bool isSpace = _sim.Domain == TheaterDomain.Space;

            if (_playerRig != null && _playerRig.Root != null)
            {
                _playerRig.Root.transform.position = p.Position;
                _playerRig.Root.transform.rotation = Quaternion.Euler(p.PitchDeg, p.HeadingDeg, p.RollDeg);

                if (isSpace)
                {
                    float thrust = Mathf.Clamp(Mathf.Abs(p.SpeedKnots) / 26f, 0.12f, 1.45f);
                    foreach (var cone in _playerRig.ThrusterCones)
                    {
                        if (cone == null) continue;
                        cone.enabled = !p.Cloaked || thrust > 0.25f;
                        cone.transform.localScale = Vector3.one * (p.Cloaked ? thrust * 0.35f : thrust);
                    }
                    foreach (var rib in _playerRig.CloakPulseRibs)
                    {
                        if (rib != null) rib.enabled = p.Cloaked;
                    }
                    if (_playerRig.CloakFieldMat != null && _playerRig.CloakFieldMat.HasProperty("_CloakOpacity"))
                    {
                        float cur = _playerRig.CloakFieldMat.GetFloat("_CloakOpacity");
                        _playerRig.CloakFieldMat.SetFloat("_CloakOpacity", Mathf.Lerp(cur, p.Cloaked ? 0.92f : 0f, dt * 6f));
                    }

                    // Reactive Cold-Gas RCS Attitude-Control Thruster Puffs!
                    float yawRight = Mathf.Max(0f, p.RudderInput);
                    float yawLeft = Mathf.Max(0f, -p.RudderInput);
                    float pitchAct = Mathf.Clamp(Mathf.Abs(p.PitchDeg) / 22f, 0f, 0.45f);
                    float scaleMod = p.Cloaked ? 0.30f : 1.0f;
                    if (_playerRig.RcsPortFore != null) _playerRig.RcsPortFore.localScale = Vector3.one * (Mathf.Max(yawRight, pitchAct) * scaleMod);
                    if (_playerRig.RcsStbdAft != null) _playerRig.RcsStbdAft.localScale = Vector3.one * (Mathf.Max(yawRight, pitchAct) * scaleMod);
                    if (_playerRig.RcsStbdFore != null) _playerRig.RcsStbdFore.localScale = Vector3.one * (Mathf.Max(yawLeft, pitchAct) * scaleMod);
                    if (_playerRig.RcsPortAft != null) _playerRig.RcsPortAft.localScale = Vector3.one * (Mathf.Max(yawLeft, pitchAct) * scaleMod);

                    if (_playerRig.EngineOrBowLight != null)
                        _playerRig.EngineOrBowLight.enabled = !p.Cloaked;
                }
                else
                {
                    if (_playerRig.Propeller != null && !p.CaterpillarDrive)
                        _playerRig.Propeller.Rotate(0f, 0f, dt * p.SpeedKnots * 48f, Space.Self);
                    if (_playerRig.PeriscopeMast != null)
                    {
                        Vector3 mp = _playerRig.PeriscopeMast.localPosition;
                        mp.y = Mathf.Lerp(mp.y, p.PeriscopeRaised ? 6.6f : 2.1f, dt * 4.5f);
                        _playerRig.PeriscopeMast.localPosition = mp;
                    }
                    if (_playerRig.DivePlanes != null)
                        _playerRig.DivePlanes.localRotation = Quaternion.Euler(-p.PitchDeg * 0.85f, 0f, 0f);
                    if (_playerRig.RudderFin != null)
                        _playerRig.RudderFin.localRotation = Quaternion.Euler(0f, -p.RudderInput * 24f, 0f);
                    if (_playerRig.EngineOrBowLight != null)
                        _playerRig.EngineOrBowLight.enabled = p.DepthMeters > 16f && !p.SilentRunning && !p.CaterpillarDrive;

                    if (_subKeyFillLight != null && _subRimSilhouetteLight != null && _cam != null)
                    {
                        Vector3 toCam = _cam.transform.position - p.Position;
                        toCam.y = 0f;
                        Vector3 n = toCam.sqrMagnitude > 0.01f ? toCam.normalized : Vector3.back;
                        Vector3 right = new Vector3(-n.z, 0f, n.x);
                        _subKeyFillLight.transform.position = p.Position + n * 14f + right * 16f + Vector3.up * 18f;
                        _subRimSilhouetteLight.transform.position = p.Position - n * 24f - right * 14f + Vector3.up * 8f;
                    }
                }
            }

            // Sync World Vessels with HDRP FFT Wave Buoyancy!
            var liveIds = new HashSet<string>();
            foreach (var v in _sim.Vessels)
            {
                if (v.Destroyed && v.SinkingProgress >= 1f) continue;
                liveIds.Add(v.Id);

                if (!_vesselRigs.TryGetValue(v.Id, out var rig) || rig == null || rig.Root == null)
                {
                    rig = NavalAndSpaceRigFactory.BuildWorldVesselRig(v.BlueprintId, _sim.Domain);
                    _vesselRigs[v.Id] = rig;
                }

                float yPos = v.Position.y;
                float wavePitch = 0f;
                float waveRoll = 0f;

                if (!isSpace && v.Category != VesselCategory.Submarine)
                {
                    float rad = v.HeadingDeg * Mathf.Deg2Rad;
                    float wCenter = _env.SampleApproximateWaveHeight(v.Position.x, v.Position.z, _sim.ElapsedSec);
                    float wBow = _env.SampleApproximateWaveHeight(v.Position.x + Mathf.Sin(rad) * 22f, v.Position.z + Mathf.Cos(rad) * 22f, _sim.ElapsedSec);
                    yPos = wCenter - v.SinkingProgress * 28f;
                    wavePitch = -Mathf.Atan2(wBow - wCenter, 22f) * Mathf.Rad2Deg * 0.65f;
                    waveRoll = Mathf.Sin(_sim.ElapsedSec * 0.9f + v.Position.x * 0.02f) * 2.8f;
                }
                else
                {
                    yPos = v.Position.y - v.SinkingProgress * 32f;
                }

                float dmgRatio = Mathf.Clamp01(1f - v.Hull / Mathf.Max(1f, v.MaxHull));
                float dmgListDeg = dmgRatio > 0.35f ? (dmgRatio - 0.35f) * 16f : 0f;

                rig.Root.transform.position = new Vector3(v.Position.x, yPos, v.Position.z);
                rig.Root.transform.rotation = Quaternion.Euler(
                    wavePitch + v.SinkingProgress * 26f,
                    v.HeadingDeg,
                    waveRoll + dmgListDeg + v.SinkingProgress * 42f);

                if (dmgRatio > 0.35f && v.SinkingProgress < 0.85f)
                {
                    if (rig.DamageFireLight == null)
                    {
                        var fireGo = new GameObject("DeckFireLight");
                        fireGo.transform.SetParent(rig.Root.transform, false);
                        fireGo.transform.localPosition = new Vector3(0f, 9f, 2f);
                        var fl = fireGo.AddComponent<Light>();
                        fl.type = LightType.Point;
                        fl.range = 140f;
                        fl.color = new Color(1.0f, 0.42f, 0.10f);
                        var hdFl = fireGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>();
                        hdFl.SetIntensity(48000f, UnityEngine.Rendering.HighDefinition.LightUnit.Lumen);
                        rig.DamageFireLight = fl;
                    }
                    rig.DamageFireLight.intensity = (28000f + dmgRatio * 45000f) * (0.75f + 0.25f * Mathf.Sin(_sim.ElapsedSec * 19f + v.Position.x));
                }
                else if (rig.DamageFireLight != null)
                {
                    rig.DamageFireLight.intensity = 0f;
                }

                if (!v.Destroyed)
                {
                    if (rig.RadarSpinner != null) rig.RadarSpinner.Rotate(0f, dt * 155f, 0f, Space.Self);
                    if (rig.RotorOrRing != null) rig.RotorOrRing.Rotate(0f, dt * 780f, 0f, Space.Self);
                }
            }

            foreach (var key in _vesselRigs.Keys.Where(k => !liveIds.Contains(k)).ToList())
            {
                if (_vesselRigs[key]?.Root != null) Destroy(_vesselRigs[key].Root);
                _vesselRigs.Remove(key);
            }

            // Sync Projectiles
            var projIds = new HashSet<string>();
            foreach (var pr in _sim.Projectiles)
            {
                if (pr.Exploded) continue;
                projIds.Add(pr.Id);
                if (!_projMeshes.TryGetValue(pr.Id, out var go) || go == null)
                {
                    go = NavalAndSpaceRigFactory.BuildProjectileVisual(pr.Kind, _sim.Domain);
                    _projMeshes[pr.Id] = go;
                }
                go.transform.position = pr.Position;
                go.transform.rotation = Quaternion.Euler(pr.PitchDeg, pr.HeadingDeg, 0f);
            }

            foreach (var key in _projMeshes.Keys.Where(k => !projIds.Contains(k)).ToList())
            {
                if (_projMeshes[key] != null) Destroy(_projMeshes[key]);
                _projMeshes.Remove(key);
            }

            // Continuous Wake, Cavitation, Booster & Burning Wreckage Particles
            _vfxTrailTimer += dt;
            if (_vfxTrailTimer >= 0.06f)
            {
                _vfxTrailTimer = 0f;
                if (!isSpace && !p.CaterpillarDrive && (Mathf.Abs(p.SpeedKnots) > 4f || p.Cavitating))
                {
                    float rad = p.HeadingDeg * Mathf.Deg2Rad;
                    _vfx.SpawnCavitationOrWake(p.Position - new Vector3(Mathf.Sin(rad) * 22f, 0f, Mathf.Cos(rad) * 22f), p.Cavitating ? 1.5f : 0.65f, false);
                }

                if (!isSpace)
                {
                    foreach (var v in _sim.Vessels)
                    {
                        if (v.Category == VesselCategory.Submarine) continue;
                        if (!v.Destroyed && v.SpeedKnots > 3f)
                        {
                            float rad = v.HeadingDeg * Mathf.Deg2Rad;
                            float wy = _env.SampleApproximateWaveHeight(v.Position.x, v.Position.z, _sim.ElapsedSec);
                            _vfx.SpawnCavitationOrWake(new Vector3(v.Position.x - Mathf.Sin(rad) * 28f, wy + 0.2f, v.Position.z - Mathf.Cos(rad) * 28f), 4.2f, true);
                        }
                        if (v.Hull < v.MaxHull * 0.65f || v.Destroyed)
                            _vfx.SpawnShipDamageSmoke(new Vector3(v.Position.x, 3f, v.Position.z));
                    }

                    foreach (var lt in _sim.LandTargets.Where(l => l.Destroyed))
                    {
                        if (Random.value < 0.45f)
                            _vfx.SpawnShipDamageSmoke(lt.Position + new Vector3(Random.Range(-70f, 70f), 6f, Random.Range(-70f, 70f)));
                    }
                }

                foreach (var pr in _sim.Projectiles)
                {
                    if (!isSpace && pr.Kind == WeaponKind.Mk48Torpedo)
                        _vfx.SpawnCavitationOrWake(pr.Position, 0.55f, false);
                    else if (!(isSpace && pr.Kind == WeaponKind.TridentNuclearSlbm))
                        _vfx.SpawnRocketExhaust(pr.Position, pr.Kind == WeaponKind.TridentNuclearSlbm);
                }
            }
        }

        private void UpdateCombatCamera(float dt)
        {
            if (_nukeWitnessTimer > 0f)
            {
                _nukeWitnessTimer -= dt;
                if (_nukeWitnessTimer <= 0f) _nukeWitnessPos = null;
            }
            if (_strikeWitnessTimer > 0f)
            {
                _strikeWitnessTimer -= dt;
                if (_strikeWitnessTimer <= 0f) _strikeWitnessPos = null;
            }

            var p = _sim.Player;

            if (_station == CameraStation.Periscope)
            {
                float eyeY = _sim.Domain == TheaterDomain.Space
                    ? p.Position.y + 4.5f
                    : Mathf.Max(_env.SampleApproximateWaveHeight(p.Position.x, p.Position.z, _sim.ElapsedSec) + 3.4f, p.Position.y + 9.2f);
                float hRad = p.HeadingDeg * Mathf.Deg2Rad;
                _cam.transform.position = new Vector3(p.Position.x + Mathf.Sin(hRad) * 6.5f, eyeY, p.Position.z + Mathf.Cos(hRad) * 6.5f);
                _cam.transform.rotation = Quaternion.Euler(-_periscopeElev, _periscopeBrg, 0f);
            }
            else if (_station == CameraStation.WeaponCam)
            {
                var tracked = _sim.Projectiles.FirstOrDefault(pr => pr.Id == _sim.FollowedProjectileId && !pr.Exploded);
                bool showTracked = tracked != null && !_strikeWitnessPos.HasValue && (!_nukeWitnessPos.HasValue || tracked.Kind == WeaponKind.TridentNuclearSlbm);
                if (showTracked)
                {
                    bool isNuke = tracked.Kind == WeaponKind.TridentNuclearSlbm;
                    Quaternion rot = Quaternion.Euler(tracked.PitchDeg, tracked.HeadingDeg, 0f);
                    Vector3 fwd = rot * Vector3.forward;
                    Vector3 right = rot * Vector3.right;
                    float back = isNuke ? 32f : 16f;
                    float side = isNuke ? 6.5f : 2.2f;
                    float up = isNuke ? 7.5f : 4.0f;
                    _cam.transform.position = tracked.Position - fwd * back + right * side + Vector3.up * up;
                    _cam.transform.LookAt(tracked.Position + fwd * 60f);
                }
                else if (_nukeWitnessPos.HasValue)
                {
                    Vector3 wp = _nukeWitnessPos.Value;
                    if (_sim.Domain == TheaterDomain.Space)
                    {
                        Vector3 outDir = (p.Position - wp).sqrMagnitude > 1f ? (p.Position - wp).normalized : Vector3.back;
                        float panDeg = (3.5f - _nukeWitnessTimer) * 4.5f;
                        outDir = Quaternion.Euler(0f, panDeg, 0f) * outDir;
                        _cam.transform.position = wp + outDir * 540f + Vector3.up * 65f;
                        _cam.transform.LookAt(wp);
                    }
                    else
                    {
                        float pan = (7.0f - _nukeWitnessTimer) * 0.22f;
                        _cam.transform.position = wp + new Vector3(Mathf.Sin(pan) * 1040f, 270f, -Mathf.Cos(pan) * 1040f);
                        _cam.transform.LookAt(wp + Vector3.up * 230f);
                    }
                }
                else if (_strikeWitnessPos.HasValue)
                {
                    Vector3 sp = _strikeWitnessPos.Value;
                    Vector3 outDir = (p.Position - sp);
                    outDir.y = 0f;
                    outDir = outDir.sqrMagnitude > 1f ? outDir.normalized : Vector3.back;
                    float sweep = 32f + (4.2f - _strikeWitnessTimer) * 16f;
                    outDir = Quaternion.Euler(0f, sweep, 0f) * outDir;
                    float standoff = _sim.Domain == TheaterDomain.Space ? 155f : 175f;
                    float camY = _sim.Domain == TheaterDomain.Space ? sp.y + 34f : Mathf.Max(28f, sp.y + 38f);
                    _cam.transform.position = new Vector3(sp.x + outDir.x * standoff, camY, sp.z + outDir.z * standoff);
                    _cam.transform.LookAt(new Vector3(sp.x, _sim.Domain == TheaterDomain.Space ? sp.y + 4f : Mathf.Max(4f, sp.y + 8f), sp.z));
                }
                else
                {
                    SwitchStation(CameraStation.BridgeOrbit);
                    PositionOrbitCamera(p);
                }
            }
            else
            {
                PositionOrbitCamera(p);
            }

            if (_camShakeTimer > 0f)
            {
                _camShakeTimer = Mathf.Max(0f, _camShakeTimer - dt);
                float mag = Mathf.Pow(_camShakeTimer / 2.6f, 1.5f) * 1.15f;
                float t = _sim.ElapsedSec;
                _cam.transform.position += new Vector3(Mathf.Sin(t * 24f) * mag * 0.55f, Mathf.Cos(t * 19.5f) * mag, 0f);
            }
        }

        private void PositionOrbitCamera(PlayerSubRuntime p)
        {
            float yawRad = (p.HeadingDeg + _orbitYaw) * Mathf.Deg2Rad;
            float pitchRad = _orbitPitch * Mathf.Deg2Rad;
            float hDist = Mathf.Cos(pitchRad) * _orbitDist;
            float vOff = Mathf.Sin(pitchRad) * _orbitDist;

            _cam.transform.position = p.Position + new Vector3(-Mathf.Sin(yawRad) * hDist, vOff + 3.5f, -Mathf.Cos(yawRad) * hDist);
            float subRad = p.HeadingDeg * Mathf.Deg2Rad;
            _cam.transform.LookAt(p.Position + new Vector3(Mathf.Sin(subRad) * 14f, 2.5f, Mathf.Cos(subRad) * 14f));
        }

        private void EnsureStyles()
        {
            if (_stylesReady) return;
            _panelTex = SolidTex(new Color(0.045f, 0.060f, 0.075f, 0.88f));
            _btnTex = SolidTex(new Color(0.11f, 0.14f, 0.16f, 0.94f));
            _btnActiveTex = SolidTex(new Color(0.16f, 0.28f, 0.24f, 0.96f));
            _btnDangerTex = SolidTex(new Color(0.42f, 0.12f, 0.10f, 0.96f));
            _amberTex = SolidTex(new Color(0.85f, 0.60f, 0.22f, 0.95f));
            _phosphorTex = SolidTex(new Color(0.48f, 0.82f, 0.56f, 0.95f));
            _crimsonTex = SolidTex(new Color(0.88f, 0.26f, 0.22f, 0.95f));

            _panelStyle = new GUIStyle(GUI.skin.box)
            {
                normal = { background = _panelTex, textColor = new Color(0.76f, 0.82f, 0.80f) },
                padding = new RectOffset(10, 10, 8, 8)
            };

            _btnStyle = new GUIStyle(GUI.skin.button)
            {
                fontSize = 11,
                fontStyle = FontStyle.Bold,
                normal = { background = _btnTex, textColor = new Color(0.78f, 0.83f, 0.82f) },
                hover = { background = _btnActiveTex, textColor = Color.white },
                active = { background = _btnActiveTex, textColor = Color.white }
            };

            _btnActiveStyle = new GUIStyle(_btnStyle)
            {
                normal = { background = _btnActiveTex, textColor = new Color(0.68f, 0.96f, 0.76f) }
            };

            _btnDangerStyle = new GUIStyle(_btnStyle)
            {
                normal = { background = _btnDangerTex, textColor = new Color(0.98f, 0.86f, 0.62f) }
            };

            _monoLabel = new GUIStyle(GUI.skin.label)
            {
                fontSize = 11,
                fontStyle = FontStyle.Bold,
                normal = { textColor = new Color(0.64f, 0.84f, 0.70f) }
            };

            _headerLabel = new GUIStyle(GUI.skin.label)
            {
                fontSize = 20,
                fontStyle = FontStyle.Bold,
                normal = { textColor = new Color(0.88f, 0.91f, 0.90f) }
            };

            _stylesReady = true;
        }

        private static Texture2D SolidTex(Color c)
        {
            var t = new Texture2D(1, 1);
            t.SetPixel(0, 0, c);
            t.Apply();
            return t;
        }

        private void OnGUI()
        {
            EnsureStyles();
            if (!_inCombat)
            {
                DrawCommandCenterOverlay();
                return;
            }

            if (_station == CameraStation.SonarMap)
                DrawFullSonarPlot();
            else if (_station == CameraStation.WorldMap)
                DrawWorldOceanGlobeOverlay();
            else if (_station == CameraStation.Periscope)
            {
                Draw3dWorldTargetReticles();
                DrawPeriscopeCrosshair();
            }

            DrawCombatHud();
        }

        private void DrawCommandCenterOverlay()
        {
            float w = Mathf.Min(540f, Screen.width - 32f);
            Rect card = new Rect(24f, 24f, w, Screen.height - 48f);
            GUI.Box(card, GUIContent.none, _panelStyle);

            GUILayout.BeginArea(new Rect(card.x + 16f, card.y + 14f, card.width - 32f, card.height - 28f));
            GUILayout.Label("SILENT RUNNING // UNITY HDRP EDITION", _headerLabel);
            GUILayout.Label("COLD-WAR SSN & HARD-SCI-FI ORBITAL STEALTH WARFARE", _monoLabel);
            GUILayout.Space(10f);

            // 1. Theater Switcher
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("NAVAL OCEAN SSN", _menuDomain == TheaterDomain.Naval ? _btnActiveStyle : _btnStyle, GUILayout.Height(30f)))
            {
                _menuDomain = TheaterDomain.Naval;
                _selectedSectorIdx = 0;
                RefreshMenuShowroom();
            }
            if (GUILayout.Button("SOLAR SYSTEM STEALTH CRUISER", _menuDomain == TheaterDomain.Space ? _btnActiveStyle : _btnStyle, GUILayout.Height(30f)))
            {
                _menuDomain = TheaterDomain.Space;
                _selectedSectorIdx = 0;
                RefreshMenuShowroom();
            }
            GUILayout.EndHorizontal();

            GUILayout.Space(8f);

            // 2. Game Mode
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("OPEN PATROL", _menuMode == GameMode.OpenWorld ? _btnActiveStyle : _btnStyle, GUILayout.Height(26f))) _menuMode = GameMode.OpenWorld;
            if (GUILayout.Button("CAMPAIGN MISSIONS", _menuMode == GameMode.Mission ? _btnActiveStyle : _btnStyle, GUILayout.Height(26f))) _menuMode = GameMode.Mission;
            if (GUILayout.Button("SANDBOX PROVING GROUNDS", _menuMode == GameMode.Sandbox ? _btnActiveStyle : _btnStyle, GUILayout.Height(26f))) _menuMode = GameMode.Sandbox;
            GUILayout.EndHorizontal();

            GUILayout.Space(10f);
            GUILayout.Label("SELECT HULL CLASS:", _monoLabel);
            GUILayout.BeginHorizontal();
            foreach (SubmarineClassId cid in System.Enum.GetValues(typeof(SubmarineClassId)))
            {
                var spec = SilentRunningCatalog.Submarines[cid];
                string label = _menuDomain == TheaterDomain.Space ? spec.SpaceName : spec.NavalName;
                if (GUILayout.Button(label, _menuSub == cid ? _btnActiveStyle : _btnStyle, GUILayout.Height(28f)))
                {
                    _menuSub = cid;
                    RefreshMenuShowroom();
                }
            }
            GUILayout.EndHorizontal();
            GUILayout.Label(SilentRunningCatalog.Submarines[_menuSub].Description, GUI.skin.label);

            GUILayout.Space(10f);
            if (_menuMode == GameMode.Mission)
            {
                GUILayout.Label("SELECT STRATEGIC OPERATION:", _monoLabel);
                var missions = SilentRunningCatalog.BuildMissions(_menuDomain);
                for (int i = 0; i < missions.Count; i++)
                {
                    var m = missions[i];
                    if (GUILayout.Button($"{m.CodeName} — {m.Title} (+{m.RewardCredits} CR)", _selectedMissionIdx == i ? _btnActiveStyle : _btnStyle, GUILayout.Height(28f)))
                        _selectedMissionIdx = i;
                }
                GUILayout.Label(missions[Mathf.Clamp(_selectedMissionIdx, 0, missions.Count - 1)].Briefing, GUI.skin.label);
            }
            else
            {
                GUILayout.Label(_menuDomain == TheaterDomain.Space ? "SELECT SOLAR SYSTEM SECTOR & MOONS:" : "SELECT NAVAL THEATER:", _monoLabel);
                var sectors = _menuDomain == TheaterDomain.Space ? SilentRunningCatalog.BuildSpaceSectors() : SilentRunningCatalog.BuildNavalSectors();
                for (int i = 0; i < sectors.Count; i++)
                {
                    var sec = sectors[i];
                    if (GUILayout.Button($"{sec.Name}  [{sec.Coordinates}]", _selectedSectorIdx == i ? _btnActiveStyle : _btnStyle, GUILayout.Height(27f)))
                    {
                        _selectedSectorIdx = i;
                        RefreshMenuShowroom();
                    }
                }
            }

            GUILayout.FlexibleSpace();
            GUILayout.Label("CONTROLS: WASD/Arrows Helm & Telegraph • Q/E Depth • SPACE Torpedo • H/T VLS • N Launch Nuke • Right-Drag Orbit", _monoLabel);
            if (GUILayout.Button(_menuDomain == TheaterDomain.Space ? "ENGAGE PHASE CLOAK & DEPLOY TO ORBIT" : "MAN BATTLE STATIONS — DEPLOY PATROL", _btnDangerStyle, GUILayout.Height(42f)))
            {
                LaunchCombatDeployment();
            }
            GUILayout.EndArea();
        }

        private void Draw3dWorldTargetReticles()
        {
            // Project live ships & Strategic Mainland/Moon/Earth targets onto screen
            foreach (var v in _sim.Vessels)
            {
                if (v.Destroyed || !v.Detected) continue;
                Vector3 sp = _cam.WorldToScreenPoint(v.Position + Vector3.up * 12f);
                if (sp.z <= 0f) continue;
                float guiY = Screen.height - sp.y;
                if (sp.x < 40f || sp.x > Screen.width - 40f || guiY < 60f || guiY > Screen.height - 130f) continue;

                bool sel = v.Id == _sim.SelectedVesselId;
                int lifePct = Mathf.Clamp(Mathf.RoundToInt((v.Hull / Mathf.Max(1f, v.MaxHull)) * 100f), 0, 100);
                string tag = $"{(v.Classified ? v.Name : "CONTACT")} • {(v.RangeMeters / 1000f):F1}km • LIFE {lifePct}%";
                Rect r = new Rect(sp.x - 115f, guiY - 12f, 230f, 22f);
                if (GUI.Button(r, (sel ? "► " : "") + tag, sel ? _btnActiveStyle : _btnStyle))
                    _sim.SelectedVesselId = v.Id;
            }

            foreach (var lt in _sim.LandTargets)
            {
                Vector3 sp = _cam.WorldToScreenPoint(lt.Position + Vector3.up * 55f);
                if (sp.z <= 0f) continue;
                float guiY = Screen.height - sp.y;
                if (sp.x < 40f || sp.x > Screen.width - 40f || guiY < 60f || guiY > Screen.height - 130f) continue;

                bool sel = lt.Id == _sim.SelectedLandTargetId;
                float rngKm = SilentRunningSimEngine.HorizontalDist(_sim.Player.Position, lt.Position) / 1000f;
                string tag = $"[NUKE] {lt.Name}{(lt.Destroyed ? " (CRATER)" : "")} {rngKm:F1}km";
                Rect r = new Rect(sp.x - 110f, guiY - 12f, 220f, 22f);
                if (GUI.Button(r, tag, sel ? _btnDangerStyle : _btnStyle))
                    _sim.SelectedLandTargetId = lt.Id;
            }
        }

        private void DrawPeriscopeCrosshair()
        {
            float cx = Screen.width * 0.5f;
            float cy = Screen.height * 0.5f;
            GUI.DrawTexture(new Rect(cx - 180f, cy, 360f, 1f), _phosphorTex);
            GUI.DrawTexture(new Rect(cx, cy - 140f, 1f, 280f), _phosphorTex);

            Rect bar = new Rect(cx - 190f, 76f, 380f, 32f);
            GUI.Box(bar, GUIContent.none, _panelStyle);
            GUILayout.BeginArea(bar);
            GUILayout.BeginHorizontal();
            GUILayout.Label($"BRG {_periscopeBrg:000}°", _monoLabel);
            if (GUILayout.Button("1x", _periscopeZoom == 1 ? _btnActiveStyle : _btnStyle)) { _periscopeZoom = 1; ApplyPeriscopeFov(); }
            if (GUILayout.Button("4x", _periscopeZoom == 4 ? _btnActiveStyle : _btnStyle)) { _periscopeZoom = 4; ApplyPeriscopeFov(); }
            if (GUILayout.Button("12x", _periscopeZoom == 12 ? _btnActiveStyle : _btnStyle)) { _periscopeZoom = 12; ApplyPeriscopeFov(); }
            if (GUILayout.Button(_flirOn ? "FLIR ON" : "FLIR IR", _flirOn ? _btnActiveStyle : _btnStyle))
            {
                _flirOn = !_flirOn;
                _env.SetFlirThermalMode(_flirOn);
            }
            GUILayout.EndHorizontal();
            GUILayout.EndArea();
        }

        private void DrawFullSonarPlot()
        {
            GUI.DrawTexture(new Rect(0f, 0f, Screen.width, Screen.height), _panelTex);
            float cx = Screen.width * 0.5f;
            float cy = Screen.height * 0.5f;
            float radiusPx = Mathf.Min(Screen.width, Screen.height) * 0.38f;
            const float maxRangeM = 5500f;
            float m2px = radiusPx / maxRangeM;

            GUI.Label(new Rect(cx - 160f, 68f, 340f, 24f), "AN/BQQ-10 TACTICAL SONAR & STRIKE PLOT (5.5 KM)", _monoLabel);

            var p = _sim.Player;
            GUI.DrawTexture(new Rect(cx - 4f, cy - 4f, 8f, 8f), _phosphorTex);

            foreach (var v in _sim.Vessels.Where(x => !x.Destroyed && x.Detected))
            {
                float sx = cx + (v.Position.x - p.Position.x) * m2px;
                float sy = cy - (v.Position.z - p.Position.z) * m2px;
                if (GUI.Button(new Rect(sx - 55f, sy - 10f, 110f, 20f), v.Classified ? v.HullNumber : "CONTACT", v.Id == _sim.SelectedVesselId ? _btnActiveStyle : _btnStyle))
                    _sim.SelectedVesselId = v.Id;
            }

            foreach (var lt in _sim.LandTargets)
            {
                float sx = cx + (lt.Position.x - p.Position.x) * m2px;
                float sy = cy - (lt.Position.z - p.Position.z) * m2px;
                sy = Mathf.Clamp(sy, 95f, Screen.height - 135f);
                if (GUI.Button(new Rect(sx - 75f, sy - 10f, 150f, 20f), "[NUKE] " + lt.Name, lt.Id == _sim.SelectedLandTargetId ? _btnDangerStyle : _btnStyle))
                    _sim.SelectedLandTargetId = lt.Id;
            }

            // Click open water to set submarine course
            if (Event.current.type == EventType.MouseDown && Event.current.button == 0)
            {
                Vector2 mp = Event.current.mousePosition;
                if (mp.y > 90f && mp.y < Screen.height - 130f)
                {
                    float wx = p.Position.x + (mp.x - cx) / m2px;
                    float wz = p.Position.z - (mp.y - cy) / m2px;
                    p.TargetHeadingDeg = SilentRunningSimEngine.BearingDeg(p.Position, new Vector3(wx, 0f, wz));
                }
            }
        }

        private void DrawCombatHud()
        {
            var p = _sim.Player;
            bool isSpace = _sim.Domain == TheaterDomain.Space;
            var selTarget = _sim.Vessels.FirstOrDefault(v => v.Id == _sim.SelectedVesselId && !v.Destroyed);

            // TOP-LEFT: TDC Target Info & LIFE Box (Shown ONLY in Periscope & Sonar Map — 3D Mode stays pure ships!)
            if (_station == CameraStation.Periscope || _station == CameraStation.SonarMap)
            {
                Rect topLeft = new Rect(14f, 12f, 360f, 68f);
                GUI.Box(topLeft, GUIContent.none, _panelStyle);
                GUILayout.BeginArea(new Rect(topLeft.x + 8f, topLeft.y + 6f, topLeft.width - 16f, topLeft.height - 12f));
                if (selTarget != null)
                {
                    int lifePct = Mathf.Clamp(Mathf.RoundToInt((selTarget.Hull / Mathf.Max(1f, selTarget.MaxHull)) * 100f), 0, 100);
                    GUILayout.Label($"LOCKED: {(selTarget.Classified ? selTarget.Name : "UNCLASSIFIED CONTACT")}  •  LIFE {lifePct}%", _monoLabel);
                    GUILayout.BeginHorizontal();
                    GUILayout.Label($"BRG {Mathf.RoundToInt(selTarget.BearingDeg):000}°  RNG {(selTarget.RangeMeters / 1000f):F2}km  TDC {Mathf.RoundToInt(selTarget.SonarQuality)}%", _monoLabel);
                    if (GUILayout.Button("ALIGN", _btnActiveStyle, GUILayout.Width(56f))) p.TargetHeadingDeg = selTarget.BearingDeg;
                    if (GUILayout.Button("NEXT", _btnStyle, GUILayout.Width(50f))) CycleVesselTarget();
                    GUILayout.EndHorizontal();
                }
                else
                {
                    GUILayout.Label("SWEEP SCOPE OR CLICK CONTACT FOR SHIP INFO & LIFE", _monoLabel);
                }
                GUILayout.EndArea();
            }

            // TOP-CENTER: Hull, Stealth/Layer, Time Compression & Radio Log
            Rect topCenter = new Rect(Screen.width * 0.5f - 250f, 12f, 500f, 58f);
            GUI.Box(topCenter, GUIContent.none, _panelStyle);
            GUILayout.BeginArea(new Rect(topCenter.x + 8f, topCenter.y + 5f, topCenter.width - 16f, topCenter.height - 10f));
            GUILayout.BeginHorizontal();
            string stealthTag = isSpace
                ? (p.Cloaked ? "PHASE-CLOAKED" : $"UNCLOAKED ({p.RadiatedNoiseDb}dB)")
                : (p.CaterpillarDrive ? "CATERPILLAR MHD (UNDETECTABLE)" : $"NOISE {p.RadiatedNoiseDb}dB");
            GUILayout.Label($"HULL {Mathf.RoundToInt((p.Hull / p.MaxHull) * 100f)}%  |  {stealthTag}  |  DEFCON {_sim.Defcon}  |  SUNK {_sim.ShipsSunk}", _monoLabel);
            foreach (int ts in new[] { 1, 2, 4 })
            {
                if (GUILayout.Button($"{ts}x", _timeScale == ts ? _btnActiveStyle : _btnStyle, GUILayout.Width(32f)))
                    _timeScale = ts;
            }
            if (_sim.Mode == GameMode.Sandbox && GUILayout.Button("+ FLEET", _btnActiveStyle, GUILayout.Width(64f)))
                _spawnerOpen = !_spawnerOpen;
            if (GUILayout.Button("MENU", _btnDangerStyle, GUILayout.Width(52f)))
            {
                _inCombat = false;
                RefreshMenuShowroom();
                GUILayout.EndHorizontal();
                GUILayout.EndArea();
                return;
            }
            GUILayout.EndHorizontal();
            GUILayout.Label(_sim.LastRadioBanner, _monoLabel);
            GUILayout.EndArea();

            // BOTTOM-LEFT: Helm, Engine Order Telegraph & Depth/Altitude Controls
            Rect botLeft = new Rect(14f, Screen.height - 122f, 430f, 108f);
            GUI.Box(botLeft, GUIContent.none, _panelStyle);
            GUILayout.BeginArea(new Rect(botLeft.x + 8f, botLeft.y + 6f, botLeft.width - 16f, botLeft.height - 12f));
            GUILayout.Label($"HDG {Mathf.RoundToInt(p.HeadingDeg):000}° -> {Mathf.RoundToInt(p.TargetHeadingDeg):000}°   |   SPD {p.SpeedKnots:F1} {(isSpace ? "KM/S" : "KT")}{(p.Cavitating ? " [CAVITATION!]" : "")}   |   {(isSpace ? "ALT" : "DEP")} {Mathf.RoundToInt(p.DepthMeters)}m", _monoLabel);

            GUILayout.BeginHorizontal();
            string[] tNames = { "REV", "STOP", "1/3", "2/3", "STD", "FULL", "FLANK" };
            for (int i = 0; i < tNames.Length; i++)
            {
                var th = (ThrottleSetting)i;
                if (GUILayout.Button(tNames[i], p.Throttle == th ? _btnActiveStyle : _btnStyle, GUILayout.Height(26f)))
                    p.Throttle = th;
            }
            GUILayout.EndHorizontal();

            GUILayout.BeginHorizontal();
            if (GUILayout.Button("◄ PORT 15°", _btnStyle, GUILayout.Height(26f))) p.TargetHeadingDeg = SilentRunningSimEngine.NormalizeDeg(p.TargetHeadingDeg - 15f);
            if (GUILayout.Button("STBD 15° ►", _btnStyle, GUILayout.Height(26f))) p.TargetHeadingDeg = SilentRunningSimEngine.NormalizeDeg(p.TargetHeadingDeg + 15f);
            if (GUILayout.Button(isSpace ? "HIGH 12m" : "PERI 15m", _btnStyle, GUILayout.Height(26f))) p.TargetDepthMeters = 15f;
            if (GUILayout.Button(isSpace ? "LOW 42m" : "VLS 42m", _btnStyle, GUILayout.Height(26f))) p.TargetDepthMeters = 42f;
            if (GUILayout.Button(isSpace ? (p.Cloaked ? "CLOAK ON" : "CLOAK [K]") : (p.CaterpillarDrive ? "CAT MHD ON" : "CAT MHD [K]"), (isSpace ? p.Cloaked : p.CaterpillarDrive) ? _btnActiveStyle : _btnStyle, GUILayout.Height(26f)))
            {
                _sim.ToggleStealthCloak();
            }
            if (GUILayout.Button(isSpace ? "CLOAK DIVE" : "CRASH DIVE", _btnDangerStyle, GUILayout.Height(26f)))
            {
                p.TargetDepthMeters = _sim.Sector.ThermoclineDepth + 55f;
                if (isSpace) p.Cloaked = true;
                else if (p.CloakCooldownSec <= 0f) p.CaterpillarDrive = true;
            }
            GUILayout.EndHorizontal();
            GUILayout.EndArea();

            // BOTTOM-CENTER: Station Switcher
            Rect botMid = new Rect(Screen.width * 0.5f - 220f, Screen.height - 52f, 440f, 38f);
            GUI.Box(botMid, GUIContent.none, _panelStyle);
            GUILayout.BeginArea(new Rect(botMid.x + 6f, botMid.y + 5f, botMid.width - 12f, 28f));
            GUILayout.BeginHorizontal();
            if (GUILayout.Button(isSpace ? "3D CRUISER" : "3D BRIDGE", _station == CameraStation.BridgeOrbit ? _btnActiveStyle : _btnStyle)) SwitchStation(CameraStation.BridgeOrbit);
            if (GUILayout.Button(isSpace ? "OPTICS" : "PERISCOPE", _station == CameraStation.Periscope ? _btnActiveStyle : _btnStyle)) SwitchStation(CameraStation.Periscope);
            if (GUILayout.Button("SONAR MAP", _station == CameraStation.SonarMap ? _btnActiveStyle : _btnStyle)) SwitchStation(CameraStation.SonarMap);
            if (!isSpace && GUILayout.Button("WORLD MAP [M]", _station == CameraStation.WorldMap ? _btnActiveStyle : _btnStyle)) SwitchStation(CameraStation.WorldMap);
            if (GUILayout.Button(_nukeWitnessTimer > 0f ? "BLAST CAM" : "WEAPON CAM", _station == CameraStation.WeaponCam ? _btnActiveStyle : _btnStyle)) SwitchStation(CameraStation.WeaponCam);
            GUILayout.EndHorizontal();
            GUILayout.EndArea();

            // BOTTOM-RIGHT: Weapons & Strategic Nuclear SLBM / Orbital MIRV Console
            Rect botRight = new Rect(Screen.width - 424f, Screen.height - 132f, 410f, 118f);
            GUI.Box(botRight, GUIContent.none, _panelStyle);
            GUILayout.BeginArea(new Rect(botRight.x + 8f, botRight.y + 6f, botRight.width - 16f, botRight.height - 12f));

            GUILayout.BeginHorizontal();
            if (GUILayout.Button(isSpace ? "LIDAR PING" : "SONAR PING", _btnStyle, GUILayout.Height(25f))) _sim.TriggerActivePing();
            if (GUILayout.Button($"DECOY ({(_sim.InfiniteAmmo ? "INF" : p.DecoyReserve.ToString())})", _btnStyle, GUILayout.Height(25f))) _sim.DeployDecoy();
            if (GUILayout.Button($"{(isSpace ? "HYPER-DART" : "HARPOON")} ({(_sim.InfiniteAmmo ? "INF" : p.HarpoonReserve.ToString())})", _btnStyle, GUILayout.Height(25f))) _sim.FireVlsMissile(WeaponKind.HarpoonMissile);
            if (GUILayout.Button($"{(isSpace ? "NOVA-9" : "TOMAHAWK")} ({(_sim.InfiniteAmmo ? "INF" : p.TomahawkReserve.ToString())})", _btnStyle, GUILayout.Height(25f))) _sim.FireVlsMissile(WeaponKind.TomahawkMissile);
            GUILayout.EndHorizontal();

            // Strategic Nuclear Target Picker + SLBM / Orbital MIRV Trigger
            var curLand = _sim.SelectedLandTargetId == "__FLEET__"
                ? null
                : _sim.LandTargets.FirstOrDefault(l => l.Id == _sim.SelectedLandTargetId) ?? _sim.LandTargets.FirstOrDefault();
            string nukeTargetName = _sim.SelectedLandTargetId == "__FLEET__"
                ? "LOCKED FLEET FORMATION"
                : (curLand?.Name ?? "STRATEGIC TARGET");

            GUILayout.BeginHorizontal();
            if (GUILayout.Button("TARGET: " + nukeTargetName + " [▼]", _btnStyle, GUILayout.Height(26f)))
                _nukePickerOpen = !_nukePickerOpen;
            if (GUILayout.Button($"{(isSpace ? "ORBITAL NUKE" : "SLBM NUKE")} ({(_sim.InfiniteAmmo ? "INF" : p.NuclearReserve.ToString())})", _btnDangerStyle, GUILayout.Width(148f), GUILayout.Height(26f)))
                TriggerNuclearLaunch();
            GUILayout.EndHorizontal();

            int readyTubes = p.Tubes.Count(t => t.Ready);
            if (GUILayout.Button($"{(isSpace ? "FIRE QUANTUM TORPEDO" : "FIRE MK-48 ADCAP TORPEDO")}  [{readyTubes}/{p.Tubes.Count} RDY]", _btnActiveStyle, GUILayout.Height(32f)))
                _sim.FireTorpedo();

            GUILayout.EndArea();

            // Nuclear Target Popup Menu
            if (_nukePickerOpen)
            {
                float mh = (_sim.LandTargets.Count + 2) * 28f + 16f;
                Rect pop = new Rect(Screen.width - 424f, Screen.height - 138f - mh, 410f, mh);
                GUI.Box(pop, GUIContent.none, _panelStyle);
                GUILayout.BeginArea(new Rect(pop.x + 8f, pop.y + 6f, pop.width - 16f, pop.height - 12f));
                GUILayout.Label("SELECT STRATEGIC NUCLEAR STRIKE TARGET:", _monoLabel);
                foreach (var lt in _sim.LandTargets)
                {
                    if (GUILayout.Button($"{lt.Name}  [{lt.CategoryLabel}]{(lt.Destroyed ? " (CRATERED)" : "")}", _sim.SelectedLandTargetId == lt.Id ? _btnDangerStyle : _btnStyle, GUILayout.Height(24f)))
                    {
                        _sim.SelectedLandTargetId = lt.Id;
                        _nukePickerOpen = false;
                    }
                }
                if (GUILayout.Button("LOCKED NAVAL / ORBITAL FLEET FORMATION", _sim.SelectedLandTargetId == "__FLEET__" ? _btnDangerStyle : _btnStyle, GUILayout.Height(24f)))
                {
                    _sim.SelectedLandTargetId = "__FLEET__";
                    _nukePickerOpen = false;
                }
                GUILayout.EndArea();
            }

            // Sandbox Fleet & Weather Spawner Drawer
            if (_spawnerOpen)
            {
                Rect sp = new Rect(Screen.width - 310f, 78f, 296f, 290f);
                GUI.Box(sp, GUIContent.none, _panelStyle);
                GUILayout.BeginArea(new Rect(sp.x + 8f, sp.y + 6f, sp.width - 16f, sp.height - 12f));
                GUILayout.Label("SANDBOX FLEET & WEATHER SPAWNER", _monoLabel);
                if (GUILayout.Button("SPAWN CARRIER STRIKE GROUP", _btnDangerStyle, GUILayout.Height(26f))) _sim.SpawnCarrierStrikeGroupAhead();
                if (GUILayout.Button("SPAWN DESTROYER AHEAD", _btnStyle, GUILayout.Height(24f))) SpawnAhead(VesselBlueprintId.GuidedDestroyer);
                if (GUILayout.Button("SPAWN KIROV / DREADNOUGHT", _btnStyle, GUILayout.Height(24f))) SpawnAhead(VesselBlueprintId.KirovBattlecruiser);
                if (GUILayout.Button("SPAWN SUPERTANKER", _btnStyle, GUILayout.Height(24f))) SpawnAhead(VesselBlueprintId.Supertanker);
                if (GUILayout.Button("SPAWN HOSTILE SUBMARINE", _btnStyle, GUILayout.Height(24f))) SpawnAhead(VesselBlueprintId.AkulaSsn);
                GUILayout.Space(6f);
                GUILayout.BeginHorizontal();
                if (GUILayout.Button("STORM", _btnStyle)) _env.ApplyWeatherPreset(TimeOfDayPreset.ArcticStorm);
                if (GUILayout.Button("OVERCAST", _btnStyle)) _env.ApplyWeatherPreset(TimeOfDayPreset.OvercastDay);
                if (GUILayout.Button("DUSK", _btnStyle)) _env.ApplyWeatherPreset(TimeOfDayPreset.DuskSquall);
                if (GUILayout.Button("NIGHT", _btnStyle)) _env.ApplyWeatherPreset(TimeOfDayPreset.NightWatch);
                GUILayout.EndHorizontal();
                GUILayout.EndArea();
            }
        }

        private void DrawWorldOceanGlobeOverlay()
        {
            GUI.DrawTexture(new Rect(0f, 0f, Screen.width, Screen.height), _panelTex);
            Rect card = new Rect(60f, 84f, Screen.width - 120f, Screen.height - 230f);
            GUI.Box(card, GUIContent.none, _panelStyle);

            GUILayout.BeginArea(new Rect(card.x + 18f, card.y + 14f, card.width - 36f, card.height - 28f));
            GUILayout.Label("REAL-WORLD GLOBAL OCEAN NAVIGATION CHART // CRASH DIVE TRANSIT", _headerLabel);
            GUILayout.Label($"CURRENT STATION: {_sim.Sector.Name}  [{_sim.Sector.Coordinates}]  •  FLOOR {_sim.Sector.SeaFloorDepth}m  •  LAYER {_sim.Sector.ThermoclineDepth}m", _monoLabel);
            GUILayout.Space(10f);
            GUILayout.Label("SELECT GLOBAL OCEAN WATERS TO TRAVERSE (ATLANTIC, BRITAIN, FRANCE, ARCTIC, GULF & PACIFIC):", _monoLabel);

            var sectors = SilentRunningCatalog.BuildNavalSectors();
            foreach (var sec in sectors)
            {
                bool active = sec.Id == _sim.Sector.Id;
                if (GUILayout.Button($"{(active ? "► ACTIVE: " : "PLOT TRANSIT -> ")}{sec.Name}   [{sec.Coordinates}]   (Floor {sec.SeaFloorDepth}m)", active ? _btnActiveStyle : _btnStyle, GUILayout.Height(34f)))
                {
                    _env.ConfigureSector(sec);
                    _sim.RelocateToSector(sec);
                    SwitchStation(CameraStation.BridgeOrbit);
                }
            }

            GUILayout.FlexibleSpace();
            if (GUILayout.Button("RETURN TO 3D BATTLE STATIONS", _btnDangerStyle, GUILayout.Height(36f)))
                SwitchStation(CameraStation.BridgeOrbit);
            GUILayout.EndArea();
        }

        private void SpawnAhead(VesselBlueprintId bpId)
        {
            float rad = _sim.Player.HeadingDeg * Mathf.Deg2Rad;
            var v = _sim.SpawnVessel(bpId, _sim.Player.Position.x + Mathf.Sin(rad) * 950f, _sim.Player.Position.z + Mathf.Cos(rad) * 950f, _sim.Player.HeadingDeg + 90f);
            _sim.SelectedVesselId = v.Id;
        }
    }
}
