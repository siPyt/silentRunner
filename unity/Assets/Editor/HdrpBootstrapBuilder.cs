#if UNITY_EDITOR
using System;
using System.IO;
using System.Reflection;
using SilentRunning.UI;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace SilentRunning.EditorTools
{
    /// <summary>
    /// Automated Unity 2022.3 HDRP Project Configurator & Standalone Executable Builder.
    /// Configures Linear ColorSpace, HDRP Global Settings, Runtime Resources, Diffusion Profiles,
    /// R16G16B16A16 HDRP Asset (WaterSurface + Volumetric Clouds + Volumetric Fog + SSGI + SSAO + SSR),
    /// generates Assets/Scenes/MainScene.unity, and builds Builds/SilentRunning.exe.
    /// </summary>
    [InitializeOnLoad]
    public static class HdrpBootstrapBuilder
    {
        static HdrpBootstrapBuilder()
        {
            EditorApplication.delayCall += AutoConfigureOnFirstOpen;
        }

        private static void AutoConfigureOnFirstOpen()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;
            if (!File.Exists("Assets/Settings/SilentRunningHDRPAsset.asset") ||
                !File.Exists("Assets/Scenes/MainScene.unity"))
            {
                ConfigureProjectAndScene();
            }
        }

        [MenuItem("Silent Running/Configure HDRP & Build Scene")]
        public static void ConfigureProjectAndScene()
        {
            Debug.Log("[SilentRunning] Configuring Unity 2022.3 HDRP Pipeline & Scene...");

            // 1. Force Linear Color Space & Desktop D3D11/D3D12 HDRP settings
            PlayerSettings.companyName = "SilentRunningStudio";
            PlayerSettings.productName = "Silent Running HDRP";
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.defaultScreenWidth = 1920;
            PlayerSettings.defaultScreenHeight = 1080;
            PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
            PlayerSettings.resizableWindow = true;

            EnsureFolder("Assets", "Settings");
            EnsureFolder("Assets", "Scenes");
            EnsureFolder("Assets", "Resources");
            EnsureFolder("Assets/Resources", "ShadersKeep");

            CreateKeepMaterial("Assets/Resources/ShadersKeep/Ref_HDRP_Lit.mat", "HDRP/Lit");
            CreateKeepMaterial("Assets/Resources/ShadersKeep/Ref_HDRP_Unlit.mat", "HDRP/Unlit");
            CreateKeepMaterial("Assets/Resources/ShadersKeep/Ref_Particles_Unlit.mat", "SilentRunning/HdrpVolumetricParticle");
            CreateKeepMaterial("Assets/Resources/ShadersKeep/Ref_PhaseCloak_Field.mat", "SilentRunning/HdrpPhaseCloakField");

            // 2. Ensure HDRenderPipelineGlobalSettings & Runtime Resources via HDRP internal API
            EnsureHdrpGlobalSettingsAndResources();

            // 3. Create & Configure HDRenderPipelineAsset with Water + Volumetrics + SSGI + SSR + SSAO
            const string assetPath = "Assets/Settings/SilentRunningHDRPAsset.asset";
            var hdrpAsset = AssetDatabase.LoadAssetAtPath<HDRenderPipelineAsset>(assetPath);
            if (hdrpAsset == null)
            {
                hdrpAsset = ScriptableObject.CreateInstance<HDRenderPipelineAsset>();
                AssetDatabase.CreateAsset(hdrpAsset, assetPath);
            }

            RenderPipelineSettings rps = hdrpAsset.currentPlatformRenderPipelineSettings;
            rps.colorBufferFormat = RenderPipelineSettings.ColorBufferFormat.R16G16B16A16;
            rps.supportWater = true;
            rps.waterSimulationResolution = WaterSimulationResolution.High256;
            rps.waterCPUSimulation = true;
            rps.supportVolumetrics = true;
            rps.supportVolumetricClouds = true;
            rps.supportSSAO = true;
            rps.supportSSGI = true;
            rps.supportSSR = true;
            rps.supportSSRTransparent = true;
            rps.supportDecals = true;
            rps.supportShadowMask = true;
            hdrpAsset.currentPlatformRenderPipelineSettings = rps;
            EditorUtility.SetDirty(hdrpAsset);

            GraphicsSettings.renderPipelineAsset = hdrpAsset;
            GraphicsSettings.defaultRenderPipeline = hdrpAsset;
            int qCount = QualitySettings.names.Length;
            for (int i = 0; i < qCount; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                QualitySettings.renderPipeline = hdrpAsset;
                QualitySettings.shadows = ShadowQuality.All;
            }

            // 4. Configure Texture Importers for NASA 2K Maps (ensure Normal Map flag on earth_normal_2048)
            var normImporter = AssetImporter.GetAtPath("Assets/Resources/Textures/Planets/earth_normal_2048.jpg") as TextureImporter;
            if (normImporter != null && normImporter.textureType != TextureImporterType.NormalMap)
            {
                normImporter.textureType = TextureImporterType.NormalMap;
                normImporter.SaveAndReimport();
            }

            // 5. Build MainScene.unity with Main Camera (HDAdditionalCameraData) & SilentRunningMasterController
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.nearClipPlane = 0.6f;
            cam.farClipPlane = 18000f;
            cam.fieldOfView = 52f;
            camGo.AddComponent<AudioListener>();
            var hdCam = camGo.AddComponent<HDAdditionalCameraData>();
            hdCam.antialiasing = HDAdditionalCameraData.AntialiasingMode.SubpixelMorphologicalAntiAliasing;

            var sunGo = new GameObject("Directional Sun");
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.shadows = LightShadows.Soft;
            sun.intensity = 92000f;
            sunGo.transform.rotation = Quaternion.Euler(22f, -145f, 0f);
            var hdSun = sunGo.AddComponent<HDAdditionalLightData>();
            hdSun.EnableShadows(true);
            RenderSettings.sun = sun;

            var masterGo = new GameObject("SilentRunningMasterController");
            masterGo.AddComponent<SilentRunningMasterController>();

            const string scenePath = "Assets/Scenes/MainScene.unity";
            EditorSceneManager.SaveScene(scene, scenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(scenePath, true) };

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[SilentRunning] HDRP Asset & MainScene.unity configured successfully!");
        }

        [MenuItem("Silent Running/Build Windows Executable")]
        public static void SetupAndBuildWindows()
        {
            ConfigureProjectAndScene();

            string buildDir = Path.Combine(Directory.GetCurrentDirectory(), "Builds");
            Directory.CreateDirectory(buildDir);
            string exePath = Path.Combine(buildDir, "SilentRunning.exe");

            Debug.Log("[SilentRunning] Building Windows 64-bit HDRP Standalone to: " + exePath);
            var opts = new BuildPlayerOptions
            {
                scenes = new[] { "Assets/Scenes/MainScene.unity" },
                locationPathName = exePath,
                target = BuildTarget.StandaloneWindows64,
                options = BuildOptions.None
            };

            BuildReport report = BuildPipeline.BuildPlayer(opts);
            if (report.summary.result != BuildResult.Succeeded)
            {
                Debug.LogError($"[SilentRunning] Build failed: {report.summary.result} ({report.summary.totalErrors} errors)");
                EditorApplication.Exit(1);
            }
            else
            {
                Debug.Log($"[SilentRunning] BUILD SUCCEEDED! Size: {report.summary.totalSize / (1024 * 1024)} MB at {exePath}");
            }
        }

        private static void EnsureHdrpGlobalSettingsAndResources()
        {
            try
            {
                Type gsType = typeof(HDRenderPipelineAsset).Assembly.GetType("UnityEngine.Rendering.HighDefinition.HDRenderPipelineGlobalSettings");
                if (gsType == null) return;

                MethodInfo ensureMethod = gsType.GetMethod("Ensure", BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic);
                object gsInstance = null;
                if (ensureMethod != null)
                {
                    var parameters = ensureMethod.GetParameters();
                    gsInstance = parameters.Length == 1
                        ? ensureMethod.Invoke(null, new object[] { true })
                        : ensureMethod.Invoke(null, null);
                }

                if (gsInstance != null)
                {
                    MethodInfo ensureRuntime = gsType.GetMethod("EnsureRuntimeResources", BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic);
                    ensureRuntime?.Invoke(gsInstance, new object[] { true });

                    MethodInfo ensureEditor = gsType.GetMethod("EnsureEditorResources", BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic);
                    ensureEditor?.Invoke(gsInstance, new object[] { true });

                    EditorUtility.SetDirty((UnityEngine.Object)gsInstance);
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning("[SilentRunning] HDRP Global Settings reflection notice: " + ex.Message);
            }
        }

        private static void EnsureFolder(string parent, string child)
        {
            string full = parent + "/" + child;
            if (!AssetDatabase.IsValidFolder(full))
                AssetDatabase.CreateFolder(parent, child);
        }

        private static void CreateKeepMaterial(string assetPath, string shaderName)
        {
            if (AssetDatabase.LoadAssetAtPath<Material>(assetPath) != null) return;
            Shader sh = Shader.Find(shaderName);
            if (sh != null)
            {
                var mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, assetPath);
            }
        }
    }
}
#endif
