Shader "DGB/Extracted/SUPERCAT/Dokkaebi/supercat-3d_ore__c355cf15c0" {
	Properties {
		[Header(BaseTex)] [Space(10)] [NoScaleOffset] _BaseMap ("기본 색 텍스처", 2D) = "white" {}
		_BaseBright ("색 보정 수치", Range(0, 1)) = 0.09
		[Space(20)] [Header(ColorBlend_UV1)] [Space(10)] [HDR] _topcolor ("위쪽 색", Vector) = (0,0,0,0)
		[HDR] _BottomColor ("아래쪽색", Vector) = (0,0,0,0)
		_ColorEdge ("위쪽 색 시작 지점", Range(-1, 1)) = 0
		_ColorBoundarySmooth ("경계 부드러운 정도", Range(-2, 0.5)) = 0.5
		[Space(20)] [Header(OutGlow)] [Space(10)] [HDR] _OutglowColor ("아웃 글로우 칼라", Vector) = (0.435294,0,0.392157,0)
		_OutglowRange ("아웃 글로우 범위", Float) = 0
		[Space(20)] [Header(Edge_UV2)] [Space(10)] [Toggle(_USE_UV2)] _USE_UV2 ("텍스처밝은 부분->UV2 전환", Float) = 0
		[HDR] _EdgeColor ("엣지 칼라", Vector) = (0,0,0,0)
		_EdgeRange ("엣지 범위", Range(0, 1)) = 1
		[Space(20)] [Header(Twinkle)] [Space(10)] [NoScaleOffset] _TwinkleTex ("반짝이 텍스처", 2D) = "white" {}
		[HDR] _TwinkleColor ("반짝이 색", Vector) = (0,0,0,0)
		_TwinkleSize ("반짝이 크기", Float) = 3.01
		_TwinkleAmount ("반짝이 양", Float) = 1
		[Header(Dither)] [Space(10)] _DeadValue ("  데드 연출 값", Range(0, 1)) = 0
		[Space(20)] [Header(Light)] [Space(10)] [Toggle(_USE_LIGHTCOLOR)] _UseLightColor ("Use Light Color(라이트컬러적용)", Range(0, 1)) = 0
		[HideInInspector] _Surface ("__surface", Float) = 0
		[HideInInspector] _Blend ("__blend", Float) = 0
		[HideInInspector] _AlphaClip ("__clip", Float) = 0
		[HideInInspector] _SrcBlend ("__src", Float) = 1
		[HideInInspector] _DstBlend ("__dst", Float) = 0
		[HideInInspector] _ZWrite ("__zw", Float) = 1
		[HideInInspector] _Cull ("__cull", Float) = 2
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