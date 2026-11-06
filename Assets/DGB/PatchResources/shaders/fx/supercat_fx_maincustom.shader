Shader "DGB/Extracted/Fx_Team/supercat_fx_maincustom__802f595828" {
	Properties {
		[Header(Main)] [Space(10)] [NoScaleOffset] _MainTex ("Main_Tex", 2D) = "white" {}
		_Main_Twist ("Main_Twist", Float) = 0
		_Main_Rotate ("Main_Rotate", Float) = 0
		_Main_Speed_U ("Main_Speed_U", Float) = 0
		_Main_Speed_V ("Main_Speed_V", Float) = 0
		[NoScaleOffset] _Noise_Tex ("Noise_Tex", 2D) = "white" {}
		_Noise_Tile_Offset ("Noise_Tile/Offset", Vector) = (1,1,0,0)
		_Noise_Twist ("Noise_Twist", Float) = 0
		_Noise_Rotate ("Noise_Rotate", Float) = 0
		_Noise_Speed_U ("Noise_Speed_U", Float) = 0
		_Noise_Speed_V ("Noise_Speed_V", Float) = 0
		_Main_Noise_Multi ("Main_Noise_Multi", Range(0, 1)) = 1
		_Dissolve_Noise_Multi ("Dissolve_Noise_Multi", Range(0, 1)) = 0
		[Toggle(_USE_CENTERNOISE)] _USE_CENTERNOISE ("Use_CenterNoise", Float) = 1
		[Space(10)] [Header(Noise)] [Space(10)] [NoScaleOffset] _Noise_Mask_Tex ("Noise_Mask_Tex", 2D) = "white" {}
		_Noise_Mask_Tile_Offset ("Noise_Mask_Tile/Offset", Vector) = (1,1,0,0)
		_Noise_Mask_Rotate ("Noise_Mask_Rotate", Float) = 0
		_Noise_Mask_Power ("Noise_Mask_Power", Range(0, 5)) = 1
		_Noise_Mask_Multi ("Noise_Mask_Multi", Float) = 1
		[Space(10)] [Header(Dissolve)] [Space(10)] [NoScaleOffset] _Dissolve_Tex ("Dissolve_Tex", 2D) = "white" {}
		_Dissolve_Tile_Offset ("Dissolve_Tile/Offset", Vector) = (1,1,0,0)
		_Dissolve_Rotate ("Dissolve_Rotate", Float) = 0
		_Dissolve_Speed_U ("Dissolve_Speed_U", Float) = 0
		_Dissolve_Speed_V ("Dissolve_Speed_V", Float) = 0
		_Dissolve_Hardness ("Dissolve_Hardness", Range(0, 0.99)) = 0.5
		[Space(10)] [Header(Dissolve_Mask)] [Space(10)] [NoScaleOffset] _Dissolve_Mask_Tex ("Dissolve_Mask_Tex", 2D) = "white" {}
		_Dissolve_Mask_Tile_Offset ("Dissolve_Mask_Tile/Offset", Vector) = (1,1,0,0)
		_Dissolve_Mask_Rotate ("Dissolve_Mask_Rotate", Float) = 0
		_Dissolve_Mask_Power ("Dissolve_Mask_Power", Range(0, 5)) = 1
		_Dissolve_Mask_Multi ("Dissolve_Mask_Multi", Float) = 1
		[Space(10)] [Toggle(_FINAL_MASK_DISSOLVE_MASK)] _FINAL_MASK_DISSOLVE_MASK ("Final_Mask/Dissolve_Mask", Float) = 0
		[Space(10)] [Header(etc)] [Space(10)] [Toggle(_USE_POLARCOORDINATES)] _USE_POLARCOORDINATES ("Use_PolarCoordinates", Float) = 0
		[Toggle(_USE_STABLERANDOM)] _USE_STABLERANDOM ("Use_StableRandom", Float) = 0
		[Toggle(_USE_DEPTHFADE)] _USE_DEPTHFADE ("Use_Depthfade", Float) = 0
		_Depth_Distnace ("Depth_Distnace", Range(0, 5)) = 1
		_Alpha_Clip ("Alpha_Clip Threshold", Range(0.01, 1)) = 0.01
		_SETOTHERSKILLSALPHA_ON ("아군 스킬 알파", Float) = 1
		[Toggle(_USE_FOVCORRECTION)] [HideInInspector] _USE_FOVCORRECTION ("Use FOV Correction", Float) = 0
		[Toggle(_SOCKET)] [HideInInspector] _SOCKET ("Use Socket", Float) = 0
		[HideInInspector] _VerticalOffset ("Vertical Offset", Float) = 0
		[HideInInspector] _UseSpriteDepthPlane ("Use Sprite Depth Plane", Float) = 0
		[HideInInspector] _ActorDepthPivotPos ("Actor Depth Pivot Position", Vector) = (0,0,0,1)
		[HideInInspector] _UseEntityActorDepth ("Use Entity Actor Depth", Float) = 0
		[HideInInspector] _ActorDepthLevelScale ("Actor Depth Level Scale", Float) = 0
		[HideInInspector] _EffectDepthBias ("Effect Depth Bias", Float) = 0
		[HideInInspector] _EffectActorStencilRef ("Effect Actor Stencil Ref", Float) = 1
		[HideInInspector] _EffectActorStencilReadMask ("Effect Actor Stencil Read Mask", Float) = 1
		[HideInInspector] _EffectActorStencilComp ("Effect Actor Stencil Comp", Float) = 8
		[HideInInspector] _CastShadows ("_CastShadows", Float) = 0
		[HideInInspector] _Surface ("_Surface", Float) = 1
		[HideInInspector] _Blend ("_Blend", Float) = 0
		[HideInInspector] _AlphaClip ("_AlphaClip", Float) = 0
		[HideInInspector] _SrcBlend ("_SrcBlend", Float) = 5
		[HideInInspector] _DstBlend ("_DstBlend", Float) = 1
		[HideInInspector] _SrcBlendAlpha ("__srcA", Float) = 1
		[HideInInspector] _DstBlendAlpha ("__dstA", Float) = 1
		[ToggleUI] [HideInInspector] _ZWrite ("_ZWrite", Float) = 0
		[HideInInspector] _ZWriteControl ("_ZWriteControl", Float) = 0
		[HideInInspector] _ZTest ("_ZTest", Float) = 4
		[HideInInspector] _Cull ("_Cull", Float) = 2
		[HideInInspector] _AlphaToMask ("_AlphaToMask", Float) = 0
		[HideInInspector] _QueueOffset ("_QueueOffset", Float) = 0
		[HideInInspector] _QueueControl ("_QueueControl", Float) = -1
	}
	//DummyShaderTextExporter
	SubShader{
		Tags { "RenderType"="Opaque" }
		LOD 200

		Pass
		{
			HLSLPROGRAM
			#pragma vertex vert
			#pragma fragment frag

			float4x4 unity_ObjectToWorld;
			float4x4 unity_MatrixVP;
			float4 _MainTex_ST;

			struct Vertex_Stage_Input
			{
				float4 pos : POSITION;
				float2 uv : TEXCOORD0;
			};

			struct Vertex_Stage_Output
			{
				float2 uv : TEXCOORD0;
				float4 pos : SV_POSITION;
			};

			Vertex_Stage_Output vert(Vertex_Stage_Input input)
			{
				Vertex_Stage_Output output;
				output.uv = (input.uv.xy * _MainTex_ST.xy) + _MainTex_ST.zw;
				output.pos = mul(unity_MatrixVP, mul(unity_ObjectToWorld, input.pos));
				return output;
			}

			Texture2D<float4> _MainTex;
			SamplerState sampler_MainTex;

			struct Fragment_Stage_Input
			{
				float2 uv : TEXCOORD0;
			};

			float4 frag(Fragment_Stage_Input input) : SV_TARGET
			{
				return _MainTex.Sample(sampler_MainTex, input.uv.xy);
			}

			ENDHLSL
		}
	}
	//CustomEditor "UnityEditor.Rendering.Universal.ShaderGUI.fxmaincustomgui"
}