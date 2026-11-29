using UnityEngine;

namespace SilentRunning.Simulation
{
    /// <summary>
    /// Procedural C# Naval & Thermonuclear Audio Synthesizer (Zero external WAV/MP3 dependencies).
    /// Generates authentic AN/BQQ-10 sonar pings, compressed-air torpedo launches, VLS rocket roar,
    /// torpedo klaxon alarms, hull explosions, and seismic sub-bass thermonuclear shockwaves.
    /// </summary>
    [RequireComponent(typeof(AudioSource))]
    public class NavalAudioSynth : MonoBehaviour
    {
        private AudioSource _sfxSource;
        private AudioClip _pingClip;
        private AudioClip _torpClip;
        private AudioClip _vlsClip;
        private AudioClip _boomClip;
        private AudioClip _nukeLaunchClip;
        private AudioClip _nukeDetonationClip;
        private AudioClip _alarmClip;

        private void Awake()
        {
            _sfxSource = GetComponent<AudioSource>();
            _sfxSource.spatialBlend = 0f;
            _sfxSource.volume = 0.85f;

            _pingClip = BuildSonarPingClip();
            _torpClip = BuildTorpedoLaunchClip();
            _vlsClip = BuildRocketRoarClip(1.1f);
            _boomClip = BuildExplosionClip(1.45f, 92f);
            _nukeLaunchClip = BuildNuclearLaunchClip();
            _nukeDetonationClip = BuildExplosionClip(3.6f, 118f);
            _alarmClip = BuildKlaxonClip();
        }

        public void PlayPing() => _sfxSource.PlayOneShot(_pingClip, 0.65f);
        public void PlayTorpedoLaunch() => _sfxSource.PlayOneShot(_torpClip, 0.8f);
        public void PlayMissileLaunch() => _sfxSource.PlayOneShot(_vlsClip, 0.75f);
        public void PlayExplosion(float mag = 1f) => _sfxSource.PlayOneShot(_boomClip, Mathf.Clamp(0.55f * mag, 0.35f, 1f));
        public void PlayNuclearLaunch() => _sfxSource.PlayOneShot(_nukeLaunchClip, 0.95f);
        public void PlayNuclearDetonation() => _sfxSource.PlayOneShot(_nukeDetonationClip, 1.0f);
        public void PlayAlarm() => _sfxSource.PlayOneShot(_alarmClip, 0.75f);

        private static AudioClip BuildSonarPingClip()
        {
            const int sr = 44100;
            int samples = Mathf.FloorToInt(sr * 1.5f);
            var data = new float[samples];
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)sr;
                float env = Mathf.Exp(-t * 3.1f) * Mathf.Clamp01(t * 90f);
                float f = Mathf.Lerp(1420f, 1385f, t / 1.5f);
                data[i] = (Mathf.Sin(2f * Mathf.PI * f * t) * 0.75f + Mathf.Sin(2f * Mathf.PI * f * 2f * t) * 0.25f) * env * 0.45f;
            }
            var clip = AudioClip.Create("SonarPing", samples, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip BuildTorpedoLaunchClip()
        {
            const int sr = 44100;
            int samples = Mathf.FloorToInt(sr * 0.65f);
            var data = new float[samples];
            var rng = new System.Random(11);
            float lp = 0f;
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)sr;
                float thump = Mathf.Sin(2f * Mathf.PI * Mathf.Lerp(135f, 32f, t / 0.65f) * t) * Mathf.Exp(-t * 7.5f);
                float white = (float)(rng.NextDouble() * 2.0 - 1.0);
                lp = Mathf.Lerp(lp, white, 0.14f);
                data[i] = (thump * 0.65f + lp * Mathf.Exp(-t * 4.5f) * 0.55f) * 0.65f;
            }
            var clip = AudioClip.Create("TorpedoImpulse", samples, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip BuildRocketRoarClip(float dur)
        {
            const int sr = 44100;
            int samples = Mathf.FloorToInt(sr * dur);
            var data = new float[samples];
            var rng = new System.Random(22);
            float lp = 0f;
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)sr;
                float white = (float)(rng.NextDouble() * 2.0 - 1.0);
                lp = Mathf.Lerp(lp, white, 0.18f);
                float env = Mathf.Clamp01(t * 20f) * Mathf.Exp(-t * 2.1f);
                data[i] = lp * env * 0.65f;
            }
            var clip = AudioClip.Create("RocketBooster", samples, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip BuildExplosionClip(float dur, float startFreq)
        {
            const int sr = 44100;
            int samples = Mathf.FloorToInt(sr * dur);
            var data = new float[samples];
            var rng = new System.Random(33);
            float lp = 0f;
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)sr;
                float sub = Mathf.Sin(2f * Mathf.PI * Mathf.Lerp(startFreq, 18f, Mathf.Sqrt(t / dur)) * t) * Mathf.Exp(-t * (1.8f / dur));
                float white = (float)(rng.NextDouble() * 2.0 - 1.0);
                lp = Mathf.Lerp(lp, white, 0.08f);
                data[i] = Mathf.Clamp((sub * 0.65f + lp * Mathf.Exp(-t * (2.4f / dur)) * 0.85f), -0.95f, 0.95f);
            }
            var clip = AudioClip.Create("BlastWave", samples, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip BuildNuclearLaunchClip()
        {
            const int sr = 44100;
            int samples = Mathf.FloorToInt(sr * 1.8f);
            var data = new float[samples];
            var rng = new System.Random(44);
            float lp = 0f;
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)sr;
                float klax = t < 0.45f ? Mathf.Sign(Mathf.Sin(2f * Mathf.PI * (t < 0.22f ? 520f : 780f) * t)) * 0.25f : 0f;
                float white = (float)(rng.NextDouble() * 2.0 - 1.0);
                lp = Mathf.Lerp(lp, white, 0.14f);
                data[i] = klax + lp * Mathf.Exp(-t * 1.3f) * 0.65f;
            }
            var clip = AudioClip.Create("NukeLaunch", samples, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip BuildKlaxonClip()
        {
            const int sr = 44100;
            int samples = Mathf.FloorToInt(sr * 0.55f);
            var data = new float[samples];
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)sr;
                float f = Mathf.Lerp(680f, 940f, (t % 0.27f) / 0.27f);
                data[i] = Mathf.Sin(2f * Mathf.PI * f * t) * 0.35f;
            }
            var clip = AudioClip.Create("TorpedoAlarm", samples, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }
    }
}
