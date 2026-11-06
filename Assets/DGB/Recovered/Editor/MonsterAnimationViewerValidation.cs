using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace ProjectN.Resources.Editor
{
    internal static class MonsterAnimationViewerValidation
    {
        [MenuItem("Tools/ProjectN/Validate Monster Animation Viewer")]
        public static void Run()
        {
            string output = Path.GetFullPath("Logs/MonsterAnimationViewer");
            Directory.CreateDirectory(output);
            var errors = new List<string>();
            var results = new List<string>();
            var currentScene = SceneManager.GetActiveScene();
            bool wasDirty = currentScene.isDirty;
            int roots = currentScene.rootCount;
            int previewScenes = EditorSceneManager.previewSceneCount;
            var paths = new[] {
                "Assets/DGB/AddressableResources/units/monster/mon_cmn_000000.prefab",
                "Assets/DGB/AddressableResources/units/monster/mon_cmn_000240_3.prefab"
            }.Concat(AssetDatabase.FindAssets("t:Prefab", new[] { "Assets/DGB/AddressableResources/units/monster_3d" }).Select(AssetDatabase.GUIDToAssetPath)).ToArray();
            foreach (string path in paths)
            {
                try
                {
                    var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                    bool assetDirty = EditorUtility.IsDirty(prefab);
                    using (var session = new MonsterPreviewSession(prefab))
                    {
                        if (session.Clips.Count == 0) throw new Exception("No connected clips");
                        var walk = session.Clips.FirstOrDefault(c => c.Clip.name.IndexOf("walk", StringComparison.OrdinalIgnoreCase) >= 0) ?? session.Clips[0];
                        session.Select(walk);
                        session.Sample(0);
                        var firstPose = Pose(session.Instance);
                        var first = Capture(session, output, prefab.name + "_0.png");
                        session.Sample(walk.Clip.length * 0.43f);
                        var secondPose = Pose(session.Instance);
                        var second = Capture(session, output, prefab.name + "_1.png");
                        int differentPixels = 0;
                        for (int i = 0; i < first.Length; i++) if (!first[i].Equals(second[i])) differentPixels++;
                        if (firstPose == secondPose) errors.Add(prefab.name + ": animated pose did not change");
                        if (differentPixels < 10) errors.Add(prefab.name + ": rendered animation did not change");
                        // Switching clips and returning must restore the same starting pose.
                        session.Select(session.Clips.Last());
                        session.Sample(session.Clips.Last().Clip.length * 0.6f);
                        session.Select(walk);
                        session.Sample(0);
                        if (firstPose != Pose(session.Instance)) errors.Add(prefab.name + ": clip switching leaked the previous pose");
                        results.Add($"{prefab.name}: {session.Clips.Count} clips, {walk.Clip.name}, changed pixels={differentPixels}");
                    }
                    if (EditorUtility.IsDirty(prefab) != assetDirty) errors.Add(prefab.name + ": prefab asset was modified");
                }
                catch (Exception exception) { errors.Add(path + ": " + exception); }
            }
            if (EditorSceneManager.previewSceneCount != previewScenes) errors.Add("Preview scene leak");
            if (currentScene.isDirty != wasDirty || currentScene.rootCount != roots) errors.Add("Active scene was modified");
            string report = $"Models checked: {paths.Length}\nErrors: {errors.Count}\n" + string.Join("\n", results.Concat(errors));
            File.WriteAllText(Path.Combine(output, "validation.txt"), report);
            Debug.Log("MONSTER_ANIMATION_VIEWER_VALIDATION\n" + report);
            if (Application.isBatchMode) EditorApplication.Exit(errors.Count == 0 ? 0 : 1);
        }

        private static int Pose(GameObject instance)
        {
            unchecked
            {
                int hash = 17;
                foreach (var transform in instance.GetComponentsInChildren<Transform>(true))
                {
                    hash = hash * 31 + transform.localPosition.GetHashCode();
                    hash = hash * 31 + transform.localRotation.GetHashCode();
                    hash = hash * 31 + transform.localScale.GetHashCode();
                }
                foreach (var renderer in instance.GetComponentsInChildren<SpriteRenderer>(true))
                    hash = hash * 31 + (renderer.sprite ? renderer.sprite.GetInstanceID() : 0);
                return hash;
            }
        }

        private static Color32[] Capture(MonsterPreviewSession session, string directory, string file)
        {
            var previous = RenderTexture.active;
            Texture2D image = null;
            try
            {
                RenderTexture.active = session.Render(384, 384, session.Is2D ? Vector2.zero : new Vector2(-25, 15), 1, Vector3.zero);
                image = new Texture2D(384, 384, TextureFormat.RGBA32, false);
                image.ReadPixels(new Rect(0, 0, 384, 384), 0, 0);
                image.Apply();
                File.WriteAllBytes(Path.Combine(directory, file), image.EncodeToPNG());
                return image.GetPixels32();
            }
            finally { RenderTexture.active = previous; if (image) Object.DestroyImmediate(image); }
        }
    }
}
