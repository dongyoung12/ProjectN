Shader "DGB/Extracted/SUPERCAT/Environment/lit__a569cd72fd" {
	Properties {
		[HideInInspector] _ActorDepthGroupNdcOffset ("Actor Depth Group NDC Offset", Float) = 0
		[HideInInspector] _UseMatActorDepth ("Use Mat Actor Depth", Float) = 0
		[Toggle(_MAT_ACTOR_DEPTH)] _MatActorDepthEnabled ("Mat Actor Depth Clip", Float) = 0
		[Toggle(_SEAT_DEPTH_ROLE)] _SeatDepthRoleEnabled ("Seat Face Depth Roles", Float) = 0
		_BaseMap ("BaseMap", 2D) = "white" {}
		_BaseColor ("BaseColor", Vector) = (1,1,1,1)
		_Cutoff ("Alpha Clipping", Range(0, 1)) = 0.5
		[Toggle(_USE_HALF_LAMBERT)] _UseHalfLambert ("Use Half Lambert", Range(0, 1)) = 0
		[Toggle(_ISALAPHATEST)] _isAlphaTest ("is Alpha Test", Range(0, 1)) = 0
		[Toggle(_USE_SEE_THROUGH)] _UseSeeThrough ("Use Seethrough OnOff", Range(0, 1)) = 1
		[HideInInspector] _ActorOcclusionStencilRef ("Actor Occlusion Stencil Ref", Float) = 0
		[Header(Dither)] [Space(10)] [Toggle(_USE_DITHER)] _UseDither ("디더 사용", Range(0, 1)) = 0
		_DeadValue ("  데드 연출 값", Range(0, 1)) = 0
		[HDR] _DeadColor ("  데드 색상", Vector) = (0,0,0,0)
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
}