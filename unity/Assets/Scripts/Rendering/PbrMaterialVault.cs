using System.Collections.Generic;
using UnityEngine;

namespace SilentRunning.Rendering
{
    /// <summary>
    /// Generates weathered, gritty, realistic HDRP/Lit PBR Materials with procedural 1024x1024
    /// Albedo, MaskMap (Metallic/AO/Detail/Smoothness), and Tangent-Space Normal Maps
    /// (welded steel plates, vertical rust drips, salt streaks, wet anechoic submarine tiles, and basalt rock),
    /// plus real 2K NASA Planetary HDRP materials.
    /// </summary>
    public static class PbrMaterialVault
    {
        private static readonly Dictionary<string, Material> Cache = new Dictionary<string, Material>();
        private static Shader _hdrpLitShader;
        private static Shader _hdrpUnlitShader;

        private static Shader LitShader
        {
            get
            {
                if (_hdrpLitShader == null)
                    _hdrpLitShader = Shader.Find("HDRP/Lit") ?? Shader.Find("Standard");
                return _hdrpLitShader;
            }
        }

        private static Shader UnlitShader
        {
            get
            {
                if (_hdrpUnlitShader == null)
                    _hdrpUnlitShader = Shader.Find("HDRP/Unlit") ?? Shader.Find("Unlit/Color");
                return _hdrpUnlitShader;
            }
        }

        public static Material GetSubmarineAnechoicHull()
        {
            const string key = "sub_anechoic_wet";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.10f, 0.12f, 0.14f),
                baseBottom: new Color(0.06f, 0.07f, 0.09f),
                rustColor: new Color(0.24f, 0.18f, 0.14f),
                plateCols: 32,
                plateRows: 16,
                metallicBase: 0.25f,
                smoothnessWet: 0.74f,
                smoothnessDry: 0.28f,
                rustAmount: 0.22f,
                seamDepth: 2.2f);
            mat.mainTextureScale = new Vector2(3f, 2f);
            SetTiling(mat, new Vector2(3f, 2f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetWarshipHazeGreySteel()
        {
            const string key = "warship_haze_steel";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.29f, 0.33f, 0.36f),
                baseBottom: new Color(0.18f, 0.08f, 0.07f), // dark anti-fouling red-oxide boot top
                rustColor: new Color(0.38f, 0.16f, 0.08f),
                plateCols: 24,
                plateRows: 10,
                metallicBase: 0.68f,
                smoothnessWet: 0.64f,
                smoothnessDry: 0.26f,
                rustAmount: 0.45f,
                seamDepth: 1.9f);
            SetTiling(mat, new Vector2(4f, 1.5f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetMerchantRustedHull()
        {
            const string key = "merchant_rusted_hull";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.14f, 0.15f, 0.17f),
                baseBottom: new Color(0.32f, 0.10f, 0.08f),
                rustColor: new Color(0.45f, 0.18f, 0.07f),
                plateCols: 20,
                plateRows: 8,
                metallicBase: 0.58f,
                smoothnessWet: 0.55f,
                smoothnessDry: 0.19f,
                rustAmount: 0.65f,
                seamDepth: 2.4f);
            SetTiling(mat, new Vector2(4f, 1.5f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetSuperstructureDeckSteel()
        {
            const string key = "superstructure_steel";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.36f, 0.39f, 0.42f),
                baseBottom: new Color(0.24f, 0.27f, 0.30f),
                rustColor: new Color(0.34f, 0.17f, 0.09f),
                plateCols: 16,
                plateRows: 12,
                metallicBase: 0.55f,
                smoothnessWet: 0.48f,
                smoothnessDry: 0.24f,
                rustAmount: 0.30f,
                seamDepth: 1.5f);
            Cache[key] = mat;
            return mat;
        }

        public static Material GetSpaceGunmetalArmor()
        {
            const string key = "space_gunmetal_armor";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.15f, 0.17f, 0.20f),
                baseBottom: new Color(0.09f, 0.10f, 0.12f),
                rustColor: new Color(0.05f, 0.05f, 0.06f), // micrometeorite & RCS carbon scorch
                plateCols: 20,
                plateRows: 14,
                metallicBase: 0.82f,
                smoothnessWet: 0.58f,
                smoothnessDry: 0.32f,
                rustAmount: 0.38f,
                seamDepth: 2.5f);
            SetTiling(mat, new Vector2(3f, 2f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetSolidMetal(string key, Color color, float metallic, float smoothness, Color? emission = null)
        {
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;
            var mat = new Material(LitShader);
            mat.SetColor("_BaseColor", color);
            mat.SetColor("_Color", color);
            mat.SetFloat("_Metallic", metallic);
            mat.SetFloat("_Smoothness", smoothness);
            if (emission.HasValue)
            {
                mat.EnableKeyword("_EMISSION");
                mat.SetColor("_EmissiveColor", emission.Value);
                mat.SetFloat("_UseEmissiveIntensity", 0f);
            }
            Cache[key] = mat;
            return mat;
        }

        public static Material GetEmissiveUnlit(string key, Color hdrColor)
        {
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;
            var mat = new Material(UnlitShader);
            mat.SetColor("_UnlitColor", hdrColor);
            mat.SetColor("_Color", hdrColor);
            mat.SetColor("_EmissiveColor", hdrColor);
            Cache[key] = mat;
            return mat;
        }

        public static Material GetFjordCoastlineRock()
        {
            const string key = "fjord_coastline_rock";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            const int size = 512;
            var albedo = new Texture2D(size, size, TextureFormat.RGBA32, true);
            var mask = new Texture2D(size, size, TextureFormat.RGBA32, true, true);
            var height = new float[size, size];

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float u = x / (float)size;
                    float v = y / (float)size;
                    float n1 = Mathf.PerlinNoise(u * 12f + 1.3f, v * 12f + 4.7f);
                    float n2 = Mathf.PerlinNoise(u * 36f + 8.1f, v * 36f + 2.4f) * 0.45f;
                    float n3 = Mathf.PerlinNoise(u * 96f, v * 96f) * 0.2f;
                    float crag = Mathf.Clamp01((n1 + n2 + n3) / 1.65f);
                    height[x, y] = crag;

                    Color basalt = Color.Lerp(new Color(0.11f, 0.12f, 0.13f), new Color(0.24f, 0.26f, 0.27f), crag);
                    Color tundra = new Color(0.16f, 0.20f, 0.15f);
                    float mossMask = Mathf.SmoothStep(0.45f, 0.72f, n1) * 0.45f;
                    Color c = Color.Lerp(basalt, tundra, mossMask);
                    albedo.SetPixel(x, y, c);

                    float ao = Mathf.Lerp(0.45f, 1.0f, crag);
                    float smooth = Mathf.Lerp(0.14f, 0.36f, 1f - crag);
                    mask.SetPixel(x, y, new Color(0.04f, ao, 0.5f, smooth));
                }
            }
            albedo.Apply(true);
            mask.Apply(true);
            var normal = BuildNormalMapFromHeight(height, size, 3.4f);

            var mat = new Material(LitShader);
            mat.SetTexture("_BaseColorMap", albedo);
            mat.SetTexture("_MaskMap", mask);
            mat.SetTexture("_NormalMap", normal);
            mat.EnableKeyword("_NORMALMAP");
            mat.EnableKeyword("_MASKMAP");
            mat.SetFloat("_NormalScale", 1.35f);
            SetTiling(mat, new Vector2(22f, 10f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetPlanetMaterial(string texName, Color tint, bool isEarth = false)
        {
            string key = "planet_" + texName;
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = new Material(LitShader);
            var tex = Resources.Load<Texture2D>("Textures/Planets/" + texName);
            if (tex != null)
            {
                mat.SetTexture("_BaseColorMap", tex);
                mat.SetTexture("_MainTex", tex);
            }
            mat.SetColor("_BaseColor", tint);
            mat.SetFloat("_Metallic", 0.02f);
            mat.SetFloat("_Smoothness", isEarth ? 0.38f : 0.22f);

            if (isEarth)
            {
                var norm = Resources.Load<Texture2D>("Textures/Planets/earth_normal_2048");
                var lights = Resources.Load<Texture2D>("Textures/Planets/earth_lights_2048");
                if (norm != null)
                {
                    mat.SetTexture("_NormalMap", norm);
                    mat.EnableKeyword("_NORMALMAP");
                }
                if (lights != null)
                {
                    mat.SetTexture("_EmissiveColorMap", lights);
                    mat.SetColor("_EmissiveColor", new Color(1.6f, 1.15f, 0.55f));
                }
            }

            Cache[key] = mat;
            return mat;
        }

        public static Material GetMilkyWayUnlit()
        {
            const string key = "milky_way_sky";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = new Material(UnlitShader);
            var tex = Resources.Load<Texture2D>("Textures/Planets/2k_stars_milky_way");
            if (tex != null)
            {
                mat.SetTexture("_UnlitColorMap", tex);
                mat.SetTexture("_MainTex", tex);
            }
            mat.SetColor("_UnlitColor", new Color(0.55f, 0.58f, 0.65f));
            Cache[key] = mat;
            return mat;
        }

        private static Material CreateHdrpWeatheredHullMaterial(
            Color baseTop,
            Color baseBottom,
            Color rustColor,
            int plateCols,
            int plateRows,
            float metallicBase,
            float smoothnessWet,
            float smoothnessDry,
            float rustAmount,
            float seamDepth)
        {
            const int size = 512;
            var albedo = new Texture2D(size, size, TextureFormat.RGBA32, true);
            var mask = new Texture2D(size, size, TextureFormat.RGBA32, true, true);
            var height = new float[size, size];

            for (int y = 0; y < size; y++)
            {
                float v = y / (float)size;
                for (int x = 0; x < size; x++)
                {
                    float u = x / (float)size;

                    // Staggered welded steel / anechoic rubber plate seams
                    int row = Mathf.FloorToInt(v * plateRows);
                    float stagger = (row % 2) * 0.5f;
                    float cellX = Mathf.Repeat(u * plateCols + stagger, 1f);
                    float cellY = Mathf.Repeat(v * plateRows, 1f);

                    bool isSeam = cellX < 0.045f || cellY < 0.065f;
                    float plateJitter = Mathf.PerlinNoise(Mathf.Floor(u * plateCols + stagger) * 3.7f, row * 5.3f) * 0.08f - 0.04f;

                    // Vertical rust & salt-grime streaks running down from deck & waterline
                    float streakNoise = Mathf.PerlinNoise(u * 28f + 2.1f, v * 5.5f + 7.4f);
                    float microGrit = Mathf.PerlinNoise(u * 85f, v * 85f);
                    float waterlineBand = Mathf.Exp(-Mathf.Pow((v - 0.36f) * 6.5f, 2f));
                    float rustFactor = Mathf.Clamp01((streakNoise * 0.85f + waterlineBand * 0.55f - (1f - rustAmount)) * 1.65f);

                    Color baseHull = v < 0.34f
                        ? Color.Lerp(baseBottom, baseTop, Mathf.SmoothStep(0.28f, 0.38f, v))
                        : baseTop;
                    baseHull *= 1f + plateJitter + (microGrit - 0.5f) * 0.12f;

                    if (isSeam) baseHull *= 0.62f;

                    Color finalAlbedo = Color.Lerp(baseHull, rustColor, rustFactor);
                    // Subtle pale salt crust near waterline
                    float salt = Mathf.Clamp01(waterlineBand * microGrit - 0.35f) * 0.25f;
                    finalAlbedo = Color.Lerp(finalAlbedo, new Color(0.62f, 0.65f, 0.66f), salt);
                    albedo.SetPixel(x, y, finalAlbedo);

                    float h = 0.5f + plateJitter * 1.5f + (microGrit - 0.5f) * 0.18f - (isSeam ? 0.38f : 0f) - rustFactor * 0.15f;
                    height[x, y] = h;

                    float metallic = Mathf.Clamp01(metallicBase * (1f - rustFactor * 0.75f));
                    float ao = isSeam ? 0.42f : Mathf.Lerp(0.95f, 0.72f, rustFactor);
                    float wetMask = Mathf.Clamp01(1f - v * 1.15f + microGrit * 0.25f);
                    float smoothness = Mathf.Lerp(smoothnessDry, smoothnessWet, wetMask) * (1f - rustFactor * 0.65f);
                    mask.SetPixel(x, y, new Color(metallic, ao, 0.5f, Mathf.Clamp01(smoothness)));
                }
            }

            albedo.wrapMode = TextureWrapMode.Repeat;
            mask.wrapMode = TextureWrapMode.Repeat;
            albedo.Apply(true);
            mask.Apply(true);

            var normal = BuildNormalMapFromHeight(height, size, seamDepth);
            normal.wrapMode = TextureWrapMode.Repeat;

            var mat = new Material(LitShader);
            mat.SetTexture("_BaseColorMap", albedo);
            mat.SetTexture("_MainTex", albedo);
            mat.SetTexture("_MaskMap", mask);
            mat.SetTexture("_NormalMap", normal);
            mat.EnableKeyword("_NORMALMAP");
            mat.EnableKeyword("_MASKMAP");
            mat.SetFloat("_NormalScale", 1.25f);
            return mat;
        }

        private static Texture2D BuildNormalMapFromHeight(float[,] h, int size, float strength)
        {
            // Note: Procedural Texture2D normal map used directly in HDRP _NormalMap slot
            var norm = new Texture2D(size, size, TextureFormat.RGBA32, true, true);
            for (int y = 0; y < size; y++)
            {
                int ym = (y - 1 + size) % size;
                int yp = (y + 1) % size;
                for (int x = 0; x < size; x++)
                {
                    int xm = (x - 1 + size) % size;
                    int xp = (x + 1) % size;
                    float dx = (h[xp, y] - h[xm, y]) * strength;
                    float dy = (h[x, yp] - h[x, ym]) * strength;
                    Vector3 n = new Vector3(-dx, -dy, 1f).normalized;
                    // Pack normal for Unity normal map sampling (AG / RGB standard)
                    norm.SetPixel(x, y, new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f));
                }
            }
            norm.Apply(true);
            return norm;
        }

        private static void SetTiling(Material mat, Vector2 tiling)
        {
            mat.mainTextureScale = tiling;
            if (mat.HasProperty("_BaseColorMap"))
                mat.SetTextureScale("_BaseColorMap", tiling);
            if (mat.HasProperty("_MaskMap"))
                mat.SetTextureScale("_MaskMap", tiling);
            if (mat.HasProperty("_NormalMap"))
                mat.SetTextureScale("_NormalMap", tiling);
        }
    }
}
