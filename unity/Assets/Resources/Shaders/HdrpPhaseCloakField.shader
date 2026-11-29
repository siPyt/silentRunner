Shader "SilentRunning/HdrpPhaseCloakField"
{
    Properties
    {
        _CloakOpacity("Cloak Opacity", Range(0.0, 1.0)) = 0.0
        _HdrBoost("HDR Rim Intensity", Float) = 2.4
    }

    SubShader
    {
        Tags
        {
            "RenderPipeline" = "HDRenderPipeline"
            "RenderType" = "Transparent"
            "Queue" = "Transparent+20"
        }

        Pass
        {
            Name "ForwardOnly"
            Tags { "LightMode" = "ForwardOnly" }

            Blend SrcAlpha One
            ZWrite Off
            ZTest LEqual
            Cull Off

            HLSLPROGRAM
            #pragma target 4.5
            #pragma only_renderers d3d11 playstation xboxone xboxseries vulkan metal switch
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float _CloakOpacity;
                float _HdrBoost;
            CBUFFER_END

            struct Attributes
            {
                float3 positionOS : POSITION;
                float3 normalOS : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
                float3 positionRWS : TEXCOORD1;
                float3 localPos : TEXCOORD2;
                UNITY_VERTEX_OUTPUT_STEREO
            };

            float HexLattice(float2 p)
            {
                p *= 1.85;
                float2 r = float2(1.0, 1.7320508);
                float2 h = r * 0.5;
                float2 a = fmod(abs(p), r) - h;
                float2 b = fmod(abs(p - h), r) - h;
                float2 gv = dot(a, a) < dot(b, b) ? a : b;
                float edge = 0.5 - max(abs(gv.x), dot(abs(gv), normalize(r)));
                return smoothstep(0.075, 0.01, edge);
            }

            Varyings Vert(Attributes input)
            {
                Varyings o;
                UNITY_SETUP_INSTANCE_ID(input);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.localPos = input.positionOS;
                o.positionRWS = TransformObjectToWorld(input.positionOS);
                o.normalWS = TransformObjectToWorldNormal(input.normalOS);
                o.positionCS = TransformWorldToHClip(o.positionRWS);
                return o;
            }

            float4 Frag(Varyings input) : SV_Target0
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);
                if (_CloakOpacity <= 0.005) discard;

                float3 V = GetWorldSpaceNormalizeViewDir(input.positionRWS);
                float3 N = normalize(input.normalWS);
                float fresnel = pow(1.0 - saturate(abs(dot(N, V))), 2.4);

                float t = _TimeParameters.x;
                float scan = 0.55 + 0.45 * sin(input.localPos.z * 0.38 - t * 5.2);
                float hex = HexLattice(input.localPos.xz + float2(0.0, t * 0.4));

                float3 col = lerp(float3(0.08, 0.62, 0.98), float3(0.45, 0.35, 1.0), scan) * _HdrBoost;
                float alpha = saturate((fresnel * 0.85 + hex * 0.34 * scan) * _CloakOpacity);
                return float4(col * (1.0 + fresnel * 1.35), alpha);
            }
            ENDHLSL
        }
    }
}
