using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace ProjectN.Resources.Editor
{
    public sealed class MonsterAnimationWindow : EditorWindow
    {
        private const string MonsterRoot = "Assets/DGB/AddressableResources/units/monster";
        private const string Monster3DRoot = "Assets/DGB/AddressableResources/units/monster_3d";
        private sealed class MonsterEntry { public string Path; public string Name; public bool Is3D; }
        private readonly List<MonsterEntry> monsters = new List<MonsterEntry>();
        private List<MonsterEntry> filtered = new List<MonsterEntry>();
        private MonsterPreviewSession preview;
        [SerializeField] private string selectedPath;
        [SerializeField] private string selectedClipKey;
        [SerializeField] private string search = "";
        [SerializeField] private int kind;
        [SerializeField] private float speed = 1;
        [SerializeField] private bool loop = true;
        private string clipSearch = "";
        private Vector2 monsterScroll, clipScroll, orbit;
        private Vector3 pan;
        private float zoom = 1, time;
        private bool playing = true;
        private double lastUpdate, lastRepaint;
        private string error;
        private GUIStyle rowStyle;

        [MenuItem("Tools/ProjectN/Monster Animation Viewer")]
        public static void Open()
        {
            var window = GetWindow<MonsterAnimationWindow>();
            window.titleContent = new GUIContent("몬스터 애니메이션");
            window.minSize = new Vector2(950, 560);
            window.Show();
        }

        [MenuItem("Assets/몬스터 애니메이션 미리보기", false, 30)]
        private static void OpenSelected()
        {
            Open();
            GetWindow<MonsterAnimationWindow>().SelectMonster(AssetDatabase.GetAssetPath(Selection.activeObject));
        }
        [MenuItem("Assets/몬스터 애니메이션 미리보기", true)]
        private static bool CanOpenSelected() => IsMonsterPath(AssetDatabase.GetAssetPath(Selection.activeObject));

        private static bool IsMonsterPath(string path) => path.EndsWith(".prefab", StringComparison.OrdinalIgnoreCase) &&
            (path.StartsWith(MonsterRoot + "/", StringComparison.Ordinal) || path.StartsWith(Monster3DRoot + "/", StringComparison.Ordinal));

        private void OnEnable()
        {
            titleContent = new GUIContent("몬스터 애니메이션");
            minSize = new Vector2(950, 560);
            RefreshList();
            lastUpdate = EditorApplication.timeSinceStartup;
            EditorApplication.update += Tick;
            if (!string.IsNullOrEmpty(selectedPath)) SelectMonster(selectedPath);
            else if (monsters.Count > 0) SelectMonster(monsters[0].Path);
        }

        private void OnDisable()
        {
            EditorApplication.update -= Tick;
            preview?.Dispose();
            preview = null;
        }

        private void RefreshList()
        {
            monsters.Clear();
            foreach (string guid in AssetDatabase.FindAssets("t:Prefab", new[] { MonsterRoot, Monster3DRoot }))
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                monsters.Add(new MonsterEntry { Path = path, Name = Path.GetFileNameWithoutExtension(path), Is3D = path.StartsWith(Monster3DRoot + "/", StringComparison.Ordinal) });
            }
            monsters.Sort((a, b) => string.Compare(a.Name, b.Name, StringComparison.OrdinalIgnoreCase));
            Filter();
        }

        private void Filter()
        {
            filtered = monsters.Where(m => (kind == 0 || m.Is3D == (kind == 2)) &&
                (string.IsNullOrWhiteSpace(search) || m.Name.IndexOf(search.Trim(), StringComparison.OrdinalIgnoreCase) >= 0)).ToList();
        }

        private void SelectMonster(string path)
        {
            if (!IsMonsterPath(path)) return;
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (!prefab) return;
            string previousClip = selectedPath == path ? selectedClipKey : null;
            preview?.Dispose();
            preview = null;
            selectedPath = path;
            error = null;
            clipSearch = "";
            clipScroll = Vector2.zero;
            try
            {
                preview = new MonsterPreviewSession(prefab);
                orbit = preview.Is2D ? Vector2.zero : new Vector2(-25, 15);
                zoom = 1;
                pan = Vector3.zero;
                var clip = preview.Clips.FirstOrDefault(c => c.Key == previousClip) ?? preview.Clips.FirstOrDefault();
                if (clip != null) SelectClip(clip);
                else { selectedClipKey = null; time = 0; playing = false; }
            }
            catch (Exception exception) { error = exception.Message; Debug.LogException(exception); }
            Repaint();
        }

        private void SelectClip(MonsterPreviewSession.ClipEntry clip)
        {
            preview.Select(clip);
            selectedClipKey = clip.Key;
            time = 0;
            playing = true;
            lastUpdate = EditorApplication.timeSinceStartup;
            Repaint();
        }

        private void Tick()
        {
            double now = EditorApplication.timeSinceStartup;
            float delta = (float)Math.Min(now - lastUpdate, 0.1);
            lastUpdate = now;
            if (!playing || preview?.Current?.Clip == null || EditorApplication.isCompiling || EditorApplication.isUpdating) return;
            float length = preview.Current.Clip.length;
            time += delta * speed;
            if (time > length)
            {
                if (loop && length > 0) time %= length;
                else { time = length; playing = false; }
            }
            preview.Sample(time);
            if (now - lastRepaint >= 1.0 / 30)
            { lastRepaint = now; Repaint(); }
        }

        private void OnGUI()
        {
            rowStyle ??= new GUIStyle(EditorStyles.label) { alignment = TextAnchor.MiddleLeft, padding = new RectOffset(8, 6, 0, 0) };
            DrawHeader();
            using (new EditorGUILayout.HorizontalScope())
            {
                DrawMonsters();
                using (new EditorGUILayout.VerticalScope(GUILayout.ExpandWidth(true)))
                {
                    DrawViewport();
                    DrawPlayback();
                }
                DrawClips();
            }
            if (Event.current.type == EventType.KeyDown && Event.current.keyCode == KeyCode.Space && !EditorGUIUtility.editingTextField)
            { TogglePlay(); Event.current.Use(); }
        }

        private void DrawHeader()
        {
            using (new EditorGUILayout.HorizontalScope(EditorStyles.toolbar))
            {
                GUILayout.Label("몬스터 애니메이션", EditorStyles.boldLabel, GUILayout.Width(140));
                GUILayout.FlexibleSpace();
                using (new EditorGUI.DisabledScope(!CanOpenSelected()))
                    if (GUILayout.Button("Project 선택 불러오기", EditorStyles.toolbarButton, GUILayout.Width(150)))
                        SelectMonster(AssetDatabase.GetAssetPath(Selection.activeObject));
                if (GUILayout.Button("목록 새로고침", EditorStyles.toolbarButton, GUILayout.Width(100))) RefreshList();
            }
        }

        private void DrawMonsters()
        {
            using (new EditorGUILayout.VerticalScope(GUILayout.Width(245)))
            {
                GUILayout.Space(5);
                EditorGUI.BeginChangeCheck();
                kind = GUILayout.Toolbar(kind, new[] { "전체", "2D", "3D" });
                search = EditorGUILayout.TextField(search, EditorStyles.toolbarSearchField);
                if (EditorGUI.EndChangeCheck()) { Filter(); monsterScroll = Vector2.zero; }
                GUILayout.Label($"몬스터 {filtered.Count:N0}개", EditorStyles.miniLabel);
                // Only draw visible rows; searching 1,000+ assets doesn't load them.
                Rect area = GUILayoutUtility.GetRect(245, 0, GUILayout.ExpandHeight(true));
                const float rowHeight = 27;
                monsterScroll = GUI.BeginScrollView(area, monsterScroll, new Rect(0, 0, area.width - 16, filtered.Count * rowHeight));
                int first = Mathf.Max(0, Mathf.FloorToInt(monsterScroll.y / rowHeight));
                int last = Mathf.Min(filtered.Count, first + Mathf.CeilToInt(area.height / rowHeight) + 1);
                for (int i = first; i < last; i++)
                {
                    var monster = filtered[i];
                    var rect = new Rect(0, i * rowHeight, area.width - 16, rowHeight);
                    if (monster.Path == selectedPath) EditorGUI.DrawRect(rect, new Color(0.17f, 0.32f, 0.48f));
                    if (GUI.Button(rect, new GUIContent((monster.Is3D ? "3D  " : "2D  ") + monster.Name, monster.Path), rowStyle)) SelectMonster(monster.Path);
                }
                GUI.EndScrollView();
            }
        }

        private void DrawViewport()
        {
            using (new EditorGUILayout.HorizontalScope(EditorStyles.toolbar))
            {
                GUILayout.Label(string.IsNullOrEmpty(selectedPath) ? "몬스터를 선택하세요" : Path.GetFileNameWithoutExtension(selectedPath), EditorStyles.boldLabel);
                GUILayout.FlexibleSpace();
                if (GUILayout.Button("시점 초기화", EditorStyles.toolbarButton, GUILayout.Width(85)) && preview != null)
                { preview.Frame(); orbit = preview.Is2D ? Vector2.zero : new Vector2(-25, 15); pan = Vector3.zero; zoom = 1; }
                if (GUILayout.Button("프리팹 찾기", EditorStyles.toolbarButton, GUILayout.Width(80)))
                    EditorGUIUtility.PingObject(AssetDatabase.LoadAssetAtPath<GameObject>(selectedPath));
            }
            Rect rect = GUILayoutUtility.GetRect(100, 100, GUILayout.ExpandWidth(true), GUILayout.ExpandHeight(true));
            EditorGUI.DrawRect(rect, new Color(0.105f, 0.135f, 0.18f));
            if (preview != null)
            {
                HandleViewInput(rect);
                if (Event.current.type == EventType.Repaint)
                {
                    try
                    {
                        float scale = EditorGUIUtility.pixelsPerPoint;
                        var texture = preview.Render(Mathf.RoundToInt(rect.width * scale), Mathf.RoundToInt(rect.height * scale), orbit, zoom, pan);
                        GUI.DrawTexture(rect, texture, ScaleMode.StretchToFill, false);
                    }
                    catch (Exception exception) { error = exception.Message; playing = false; }
                }
                GUI.Label(new Rect(rect.x + 12, rect.yMax - 28, rect.width - 24, 22),
                    preview.Is2D ? "휠: 확대/축소  ·  드래그: 이동  ·  Space: 재생/일시정지" : "드래그: 회전  ·  가운데 버튼: 이동  ·  휠: 확대/축소", EditorStyles.whiteMiniLabel);
            }
            else GUI.Label(rect, "왼쪽 목록에서 몬스터를 선택하세요.", new GUIStyle(EditorStyles.centeredGreyMiniLabel) { alignment = TextAnchor.MiddleCenter });
            if (!string.IsNullOrEmpty(error)) EditorGUILayout.HelpBox(error, MessageType.Error);
        }

        private void HandleViewInput(Rect rect)
        {
            var e = Event.current;
            if (!rect.Contains(e.mousePosition)) return;
            if (e.type == EventType.ScrollWheel)
            { zoom = Mathf.Clamp(zoom * Mathf.Exp(e.delta.y * 0.06f), 0.15f, 6); e.Use(); Repaint(); }
            if (e.type == EventType.MouseDrag && (e.button == 0 || e.button == 2))
            {
                if (preview.Is2D || e.button == 2)
                {
                    float units = preview.Camera.orthographic ? preview.Camera.orthographicSize * 2 / rect.height
                        : preview.Bounds.size.magnitude * zoom / rect.height;
                    pan -= preview.Camera.transform.right * e.delta.x * units;
                    pan += preview.Camera.transform.up * e.delta.y * units;
                }
                else { orbit.x += e.delta.x * 0.5f; orbit.y = Mathf.Clamp(orbit.y + e.delta.y * 0.5f, -85, 85); }
                e.Use(); Repaint();
            }
        }

        private void DrawPlayback()
        {
            var clip = preview?.Current?.Clip;
            using (new EditorGUI.DisabledScope(!clip))
            {
                using (new EditorGUILayout.HorizontalScope())
                {
                    if (GUILayout.Button(playing ? "일시정지" : "재생", GUILayout.Width(75))) TogglePlay();
                    if (GUILayout.Button("처음", GUILayout.Width(45))) Seek(0);
                    if (GUILayout.Button("◀", GUILayout.Width(28))) Step(-1);
                    if (GUILayout.Button("▶", GUILayout.Width(28))) Step(1);
                    loop = GUILayout.Toggle(loop, "반복", GUILayout.Width(48));
                    GUILayout.FlexibleSpace();
                    GUILayout.Label("속도", GUILayout.Width(28));
                    speed = EditorGUILayout.Slider(speed, 0.1f, 3, GUILayout.MinWidth(130));
                }
                using (new EditorGUILayout.HorizontalScope())
                {
                    EditorGUI.BeginChangeCheck();
                    float value = GUILayout.HorizontalSlider(time, 0, clip ? Mathf.Max(clip.length, 0.001f) : 1);
                    if (EditorGUI.EndChangeCheck()) Seek(value);
                    GUILayout.Label($"{time:0.00} / {(clip ? clip.length : 0):0.00}s", GUILayout.Width(100));
                }
                GUILayout.Label(clip ? $"{clip.name}  ·  {clip.frameRate:0.##} fps  ·  프레임 {Mathf.RoundToInt(time * clip.frameRate)}" : "연결된 애니메이션이 없습니다.", EditorStyles.miniLabel);
            }
        }

        private void TogglePlay()
        {
            if (preview?.Current?.Clip == null) return;
            if (!playing && time >= preview.Current.Clip.length) Seek(0);
            playing = !playing;
            lastUpdate = EditorApplication.timeSinceStartup;
            Repaint();
        }
        private void Step(int delta) { playing = false; Seek(time + delta / Mathf.Max(preview?.Current?.Clip?.frameRate ?? 30, 1)); }
        private void Seek(float value)
        {
            if (preview?.Current?.Clip == null) return;
            time = Mathf.Clamp(value, 0, preview.Current.Clip.length);
            preview.Sample(time);
            Repaint();
        }

        private void DrawClips()
        {
            using (new EditorGUILayout.VerticalScope(GUILayout.Width(245)))
            {
                GUILayout.Space(5);
                GUILayout.Label($"연결된 애니메이션 {preview?.Clips.Count ?? 0}개", EditorStyles.boldLabel);
                clipSearch = EditorGUILayout.TextField(clipSearch, EditorStyles.toolbarSearchField);
                clipScroll = EditorGUILayout.BeginScrollView(clipScroll);
                if (preview != null)
                    foreach (var clip in preview.Clips)
                    {
                        if (!string.IsNullOrWhiteSpace(clipSearch) && clip.Clip.name.IndexOf(clipSearch, StringComparison.OrdinalIgnoreCase) < 0) continue;
                        Rect rect = GUILayoutUtility.GetRect(220, 42);
                        if (clip.Key == selectedClipKey) EditorGUI.DrawRect(rect, new Color(0.17f, 0.32f, 0.48f));
                        if (GUI.Button(rect, new GUIContent(clip.Clip.name + "\n" + $"{clip.Clip.length:0.00}s  ·  {clip.Clip.frameRate:0.#} fps", clip.AssetPath), rowStyle)) SelectClip(clip);
                    }
                EditorGUILayout.EndScrollView();
                GUILayout.Label("클릭하면 바로 재생됩니다.", EditorStyles.miniLabel);
            }
        }
    }
}
