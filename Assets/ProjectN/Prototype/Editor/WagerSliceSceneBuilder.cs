using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace ProjectN.Prototype.EditorTools
{
    /// <summary>도깨비 내기 슬라이스 1 씬을 만든다. 씬에는 SliceGame 하나만 두고 나머지는 런타임에 생성된다.</summary>
    public static class WagerSliceSceneBuilder
    {
        public const string ScenePath = "Assets/ProjectN/Prototype/WagerSlice.unity";

        [MenuItem("ProjectN/Prototype/Build Wager Slice Scene")]
        public static void Build()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var go = new GameObject("WagerSlice");
            go.AddComponent<SliceGame>();
            EditorSceneManager.SaveScene(scene, ScenePath);

            var list = EditorBuildSettings.scenes.ToList();
            if (!list.Any(s => s.path == ScenePath))
            {
                list.Add(new EditorBuildSettingsScene(ScenePath, true));
                EditorBuildSettings.scenes = list.ToArray();
            }
            Debug.Log("[WagerSlice] 씬 생성: " + ScenePath);
        }

        [MenuItem("ProjectN/Prototype/Open Wager Slice Scene")]
        public static void Open()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            EditorSceneManager.OpenScene(ScenePath);
        }
    }
}
