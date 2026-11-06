Shader "DGB/Extracted/SUPERCAT/Dokkaebi/supercat-3d_boss__0aa03f38e2" {
	Properties {
		[HideInInspector] _ActorOutlineEnabled ("Actor Outline Enabled", Float) = 0
		[HideInInspector] _ActorOutlineColor ("Actor Outline Color", Vector) = (0,0,0,1)
		[HideInInspector] _ActorOutlineParameters ("Intensity Width Glow Softness", Vector) = (1,2,0,1.5)
		[HideInInspector] _ModelUvOffset ("Animation UV offset", Vector) = (0,0,0,0)
		[Header(DotWork)] [Space(10)] [Toggle(_DOTWORK)] _DOTWORK ("도트작업 켜기(작업용)", Float) = 0
		[Space(40)] [Header(BaseColor)] [Space(10)] [NoScaleOffset] _BaseMap ("  베이스 맵", 2D) = "white" {}
		_Brightness_1_5 ("  밝기(1.5)", Float) = 1.5
		[Space(40)] [Header(Shadow)] [Space(10)] _SelfShadowReceiveBias ("  셀프 쉐도우 보정", Float) = 5
		[Space(40)] [Header(Emission)] [Space(10)] [Toggle(_EMISSIONONOFF)] _EMISSIONONOFF ("이미시브 켜기", Float) = 1
		[NoScaleOffset] _MaskChannel2 ("  이미시브1 마스크(Single-R)", 2D) = "black" {}
		[HDR] _EmissiveColor1 ("  이미시브1 색상(RGB),밝기(A)", Vector) = (0,0,0,1)
		[Space(10)] [Toggle(_EMISSIONFLOWONOFF_ONE)] _EMISSIONFLOWONOFF_ONE ("    +이미시브1 흐름 효과 켜기", Float) = 0
		[NoScaleOffset] _FlowMaskChannel1 ("      +이미시브1 내부 문양(Single-R)", 2D) = "black" {}
		_Tile ("Tile", Vector) = (1,1,0,0)
		[Toggle(_EMISSIONFLOWXY1)] _EmissionFlowXY1 ("      +이미시브1 축(On-X , Off-Y)", Float) = 0
		_EmissionFlowSpeed1 ("      +이미시브1 내부 속도", Float) = 0
		[Space(20)] [NoScaleOffset] _MaskChannel3 ("  이미시브2 마스크(Single-R)", 2D) = "black" {}
		[HDR] _EmissiveColor2 ("  이미시브2 색상(RGB),밝기(A)", Vector) = (0,0,0,1)
		[Space(10)] [Toggle(_EMISSIONFLOWONOFF_TWO)] _EMISSIONFLOWONOFF_TWO ("    +이미시브2 흐름 효과 켜기", Float) = 0
		[NoScaleOffset] _FlowMaskChannel2 ("      +이미시브2 내부 문양(Single-R)", 2D) = "black" {}
		[Toggle(_EMISSIONFLOWXY2)] _EmissionFlowXY2 ("      +이미시브2 축(On-X , Off-Y)", Float) = 0
		_EmissionFlowSpeed2 ("      +이미시브2 내부 속도", Float) = 0
		[Space(20)] [NoScaleOffset] _MaskChannel6 ("  이미시브3 마스크(Single-R)", 2D) = "black" {}
		[HDR] _EmissiveColor3 ("  이미시브3 색상(RGB),밝기(A)", Vector) = (0,0,0,1)
		[Space(20)] [Header(Rim Light)] [Space(10)] [Toggle(_FRESNELOFFON)] _FRESNELOFFON ("역광(체크)/프레넬(체크해제)", Float) = 1
		[NoScaleOffset] _MaskChannel5 ("  Rim Off 마스크(Single-R)", 2D) = "black" {}
		_FresnelFactor ("  프레넬 팩터", Float) = 6
		[HDR] _FresnelColor ("  프레넬 색상", Vector) = (1,1,1,0)
		[Space(40)] [Header(Metallic)] [Space(10)] [Toggle(_METALLICONOFF)] _METALLICONOFF ("메탈릭 켜기", Float) = 0
		[NoScaleOffset] _MaskChannel4 ("  메탈릭 마스크(Single-R))", 2D) = "black" {}
		_MetallicIntensity ("  메탈릭 단계 변경", Range(0, 1)) = 0.5
		[Space(40)] [Header(MetallicCubeMap)] [Space(10)] [Toggle(_METALCUBEONOFF)] _METALCUBEONOFF ("큐브맵 켜기", Float) = 0
		[NoScaleOffset] _MetallicCubeMap ("  메탈릭 큐브맵", Cube) = "Black" {}
		_MetalCubeIntensity ("  메탈릭 큐브맵 강도", Range(0, 1)) = 0.5
		[Space(20)] [Toggle(_SHOWREMAPCORRECT)] _SHOWREMAPCORRECT ("  메탈릭 큐브맵 범위 설정(작업용)", Float) = 0
		_MetallicUnderThreshold ("  최소범위설정(어두운부분)", Range(0, 1)) = 0
		_MetallicUpperThreshold ("  최대범위설정(밝은부분)", Range(0, 1)) = 1
		[Space(20)] [Header(ShimmeringScale)] [Space(10)] [Toggle(_SHIMMERONOFF)] _SHIMMERONOFF ("비늘 효과(번들거림) 켜기", Float) = 0
		[NoScaleOffset] _MaskChannel1 ("  비늘 효과 마스크(Single-R)", 2D) = "black" {}
		_ShimmerMixColor1 ("  번들거림 색상1", Vector) = (0.3,0.7,0.6,1)
		_ShimmerMixColor2 ("  번들거림 색상2", Vector) = (0.7,0.2,0.1,1)
		_ShimmerStrength ("  번들거림 강도", Range(0, 1)) = 0.5
		_ShimmerIntensity ("  번들거림 밝기", Range(0, 1)) = 0.5
		[Space(20)] [Header(BurningEffect)] [Space(10)] [Toggle(_BURNINGFX)] _BURNINGFX ("  버닝 효과 켜기", Float) = 0
		[NoScaleOffset] _BurningMask ("  버닝 마스크(Single-R))", 2D) = "white" {}
		[NoScaleOffset] _BurningNoise ("  버닝 노이즈마스크(Single-R))", 2D) = "white" {}
		_BurningNoise_ST ("  버닝 노이즈마스크 타일리 오프셋", Vector) = (1,1,0,0)
		_BurningIntensity ("  버닝 노이즈마스크 알파 강도", Range(0, 1)) = 0.5
		[HDR] _BurningColor ("  버닝 색상", Vector) = (0,0,0,0)
		[Space(20)] [Header(Dither)] [Space(10)] _DeadValue ("  데드 연출 값", Range(0, 1)) = 0
		[HDR] _DeadColor ("  데드 색상", Vector) = (0,0,0,0)
		[Header(HitEffect)] [Space(10)] _RimLightIntensity ("  림라이트 밝기", Float) = 0
		_RimLightColor ("  림라이트 색상", Vector) = (1,1,1,1)
	}
	//DummyShaderTextExporter
	SubShader{
		Tags { "RenderType" = "Opaque" }
		LOD 200

		Pass
		{
			HLSLPROGRAM
			#pragma vertex vert
			#pragma fragment frag

			float4x4 unity_ObjectToWorld;
			float4x4 unity_MatrixVP;

			struct Vertex_Stage_Input
			{
				float4 pos : POSITION;
			};

			struct Vertex_Stage_Output
			{
				float4 pos : SV_POSITION;
			};

			Vertex_Stage_Output vert(Vertex_Stage_Input input)
			{
				Vertex_Stage_Output output;
				output.pos = mul(unity_MatrixVP, mul(unity_ObjectToWorld, input.pos));
				return output;
			}

			float4 frag(Vertex_Stage_Output input) : SV_TARGET
			{
				return float4(1.0, 1.0, 1.0, 1.0); // RGBA
			}

			ENDHLSL
		}
	}
	Fallback "Hidden/Universal Render Pipeline/FallbackError"
}