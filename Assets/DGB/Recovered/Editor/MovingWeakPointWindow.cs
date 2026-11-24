using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace ProjectN.Resources.Editor
{
    internal sealed class MovingWeakPointWindow : EditorWindow
    {
        private const string AssetRoot = "Assets/DGB/PatchResources/units/monster_3d/1c/iboss_dokebiking/";
        private const float Width = 5f;
        private const float Length = 15f;
        private const float ProjectileRange = 24f;
        private const float ProjectileSpeed = 16f;
        private const float ProjectileRadius = 0.14f;
        private const float WeakRadius = 0.49f;
        private const float ClubLength = 2.42f;
        private const float BodyRadius = 1.15f;
        private const float Step = 1f / 120f;
        private const int SocketSamplesPerSecond = 60;
        private const int Damage = 500;
        private static readonly Vector3 Muzzle = new Vector3(0, 1.35f, 0);
        private static readonly Color Mint = new Color(0.42f, 1f, 0.63f);
        private static readonly Color BodyTint = new Color(0.2f, 0.8f, 1f);
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int ColorId = Shader.PropertyToID("_Color");

        private enum Skill { None, Area, Projectile }
        private enum Hit { None, Body, WeakPoint }
        private enum NetworkAction { Area = 1, Projectile, ToggleWalk, Reset }

        private readonly struct ClubSpan
        {
            public readonly Vector3 Start;
            public readonly Vector3 End;
            public Vector3 Center => (Start + End) / 2;
            public ClubSpan(Vector3 start, Vector3 end) { Start = start; End = end; }
        }

        private static readonly List<MovingWeakPointWindow> networkWindows = new List<MovingWeakPointWindow>();
        private readonly List<Material> materials = new List<Material>();
        private WeakPointQaNetwork network;
        private WeakPointQaNetwork.Snapshot serverState;
        private Vector3[] bodyTrack;
        private ClubSpan[] clubTrack;
        private Vector3 bakedBodyPosition;
        private ClubSpan bakedClub;
        private float clipLength;
        private float peakSocketErrorCm;
        private MonsterPreviewSession preview;
        private Transform bossRoot;
        private Transform clubVisual;
        private CapsuleCollider clubHitbox;
        private Transform body;
        private Transform shot;
        private Transform impactMarker;
        private Transform[] guides;
        private Renderer[] bossRenderers;
        private MaterialPropertyBlock bodyHighlight;
        private bool bodyHighlighted;
        private Material[] weaponMaterials;
        private Color[] weaponColors;
        private bool weaponHighlighted;
        private Material guideMaterial;
        private Vector3 direction = Vector3.forward;
        private Vector3 shotDirection;
        private Vector3 impactPosition;
        private Quaternion areaRotation;
        private Vector3 areaDirection;
        private Skill aiming;
        private Hit predicted;
        private int bossHp;
        private int weakHp;
        private bool paused;
        private bool showHitbox;
        private bool shotActive;
        private float shotDistance;
        private float walkTime;
        private float areaTime;
        private float impactTime;
        private double lastUpdate;
        private double accumulated;
        private string result;
        private string setupError;
        private GUIStyle overlayStyle;

        [MenuItem("Tools/ProjectN/Moving Weak Point QA")]
        private static void Open()
        {
            var window = GetWindow<MovingWeakPointWindow>("이동 약점 QA");
            window.minSize = new Vector2(650, 445);
            window.Show();
        }

        private void OnEnable()
        {
            EditorApplication.update += Tick;
            lastUpdate = EditorApplication.timeSinceStartup;
        }

        private void OnDisable()
        {
            EditorApplication.update -= Tick;
            network?.Dispose();
            network = null;
            ReleasePreview();
        }

        [MenuItem("Tools/ProjectN/Moving Weak Point QA - Local Server + 2 Clients")]
        private static void OpenNetworkTrial()
        {
            foreach (var window in networkWindows)
                if (window) window.Close();
            networkWindows.Clear();

            var host = new WeakPointQaNetwork();
            OpenNetworkWindow("약점 QA · 서버", host);
            OpenNetworkWindow("약점 QA · 클라이언트 A", new WeakPointQaNetwork(host.Port));
            OpenNetworkWindow("약점 QA · 클라이언트 B", new WeakPointQaNetwork(host.Port));
        }

        private static void OpenNetworkWindow(string title, WeakPointQaNetwork connection)
        {
            var window = CreateInstance<MovingWeakPointWindow>();
            window.network = connection;
            window.titleContent = new GUIContent(title);
            window.minSize = new Vector2(650, 445);
            networkWindows.Add(window);
            window.Show();
        }

        private void ReleasePreview()
        {
            preview?.Dispose();
            preview = null;
            foreach (var material in materials)
                if (material) DestroyImmediate(material);
            materials.Clear();
        }

        private void Initialize()
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(AssetRoot + "mesh/iboss_dokebiking.prefab");
            var walk = AssetDatabase.LoadAssetAtPath<AnimationClip>(AssetRoot + "anim/iboss_dokebiking_walk.anim");
            if (!prefab || !walk)
                throw new InvalidOperationException("DGB 도깨비왕 모델 또는 걷기 클립을 찾을 수 없습니다.");

            preview = new MonsterPreviewSession(prefab);
            preview.Select(new MonsterPreviewSession.ClipEntry { Clip = walk, RootPath = "" });
            preview.Camera.orthographic = true;
            var hand = FindBone("#Dummy_Hand_R");
            body = FindBone("Bip001 Spine1");
            bossRenderers = preview.Instance.GetComponentsInChildren<Renderer>();
            bodyHighlight = new MaterialPropertyBlock();
            bodyHighlighted = false;

            bossRoot = new GameObject("Patrol Root").transform;
            SceneManager.MoveGameObjectToScene(bossRoot.gameObject, preview.Camera.scene);
            preview.Instance.transform.SetParent(bossRoot, true);
            var modelHeight = Mathf.Max(0.1f, preview.Bounds.size.y);
            var modelScale = 3.3f / modelHeight;
            bossRoot.localScale = Vector3.one * modelScale;

            guideMaterial = MakeMaterial(Mint);
            BuildWeapon(hand);

            var floor = Shape(PrimitiveType.Cube, "Arena", MakeMaterial(new Color(0.11f, 0.16f, 0.22f)));
            floor.position = new Vector3(0, -0.16f, 8);
            floor.localScale = new Vector3(40, 0.3f, 38);
            var gridMaterial = MakeMaterial(new Color(0.18f, 0.24f, 0.31f));
            for (int offset = -16; offset <= 16; offset += 2)
            {
                Beam(Shape(PrimitiveType.Cube, "Grid", gridMaterial),
                    new Vector3(offset, 0, -8), new Vector3(offset, 0, 24), 0.025f);
                Beam(Shape(PrimitiveType.Cube, "Grid", gridMaterial),
                    new Vector3(-16, 0, 8 + offset), new Vector3(16, 0, 8 + offset), 0.025f);
            }

            var player = Shape(PrimitiveType.Capsule, "Player", MakeMaterial(new Color(0.24f, 0.65f, 1f)));
            player.position = new Vector3(0, 0.85f, 0);
            player.localScale = new Vector3(0.8f, 0.85f, 0.8f);
            shot = Shape(PrimitiveType.Sphere, "Projectile", MakeMaterial(new Color(0.34f, 0.85f, 1f)));
            shot.localScale = Vector3.one * (ProjectileRadius * 2);
            impactMarker = Shape(PrimitiveType.Sphere, "Impact", MakeMaterial(new Color(1f, 0.31f, 0.20f)));
            impactMarker.localScale = Vector3.one * 0.38f;
            guides = new Transform[4];
            for (int i = 0; i < guides.Length; i++)
                guides[i] = Shape(PrimitiveType.Cube, "Aim Guide", guideMaterial);

            clipLength = walk.length;
            if (clipLength <= 0) throw new InvalidOperationException("걷기 클립의 길이가 0입니다.");
            if (network?.IsServer == true) BakeClubTracks();
            ResetTrial();
        }

        private void BuildWeapon(Transform hand)
        {
            clubVisual = new GameObject("Dokkaebi Club").transform;
            SceneManager.MoveGameObjectToScene(clubVisual.gameObject, preview.Camera.scene);
            clubVisual.position = hand.position;
            clubVisual.rotation = Quaternion.LookRotation(new Vector3(1, 0.38f, -0.28f));
            clubVisual.SetParent(hand, true);

            weaponColors = new[]
            {
                new Color(0.39f, 0.20f, 0.08f),
                new Color(0.58f, 0.33f, 0.13f),
                new Color(0.72f, 0.58f, 0.25f)
            };
            weaponMaterials = new Material[weaponColors.Length];
            for (int i = 0; i < weaponColors.Length; i++)
                weaponMaterials[i] = MakeMaterial(weaponColors[i]);
            weaponHighlighted = false;

            AddClubPart(PrimitiveType.Capsule, "Grip", weaponMaterials[0],
                new Vector3(0, 0, 0.20f), new Vector3(0.29f, 0.49f, 0.29f));
            AddClubPart(PrimitiveType.Capsule, "Wooden Head", weaponMaterials[1],
                new Vector3(0, 0, 1.27f), new Vector3(0.80f, 0.80f, 0.80f));
            AddClubPart(PrimitiveType.Cylinder, "Collar", weaponMaterials[2],
                new Vector3(0, 0, 0.76f), new Vector3(0.62f, 0.07f, 0.62f));

            for (int row = 0; row < 2; row++)
            {
                for (int stud = 0; stud < 4; stud++)
                {
                    float angle = (stud + row * 0.5f) * Mathf.PI / 2;
                    AddClubPart(PrimitiveType.Sphere, "Metal Stud", weaponMaterials[2],
                        new Vector3(0.37f * Mathf.Cos(angle), 0.37f * Mathf.Sin(angle), 1.14f + row * 0.44f),
                        Vector3.one * 0.20f);
                }
            }

            var hitbox = new GameObject("Dokkaebi Club Hitbox");
            SceneManager.MoveGameObjectToScene(hitbox, preview.Camera.scene);
            hitbox.transform.SetParent(clubVisual, false);
            hitbox.transform.localPosition = Vector3.forward * 0.89f;
            clubHitbox = hitbox.AddComponent<CapsuleCollider>();
            clubHitbox.direction = 2;
            clubHitbox.height = ClubLength;
            clubHitbox.radius = WeakRadius;
            // QA resolves this capsule analytically, including its motion between ticks.
            clubHitbox.enabled = false;
        }

        private void AddClubPart(PrimitiveType type, string partName, Material material, Vector3 offset, Vector3 scale)
        {
            var part = Shape(type, partName, material);
            part.SetParent(clubVisual, false);
            part.localPosition = offset;
            part.localRotation = Quaternion.Euler(90, 0, 0);
            part.localScale = scale;
        }

        private void SetWeaponHighlight(bool highlighted)
        {
            if (weaponHighlighted == highlighted) return;
            weaponHighlighted = highlighted;
            for (int i = 0; i < weaponMaterials.Length; i++)
                weaponMaterials[i].color = highlighted ? Color.Lerp(weaponColors[i], Mint, 0.82f) : weaponColors[i];
        }


        private Transform FindBone(string boneName)
        {
            foreach (var bone in preview.Instance.GetComponentsInChildren<Transform>(true))
                if (bone.name == boneName) return bone;
            throw new InvalidOperationException("도깨비왕 모델에 소켓이 없습니다. " + boneName);
        }

        private Material MakeMaterial(Color color)
        {
            var material = new Material(Shader.Find("Universal Render Pipeline/Unlit"))
                { hideFlags = HideFlags.HideAndDontSave };
            material.color = color;
            materials.Add(material);
            return material;
        }

        private Transform Shape(PrimitiveType type, string objectName, Material material)
        {
            var primitive = GameObject.CreatePrimitive(type);
            primitive.name = objectName;
            SceneManager.MoveGameObjectToScene(primitive, preview.Camera.scene);
            DestroyImmediate(primitive.GetComponent<Collider>());
            primitive.GetComponent<Renderer>().sharedMaterial = material;
            return primitive.transform;
        }

        private void ResetTrial()
        {
            bossHp = 10000;
            weakHp = 1000;
            walkTime = areaTime = impactTime = 0;
            peakSocketErrorCm = 0;
            aiming = Skill.None;
            predicted = Hit.None;
            shotActive = false;
            shot.gameObject.SetActive(false);
            clubVisual.gameObject.SetActive(true);
            result = "아래 스킬 아이콘을 드래그해 몬스터 쪽에서 놓으세요.";
            UpdatePatrolRoot();
            UpdateHitPose();
            UpdateGuides();
        }

        private void UpdatePatrolRoot()
        {
            float phase = walkTime * 0.72f;
            bossRoot.position = new Vector3(4.8f * Mathf.Sin(phase), 0, 9.5f);
            // Turn smoothly along the patrol. The walk clip animates the hand in local space.
            bossRoot.rotation = Quaternion.Euler(0, 90 * Mathf.Clamp(Mathf.Cos(phase) * 3, -1f, 1f), 0);
        }

        private float ClipTime => Mathf.Repeat(walkTime, clipLength);

        private ClubSpan VisualClub
        {
            get
            {
                var hitbox = clubHitbox.transform;
                var offset = Vector3.forward * (clubHitbox.height / 2 - clubHitbox.radius);
                return new ClubSpan(hitbox.TransformPoint(-offset), hitbox.TransformPoint(offset));
            }
        }

        private void BakeClubTracks()
        {
            int segments = Mathf.CeilToInt(clipLength * SocketSamplesPerSecond);
            bodyTrack = new Vector3[segments + 1];
            clubTrack = new ClubSpan[segments + 1];
            for (int sample = 0; sample <= segments; sample++)
            {
                preview.Sample(clipLength * sample / segments);
                bodyTrack[sample] = bossRoot.InverseTransformPoint(body.position);
                var club = VisualClub;
                clubTrack[sample] = new ClubSpan(
                    bossRoot.InverseTransformPoint(club.Start), bossRoot.InverseTransformPoint(club.End));
            }
        }

        private void UpdateHitPose()
        {
            if (clubTrack == null)
            {
                preview.Sample(ClipTime);
                return;
            }

            int segments = clubTrack.Length - 1;
            float frame = ClipTime * segments / clipLength;
            int lower = Mathf.Min(Mathf.FloorToInt(frame), segments - 1);
            float blend = frame - lower;
            bakedBodyPosition = bossRoot.TransformPoint(Vector3.Lerp(bodyTrack[lower], bodyTrack[lower + 1], blend));
            var previous = clubTrack[lower];
            var next = clubTrack[lower + 1];
            bakedClub = new ClubSpan(
                bossRoot.TransformPoint(Vector3.Lerp(previous.Start, next.Start, blend)),
                bossRoot.TransformPoint(Vector3.Lerp(previous.End, next.End, blend)));
        }

        private void Tick()
        {
            double now = EditorApplication.timeSinceStartup;
            accumulated += Math.Min(now - lastUpdate, 0.1);
            lastUpdate = now;
            if (network != null) EnsurePreview();
            if (guides == null || preview == null)
            {
                accumulated = 0;
                return;
            }

            if (network != null && !network.IsServer)
            {
                accumulated = 0;
                var snapshot = network.Poll(now);
                if (snapshot != null) ApplySnapshot(snapshot);
                Repaint();
                return;
            }

            network?.ReadCommands(ApplyCommand);
            while (accumulated >= Step)
            {
                accumulated -= Step;
                Vector3 oldBody = BodyPosition;
                ClubSpan oldClub = Club;
                if (!paused && bossHp > 0)
                {
                    walkTime += Step;
                    UpdatePatrolRoot();
                    UpdateHitPose();
                }

                if (shotActive) AdvanceProjectile(oldBody, oldClub);
                areaTime = Mathf.Max(0, areaTime - Step);
                impactTime = Mathf.Max(0, impactTime - Step);
            }

            network?.Publish(now, CaptureSnapshot);
            Repaint();
        }

        private WeakPointQaNetwork.Snapshot CaptureSnapshot() => new WeakPointQaNetwork.Snapshot
        {
            bossHp = bossHp,
            weakHp = weakHp,
            walkTime = walkTime,
            bossPosition = bossRoot.position,
            bossRotation = bossRoot.rotation,
            bodyPosition = BodyPosition,
            clubStart = Club.Start,
            clubEnd = Club.End,
            paused = paused,
            shotActive = shotActive,
            shotPosition = shot.position,
            areaTime = areaTime,
            areaDirection = areaDirection,
            impactTime = impactTime,
            impactPosition = impactPosition,
            result = result
        };

        private void ApplySnapshot(WeakPointQaNetwork.Snapshot snapshot)
        {
            if (snapshot.walkTime < walkTime) peakSocketErrorCm = 0;
            serverState = snapshot;
            bossHp = snapshot.bossHp;
            weakHp = snapshot.weakHp;
            walkTime = snapshot.walkTime;
            bossRoot.SetPositionAndRotation(snapshot.bossPosition, snapshot.bossRotation);
            preview.Sample(ClipTime);
            paused = snapshot.paused;
            shotActive = snapshot.shotActive;
            shot.position = snapshot.shotPosition;
            shot.gameObject.SetActive(shotActive);
            clubVisual.gameObject.SetActive(weakHp > 0);
            areaTime = snapshot.areaTime;
            areaDirection = snapshot.areaDirection;
            impactTime = snapshot.impactTime;
            impactPosition = snapshot.impactPosition;
            result = snapshot.result;
        }

        private void ApplyCommand(WeakPointQaNetwork.Command command)
        {
            switch ((NetworkAction)command.action)
            {
                case NetworkAction.ToggleWalk:
                    paused = !paused;
                    break;
                case NetworkAction.Reset:
                    ResetTrial();
                    break;
                case NetworkAction.Area:
                case NetworkAction.Projectile:
                    var castDirection = command.direction;
                    if (command.action == (int)NetworkAction.Area) castDirection.y = 0;
                    float magnitude = castDirection.sqrMagnitude;
                    if (bossHp > 0 && !shotActive && magnitude >= 0.5f && magnitude <= 1.5f)
                        Fire((Skill)command.action, castDirection.normalized);
                    break;
            }
        }

        private bool CanSendInput => network == null || (!network.IsServer &&
            network.IsConnected(EditorApplication.timeSinceStartup));

        private void ChangeTrial(NetworkAction action)
        {
            if (network == null || network.IsServer)
                ApplyCommand(new WeakPointQaNetwork.Command { action = (int)action });
            else if (CanSendInput)
                network.Queue((int)action, Vector3.zero);
        }

        private Hit AreaHit(Vector3 forward, Quaternion rotation)
        {
            var center = forward * (Length / 2) + Vector3.up * 3f;
            if (weakHp > 0 && ClubOverlapsArea(Club, center, rotation))
                return Hit.WeakPoint;
            return OverlapsArea(BodyPosition, BodyRadius, center, rotation) ? Hit.Body : Hit.None;
        }

        private Vector3 BodyPosition => serverState?.bodyPosition ??
            (bodyTrack != null ? bakedBodyPosition : body.position);
        private ClubSpan Club => serverState != null
            ? new ClubSpan(serverState.clubStart, serverState.clubEnd)
            : clubTrack != null ? bakedClub : VisualClub;

        private static bool ClubOverlapsArea(ClubSpan club, Vector3 center, Quaternion rotation)
        {
            Quaternion inverse = Quaternion.Inverse(rotation);
            Vector3 start = inverse * (club.Start - center);
            Vector3 end = inverse * (club.End - center);
            float low = 0;
            float high = 1;
            // Squared distance from a segment point to a box is convex along the segment.
            for (int i = 0; i < 24; i++)
            {
                float left = (2 * low + high) / 3;
                float right = (low + 2 * high) / 3;
                if (AreaDistanceSquared(Vector3.Lerp(start, end, left)) <= AreaDistanceSquared(Vector3.Lerp(start, end, right)))
                    high = right;
                else
                    low = left;
            }
            return AreaDistanceSquared(Vector3.Lerp(start, end, (low + high) / 2)) <= WeakRadius * WeakRadius;
        }

        private static bool OverlapsArea(Vector3 sphere, float radius, Vector3 center, Quaternion rotation)
        {
            return AreaDistanceSquared(Quaternion.Inverse(rotation) * (sphere - center)) <= radius * radius;
        }

        private static float AreaDistanceSquared(Vector3 point)
        {
            Vector3 nearest = new Vector3(
                Mathf.Clamp(point.x, -Width / 2, Width / 2),
                Mathf.Clamp(point.y, -3f, 3f),
                Mathf.Clamp(point.z, -Length / 2, Length / 2));
            return (point - nearest).sqrMagnitude;
        }

        private Hit FirstHit(Vector3 start, Vector3 end, Vector3 oldBody, ClubSpan oldClub, out float fraction)
        {
            float bodyTime = Contact(start - oldBody, end - BodyPosition, BodyRadius + ProjectileRadius);
            float weakTime = weakHp > 0
                ? ClubContact(start, end, oldClub, Club, WeakRadius + ProjectileRadius)
                : float.PositiveInfinity;
            fraction = Mathf.Min(bodyTime, weakTime);
            if (float.IsPositiveInfinity(fraction)) return Hit.None;
            return weakTime < bodyTime ? Hit.WeakPoint : Hit.Body;
        }

        private static Vector3 ClosestClubPoint(Vector3 point, ClubSpan club)
        {
            Vector3 axis = club.End - club.Start;
            float lengthSquared = axis.sqrMagnitude;
            if (lengthSquared < 0.00000001f) return club.Start;
            float along = Mathf.Clamp01(Vector3.Dot(point - club.Start, axis) / lengthSquared);
            return club.Start + axis * along;
        }

        private static float ClubContact(Vector3 start, Vector3 end, ClubSpan before, ClubSpan after, float radius)
        {
            Vector3 travel = end - start;
            float speedBound = Mathf.Max(
                (travel - (after.Start - before.Start)).magnitude,
                (travel - (after.End - before.End)).magnitude);
            float time = 0;
            for (int i = 0; i < 64 && time <= 1; i++)
            {
                Vector3 projectile = Vector3.Lerp(start, end, time);
                var club = new ClubSpan(Vector3.Lerp(before.Start, after.Start, time),
                    Vector3.Lerp(before.End, after.End, time));
                float gap = Vector3.Distance(projectile, ClosestClubPoint(projectile, club)) - radius;
                if (gap <= 0.0001f) return time;
                if (speedBound <= 0.00001f) break;
                // This bound prevents a moving club from passing through the shot between samples.
                time += gap / speedBound;
            }
            return float.PositiveInfinity;
        }

        // Moving projectile against a moving sphere in relative coordinates.
        private static float Contact(Vector3 from, Vector3 to, float radius)
        {
            Vector3 delta = to - from;
            float c = from.sqrMagnitude - radius * radius;
            if (c <= 0) return 0;
            float a = delta.sqrMagnitude;
            float b = Vector3.Dot(from, delta);
            float d = b * b - a * c;
            if (a <= 0.00000001f || b >= 0 || d < 0) return float.PositiveInfinity;
            float t = (-b - Mathf.Sqrt(d)) / a;
            return t >= 0 && t <= 1 ? t : float.PositiveInfinity;
        }

        private void AdvanceProjectile(Vector3 oldBody, ClubSpan oldClub)
        {
            Vector3 start = shot.position;
            float distance = Mathf.Min(ProjectileSpeed * Step, ProjectileRange - shotDistance);
            Vector3 end = start + shotDirection * distance;
            Hit hit = FirstHit(start, end, oldBody, oldClub, out float fraction);
            if (hit != Hit.None)
            {
                shot.position = Vector3.Lerp(start, end, fraction);
                ApplyHit(hit, "발사체", shot.position);
                shotActive = false;
            }
            else
            {
                shot.position = end;
                shotDistance += distance;
                if (shotDistance >= ProjectileRange)
                {
                    shotActive = false;
                    result = "발사체 빗나감";
                }
            }
            shot.gameObject.SetActive(shotActive);
        }

        private void ApplyHit(Hit hit, string skillName, Vector3 contact)
        {
            if (hit == Hit.None)
            {
                result = skillName + " 빗나감";
                return;
            }
            bossHp = Mathf.Max(0, bossHp - Damage);
            if (hit == Hit.WeakPoint) weakHp = Mathf.Max(0, weakHp - Damage);
            clubVisual.gameObject.SetActive(weakHp > 0);
            impactPosition = contact;
            impactTime = 0.32f;
            result = hit == Hit.Body ? skillName + " → 몸통"
                : skillName + (weakHp == 0 ? " → 약점 파괴" : " → 약점");
        }

        private void AimAt(Rect view, Vector2 mouse)
        {
            var ray = preview.Camera.ViewportPointToRay(new Vector3(
                (mouse.x - view.x) / view.width, 1 - (mouse.y - view.y) / view.height));
            var plane = new Plane(Vector3.up, aiming == Skill.Area ? Vector3.zero : Muzzle);
            if (!plane.Raycast(ray, out float distance)) return;
            Vector3 target = ray.GetPoint(distance);
            if (aiming == Skill.Projectile)
            {
                // When the cursor is over a collider, aim through the cursor at that depth.
                ClubSpan club = Club;
                float rayLength = preview.Camera.farClipPlane;
                float clubDepth = weakHp > 0
                    ? ClubContact(ray.origin, ray.GetPoint(rayLength), club, club, WeakRadius)
                    : float.PositiveInfinity;
                Vector3 center = BodyPosition;
                float bodyDepth = Vector3.Dot(center - ray.origin, ray.direction);
                Vector3 bodyAim = ray.GetPoint(bodyDepth);
                if (!float.IsPositiveInfinity(clubDepth))
                    target = ClosestClubPoint(ray.GetPoint(clubDepth * rayLength), club);
                else if (bodyDepth > 0 && (bodyAim - center).sqrMagnitude <= BodyRadius * BodyRadius)
                    target = bodyAim;
            }

            Vector3 offset = target - (aiming == Skill.Area ? Vector3.zero : Muzzle);
            if (offset.sqrMagnitude < 0.005f) return;
            direction = offset.normalized;
            predicted = aiming == Skill.Area
                ? AreaHit(direction, Quaternion.LookRotation(direction))
                : FirstHit(Muzzle, Muzzle + direction * ProjectileRange, BodyPosition, Club, out _);
        }

        private void Fire(Skill skill, Vector3 castDirection)
        {
            if (skill == Skill.Area)
            {
                areaDirection = castDirection;
                areaRotation = Quaternion.LookRotation(castDirection);
                areaTime = 0.24f;
                var hit = AreaHit(areaDirection, areaRotation);
                ApplyHit(hit, "직선 범위", hit == Hit.WeakPoint ? Club.Center : BodyPosition);
            }
            else
            {
                shot.position = Muzzle;
                shotDirection = castDirection;
                shotDistance = 0;
                shotActive = true;
                shot.gameObject.SetActive(true);
                result = "발사체 비행 중";
            }
        }

        private static void Beam(Transform line, Vector3 start, Vector3 end, float width)
        {
            line.position = (start + end) / 2;
            line.rotation = Quaternion.LookRotation(end - start);
            line.localScale = new Vector3(width, width, Vector3.Distance(start, end));
        }

        private void UpdateGuides()
        {
            bool area = aiming == Skill.Area || (aiming == Skill.None && areaTime > 0);
            bool projectile = aiming == Skill.Projectile;
            SetBodyHighlight(aiming != Skill.None && predicted == Hit.Body);
            SetWeaponHighlight(aiming != Skill.None && predicted == Hit.WeakPoint);
            guideMaterial.color = area && aiming == Skill.None ? Color.white : new Color(0.2f, 0.75f, 1f);
            impactMarker.gameObject.SetActive(impactTime > 0);
            impactMarker.position = impactPosition;

            for (int i = 0; i < guides.Length; i++)
                guides[i].gameObject.SetActive(area || (projectile && i == 0));

            if (area)
            {
                Vector3 forward = aiming == Skill.Area ? direction : areaDirection;
                Vector3 origin = Vector3.up * 0.06f;
                Vector3 side = Vector3.Cross(Vector3.up, forward) * (Width / 2);
                Vector3 end = origin + forward * Length;
                Beam(guides[0], origin - side, end - side, 0.09f);
                Beam(guides[1], origin + side, end + side, 0.09f);
                Beam(guides[2], origin - side, origin + side, 0.09f);
                Beam(guides[3], end - side, end + side, 0.09f);
            }
            else if (projectile)
            {
                FirstHit(Muzzle, Muzzle + direction * ProjectileRange, BodyPosition, Club, out float t);
                float distance = float.IsPositiveInfinity(t) ? ProjectileRange : ProjectileRange * t;
                Beam(guides[0], Muzzle, Muzzle + direction * Mathf.Max(0.01f, distance), 0.06f);
            }
        }

        private void SetBodyHighlight(bool highlighted)
        {
            if (bodyHighlighted == highlighted) return;
            bodyHighlighted = highlighted;

            foreach (var renderer in bossRenderers)
            {
                if (!renderer.enabled) continue;
                var slots = renderer.sharedMaterials;
                for (int index = 0; index < slots.Length; index++)
                {
                    var material = slots[index];
                    if (!material) continue;
                    int colorId = material.HasProperty(BaseColorId) ? BaseColorId : ColorId;
                    if (!material.HasProperty(colorId)) continue;

                    if (!highlighted)
                    {
                        renderer.SetPropertyBlock(null, index);
                        continue;
                    }

                    bodyHighlight.Clear();
                    var tint = Color.Lerp(material.GetColor(colorId), BodyTint, 0.8f);
                    tint.a = material.GetColor(colorId).a;
                    bodyHighlight.SetColor(colorId, tint);
                    renderer.SetPropertyBlock(bodyHighlight, index);
                }
            }
        }

        private void EnsurePreview()
        {
            if (preview == null && setupError == null)
            {
                try { Initialize(); }
                catch (Exception exception)
                {
                    ReleasePreview();
                    setupError = exception.Message;
                }
            }
        }

        private void OnGUI()
        {
            EnsurePreview();
            if (setupError != null)
            {
                EditorGUILayout.HelpBox(setupError, MessageType.Error);
                if (GUILayout.Button("다시 시도")) setupError = null;
                return;
            }

            var view = new Rect(0, 38, position.width, Mathf.Max(100, position.height - 125));
            var areaIcon = new Rect(12, view.yMax + 10, 160, 38);
            var projectileIcon = new Rect(180, view.yMax + 10, 148, 38);
            var current = Event.current;
            int control = GUIUtility.GetControlID(FocusType.Passive);
            if (current.type == EventType.MouseDown && current.button == 0 && CanSendInput && bossHp > 0 && !shotActive)
            {
                aiming = areaIcon.Contains(current.mousePosition) ? Skill.Area
                    : projectileIcon.Contains(current.mousePosition) ? Skill.Projectile : Skill.None;
                if (aiming != Skill.None)
                {
                    direction = Vector3.forward;
                    GUIUtility.hotControl = control;
                    current.Use();
                }
            }
            if (aiming != Skill.None && view.Contains(current.mousePosition))
                AimAt(view, current.mousePosition);
            else
                predicted = Hit.None;
            if (GUIUtility.hotControl == control && current.type == EventType.MouseUp && current.button == 0)
            {
                if (aiming != Skill.None && CanSendInput && view.Contains(current.mousePosition))
                {
                    if (network == null) Fire(aiming, direction);
                    else network.Queue((int)aiming, direction);
                }
                GUIUtility.hotControl = 0;
                aiming = Skill.None;
                current.Use();
            }
            if (GUIUtility.hotControl == control && current.type == EventType.KeyDown && current.keyCode == KeyCode.Escape)
            {
                GUIUtility.hotControl = 0;
                aiming = Skill.None;
                current.Use();
            }

            if (current.type == EventType.Repaint)
            {
                // The host window samples the visual pose only for drawing.
                if (clubTrack != null) preview.Sample(ClipTime);
                UpdateGuides();
                float aspect = view.width / view.height;
                float oldScale = Mathf.Max(preview.Bounds.extents.y, preview.Bounds.extents.x / aspect, 0.05f);
                float wantedScale = Mathf.Max(9.3f, 12f / aspect);
                Vector3 focus = new Vector3(0, 0.9f, 7.7f);
                var texture = preview.Render(Mathf.RoundToInt(view.width), Mathf.RoundToInt(view.height),
                    new Vector2(0, 56), wantedScale / (1.3f * oldScale), focus - preview.Bounds.center);
                GUI.DrawTexture(view, texture, ScaleMode.StretchToFill);
                if (showHitbox && weakHp > 0) DrawClubHitbox(view);
            }

            DrawHud(view, areaIcon, projectileIcon);
        }

        private void DrawClubHitbox(Rect view)
        {
            var camera = preview.Camera;
            var club = Club;
            Vector3 start = camera.WorldToViewportPoint(club.Start);
            Vector3 end = camera.WorldToViewportPoint(club.End);
            if (start.z <= 0 || end.z <= 0) return;
            Vector3 a = new Vector3(start.x * view.width, (1 - start.y) * view.height);
            Vector3 b = new Vector3(end.x * view.width, (1 - end.y) * view.height);
            float radius = WeakRadius * view.height / (2 * camera.orthographicSize);
            Vector3 side = Vector3.Cross(Vector3.forward, (b - a).normalized) * radius;
            GUI.BeginGroup(view);
            Handles.BeginGUI();
            using (new Handles.DrawingScope(new Color(0.45f, 0.88f, 1f)))
            {
                Handles.DrawWireDisc(a, Vector3.forward, radius, 2f);
                Handles.DrawWireDisc(b, Vector3.forward, radius, 2f);
                Handles.DrawLine(a + side, b + side, 2f);
                Handles.DrawLine(a - side, b - side, 2f);
            }
            Handles.EndGUI();
            GUI.EndGroup();
        }

        private void DrawHud(Rect view, Rect areaIcon, Rect projectileIcon)
        {
            EditorGUI.ProgressBar(new Rect(12, 9, (position.width - 34) / 2, 20),
                bossHp / 10000f, $"보스  {bossHp:N0} / 10,000");
            EditorGUI.ProgressBar(new Rect((position.width + 10) / 2, 9, (position.width - 34) / 2, 20),
                weakHp / 1000f, weakHp > 0 ? $"방망이 약점  {weakHp:N0} / 1,000" : "방망이 파괴");

            GUI.Box(areaIcon, "▰  직선 범위  5 × 15m", aiming == Skill.Area ? EditorStyles.helpBox : GUI.skin.button);
            GUI.Box(projectileIcon, "●  발사체", aiming == Skill.Projectile ? EditorStyles.helpBox : GUI.skin.button);
            if (GUI.Button(new Rect(position.width - 196, areaIcon.y, 100, 38), paused ? "걷기 재개" : "걷기 정지"))
                ChangeTrial(NetworkAction.ToggleWalk);
            if (GUI.Button(new Rect(position.width - 88, areaIcon.y, 76, 38), "초기화"))
                ChangeTrial(NetworkAction.Reset);

            string status = network == null ? result : network.IsServer
                ? $"서버  ·  연결 {network.ClientCount}/2  ·  {result}"
                : CanSendInput ? $"서버 연결  ·  {result}" : "로컬 서버 연결 대기 중";
            GUI.Label(new Rect(12, areaIcon.yMax + 6, position.width - 24, 22), status);
            showHitbox = GUI.Toggle(new Rect(view.xMax - 144, view.yMax - 25, 132, 20),
                showHitbox, "판정체 보기");
            if (network != null && (network.IsServer || serverState != null))
            {
                ClubSpan club = Club;
                ClubSpan visual = VisualClub;
                float errorCm = 100 * Mathf.Max(Vector3.Distance(club.Start, visual.Start),
                    Vector3.Distance(club.End, visual.End));
                peakSocketErrorCm = Mathf.Max(peakSocketErrorCm, errorCm);
                GUI.Label(new Rect(view.xMax - 260, view.y + 10, 248, 22),
                    $"방망이 판정 오차  {errorCm:F2} cm  ·  최대 {peakSocketErrorCm:F2} cm");
            }
            if (aiming == Skill.None) return;
            overlayStyle ??= new GUIStyle(EditorStyles.boldLabel) { normal = { textColor = Color.white } };
            string text = predicted == Hit.WeakPoint ? "방망이 조준"
                : predicted == Hit.Body ? "몸통 조준" : "대상 없음";
            if (aiming == Skill.Projectile) text += "  ·  현재 위치 기준";
            GUI.Label(new Rect(14, view.y + 10, 275, 22), text, overlayStyle);
        }
    }
}
