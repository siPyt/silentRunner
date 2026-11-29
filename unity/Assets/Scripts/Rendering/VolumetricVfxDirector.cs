using System.Collections.Generic;
using SilentRunning.Core;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace SilentRunning.Rendering
{
    /// <summary>
    /// Pinnacle GPU ParticleSystem + HDRP Volumetric PointLight VFX Director:
    /// Uses soft 4-octave FBM noise billboards (ZERO hard polygon/sphere edges!) combined with
    /// physically calibrated HDRP PointLights for explosions, burning ship oil columns,
    /// ocean broach spray geysers, cavitation trails, and 1,000-particle rising 3D Thermonuclear Mushroom Clouds!
    /// </summary>
    public class VolumetricVfxDirector : MonoBehaviour
    {
        private class TimedLight
        {
            public GameObject Go;
            public Light Lt;
            public float Age;
            public float MaxAge;
            public float PeakLumens;
        }

        private class ShockRing
        {
            public Transform Tf;
            public Material Mat;
            public Vector3 StartScale;
            public Vector3 EndScale;
            public Color BaseCol;
            public float Age;
            public float MaxAge;
        }

        private ParticleSystem _smokeAndSootPs;
        private ParticleSystem _fireAndPlasmaPs;
        private ParticleSystem _sprayAndFoamPs;
        private readonly List<TimedLight> _lights = new List<TimedLight>();
        private readonly List<ShockRing> _rings = new List<ShockRing>();
        private Mesh _ringCylinderMesh;

        private void Awake()
        {
            _smokeAndSootPs = CreateGlobalEmitter("PS_VolumetricSmoke", additive: false, maxParticles: 4500);
            _fireAndPlasmaPs = CreateGlobalEmitter("PS_VolumetricFire", additive: true, maxParticles: 3500);
            _sprayAndFoamPs = CreateGlobalEmitter("PS_OceanSprayFoam", additive: false, maxParticles: 3000);

            var tmp = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            _ringCylinderMesh = tmp.GetComponent<MeshFilter>().sharedMesh;
            Destroy(tmp);
        }

        private ParticleSystem CreateGlobalEmitter(string name, bool additive, int maxParticles)
        {
            var go = new GameObject(name);
            go.transform.SetParent(transform, false);
            var ps = go.AddComponent<ParticleSystem>();

            var main = ps.main;
            main.playOnAwake = false;
            main.loop = false;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.maxParticles = maxParticles;
            main.scalingMode = ParticleSystemScalingMode.Hierarchy;

            var emission = ps.emission;
            emission.enabled = false;

            var colOverLife = ps.colorOverLifetime;
            colOverLife.enabled = true;
            var grad = new Gradient();
            grad.SetKeys(
                new[] { new GradientColorKey(Color.white, 0f), new GradientColorKey(new Color(0.75f, 0.75f, 0.75f), 0.6f), new GradientColorKey(new Color(0.25f, 0.25f, 0.25f), 1f) },
                new[] { new GradientAlphaKey(0f, 0f), new GradientAlphaKey(0.92f, 0.08f), new GradientAlphaKey(0.65f, 0.55f), new GradientAlphaKey(0f, 1f) });
            colOverLife.color = new ParticleSystem.MinMaxGradient(grad);

            var sizeOverLife = ps.sizeOverLifetime;
            sizeOverLife.enabled = true;
            sizeOverLife.size = new ParticleSystem.MinMaxCurve(1f, new AnimationCurve(
                new Keyframe(0f, 0.32f),
                new Keyframe(0.35f, 0.78f),
                new Keyframe(1f, 1.45f)));

            var rotOverLife = ps.rotationOverLifetime;
            rotOverLife.enabled = true;
            rotOverLife.z = new ParticleSystem.MinMaxCurve(-0.45f, 0.45f);

            var psr = go.GetComponent<ParticleSystemRenderer>();
            psr.renderMode = ParticleSystemRenderMode.Billboard;
            psr.sharedMaterial = PbrMaterialVault.GetParticleBillboardMaterial("vfx_ps_" + name, additive);
            psr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            psr.sortingFudge = additive ? -5f : 0f;

            return ps;
        }

        public void SpawnCavitationOrWake(Vector3 pos, float scale, bool surfaceWake)
        {
            var ep = new ParticleSystem.EmitParams
            {
                position = pos + new Vector3(Random.Range(-0.8f, 0.8f), 0f, Random.Range(-0.8f, 0.8f)),
                velocity = surfaceWake ? new Vector3(Random.Range(-0.4f, 0.4f), 0.05f, Random.Range(-0.4f, 0.4f)) : new Vector3(Random.Range(-0.6f, 0.6f), 0.75f, Random.Range(-0.6f, 0.6f)),
                startSize = surfaceWake ? scale * 1.4f : scale * 1.8f,
                startLifetime = surfaceWake ? 2.6f : 1.45f,
                startColor = new Color(0.76f, 0.84f, 0.88f, surfaceWake ? 0.36f : 0.42f),
                rotation = Random.Range(0f, 360f)
            };
            _sprayAndFoamPs.Emit(ep, 1);
        }

        public void SpawnRocketExhaust(Vector3 pos, bool isNukeBooster)
        {
            float mul = isNukeBooster ? 3.2f : 1.0f;
            var fireEp = new ParticleSystem.EmitParams
            {
                position = pos,
                velocity = Random.insideUnitSphere * (1.8f * mul),
                startSize = 2.2f * mul,
                startLifetime = isNukeBooster ? 0.75f : 0.42f,
                startColor = new Color(1.0f, 0.68f, 0.25f, 0.88f),
                rotation = Random.Range(0f, 360f)
            };
            _fireAndPlasmaPs.Emit(fireEp, 1);

            var smokeEp = new ParticleSystem.EmitParams
            {
                position = pos,
                velocity = Random.insideUnitSphere * (1.4f * mul) + Vector3.up * 0.8f,
                startSize = 3.2f * mul,
                startLifetime = isNukeBooster ? 2.8f : 1.65f,
                startColor = new Color(0.58f, 0.62f, 0.66f, 0.48f),
                rotation = Random.Range(0f, 360f)
            };
            _smokeAndSootPs.Emit(smokeEp, 1);
        }

        public void SpawnBroachWaterPlume(Vector3 pos, float scale = 1f)
        {
            for (int i = 0; i < 28; i++)
            {
                Vector3 dir = new Vector3(Random.Range(-0.35f, 0.35f), Random.Range(0.8f, 2.2f), Random.Range(-0.35f, 0.35f));
                var ep = new ParticleSystem.EmitParams
                {
                    position = pos + new Vector3(Random.Range(-1.5f, 1.5f), 0.5f, Random.Range(-1.5f, 1.5f)),
                    velocity = dir * (14f * scale),
                    startSize = Random.Range(4.5f, 10.5f) * scale,
                    startLifetime = Random.Range(1.4f, 2.4f),
                    startColor = new Color(0.88f, 0.93f, 0.96f, 0.72f),
                    rotation = Random.Range(0f, 360f)
                };
                _sprayAndFoamPs.Emit(ep, 1);
            }
        }

        public void SpawnShipDamageSmoke(Vector3 pos)
        {
            var smokeEp = new ParticleSystem.EmitParams
            {
                position = pos + new Vector3(Random.Range(-3.5f, 3.5f), 3.5f, Random.Range(-3.5f, 3.5f)),
                velocity = new Vector3(Random.Range(-2.2f, 2.2f), Random.Range(6.5f, 10.5f), Random.Range(-2.2f, 2.2f)),
                startSize = Random.Range(6.5f, 12.5f),
                startLifetime = Random.Range(3.8f, 5.4f),
                startColor = new Color(0.06f, 0.06f, 0.07f, 0.78f),
                rotation = Random.Range(0f, 360f)
            };
            _smokeAndSootPs.Emit(smokeEp, 1);

            if (Random.value < 0.35f)
            {
                var emberEp = new ParticleSystem.EmitParams
                {
                    position = pos + new Vector3(Random.Range(-2f, 2f), 2.5f, Random.Range(-2f, 2f)),
                    velocity = Vector3.up * 4.5f,
                    startSize = Random.Range(3.5f, 6.5f),
                    startLifetime = 0.85f,
                    startColor = new Color(1.0f, 0.42f, 0.08f, 0.75f),
                    rotation = Random.Range(0f, 360f)
                };
                _fireAndPlasmaPs.Emit(emberEp, 1);
            }
        }

        public void SpawnConventionalExplosion(Vector3 pos, float magnitude, TheaterDomain domain)
        {
            SpawnHdrpFlashLight(pos + Vector3.up * 5f, 650000f * magnitude, 680f, 1.55f);

            for (int i = 0; i < 36; i++)
            {
                Vector3 v = Random.insideUnitSphere * (18f * magnitude);
                if (domain == TheaterDomain.Naval) v.y = Mathf.Abs(v.y) + 4f * magnitude;
                var fireEp = new ParticleSystem.EmitParams
                {
                    position = pos + Random.insideUnitSphere * (3.5f * magnitude),
                    velocity = v,
                    startSize = Random.Range(7f, 18f) * magnitude,
                    startLifetime = Random.Range(0.9f, 1.85f),
                    startColor = i % 3 == 0 ? new Color(1.0f, 0.92f, 0.65f, 0.95f) : new Color(1.0f, 0.44f, 0.09f, 0.90f),
                    rotation = Random.Range(0f, 360f)
                };
                _fireAndPlasmaPs.Emit(fireEp, 1);
            }

            for (int s = 0; s < 28; s++)
            {
                Vector3 v = Random.insideUnitSphere * (14f * magnitude) + Vector3.up * (8f * magnitude);
                var sootEp = new ParticleSystem.EmitParams
                {
                    position = pos + Random.insideUnitSphere * (4f * magnitude),
                    velocity = v,
                    startSize = Random.Range(10f, 24f) * magnitude,
                    startLifetime = Random.Range(2.4f, 4.2f),
                    startColor = new Color(0.08f, 0.08f, 0.09f, 0.84f),
                    rotation = Random.Range(0f, 360f)
                };
                _smokeAndSootPs.Emit(sootEp, 1);
            }

            if (domain == TheaterDomain.Naval && pos.y > -35f)
            {
                SpawnBroachWaterPlume(new Vector3(pos.x, 0f, pos.z), 2.1f * magnitude);
            }
        }

        public void SpawnNuclearDetonation(Vector3 pos, TheaterDomain domain)
        {
            // 1. Blinding 8,500,000-Lumen Ground-Zero Thermonuclear Sun Light!
            SpawnHdrpFlashLight(pos + Vector3.up * 85f, 8500000f, 7500f, 11.5f);

            // 2. Primary Expanding Plasma Fireball Core (90 FBM plasma puffs)
            for (int i = 0; i < 90; i++)
            {
                Vector3 dir = Random.onUnitSphere;
                if (domain == TheaterDomain.Naval) dir.y = Mathf.Abs(dir.y);
                var ep = new ParticleSystem.EmitParams
                {
                    position = pos + dir * Random.Range(4f, 36f),
                    velocity = dir * Random.Range(14f, 46f) + (domain == TheaterDomain.Naval ? Vector3.up * 18f : Vector3.zero),
                    startSize = Random.Range(85f, 210f),
                    startLifetime = Random.Range(8f, 14f),
                    startColor = i % 3 == 0 ? new Color(1.0f, 0.96f, 0.82f, 0.98f) : new Color(1.0f, 0.48f, 0.12f, 0.92f),
                    rotation = Random.Range(0f, 360f)
                };
                _fireAndPlasmaPs.Emit(ep, 1);
            }

            if (domain == TheaterDomain.Naval)
            {
                // 3. Towering 850m Volumetric Mushroom Stem (140 rising updraft particles)
                for (int s = 0; s < 140; s++)
                {
                    float hFrac = s / 140f;
                    Vector2 jitter = Random.insideUnitCircle * Mathf.Lerp(55f, 24f, hFrac);
                    var stemSmoke = new ParticleSystem.EmitParams
                    {
                        position = pos + new Vector3(jitter.x, hFrac * 180f, jitter.y),
                        velocity = new Vector3(jitter.x * 0.06f, Random.Range(22f, 38f), jitter.y * 0.06f),
                        startSize = Random.Range(75f, 145f),
                        startLifetime = Random.Range(16f, 24f),
                        startColor = new Color(0.14f, 0.11f, 0.10f, 0.88f),
                        rotation = Random.Range(0f, 360f)
                    };
                    _smokeAndSootPs.Emit(stemSmoke, 1);

                    if (s % 2 == 0)
                    {
                        stemSmoke.startColor = new Color(1.0f, 0.42f, 0.10f, 0.65f);
                        stemSmoke.startLifetime = Random.Range(8f, 14f);
                        _fireAndPlasmaPs.Emit(stemSmoke, 1);
                    }
                }

                // 4. Colossal Rolling Toroidal Mushroom Cap / Anvil Crown (220 particles)
                for (int c = 0; c < 220; c++)
                {
                    float ang = (c / 220f) * Mathf.PI * 2f + Random.Range(-0.15f, 0.15f);
                    float rad = Random.Range(35f, 150f);
                    Vector3 radialDir = new Vector3(Mathf.Cos(ang), 0f, Mathf.Sin(ang));

                    var capAsh = new ParticleSystem.EmitParams
                    {
                        position = pos + Vector3.up * Random.Range(140f, 230f) + radialDir * (rad * 0.45f),
                        velocity = radialDir * Random.Range(12f, 26f) + Vector3.up * Random.Range(28f, 42f),
                        startSize = Random.Range(120f, 245f),
                        startLifetime = Random.Range(18f, 26f),
                        startColor = new Color(0.11f, 0.10f, 0.10f, 0.92f),
                        rotation = Random.Range(0f, 360f)
                    };
                    _smokeAndSootPs.Emit(capAsh, 1);

                    if (c % 2 == 0)
                    {
                        var capFire = capAsh;
                        capFire.startColor = new Color(1.0f, 0.52f, 0.14f, 0.78f);
                        capFire.startLifetime = Random.Range(10f, 17f);
                        capFire.startSize = Random.Range(95f, 190f);
                        _fireAndPlasmaPs.Emit(capFire, 1);
                    }
                }

                // 5. Dual Elevated White Wilson Vapor Condensation Rings
                SpawnShockRing(pos + Vector3.up * 250f, 95f, 980f, 6f, new Color(0.92f, 0.95f, 0.98f, 0.65f), 6.8f);
                SpawnShockRing(pos + Vector3.up * 460f, 120f, 1280f, 8f, new Color(0.92f, 0.95f, 0.98f, 0.58f), 8.2f);
            }
            else
            {
                // Space Planetary / Moon Antimatter Ejecta Plume & Debris Cloud
                for (int c = 0; c < 140; c++)
                {
                    Vector3 dir = Random.onUnitSphere;
                    dir.z -= 0.4f;
                    var soot = new ParticleSystem.EmitParams
                    {
                        position = pos + dir * Random.Range(5f, 40f),
                        velocity = dir * Random.Range(18f, 48f),
                        startSize = Random.Range(85f, 195f),
                        startLifetime = Random.Range(12f, 20f),
                        startColor = new Color(0.16f, 0.12f, 0.10f, 0.85f),
                        rotation = Random.Range(0f, 360f)
                    };
                    _smokeAndSootPs.Emit(soot, 1);
                }
            }

            // Supersonic Ground / Ocean / Orbital Blast Shockwave
            SpawnShockRing(pos + Vector3.up * 3f, 80f, 2500f, 4f, new Color(3.2f, 1.9f, 0.7f, 0.82f), 5.2f);
        }

        private void SpawnHdrpFlashLight(Vector3 pos, float lumens, float range, float duration)
        {
            var go = new GameObject("HDRP_BlastFlashLight");
            go.transform.SetParent(transform, false);
            go.transform.position = pos;
            var lt = go.AddComponent<Light>();
            lt.type = LightType.Point;
            lt.range = range;
            lt.color = new Color(1.0f, 0.76f, 0.45f);
            var hd = go.AddComponent<HDAdditionalLightData>();
            hd.SetIntensity(lumens, LightUnit.Lumen);

            _lights.Add(new TimedLight
            {
                Go = go,
                Lt = lt,
                Age = 0f,
                MaxAge = duration,
                PeakLumens = lumens
            });
        }

        private void SpawnShockRing(Vector3 pos, float startDiam, float endDiam, float thicknessY, Color col, float duration)
        {
            var go = new GameObject("ShockwaveRing");
            go.transform.SetParent(transform, false);
            go.transform.position = pos;
            var mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = _ringCylinderMesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;

            var mat = PbrMaterialVault.CreateTransparentShockwaveMaterial(col);
            mr.sharedMaterial = mat;

            _rings.Add(new ShockRing
            {
                Tf = go.transform,
                Mat = mat,
                StartScale = new Vector3(startDiam, thicknessY, startDiam),
                EndScale = new Vector3(endDiam, thicknessY * 1.6f, endDiam),
                BaseCol = col,
                Age = 0f,
                MaxAge = duration
            });
        }

        private void Update()
        {
            float dt = Time.deltaTime;

            for (int i = _lights.Count - 1; i >= 0; i--)
            {
                var l = _lights[i];
                l.Age += dt;
                if (l.Age >= l.MaxAge || l.Go == null)
                {
                    if (l.Go != null) Destroy(l.Go);
                    _lights.RemoveAt(i);
                    continue;
                }
                float t = l.Age / l.MaxAge;
                l.Lt.intensity = l.PeakLumens * Mathf.Pow(1f - t, 2.6f);
            }

            for (int i = _rings.Count - 1; i >= 0; i--)
            {
                var r = _rings[i];
                r.Age += dt;
                if (r.Age >= r.MaxAge || r.Tf == null)
                {
                    if (r.Mat != null) Destroy(r.Mat);
                    if (r.Tf != null) Destroy(r.Tf.gameObject);
                    _rings.RemoveAt(i);
                    continue;
                }
                float t = r.Age / r.MaxAge;
                float fade = 1f - t;
                r.Tf.localScale = Vector3.Lerp(r.StartScale, r.EndScale, 1f - Mathf.Pow(fade, 2.2f));
                r.Mat.SetColor("_UnlitColor", new Color(r.BaseCol.r * fade, r.BaseCol.g * fade, r.BaseCol.b * fade, r.BaseCol.a * fade));
                r.Mat.SetColor("_EmissiveColor", new Color(r.BaseCol.r * fade, r.BaseCol.g * fade, r.BaseCol.b * fade, 1f));
            }
        }
    }
}
