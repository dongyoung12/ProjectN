using System;
using System.Collections.Generic;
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
    internal sealed class MonsterPreviewSession : IDisposable
    {
        internal sealed class ClipEntry
        {
            public AnimationClip Clip;
            public string RootPath;
            public string AssetPath => AssetDatabase.GetAssetPath(Clip);
            public string Key => AssetPath + "|" + RootPath;
        }

        public readonly List<ClipEntry> Clips = new List<ClipEntry>();
        public GameObject Instance { get; private set; }
        public bool Is2D { get; private set; }
        public Bounds Bounds { get; private set; }
        public Camera Camera { get; private set; }
        public ClipEntry Current { get; private set; }
        private readonly GameObject prefab;
        private readonly Scene scene;
        private readonly List<Material> materials = new List<Material>();
        private RenderTexture target;
        private GameObject animationRoot;
        private bool disposed;

        public MonsterPreviewSession(GameObject prefab)
        {
            this.prefab = prefab;
            scene = EditorSceneManager.NewPreviewScene();
            try
            {
                Is2D = prefab.GetComponentsInChildren<SpriteRenderer>(true).Length > 0;
                FindClips(prefab);
                var cameraObject = new GameObject("Monster Preview Camera", typeof(Camera));
                SceneManager.MoveGameObjectToScene(cameraObject, scene);
                cameraObject.hideFlags = HideFlags.HideAndDontSave;
                Camera = cameraObject.GetComponent<Camera>();
                Camera.scene = scene;
                Camera.enabled = false;
                Camera.clearFlags = CameraClearFlags.SolidColor;
                Camera.backgroundColor = new Color(0.105f, 0.135f, 0.18f);
                Camera.fieldOfView = 35;
                Camera.nearClipPlane = 0.01f;
                Camera.orthographic = Is2D;
                var data = Camera.GetUniversalAdditionalCameraData();
                data.renderPostProcessing = false;
                data.renderShadows = false;
                data.requiresDepthTexture = false;
                data.antialiasing = AntialiasingMode.None;
                RecreateInstance();
            }
            catch { Dispose(); throw; }
        }

        private void FindClips(GameObject source)
        {
            var seen = new HashSet<string>();
            void Add(AnimationClip clip, Transform root)
            {
                if (!clip || clip.name.StartsWith("__preview__", StringComparison.Ordinal)) return;
                var entry = new ClipEntry {
                    Clip = clip, RootPath = AnimationUtility.CalculateTransformPath(root, source.transform)
                };
                if (seen.Add(entry.Key)) Clips.Add(entry);
            }
            foreach (var animator in source.GetComponentsInChildren<Animator>(true))
                if (animator.runtimeAnimatorController)
                    foreach (var clip in animator.runtimeAnimatorController.animationClips) Add(clip, animator.transform);
            foreach (var animation in source.GetComponentsInChildren<Animation>(true))
            {
                Add(animation.clip, animation.transform);
                foreach (AnimationState state in animation) Add(state.clip, animation.transform);
            }
            Clips.Sort((a, b) => {
                int priority = Priority(a.Clip.name).CompareTo(Priority(b.Clip.name));
                return priority != 0 ? priority : string.Compare(a.Clip.name, b.Clip.name, StringComparison.OrdinalIgnoreCase);
            });
        }

        private static int Priority(string name)
        {
            name = name.ToLowerInvariant();
            if (name.Contains("idle")) return 0;
            if (name.Contains("walk") || name.Contains("run")) return 1;
            if (name.Contains("atk") || name.Contains("attack")) return 2;
            return 3;
        }

        public void Select(ClipEntry entry)
        {
            // A new clone restores all properties, including ones that the next
            // clip doesn't animate. Assets and the user's scene are never sampled.
            RecreateInstance();
            Current = entry;
            animationRoot = string.IsNullOrEmpty(entry?.RootPath)
                ? Instance : Instance.transform.Find(entry.RootPath)?.gameObject;
            Sample(0);
            Frame();
        }

        private void RecreateInstance()
        {
            if (Instance) Object.DestroyImmediate(Instance);
            foreach (var material in materials) if (material) Object.DestroyImmediate(material);
            materials.Clear();
            Instance = Object.Instantiate(prefab);
            Instance.name = prefab.name + " (Preview)";
            SceneManager.MoveGameObjectToScene(Instance, scene);
            Instance.hideFlags = HideFlags.HideAndDontSave;
            foreach (Transform transform in Instance.GetComponentsInChildren<Transform>(true))
                GameObjectUtility.RemoveMonoBehavioursWithMissingScript(transform.gameObject);
            foreach (var behaviour in Instance.GetComponentsInChildren<Behaviour>(true))
                if (!(behaviour is RecoveredSpriteDisplay)) behaviour.enabled = false;
            foreach (var particle in Instance.GetComponentsInChildren<ParticleSystem>(true))
                particle.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            foreach (var renderer in Instance.GetComponentsInChildren<Renderer>(true))
            {
                if (renderer is ParticleSystemRenderer ||
                    renderer.name.StartsWith("outline", StringComparison.OrdinalIgnoreCase) ||
                    renderer.name.StartsWith("decal", StringComparison.OrdinalIgnoreCase))
                { renderer.enabled = false; continue; }
                if (!Is2D) ReplaceExtractedMaterials(renderer);
                if (renderer is SkinnedMeshRenderer skinned) skinned.updateWhenOffscreen = true;
            }
            foreach (var display in Instance.GetComponentsInChildren<RecoveredSpriteDisplay>(true)) display.RefreshDisplay();
            animationRoot = Instance;
            Frame();
        }

        private void ReplaceExtractedMaterials(Renderer renderer)
        {
            var shared = renderer.sharedMaterials;
            bool changed = false;
            for (int i = 0; i < shared.Length; i++)
            {
                var original = shared[i];
                if (!original || !original.shader || !original.shader.name.StartsWith("DGB/Extracted/", StringComparison.Ordinal)) continue;
                var shader = Shader.Find("Universal Render Pipeline/Unlit");
                if (!shader) continue;
                var material = new Material(shader) { hideFlags = HideFlags.HideAndDontSave };
                var texture = original.HasProperty("_BaseMap") ? original.GetTexture("_BaseMap") : null;
                if (!texture && original.HasProperty("_MainTex")) texture = original.GetTexture("_MainTex");
                material.SetTexture("_BaseMap", texture);
                material.SetColor("_BaseColor", Color.white);
                if (original.renderQueue >= 3000)
                {
                    material.SetFloat("_Surface", 1);
                    material.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
                    material.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
                    material.SetFloat("_ZWrite", 0);
                    material.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                    material.renderQueue = 3000;
                }
                material.SetFloat("_Cull", (float)CullMode.Off);
                materials.Add(material);
                shared[i] = material;
                changed = true;
            }
            if (changed) renderer.sharedMaterials = shared;
        }

        public void Sample(float time)
        {
            if (Current?.Clip && animationRoot)
                Current.Clip.SampleAnimation(animationRoot, Mathf.Clamp(time, 0, Current.Clip.length));
            foreach (var display in Instance.GetComponentsInChildren<RecoveredSpriteDisplay>(true)) display.RefreshDisplay();
        }

        public void Frame()
        {
            bool found = false;
            var bounds = new Bounds(Instance.transform.position, Vector3.one);
            foreach (var renderer in Instance.GetComponentsInChildren<Renderer>())
            {
                if (!renderer.enabled || renderer is ParticleSystemRenderer) continue;
                if (Is2D && !(renderer is SpriteRenderer)) continue;
                if (!found) { bounds = renderer.bounds; found = true; }
                else bounds.Encapsulate(renderer.bounds);
            }
            Bounds = bounds;
        }

        public RenderTexture Render(int width, int height, Vector2 orbit, float zoom, Vector3 pan)
        {
            width = Mathf.Clamp(width, 32, 2048);
            height = Mathf.Clamp(height, 32, 2048);
            if (!target || target.width != width || target.height != height)
            {
                ReleaseTarget();
                target = new RenderTexture(width, height, 24, RenderTextureFormat.ARGB32) {
                    hideFlags = HideFlags.HideAndDontSave, antiAliasing = 1, filterMode = FilterMode.Point
                };
                target.Create();
                Camera.targetTexture = target;
            }
            Camera.aspect = (float)width / height;
            float radius = Mathf.Max(Bounds.extents.magnitude, 0.05f);
            float distance = radius / Mathf.Sin(Camera.fieldOfView * Mathf.Deg2Rad * 0.5f) * 1.2f * zoom;
            Vector3 center = Bounds.center + pan;
            Camera.transform.rotation = Quaternion.Euler(orbit.y, orbit.x, 0);
            Camera.transform.position = center + Camera.transform.rotation * Vector3.back * distance;
            Camera.orthographicSize = Mathf.Max(Bounds.extents.y, Bounds.extents.x / Camera.aspect, 0.05f) * 1.3f * zoom;
            Camera.farClipPlane = Mathf.Max(100, distance + radius * 5);
            Camera.Render();
            return target;
        }

        private void ReleaseTarget()
        {
            if (Camera) Camera.targetTexture = null;
            if (!target) return;
            target.Release();
            Object.DestroyImmediate(target);
            target = null;
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            ReleaseTarget();
            foreach (var material in materials) if (material) Object.DestroyImmediate(material);
            materials.Clear();
            if (scene.IsValid()) EditorSceneManager.ClosePreviewScene(scene);
            Instance = null;
            Camera = null;
        }
    }
}
