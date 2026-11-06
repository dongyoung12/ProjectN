using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace ProjectN.Resources.Editor
{
    public static class MonsterDisplayValidation
    {
        private const string Root = "Assets/DGB/AddressableResources/units/monster";
        private static readonly string Output = Path.GetFullPath("Logs/MonsterDisplayValidation");

        [MenuItem("Tools/ProjectN/Validate Monster Display")]
        public static void Run()
        {
            try
            {
                Directory.CreateDirectory(Output);
                var errors = new List<string>();
                var warnings = new List<string>();
                var clips = new HashSet<AnimationClip>();
                int prefabCount = 0, spriteCount = 0;
                var samples = new Dictionary<string, string>();
                foreach (string guid in AssetDatabase.FindAssets("t:Prefab", new[] { Root }))
                {
                    string path = AssetDatabase.GUIDToAssetPath(guid);
                    var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                    if (!prefab) { errors.Add("Cannot load " + path); continue; }
                    prefabCount++;
                    foreach (var sprite in prefab.GetComponentsInChildren<SpriteRenderer>(true))
                    {
                        spriteCount++;
                        // Some extracted FX renderers intentionally start without a sprite.
                        if (!sprite.sprite) warnings.Add("Initially empty sprite: " + path + "/" + sprite.name);
                        var material = sprite.sharedMaterial;
                        if (!material || material.shader.name != "DGB/Recovered/MonsterSprite")
                            errors.Add("Unexpected sprite shader: " + path + "/" + sprite.name);
                        var display = sprite.GetComponent<RecoveredSpriteDisplay>();
                        if (!display) { errors.Add("Missing recovered display: " + path); continue; }
                        var serialized = new SerializedObject(display);
                        var palette = serialized.FindProperty("_lookupTexture").objectReferenceValue as Texture2D;
                        if (!palette) palette = serialized.FindProperty("_baseLUT").objectReferenceValue as Texture2D;
                        if (!palette || palette.width != 256 || palette.height != 1)
                            errors.Add("Invalid palette: " + path + "/" + sprite.name);
                        if (material && !samples.ContainsKey(material.name)) samples.Add(material.name, path);
                    }
                    foreach (var animator in prefab.GetComponentsInChildren<Animator>(true))
                        if (animator.runtimeAnimatorController)
                            foreach (var clip in animator.runtimeAnimatorController.animationClips) clips.Add(clip);
                }

                int spriteCurves = 0, spriteKeys = 0;
                foreach (var clip in clips)
                {
                    foreach (var binding in AnimationUtility.GetObjectReferenceCurveBindings(clip))
                    {
                        if (binding.type != typeof(SpriteRenderer) || binding.propertyName != "m_Sprite") continue;
                        spriteCurves++;
                        var keys = AnimationUtility.GetObjectReferenceCurve(clip, binding);
                        spriteKeys += keys.Length;
                        if (keys.Length > 0 && !keys.Any(key => key.value is Sprite))
                            warnings.Add("Source animation contains only null sprite frames: " + AssetDatabase.GetAssetPath(clip));
                    }
                }

                samples["mon_cmn_000000"] = Root + "/mon_cmn_000000.prefab";
                samples["mon_cmn_000240_3"] = Root + "/mon_cmn_000240_3.prefab";
                foreach (var sample in samples)
                    Render(sample.Value, sample.Key, errors);
                Render(Root + "/mon_cmn_000000.prefab", "rat_with_ground", errors, true);

                foreach (string shaderPath in new[] {
                    "Assets/DGB/Recovered/MonsterSprite.shader",
                    "Assets/DGB/PatchResources/canary/custom_screenspacedecal.shader" })
                {
                    var shader = AssetDatabase.LoadAssetAtPath<Shader>(shaderPath);
                    if (!shader || ShaderUtil.ShaderHasError(shader)) errors.Add("Shader error: " + shaderPath);
                }

                string report = $"Prefabs: {prefabCount}\nSprites: {spriteCount}\nClips: {clips.Count}\nSprite curves: {spriteCurves}\nSprite keys: {spriteKeys}\nErrors: {errors.Count}\nWarnings: {warnings.Count}\n" + string.Join("\n", errors.Concat(warnings));
                File.WriteAllText(Path.Combine(Output, "validation.txt"), report);
                Debug.Log("MONSTER_DISPLAY_VALIDATION\n" + report);
                if (Application.isBatchMode) EditorApplication.Exit(errors.Count == 0 ? 0 : 1);
            }
            catch (Exception exception)
            {
                Debug.LogException(exception);
                if (Application.isBatchMode) EditorApplication.Exit(1);
                else throw;
            }
        }

        private static void Render(string path, string label, List<string> errors, bool ground = false)
        {
            var scene = EditorSceneManager.NewPreviewScene();
            RenderTexture target = null;
            Texture2D image = null;
            Material groundMaterial = null;
            var previous = RenderTexture.active;
            try
            {
                var instance = Object.Instantiate(AssetDatabase.LoadAssetAtPath<GameObject>(path));
                SceneManager.MoveGameObjectToScene(instance, scene);
                foreach (var animator in instance.GetComponentsInChildren<Animator>(true)) animator.enabled = false;
                foreach (var display in instance.GetComponentsInChildren<RecoveredSpriteDisplay>(true))
                {
                    var block = new MaterialPropertyBlock();
                    display.GetComponent<SpriteRenderer>().GetPropertyBlock(block);
                    if (block.GetFloat("_RecoveredCompressed") != 1 || !block.GetTexture("_RecoveredPalette"))
                        errors.Add("Palette was not applied automatically: " + path + "/" + display.name);
                }
                var sprites = instance.GetComponentsInChildren<SpriteRenderer>(true);
                var bounds = sprites[0].bounds;
                foreach (var sprite in sprites) bounds.Encapsulate(sprite.bounds);

                var cameraObject = new GameObject("Validation Camera", typeof(Camera));
                SceneManager.MoveGameObjectToScene(cameraObject, scene);
                var camera = cameraObject.GetComponent<Camera>();
                camera.scene = scene;
                camera.enabled = false;
                camera.orthographic = true;
                camera.orthographicSize = Mathf.Max(bounds.extents.x, bounds.extents.y) * 1.35f;
                camera.nearClipPlane = 0.01f;
                camera.farClipPlane = 100f;
                camera.transform.position = bounds.center + Vector3.back * 10;
                if (ground)
                {
                    var plane = GameObject.CreatePrimitive(PrimitiveType.Plane);
                    SceneManager.MoveGameObjectToScene(plane, scene);
                    plane.transform.position = new Vector3(0, -0.1f, 0);
                    groundMaterial = new Material(Shader.Find("Universal Render Pipeline/Unlit"));
                    groundMaterial.SetColor("_BaseColor", new Color(0.45f, 0.5f, 0.4f));
                    plane.GetComponent<Renderer>().sharedMaterial = groundMaterial;
                    camera.transform.position = bounds.center + new Vector3(0, 6, -10);
                    camera.transform.LookAt(bounds.center);
                }
                camera.clearFlags = CameraClearFlags.SolidColor;
                camera.backgroundColor = new Color(0.16f, 0.22f, 0.28f, 1);
                var data = camera.GetUniversalAdditionalCameraData();
                data.renderPostProcessing = false;
                data.antialiasing = AntialiasingMode.None;
                data.requiresDepthTexture = true;
                data.renderShadows = false;

                target = new RenderTexture(512, 512, 24, RenderTextureFormat.ARGB32);
                target.Create();
                camera.targetTexture = target;
                camera.Render();
                RenderTexture.active = target;
                image = new Texture2D(512, 512, TextureFormat.RGBA32, false);
                image.ReadPixels(new Rect(0, 0, 512, 512), 0, 0);
                image.Apply();
                File.WriteAllBytes(Path.Combine(Output, label + ".png"), image.EncodeToPNG());

                var pixels = image.GetPixels32();
                var background = pixels[0];
                int visible = 0, magenta = 0;
                foreach (var pixel in pixels)
                {
                    if (Math.Abs(pixel.r - background.r) + Math.Abs(pixel.g - background.g) + Math.Abs(pixel.b - background.b) > 30) visible++;
                    if (pixel.r > 240 && pixel.b > 240 && pixel.g < 20) magenta++;
                }
                if (visible < 100 || magenta > 100) errors.Add($"Invalid rendered preview: {label}, visible={visible}, magenta={magenta}");
            }
            finally
            {
                RenderTexture.active = previous;
                if (image) Object.DestroyImmediate(image);
                if (groundMaterial) Object.DestroyImmediate(groundMaterial);
                if (target) { target.Release(); Object.DestroyImmediate(target); }
                EditorSceneManager.ClosePreviewScene(scene);
            }
        }
    }
}
