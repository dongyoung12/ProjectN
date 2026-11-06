Shader "DGB/Extracted/Fx_Team_RnD/fx_s_vehicle_effect_mesh__815a9402be" {
	Properties {
		[NoScaleOffset] _Main_Texture ("Main_Texture", 2D) = "white" {}
		_Main_Tile ("Main_Tile", Vector) = (1,1,0,0)
		_Main_Speed ("Main_Speed", Vector) = (0,0,0,0)
		[HDR] _Main_Color ("Main_Color", Vector) = (1,1,1,0)
		_Main_Power ("Main_Power", Float) = 1
		_Main_Gra_Offset ("Main_Gra_Offset", Vector) = (0,0,0,0)
		[HDR] _Gra_Color_White ("Gra_Color_White", Vector) = (1,1,1,0)
		[HDR] _Gra_Color_Black ("Gra_Color_Black", Vector) = (0,0,0,0)
		_Gra_Color_Black_Power ("Gra_Color_Black_Power", Float) = 5
		_Gra_Offset ("Gra_Offset", Vector) = (0,0,0,0)
		[Toggle(_ADDMAIN)] _ADDMAIN ("AddMain", Float) = 0
		[NoScaleOffset] _AddMask ("AddMask", 2D) = "white" {}
		_AddMask_Offset ("AddMask_Offset", Vector) = (0,0,0,0)
		_AddMask_Tiling ("AddMask_Tiling", Vector) = (1,1,0,0)
		[NoScaleOffset] _Add_Texture ("Add_Texture", 2D) = "white" {}
		_Add_Tile ("Add_Tile", Vector) = (1,1,0,0)
		_Add_Speed ("Add_Speed", Vector) = (0,0,0,0)
		[HDR] _Add_Color ("Add_Color", Vector) = (1,1,1,0)
		_Add_Power ("Add_Power", Float) = 1
		_Add_Gra_Offset ("Add_Gra_Offset", Vector) = (0,0,0,0)
		_Dissolve ("Dissolve", Float) = 0
		_Dissolve_Tile ("Dissolve_Tile", Vector) = (1,1,0,0)
		_Dissolve_Speed ("Dissolve_Speed", Vector) = (0,0,0,0)
		_Dissolve_Multi ("Dissolve_Multi", Float) = 3
		_Dissolve_Step ("Dissolve_Step", Float) = 1
		_Vertex_Speed ("Vertex_Speed", Vector) = (0,0,0,0)
		_Vertex_Tile ("Vertex_Tile", Vector) = (1,1,0,0)
		_Vertex_Add ("Vertex_Add", Float) = 0
		_Vertex_Multi ("Vertex_Multi", Float) = -0.1
		_Dither_Dissolve ("Dither_Dissolve", Float) = 1
		[HideInInspector] _CastShadows ("_CastShadows", Float) = 0
		[HideInInspector] _Surface ("_Surface", Float) = 0
		[HideInInspector] _Blend ("_Blend", Float) = 0
		[HideInInspector] _AlphaClip ("_AlphaClip", Float) = 1
		[HideInInspector] _SrcBlend ("_SrcBlend", Float) = 1
		[HideInInspector] _DstBlend ("_DstBlend", Float) = 0
		[HideInInspector] _SrcBlendAlpha ("_SrcBlendAlpha", Float) = 1
		[HideInInspector] _DstBlendAlpha ("_DstBlendAlpha", Float) = 0
		[ToggleUI] [HideInInspector] _ZWrite ("_ZWrite", Float) = 1
		[HideInInspector] _ZWriteControl ("_ZWriteControl", Float) = 0
		[HideInInspector] _ZTest ("_ZTest", Float) = 4
		[HideInInspector] _Cull ("_Cull", Float) = 2
		[HideInInspector] _AlphaToMask ("_AlphaToMask", Float) = 1
		[HideInInspector] _QueueOffset ("_QueueOffset", Float) = 0
		[HideInInspector] _QueueControl ("_QueueControl", Float) = -1
		[HideInInspector] [NoScaleOffset] unity_Lightmaps ("unity_Lightmaps", 2DArray) = "" {}
		[HideInInspector] [NoScaleOffset] unity_LightmapsInd ("unity_LightmapsInd", 2DArray) = "" {}
		[HideInInspector] [NoScaleOffset] unity_ShadowMasks ("unity_ShadowMasks", 2DArray) = "" {}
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
	Fallback "Hidden/Shader Graph/FallbackError"
	//CustomEditor "UnityEditor.ShaderGraph.GenericShaderGraphMaterialGUI"
}