Shader "DGB/Extracted/SUPERCAT/Dokkaebi/ScreenSpaceDecal__82d3bce5fa" {
	Properties {
		[Header(Basic)] _MainTex ("Texture", 2D) = "white" {}
		[HDR] _Color ("_Color (default = 1,1,1,1)", Vector) = (1,1,1,1)
		_Fade ("_Fade (default = 1)", Float) = 1
		[Header(Blending)] [Enum(UnityEngine.Rendering.BlendMode)] _DecalSrcBlend ("_DecalSrcBlend (default = SrcAlpha)", Float) = 5
		[Enum(UnityEngine.Rendering.BlendMode)] _DecalDstBlend ("_DecalDstBlend (default = OneMinusSrcAlpha)", Float) = 10
		[Header(Alpha remap(extra alpha control))] _AlphaRemap ("_AlphaRemap (default = 1,0,0,0) _____alpha will first mul x, then add y    (zw unused)", Vector) = (1,0,0,0)
		[Header(Prevent Side Stretching(Compare projection direction with scene normal and Discard if needed))] [Header(Mul alpha to rgb)] [Toggle] _MulAlphaToRGB ("_MulAlphaToRGB (default = off)", Float) = 0
		[Header(Ignore texture wrap mode setting)] [Toggle(_FracUVEnable)] _FracUVEnable ("_FracUVEnable (default = off)", Float) = 0
		[Header(Stencil Masking)] _StencilRef ("_StencilRef", Float) = 0
		[Enum(UnityEngine.Rendering.CompareFunction)] _StencilComp ("_StencilComp (default = Disable) _____Set to NotEqual if you want to mask by specific _StencilRef value, else set to Disable", Float) = 0
		[Header(ZTest)] [Enum(UnityEngine.Rendering.CompareFunction)] _ZTest ("_ZTest (default = LessEqual)", Float) = 4
		[Header(Cull)] [Enum(UnityEngine.Rendering.CullMode)] _Cull ("_Cull", Float) = 2
		[Header(Unity Fog)] [Toggle(_UnityFogEnable)] _UnityFogEnable ("_UnityFogEnable (default = on)", Float) = 1
	}
	// Recovered URP projection: the cube is a volume, never a visible surface.
	SubShader
	{
		Tags { "Queue"="Transparent-10" "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" }
		Blend [_DecalSrcBlend] [_DecalDstBlend]
		Cull Front
		ZWrite Off
		ZTest Always
		Pass
		{
			Tags { "LightMode"="SRPDefaultUnlit" }
			HLSLPROGRAM
			#pragma vertex Vert
			#pragma fragment Frag
			#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
			#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
			TEXTURE2D(_MainTex); SAMPLER(sampler_MainTex);
			CBUFFER_START(UnityPerMaterial)
			float4 _MainTex_ST;
			half4 _Color;
			float4 _AlphaRemap;
			float _Fade;
			float _MulAlphaToRGB;
			CBUFFER_END
			struct Attributes { float3 positionOS : POSITION; };
			struct Varyings { float4 positionCS : SV_POSITION; };
			Varyings Vert(Attributes input)
			{
				Varyings output;
				output.positionCS = TransformObjectToHClip(input.positionOS);
				return output;
			}
			half4 Frag(Varyings input) : SV_Target
			{
				float2 screenUV = input.positionCS.xy / _ScaledScreenParams.xy;
				float depth = SampleSceneDepth(screenUV);
				#if UNITY_REVERSED_Z
					clip(depth - 0.00001);
				#else
					clip(0.99999 - depth);
					depth = lerp(UNITY_NEAR_CLIP_VALUE, 1.0, depth);
				#endif
				float3 positionWS = ComputeWorldSpacePosition(screenUV, depth, UNITY_MATRIX_I_VP);
				float3 positionOS = TransformWorldToObject(positionWS);
				clip(0.5 - abs(positionOS));
				float2 uv = (positionOS.xy + 0.5) * _MainTex_ST.xy + _MainTex_ST.zw;
				half4 color = SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, uv);
				color.a = saturate(color.a * _AlphaRemap.x + _AlphaRemap.y);
				color *= _Color;
				color.a *= _Fade;
				color.rgb *= lerp(1.0h, color.a, saturate(_MulAlphaToRGB));
				return color;
			}
			ENDHLSL
		}
	}
}
