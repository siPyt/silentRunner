Shader "SilentRunning/HdrpVolumetricParticle"
{
    Properties
    {
        _MainTex("FBM Noise Sprite", 2D) = "white" {}
        _HdrIntensity("HDR Luminance Multiplier", Float) = 1.0
        _Turbulence("FBM Turbulence Strength", Range(0.0, 1.0)) = 0.45
        [HideInInspector] _SrcBlend("__src", Float) = 5.0
        [HideInInspector] _DstBlend("__dst", Float) = 10.0
    }

    SubShader
    {
        Tags
        {
            "RenderPipeline" = "HDRenderPipeline"
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
        }

        Pass
        {
            Name "ForwardOnly"
            Tags { "LightMode" = "ForwardOnly" }

            Blend [_SrcBlend] [_DstBlend]
            ZWrite Off
            ZTest LEqual
            Cull Off

            HLSLPROGRAM
            #pragma target 4.5
            #pragma only_renderers d3d11 playstation xboxone xboxseries vulkan metal switch
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"

            TEXTURE2D(_MainTex);
            SAMPLER(sampler_MainTex);

            CBUFFER_START(UnityPerMaterial)
                float4 _MainTex_ST;
                float _HdrIntensity;
                float _Turbulence;
                float _SrcBlend;
                float _DstBlend;
            CBUFFER_END

            struct Attributes
            {
                float3 positionOS : POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
                UNITY_VERTEX_OUTPUT_STEREO
            };

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            float Noise2D(float2 p)
            {
                float2 i = floor(p);
                float2 f = frac(p);
                float2 u = f * f * (3.0 - 2.0 * f);
                float a = Hash21(i);
                float b = Hash21(i + float2(1.0, 0.0));
                float c = Hash21(i + float2(0.0, 1.0));
                float d = Hash21(i + float2(1.0, 1.0));
                return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
            }

            float Fbm4(float2 p)
            {
                float sum = 0.0;
                float amp = 0.5;
                [unroll]
                for (int i = 0; i < 4; i++)
                {
                    sum += Noise2D(p) * amp;
                    p = p * 2.04 + float2(1.7, 9.2);
                    amp *= 0.5;
                }
                return sum;
            }

            Varyings Vert(Attributes input)
            {
                Varyings o;
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.positionCS = TransformObjectToHClip(input.positionOS);
                o.uv = input.uv * _MainTex_ST.xy + _MainTex_ST.zw;
                o.color = input.color;
                return o;
            }

            float4 Frag(Varyings input) : SV_Target0
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);

                float4 sprite = SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, input.uv);
                float2 centered = input.uv * 2.0 - 1.0;
                float r = length(centered);

                // Animated 4-octave GPU FBM billowing edge & interior density modulation
                float t = _TimeParameters.x * 0.65;
                float n = Fbm4(input.uv * 4.2 + float2(t * 0.4, -t * 0.9));
                float billow = saturate(sprite.a * (1.0 - _Turbulence * 0.45 + n * _Turbulence));
                float softEdge = smoothstep(1.02, 0.22, r + (n - 0.5) * 0.36);

                float finalAlpha = saturate(billow * softEdge * input.color.a);
                float3 col = input.color.rgb * sprite.rgb * lerp(0.76, 1.24, n) * _HdrIntensity;

                return float4(col, finalAlpha);
            }
            ENDHLSL
        }
    }
}
