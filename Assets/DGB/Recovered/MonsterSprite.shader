Shader "DGB/Recovered/MonsterSprite"
{
    Properties
    {
        [PerRendererData] _MainTex ("Sprite Texture", 2D) = "white" {}
        [PerRendererData] _RecoveredPalette ("Palette", 2D) = "white" {}
        [PerRendererData] _RecoveredCompressed ("Palette Encoded", Float) = 0
        [PerRendererData] _RecoveredTint ("Tint", Color) = (1,1,1,1)
        _Alpha ("Opacity", Range(0,1)) = 1
    }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "CanUseSpriteAtlas"="True" }
        Blend SrcAlpha OneMinusSrcAlpha, One OneMinusSrcAlpha
        Cull Off
        ZWrite Off

        Pass
        {
            Name "RecoveredSprite"
            Tags { "LightMode"="SRPDefaultUnlit" }
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_instancing
            #include "Packages/com.unity.render-pipelines.universal/Shaders/2D/Include/Core2D.hlsl"

            TEXTURE2D(_MainTex); SAMPLER(sampler_MainTex);
            TEXTURE2D(_RecoveredPalette); SAMPLER(sampler_RecoveredPalette);
            float4 _RecoveredPalette_TexelSize;
            float _RecoveredCompressed;
            half4 _RecoveredTint;
            half _Alpha;

            struct Attributes
            {
                float3 positionOS : POSITION;
                float2 uv : TEXCOORD0;
                half4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                half alpha : TEXCOORD1;
                UNITY_VERTEX_OUTPUT_STEREO
            };
            Varyings Vert(Attributes input)
            {
                UNITY_SETUP_INSTANCE_ID(input);
                SetUpSpriteInstanceProperties();
                Varyings output = (Varyings)0;
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(output);
                float3 position = UnityFlipSprite(input.positionOS, unity_SpriteProps.xy);
                output.positionCS = TransformObjectToHClip(position);
                output.uv = input.uv;
                // Extracted renderer RGB is packed game data (usually black).
                // The original display component's BaseColor supplies the tint.
                output.alpha = input.color.a * unity_SpriteColor.a;
                return output;
            }
            half4 Frag(Varyings input) : SV_Target
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);
                half4 color = SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, input.uv);
                if (_RecoveredCompressed > 0.5)
                {
                    float index = round(color.r * 255.0);
                    float2 paletteUV = float2((index + 0.5) * _RecoveredPalette_TexelSize.x, 0.5);
                    half4 palette = SAMPLE_TEXTURE2D_LOD(_RecoveredPalette, sampler_RecoveredPalette, paletteUV, 0);
                    color = half4(palette.rgb, palette.a * color.a);
                }
                color *= _RecoveredTint;
                color.a *= input.alpha * _Alpha;
                clip(color.a - 0.001);
                return color;
            }
            ENDHLSL
        }
    }
}
