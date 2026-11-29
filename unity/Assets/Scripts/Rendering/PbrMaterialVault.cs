using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace SilentRunning.Rendering
{
    /// <summary>
    /// Pinnacle Procedural 2K HDRP/Lit PBR Material & FBM Particle Texture Generator:
    /// - Hero Submarine 2048x1024 Anechoic Rubber Tile PBR (39,000 micro-tiles, missing/patched tiles,
    ///   bio-fouling & salt waterline crust, limber-hole runoff streaks, wet specular film)
    /// - Hero Sleek Spacecraft 2048x1024 Battle-Scarred Tungsten/Titanium Stealth Armor PBR
    ///   (interlocking stealth panels, metallic chine edge-wear, RCS carbon soot plumes, micrometeorite pitting)
    /// - Weathered Cold-War Warship Haze-Grey & Rusted Red-Oxide Merchant Steel PBR
    /// - Soft 4-Octave FBM Volumetric Smoke / Fire / Spray Particle Textures (zero hard edges)
    /// </summary>
    public static class PbrMaterialVault
    {
        private static readonly Dictionary<string, Material> Cache = new Dictionary<string, Material>();
        private static Shader _hdrpLitShader;
        private static Shader _hdrpUnlitShader;
        private static Texture2D _softFbmPuffTex;

        public static Shader LitShader
        {
            get
            {
                if (_hdrpLitShader == null)
                {
                    var keep = Resources.Load<Material>("ShadersKeep/Ref_HDRP_Lit");
                    _hdrpLitShader = keep != null ? keep.shader : (Shader.Find("HDRP/Lit") ?? Shader.Find("Standard"));
                }
                return _hdrpLitShader;
            }
        }

        public static Shader UnlitShader
        {
            get
            {
                if (_hdrpUnlitShader == null)
                {
                    var keep = Resources.Load<Material>("ShadersKeep/Ref_HDRP_Unlit");
                    _hdrpUnlitShader = keep != null ? keep.shader : (Shader.Find("HDRP/Unlit") ?? Shader.Find("Unlit/Color"));
                }
                return _hdrpUnlitShader;
            }
        }

        /// <summary>
        /// Generates a soft 4-octave FBM billowing cloud sprite texture for GPU ParticleSystems
        /// (explosions, oily black ship smoke, mushroom clouds, ocean spray, rocket plumes).
        /// </summary>
        public static Texture2D GetSoftFbmParticleTexture()
        {
            if (_softFbmPuffTex != null) return _softFbmPuffTex;
            const int size = 256;
            _softFbmPuffTex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            _softFbmPuffTex.wrapMode = TextureWrapMode.Clamp;

            for (int y = 0; y < size; y++)
            {
                float ny = (y / (float)(size - 1)) * 2f - 1f;
                for (int x = 0; x < size; x++)
                {
                    float nx = (x / (float)(size - 1)) * 2f - 1f;
                    float r = Mathf.Sqrt(nx * nx + ny * ny);
                    if (r >= 1f)
                    {
                        _softFbmPuffTex.SetPixel(x, y, Color.clear);
                        continue;
                    }

                    float fbm = Fbm(nx * 2.4f + 3.1f, ny * 2.4f + 7.2f, 4);
                    float detail = Fbm(nx * 5.8f + 9.4f, ny * 5.8f + 1.8f, 3);
                    float radial = Mathf.SmoothStep(1f, 0.18f, r + (fbm - 0.5f) * 0.42f);
                    float lum = Mathf.Lerp(0.58f, 1.0f, detail * (1f - r * 0.4f));
                    float alpha = Mathf.Clamp01(radial * (0.45f + fbm * 0.75f));
                    _softFbmPuffTex.SetPixel(x, y, new Color(lum, lum, lum, alpha));
                }
            }
            _softFbmPuffTex.Apply(true);
            return _softFbmPuffTex;
        }

        public static Material GetParticleBillboardMaterial(string key, bool additive)
        {
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var keepPart = Resources.Load<Material>("ShadersKeep/Ref_Particles_Unlit");
            Shader sh = keepPart != null
                ? keepPart.shader
                : (Resources.Load<Shader>("Shaders/HdrpVolumetricParticle")
                   ?? Shader.Find("SilentRunning/HdrpVolumetricParticle")
                   ?? UnlitShader);

            var mat = new Material(sh) { enableInstancing = true };
            var fbmTex = GetSoftFbmParticleTexture();
            mat.mainTexture = fbmTex;
            if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", fbmTex);
            if (mat.HasProperty("_UnlitColorMap")) mat.SetTexture("_UnlitColorMap", fbmTex);
            if (mat.HasProperty("_HdrIntensity")) mat.SetFloat("_HdrIntensity", additive ? 2.6f : 1.0f);
            if (mat.HasProperty("_Turbulence")) mat.SetFloat("_Turbulence", additive ? 0.55f : 0.42f);

            mat.SetFloat("_SrcBlend", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
            mat.SetFloat("_DstBlend", (float)(additive ? UnityEngine.Rendering.BlendMode.One : UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha));
            mat.renderQueue = additive ? 3050 : 3000;

            Cache[key] = mat;
            return mat;
        }

        public static Material CreateTransparentShockwaveMaterial(Color col)
        {
            var mat = new Material(UnlitShader);
            HDMaterial.SetSurfaceType(mat, true);
            mat.SetFloat("_BlendMode", 0f); // Alpha blend
            mat.SetColor("_UnlitColor", new Color(col.r, col.g, col.b, col.a));
            mat.SetColor("_EmissiveColor", new Color(col.r, col.g, col.b, 1f));
            mat.SetFloat("_UseEmissiveIntensity", 0f);
            mat.SetFloat("_EmissiveExposureWeight", 0f);
            HDMaterial.ValidateMaterial(mat);
            return mat;
        }

        /// <summary>
        /// 2048x1024 Hero Submarine Anechoic Rubber Tile PBR Material:
        /// - Individual rubber acoustic tiles with recessed seam normals
        /// - Occasional missing/patched grey primer tiles (real returning-from-patrol weathering!)
        /// - Salt-crust & greenish bio-fouling scum band near waterline + limber hole streaks
        /// - High wet-film smoothness on awash upper casing vs. matte salt/rubber
        /// </summary>
        public static Material GetSubmarineAnechoicHull()
        {
            const string key = "hero_sub_anechoic_2k";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            const int w = 2048;
            const int h = 1024;
            var albedo = new Texture2D(w, h, TextureFormat.RGBA32, true);
            var mask = new Texture2D(w, h, TextureFormat.RGBA32, true, true);
            var albedoPx = new Color[w * h];
            var maskPx = new Color[w * h];
            var height = new float[w * h];

            const int cols = 80;
            const int rows = 34;

            for (int y = 0; y < h; y++)
            {
                float v = y / (float)h;
                int row = Mathf.FloorToInt(v * rows);
                float stagger = (row % 2) * 0.5f;
                int rowOff = y * w;

                for (int x = 0; x < w; x++)
                {
                    float u = x / (float)w;
                    float tileU = u * cols + stagger;
                    int colIdx = Mathf.FloorToInt(tileU);
                    float cx = tileU - colIdx;
                    float cy = v * rows - row;

                    bool seam = cx < 0.055f || cy < 0.075f;
                    float tileHash = Hash21(colIdx, row);
                    bool missingTile = tileHash > 0.965f; // Realistic missing anechoic tile exposing primer steel!
                    bool patchedTile = !missingTile && tileHash < 0.048f;

                    float grit = Fbm(u * 42f, v * 24f, 3);
                    float runoff = Fbm(u * 56f + 4.1f, v * 5.5f, 3);

                    // Base charcoal-black rubber vs exposed anti-corrosion red/grey primer under missing tile
                    Color c = new Color(0.058f, 0.065f, 0.074f, 1f);
                    if (patchedTile) c = new Color(0.098f, 0.108f, 0.120f, 1f);
                    if (missingTile) c = new Color(0.24f, 0.14f, 0.12f, 1f);

                    c *= 0.88f + tileHash * 0.16f + (grit - 0.5f) * 0.15f;

                    // Waterline salt crust & olive-brown marine algae fouling band around v = 0.50 & 0.0
                    float wlDist = Mathf.Min(Mathf.Abs(v - 0.5f), Mathf.Min(v, 1f - v));
                    float scumBand = Mathf.Exp(-wlDist * 18f) * grit;
                    c = Color.Lerp(c, new Color(0.15f, 0.18f, 0.13f, 1f), Mathf.Clamp01(scumBand * 0.58f));
                    c = Color.Lerp(c, new Color(0.54f, 0.57f, 0.58f, 1f), Mathf.Clamp01((scumBand - 0.35f) * 0.55f));

                    // Limber-hole vertical rust/salt streaks
                    float limber = Mathf.Pow(Mathf.Max(0f, Mathf.Sin(u * Mathf.PI * 28f)), 18f) * runoff;
                    c = Color.Lerp(c, new Color(0.29f, 0.21f, 0.16f, 1f), limber * 0.45f);

                    // Recessed free-flooding ballast limber vent slots along port & stbd casing chines (v near 0.0 & 0.5)
                    bool chineBand = Mathf.Min(Mathf.Abs(v - 0.5f), Mathf.Min(v, 1f - v)) < 0.016f;
                    float slotPhase = Mathf.Repeat(u * 46f, 1f);
                    bool limberSlot = chineBand && u > 0.16f && u < 0.84f && slotPhase > 0.22f && slotPhase < 0.78f;

                    // Dashed weathered-white dorsal non-skid walkway stripes along top spine (v near 0.25)
                    bool dorsalStripe = Mathf.Abs(Mathf.Abs(v - 0.25f) - 0.018f) < 0.0035f &&
                                        u > 0.20f && u < 0.82f && Mathf.Repeat(u * 64f, 1f) < 0.62f;

                    // Sacrificial zinc anodes near stern
                    bool zincAnode = !seam && u > 0.10f && u < 0.18f && tileHash > 0.91f && tileHash <= 0.965f;

                    if (dorsalStripe) c = Color.Lerp(c, new Color(0.76f, 0.79f, 0.81f, 1f), 0.58f + grit * 0.28f);
                    if (zincAnode) c = new Color(0.52f, 0.56f, 0.60f, 1f);
                    if (limberSlot) c = new Color(0.012f, 0.015f, 0.018f, 1f);
                    else if (seam && !missingTile) c *= 0.45f;

                    c.a = 1f;
                    int idx = rowOff + x;
                    albedoPx[idx] = c;

                    float hVal = limberSlot ? 0.04f : (zincAnode ? 0.82f : (missingTile ? 0.16f : (seam ? 0.22f : 0.64f + (tileHash - 0.5f) * 0.08f + (grit - 0.5f) * 0.12f)));
                    height[idx] = hVal;

                    float metallic = zincAnode ? 0.92f : (missingTile ? 0.72f : 0.10f);
                    float ao = limberSlot ? 0.12f : (seam || missingTile ? 0.34f : Mathf.Lerp(0.95f, 0.68f, scumBand));
                    float wetSheen = limberSlot ? 0.10f : Mathf.Lerp(0.28f, 0.82f, Mathf.Clamp01(grit * 1.15f - scumBand * 0.6f));
                    maskPx[idx] = new Color(metallic, ao, 0.5f, wetSheen);
                }
            }

            albedo.wrapMode = TextureWrapMode.Repeat;
            mask.wrapMode = TextureWrapMode.Repeat;
            albedo.SetPixels(albedoPx);
            mask.SetPixels(maskPx);
            albedo.Apply(true);
            mask.Apply(true);
            var normal = BuildNormalMapFlat(height, w, h, 3.0f);

            var mat = new Material(LitShader);
            mat.SetTexture("_BaseColorMap", albedo);
            mat.SetTexture("_MainTex", albedo);
            mat.SetTexture("_MaskMap", mask);
            mat.SetTexture("_NormalMap", normal);
            mat.SetFloat("_NormalScale", 1.35f);
            SetTiling(mat, new Vector2(2.5f, 1.5f));
            HDMaterial.ValidateMaterial(mat);
            Cache[key] = mat;
            return mat;
        }

        /// <summary>
        /// 2048x1024 Sleek, Gritty Hard-Sci-Fi Spacecraft Stealth Armor PBR:
        /// - Interlocking dark carbon-tungsten & gunmetal stealth plates
        /// - Bare-metal silver edge wear along panel bevels (metallic 0.94, high smoothness)
        /// - Black RCS thruster carbon soot streaks & micrometeorite thermal scoring
        /// </summary>
        public static Material GetSpaceGunmetalArmor()
        {
            const string key = "hero_space_stealth_armor_2k";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            const int w = 2048;
            const int h = 1024;
            var albedo = new Texture2D(w, h, TextureFormat.RGBA32, true);
            var mask = new Texture2D(w, h, TextureFormat.RGBA32, true, true);
            var albedoPx = new Color[w * h];
            var maskPx = new Color[w * h];
            var height = new float[w * h];

            const int cols = 32;
            const int rows = 18;

            for (int y = 0; y < h; y++)
            {
                float v = y / (float)h;
                int row = Mathf.FloorToInt(v * rows);
                float stagger = (row % 3) * 0.33f;
                int rowOff = y * w;

                for (int x = 0; x < w; x++)
                {
                    float u = x / (float)w;
                    float pu = u * cols + stagger;
                    int colIdx = Mathf.FloorToInt(pu);
                    float cx = pu - colIdx;
                    float cy = v * rows - row;

                    bool seam = cx < 0.036f || cy < 0.052f;
                    bool edgeBevel = !seam && (cx < 0.082f || cx > 0.955f || cy < 0.105f || cy > 0.935f);
                    float panelRand = Hash21(colIdx * 3 + 7, row * 5 + 11);

                    float microScratch = Fbm(u * 28f, v * 520f, 3);
                    float gougeNoise = Fbm(u * 185f + v * 55f, v * 240f - u * 40f, 2);
                    float sootStreak = Fbm(u * 13f + 2.2f, v * 32f, 4);

                    // Physically accurate high-F0 rolled gunmetal & brushed titanium alloy plates!
                    Color alloyPlate = panelRand > 0.84f
                        ? new Color(0.62f, 0.65f, 0.70f, 1f) // Raw replacement brushed titanium
                        : panelRand < 0.24f
                            ? new Color(0.27f, 0.30f, 0.34f, 1f) // Carburized dark tungsten armor
                            : new Color(0.41f, 0.44f, 0.49f, 1f); // Cold-rolled gunmetal steel

                    alloyPlate *= 0.90f + (microScratch - 0.5f) * 0.24f;

                    // Bare silver-chrome shrapnel scratches & edge-chipping along stealth bevels!
                    float gouge = gougeNoise > 0.74f ? Mathf.Clamp01((gougeNoise - 0.74f) * 4.5f) : 0f;
                    float edgeWear = Mathf.Clamp01((edgeBevel ? Mathf.Clamp01((microScratch - 0.42f) * 3.0f) : 0f) + gouge);
                    Color c = Color.Lerp(alloyPlate, new Color(0.84f, 0.87f, 0.92f, 1f), edgeWear);

                    // Bimodal carbon RCS soot & plasma scorch streaks (dielectric matte black ONLY in soot plumes!)
                    float sootMask = Mathf.Clamp01((sootStreak - 0.62f) * 3.0f);
                    float soot = sootMask * sootMask * 0.85f;
                    c = Color.Lerp(c, new Color(0.032f, 0.032f, 0.038f, 1f), soot);

                    // Diagonal ochre/amber hazard chevron stencil on maintenance panels
                    if (panelRand > 0.93f && cy > 0.36f && cy < 0.58f && cx > 0.18f && cx < 0.82f)
                    {
                        float chev = Mathf.Repeat(cx * 14f + cy * 6f, 1f) < 0.55f ? 1f : 0.15f;
                        c = Color.Lerp(c, new Color(0.68f, 0.42f, 0.09f, 1f), 0.68f * chev * (1f - soot));
                    }

                    // Flush titanium rivet rows + hypervelocity micrometeorite impact craters
                    bool rivetRow = !seam && (Mathf.Abs(cx - 0.07f) < 0.012f || Mathf.Abs(cx - 0.965f) < 0.012f) && Mathf.Repeat(cy * 8f, 1f) < 0.28f;
                    float pitSeed = Hash21(Mathf.FloorToInt(u * 96f), Mathf.FloorToInt(v * 48f));
                    float pitDist = Vector2.Distance(new Vector2(Mathf.Repeat(u * 96f, 1f), Mathf.Repeat(v * 48f, 1f)), new Vector2(0.5f, 0.5f));
                    bool microPit = pitSeed > 0.985f && pitDist < 0.28f;
                    bool pitRim = pitSeed > 0.985f && pitDist >= 0.28f && pitDist < 0.42f;

                    if (rivetRow || pitRim) c = Color.Lerp(c, new Color(0.66f, 0.70f, 0.75f, 1f), 0.58f);
                    if (microPit) c *= 0.25f;

                    if (seam) c *= 0.32f;
                    c.a = 1f;
                    int idx = rowOff + x;
                    albedoPx[idx] = c;

                    height[idx] = microPit ? 0.08f : ((pitRim || rivetRow) ? 0.84f : (seam ? 0.14f : 0.66f + (panelRand - 0.5f) * 0.12f + (microScratch - 0.5f) * 0.11f));

                    float metallic = seam ? 0.20f : Mathf.Clamp01(((rivetRow || pitRim) ? 0.99f : Mathf.Lerp(0.92f, 0.99f, edgeWear)) * (1f - soot * 0.90f));
                    float ao = microPit ? 0.18f : (seam ? 0.24f : Mathf.Lerp(0.98f, 0.68f, soot));
                    float smooth = Mathf.Clamp01((microPit ? 0.12f : Mathf.Lerp(0.66f, 0.89f, edgeWear + (microScratch - 0.5f) * 0.25f)) * (1f - soot * 0.82f));
                    maskPx[idx] = new Color(metallic, ao, 0.5f, smooth);
                }
            }

            albedo.wrapMode = TextureWrapMode.Repeat;
            mask.wrapMode = TextureWrapMode.Repeat;
            albedo.SetPixels(albedoPx);
            mask.SetPixels(maskPx);
            albedo.Apply(true);
            mask.Apply(true);
            var normal = BuildNormalMapFlat(height, w, h, 3.2f);

            var mat = new Material(LitShader);
            mat.SetTexture("_BaseColorMap", albedo);
            mat.SetTexture("_MainTex", albedo);
            mat.SetTexture("_MaskMap", mask);
            mat.SetTexture("_NormalMap", normal);
            mat.SetFloat("_NormalScale", 1.4f);
            SetTiling(mat, new Vector2(2.5f, 1.5f));
            HDMaterial.ValidateMaterial(mat);
            Cache[key] = mat;
            return mat;
        }

        public static Material GetWarshipHazeGreySteel()
        {
            const string key = "warship_haze_steel";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.26f, 0.30f, 0.33f),
                baseBottom: new Color(0.17f, 0.07f, 0.06f),
                rustColor: new Color(0.36f, 0.15f, 0.07f),
                plateCols: 28,
                plateRows: 12,
                metallicBase: 0.68f,
                smoothnessWet: 0.66f,
                smoothnessDry: 0.24f,
                rustAmount: 0.46f,
                seamDepth: 2.1f);
            SetTiling(mat, new Vector2(4f, 1.5f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetMerchantRustedHull()
        {
            const string key = "merchant_rusted_hull";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.12f, 0.13f, 0.15f),
                baseBottom: new Color(0.30f, 0.09f, 0.07f),
                rustColor: new Color(0.44f, 0.17f, 0.06f),
                plateCols: 24,
                plateRows: 10,
                metallicBase: 0.58f,
                smoothnessWet: 0.56f,
                smoothnessDry: 0.18f,
                rustAmount: 0.68f,
                seamDepth: 2.5f);
            SetTiling(mat, new Vector2(4f, 1.5f));
            Cache[key] = mat;
            return mat;
        }

        public static Material GetSuperstructureDeckSteel()
        {
            const string key = "superstructure_steel";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = CreateHdrpWeatheredHullMaterial(
                baseTop: new Color(0.32f, 0.35f, 0.38f),
                baseBottom: new Color(0.22f, 0.25f, 0.28f),
                rustColor: new Color(0.32f, 0.16f, 0.08f),
                plateCols: 18,
                plateRows: 12,
                metallicBase: 0.56f,
                smoothnessWet: 0.46f,
                smoothnessDry: 0.22f,
                rustAmount: 0.32f,
                seamDepth: 1.6f);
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
                mat.SetFloat("_UseEmissiveIntensity", 0f);
                mat.SetFloat("_EmissiveExposureWeight", 0f);
                mat.SetColor("_EmissiveColor", emission.Value);
            }
            HDMaterial.ValidateMaterial(mat);
            Cache[key] = mat;
            return mat;
        }

        public static Material GetEmissiveUnlit(string key, Color hdrColor)
        {
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;
            var mat = new Material(UnlitShader);
            mat.SetColor("_UnlitColor", Color.black);
            mat.SetFloat("_UseEmissiveIntensity", 0f);
            mat.SetFloat("_EmissiveExposureWeight", 0f);
            mat.SetColor("_EmissiveColor", hdrColor);
            HDMaterial.ValidateMaterial(mat);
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
                    float crag = Fbm(u * 14f + 1.3f, v * 14f + 4.7f, 4);
                    height[x, y] = crag;

                    Color basalt = Color.Lerp(new Color(0.09f, 0.10f, 0.11f), new Color(0.23f, 0.25f, 0.26f), crag);
                    Color tundra = new Color(0.14f, 0.18f, 0.13f);
                    float mossMask = Mathf.SmoothStep(0.45f, 0.74f, crag) * 0.42f;
                    Color c = Color.Lerp(basalt, tundra, mossMask);
                    albedo.SetPixel(x, y, c);

                    float ao = Mathf.Lerp(0.42f, 1.0f, crag);
                    float smooth = Mathf.Lerp(0.14f, 0.42f, 1f - crag);
                    mask.SetPixel(x, y, new Color(0.04f, ao, 0.5f, smooth));
                }
            }
            albedo.Apply(true);
            mask.Apply(true);
            var normal = BuildNormalMap(height, size, size, 3.6f);

            var mat = new Material(LitShader);
            mat.SetTexture("_BaseColorMap", albedo);
            mat.SetTexture("_MaskMap", mask);
            mat.SetTexture("_NormalMap", normal);
            mat.SetFloat("_NormalScale", 1.45f);
            SetTiling(mat, new Vector2(24f, 11f));
            HDMaterial.ValidateMaterial(mat);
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
            mat.SetFloat("_Smoothness", isEarth ? 0.36f : 0.20f);

            if (isEarth)
            {
                var norm = Resources.Load<Texture2D>("Textures/Planets/earth_normal_2048");
                var lights = Resources.Load<Texture2D>("Textures/Planets/earth_lights_2048");
                if (norm != null)
                {
                    mat.SetTexture("_NormalMap", norm);
                }
                if (lights != null)
                {
                    mat.SetFloat("_UseEmissiveIntensity", 0f);
                    mat.SetFloat("_EmissiveExposureWeight", 0f);
                    mat.SetTexture("_EmissiveColorMap", lights);
                    mat.SetColor("_EmissiveColor", new Color(1.6f, 1.15f, 0.55f));
                }
            }

            HDMaterial.ValidateMaterial(mat);
            Cache[key] = mat;
            return mat;
        }

        public static Material CreatePhaseCloakFieldMaterial()
        {
            var keep = Resources.Load<Material>("ShadersKeep/Ref_PhaseCloak_Field");
            Shader sh = keep != null
                ? keep.shader
                : (Resources.Load<Shader>("Shaders/HdrpPhaseCloakField")
                   ?? Shader.Find("SilentRunning/HdrpPhaseCloakField")
                   ?? UnlitShader);
            var mat = new Material(sh);
            if (mat.HasProperty("_CloakOpacity")) mat.SetFloat("_CloakOpacity", 0f);
            if (mat.HasProperty("_HdrBoost")) mat.SetFloat("_HdrBoost", 2.4f);
            return mat;
        }

        public static Material GetEarthCloudsMaterial()
        {
            const string key = "earth_clouds_2k";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = new Material(LitShader);
            HDMaterial.SetSurfaceType(mat, true);
            mat.SetFloat("_BlendMode", 1f); // Additive atmospheric cloud layer
            var tex = Resources.Load<Texture2D>("Textures/Planets/earth_clouds_2048")
                      ?? Resources.Load<Texture2D>("Textures/Planets/earth_clouds_1024");
            if (tex != null)
            {
                mat.SetTexture("_BaseColorMap", tex);
                mat.SetTexture("_MainTex", tex);
            }
            mat.SetColor("_BaseColor", new Color(1f, 1f, 1f, 0.82f));
            mat.SetFloat("_Smoothness", 0.15f);
            HDMaterial.ValidateMaterial(mat);
            Cache[key] = mat;
            return mat;
        }

        public static Material GetSaturnRingsMaterial()
        {
            const string key = "saturn_rings_alpha";
            if (Cache.TryGetValue(key, out var existing) && existing != null) return existing;

            var mat = new Material(LitShader);
            HDMaterial.SetSurfaceType(mat, true);
            mat.SetFloat("_DoubleSidedEnable", 1f);
            var tex = Resources.Load<Texture2D>("Textures/Planets/2k_saturn_ring_alpha");
            if (tex != null)
            {
                mat.SetTexture("_BaseColorMap", tex);
                mat.SetTexture("_MainTex", tex);
            }
            mat.SetColor("_BaseColor", new Color(0.88f, 0.82f, 0.68f, 0.86f));
            mat.SetFloat("_Smoothness", 0.35f);
            HDMaterial.ValidateMaterial(mat);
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
                mat.SetTexture("_EmissiveColorMap", tex);
            }
            mat.SetColor("_UnlitColor", Color.black);
            mat.SetFloat("_UseEmissiveIntensity", 0f);
            mat.SetFloat("_EmissiveExposureWeight", 0f);
            mat.SetColor("_EmissiveColor", new Color(0.55f, 0.60f, 0.68f));
            HDMaterial.ValidateMaterial(mat);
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

                    int row = Mathf.FloorToInt(v * plateRows);
                    float stagger = (row % 2) * 0.5f;
                    float cellX = Mathf.Repeat(u * plateCols + stagger, 1f);
                    float cellY = Mathf.Repeat(v * plateRows, 1f);

                    bool isSeam = cellX < 0.045f || cellY < 0.065f;
                    float plateJitter = Hash21(Mathf.FloorToInt(u * plateCols + stagger), row) * 0.08f - 0.04f;

                    float streakNoise = Fbm(u * 28f + 2.1f, v * 5.5f + 7.4f, 3);
                    float microGrit = Fbm(u * 80f, v * 80f, 2);
                    float waterlineBand = Mathf.Exp(-Mathf.Pow((v - 0.36f) * 6.5f, 2f));
                    float rustFactor = Mathf.Clamp01((streakNoise * 0.85f + waterlineBand * 0.55f - (1f - rustAmount)) * 1.65f);

                    Color baseHull = v < 0.34f
                        ? Color.Lerp(baseBottom, baseTop, Mathf.SmoothStep(0.28f, 0.38f, v))
                        : baseTop;
                    baseHull *= 1f + plateJitter + (microGrit - 0.5f) * 0.12f;

                    if (isSeam) baseHull *= 0.58f;

                    Color finalAlbedo = Color.Lerp(baseHull, rustColor, rustFactor);
                    float salt = Mathf.Clamp01(waterlineBand * microGrit - 0.35f) * 0.25f;
                    finalAlbedo = Color.Lerp(finalAlbedo, new Color(0.58f, 0.61f, 0.62f), salt);
                    albedo.SetPixel(x, y, finalAlbedo);

                    float h = 0.5f + plateJitter * 1.5f + (microGrit - 0.5f) * 0.18f - (isSeam ? 0.38f : 0f) - rustFactor * 0.15f;
                    height[x, y] = h;

                    float metallic = Mathf.Clamp01(metallicBase * (1f - rustFactor * 0.75f));
                    float ao = isSeam ? 0.38f : Mathf.Lerp(0.95f, 0.70f, rustFactor);
                    float wetMask = Mathf.Clamp01(1f - v * 1.15f + microGrit * 0.25f);
                    float smoothness = Mathf.Lerp(smoothnessDry, smoothnessWet, wetMask) * (1f - rustFactor * 0.65f);
                    mask.SetPixel(x, y, new Color(metallic, ao, 0.5f, Mathf.Clamp01(smoothness)));
                }
            }

            albedo.wrapMode = TextureWrapMode.Repeat;
            mask.wrapMode = TextureWrapMode.Repeat;
            albedo.Apply(true);
            mask.Apply(true);

            var normal = BuildNormalMap(height, size, size, seamDepth);
            normal.wrapMode = TextureWrapMode.Repeat;

            var mat = new Material(LitShader);
            mat.SetTexture("_BaseColorMap", albedo);
            mat.SetTexture("_MainTex", albedo);
            mat.SetTexture("_MaskMap", mask);
            mat.SetTexture("_NormalMap", normal);
            mat.SetFloat("_NormalScale", 1.3f);
            HDMaterial.ValidateMaterial(mat);
            return mat;
        }

        private static Texture2D BuildNormalMapFlat(float[] h, int w, int heightPx, float strength)
        {
            var norm = new Texture2D(w, heightPx, TextureFormat.RGBA32, true, true);
            norm.wrapMode = TextureWrapMode.Repeat;
            var px = new Color[w * heightPx];
            for (int y = 0; y < heightPx; y++)
            {
                int ym = ((y - 1 + heightPx) % heightPx) * w;
                int yp = ((y + 1) % heightPx) * w;
                int y0 = y * w;
                for (int x = 0; x < w; x++)
                {
                    int xm = (x - 1 + w) % w;
                    int xp = (x + 1) % w;
                    float dx = (h[y0 + xp] - h[y0 + xm]) * strength;
                    float dy = (h[yp + x] - h[ym + x]) * strength;
                    Vector3 n = new Vector3(-dx, -dy, 1f).normalized;
                    px[y0 + x] = new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f);
                }
            }
            norm.SetPixels(px);
            norm.Apply(true);
            return norm;
        }

        private static Texture2D BuildNormalMap(float[,] h, int w, int heightPx, float strength)
        {
            var norm = new Texture2D(w, heightPx, TextureFormat.RGBA32, true, true);
            for (int y = 0; y < heightPx; y++)
            {
                int ym = (y - 1 + heightPx) % heightPx;
                int yp = (y + 1) % heightPx;
                for (int x = 0; x < w; x++)
                {
                    int xm = (x - 1 + w) % w;
                    int xp = (x + 1) % w;
                    float dx = (h[xp, y] - h[xm, y]) * strength;
                    float dy = (h[x, yp] - h[x, ym]) * strength;
                    Vector3 n = new Vector3(-dx, -dy, 1f).normalized;
                    norm.SetPixel(x, y, new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f));
                }
            }
            norm.Apply(true);
            return norm;
        }

        private static float Fbm(float x, float y, int octaves)
        {
            float sum = 0f;
            float amp = 0.5f;
            float freq = 1f;
            float max = 0f;
            for (int i = 0; i < octaves; i++)
            {
                sum += Mathf.PerlinNoise(x * freq, y * freq) * amp;
                max += amp;
                freq *= 2.07f;
                amp *= 0.5f;
            }
            return sum / Mathf.Max(0.0001f, max);
        }

        private static float Hash21(int x, int y)
        {
            int n = x * 374761393 + y * 668265263;
            n = (n ^ (n >> 13)) * 1274126177;
            return ((n ^ (n >> 16)) & 0x7fffffff) / (float)0x7fffffff;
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
