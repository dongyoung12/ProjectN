Shader "DGB/Extracted/SUPERCAT/Dokkaebi/SpriteCharacterLit__e799380b3e" {
	Properties {
		_ScanThickness ("Scan Outline Thickness", Range(0, 1)) = 0
		_ScanColor ("Scan Color", Vector) = (1,1,1,1)
		[PerRendererData] _MainTex ("Sprite Texture", 2D) = "white" {}
		[HideInInspector] _BaseColor ("Base Color", Vector) = (1,1,1,1)
		_TilingOffset ("TilingOffset", Vector) = (0,0,0,0)
		_Alpha ("Alpha", Range(0, 1)) = 1
		[HideInInspector] _DivineDepthReproduction ("Divine Depth Reproduction", Float) = 0
		_Brightness ("Brightness", Range(-1, 1)) = 0.2
		[Header(Emissive)] [HideInInspector] _EmissiveValue ("Enable Emissive", Float) = 0
		[HideInInspector] [HDR] _EmissiveColor ("Emissive Color", Vector) = (1,1,1,1)
		[HideInInspector] _WeaponOutlineTex ("Weapon Outline Mask", 2D) = "black" {}
		[HideInInspector] [HDR] _WeaponOutlineColor ("Weapon Outline Color", Vector) = (0,0,0,0)
		[Header(Rim Lighting)] [Toggle(RIMLIGHT_ON)] _UseRimLight ("Enable RimLight", Float) = 1
		_rimIntensity ("Rim Light Intensity", Range(0, 50)) = 10
		[Header(KPack Compression)] [Toggle(COMPRESSION_ON)] _UseCompression ("Enable KPack Compression", Float) = 0
		[HideInInspector] _ZOrder ("Z Order", Range(-1, 1)) = 0
		[HideInInspector] _GlobalZOrderScale ("Global Z Order Scale", Float) = 1
		[HideInInspector] _AttachTargetPos ("Attach Target Position", Vector) = (1,1,1,1)
		[HideInInspector] _ActorDepthPivotPos ("Actor Depth Pivot Position", Vector) = (1,1,1,1)
		[HideInInspector] _ActorWaterReflectionPivot ("Reflection Ground Pivot", Vector) = (0,0,0,0)
		[HideInInspector] _UseEntityActorDepth ("Use Entity Actor Depth", Float) = 0
		[HideInInspector] _ActorDepthLevelScale ("Actor Depth Level Scale", Float) = 0
		[HideInInspector] _ActorDepthWorldScale ("Actor Depth World Scale", Float) = 0
		[HideInInspector] _SeatActorOcclusionId ("Seat Actor Occlusion Id", Float) = 0
		[HideInInspector] _SeatActorClipTarget ("Seat Actor Clip Target", Float) = 0
		[HideInInspector] _Use3DVehicleMeshDepth ("Use 3D Vehicle Mesh Depth", Float) = 0
		[HideInInspector] _ActorDepthDiagnosticNdcOffset ("Actor Depth Diagnostic NDC Offset", Float) = 0
		[HideInInspector] _ActorSeatDepthNdcOffset ("Actor Seat Depth NDC Offset", Float) = 0
		[HideInInspector] _VerticalEnvironmentDepthZOrder ("Vertical Environment Depth Z Order", Float) = 0
		[PerRendererData] _LookupTex ("Lookup Texture", 2D) = "white" {}
		[HideInInspector] _CostumeGlowRange0 ("Costume Glow Range 0", Vector) = (0,0,0,0)
		[HideInInspector] [HDR] _CostumeGlowColor0 ("Costume Glow Color 0", Vector) = (0,0,0,1)
		[HideInInspector] _CostumeGlowCurve0A ("Costume Glow Curve 0A", Vector) = (0,0,0,0)
		[HideInInspector] _CostumeGlowCurve0B ("Costume Glow Curve 0B", Vector) = (0,0,0,0)
		[HideInInspector] _CostumeGlowRange1 ("Costume Glow Range 1", Vector) = (0,0,0,0)
		[HideInInspector] [HDR] _CostumeGlowColor1 ("Costume Glow Color 1", Vector) = (0,0,0,1)
		[HideInInspector] _CostumeGlowCurve1A ("Costume Glow Curve 1A", Vector) = (0,0,0,0)
		[HideInInspector] _CostumeGlowCurve1B ("Costume Glow Curve 1B", Vector) = (0,0,0,0)
		[HideInInspector] _CostumeGlowRange2 ("Costume Glow Range 2", Vector) = (0,0,0,0)
		[HideInInspector] [HDR] _CostumeGlowColor2 ("Costume Glow Color 2", Vector) = (0,0,0,1)
		[HideInInspector] _CostumeGlowCurve2A ("Costume Glow Curve 2A", Vector) = (0,0,0,0)
		[HideInInspector] _CostumeGlowCurve2B ("Costume Glow Curve 2B", Vector) = (0,0,0,0)
		[Header(Etc Options)] [Toggle(PIXELSNAP)] _UsePixelSnap ("Pixel Snap", Float) = 1
		[HideInInspector] _SrcBlend ("__src", Float) = 1
		[HideInInspector] _DstBlend ("__dst", Float) = 0
		[HideInInspector] _ZWrite ("__zw", Float) = 1
		[HideInInspector] _DepthOffset ("Depth Offset", Range(0, 1)) = 0
		[Header(Hit Effect)] _RimLightColor ("RimLight Color", Vector) = (1,1,1,1)
		_RimLightTransparency ("RimLight Transparency", Range(4, 10)) = 4
		_RimLightIntensity ("RimLight Intensity", Range(0, 1)) = 0
		[Header(Dead)] _DeadValue ("Dead Value", Range(0, 1)) = 0
		_DeadFadeThickness ("DeadFade Thickness", Float) = 0
		_DeadFadeMaxHight ("DeadFade MaxHight", Float) = 0
		[HideInInspector] _DeadFadePos ("DeadFade Pos", Float) = 0
		[Header(Dither Alpha)] _DitherAlpha ("Dither Alpha", Range(0, 1)) = 0
		_VisibilityDitherAlpha ("Visibility Dither Alpha", Range(0, 1)) = 0
		_UseDitherAlphaColor ("Use Dither Alpha Color", Range(0, 1)) = 0
		_DitherAlphaColor ("Dither Alpha Color", Vector) = (1,1,1,1)
		[Header(Dye)] [HideInInspector] _DyeColor0 ("Dye Color 0 (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeRange0 ("Dye Range 0 (xy=start,end)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeColor1 ("Dye Color 1 (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeRange1 ("Dye Range 1 (xy=start,end)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeColor2 ("Dye Color 2 (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeRange2 ("Dye Range 2 (xy=start,end)", Vector) = (0,0,0,0)
		[HideInInspector] _DyePartCount ("Dye Part Count", Float) = 3
		[HideInInspector] _DyeSourceL0 ("Dye Source L 0 (xy=min,1/span)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeSourceL1 ("Dye Source L 1 (xy=min,1/span)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeSourceL2 ("Dye Source L 2 (xy=min,1/span)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeColorEnd0 ("Dye End Color 0 (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeColorEnd1 ("Dye End Color 1 (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeColorEnd2 ("Dye End Color 2 (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _DyeTone0 ("Dye Tone 0 (x=center,y=width,z=midChroma,w=lScale)", Vector) = (0.5,0,0,0.5)
		[HideInInspector] _DyeTone1 ("Dye Tone 1 (x=center,y=width,z=midChroma,w=lScale)", Vector) = (0.5,0,0,0.5)
		[HideInInspector] _DyeTone2 ("Dye Tone 2 (x=center,y=width,z=midChroma,w=lScale)", Vector) = (0.5,0,0,0.5)
		[HideInInspector] _DyeGradAxis ("Dye Grad Axis (legacy)", Vector) = (0,1,0,0)
		[HideInInspector] _DyeLocalV ("Dye Local V (x=on,y=v0,z=1/dv)", Vector) = (0,0,1,0)
		[HideInInspector] _DyeToneEnd0 ("Dye Tone End 0 (x=topL,y=botL,z=contrast)", Vector) = (1,0.05,1,0)
		[HideInInspector] _DyeToneEnd1 ("Dye Tone End 1 (x=topL,y=botL,z=contrast)", Vector) = (1,0.05,1,0)
		[HideInInspector] _DyeToneEnd2 ("Dye Tone End 2 (x=topL,y=botL,z=contrast)", Vector) = (1,0.05,1,0)
		[HideInInspector] _DyeCurveOverride ("Dye Curve Override", Float) = 0
		[HideInInspector] _SkinDyeColor ("Skin Dye Color (OKLab ab packed)", Vector) = (0,0,0,0)
		[HideInInspector] _SkinDyeColorEnd ("Skin Dye End Color (OKLab ab packed)", Vector) = (0,0,0,1)
		[HideInInspector] _SkinDyeTone ("Skin Dye Tone", Vector) = (0,0,0,0)
		[HideInInspector] _SkinDyeRange0 ("Skin Dye Range 0", Vector) = (0,0,0,0)
		[HideInInspector] _SkinLightnessRange0 ("Skin Lightness Range 0", Vector) = (0,0,0,0)
		[HideInInspector] _SkinLightnessDeltaRatio ("Skin Lightness Delta Ratio", Float) = 0
		[HideInInspector] _DyeCurveTex0 ("Dye Curve Tex 0", 2D) = "linearGray" {}
		[HideInInspector] _DyeCurveTex1 ("Dye Curve Tex 1", 2D) = "linearGray" {}
		[HideInInspector] _DyeCurveTex2 ("Dye Curve Tex 2", 2D) = "linearGray" {}
		[HideInInspector] _DyeHueDriftTex ("Dye Hue Drift Preset Tex", 2D) = "linearGray" {}
		[Header(Shadow)] _ReceiveCharacterShadows ("Receive Character Shadows", Range(0, 1)) = 0.6
		_ReceiveShadowBias ("Receive Shadow Bias", Range(-1, 3)) = 0.4
		_ShadowCasterSelfBias ("Shadow Caster Self Bias", Range(-1, 3)) = 0.1
		_ShadowCasterLift ("Shadow Caster Lift", Range(0, 2)) = 0
		_ShadowCasterYaw ("Shadow Caster Y Rotation", Range(-180, 180)) = 0
		_ShadowCasterAutoAdjust ("Shadow Caster Auto Adjust", Range(0, 1)) = 1
		_ShadowCasterMinLightFacing ("Shadow Caster Min Light Facing", Range(0, 1)) = 0.35
		_ShadowCasterCameraStartOffset ("Shadow Caster Camera Start Offset", Range(-2, 2)) = 0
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
	//CustomEditor "SpriteStandardGUI"
}