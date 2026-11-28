using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;

namespace ProjectN.Prototype
{
    /// <summary>
    /// 도깨비 내기 슬라이스 1 (도형). 씬에 이 컴포넌트 하나만 두면 런타임에 모든 것을 만든다.
    /// 흐름: 내기 없이 공격 3회 → 내기 제안(수락/넘기기) → 계속 → 승리/패배. 수치는 모두 임시값.
    /// </summary>
    public class SliceGame : MonoBehaviour
    {
        public const float ArenaRadius = 11f;
        const int OfferAfterAttacks = 3;
        const int WagerGoal = 3;

        enum Flow { Ready, Fight, WagerOffer, Won, Lost }

        struct FloatText { public Vector3 World; public string Text; public Color Color; public float Born; public float Life; public int Size; }

        public SlicePlayer Player { get; private set; }
        public SliceBoss Boss { get; private set; }
        public bool InputEnabled => flow == Flow.Fight;

        Flow flow = Flow.Ready;
        Camera cam;
        SliceLog log;
        SliceEncounter enc;
        int attackCount;
        bool wagerOffered, wagerAccepted, wagerDone;
        int streak;
        float streakFlash;
        string banner = "";
        Color bannerColor = Color.white;
        float bannerTime;
        int dodgeCount, parryCount, weakCount, hitCount;
        float fightTime;
        readonly List<FloatText> floats = new List<FloatText>();
        GUIStyle label, big, box;

        static Shader litShader;
        static Material lineMat;

        void Awake()
        {
            log = new SliceLog();
            BuildWorld();
        }

        void BuildWorld()
        {
            var camGo = new GameObject("SliceCamera");
            cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.07f, 0.07f, 0.09f);
            cam.fieldOfView = 45f;
            camGo.transform.position = new Vector3(0f, 17f, -13f);
            camGo.transform.LookAt(new Vector3(0f, 0f, 0.5f));
            camGo.tag = "MainCamera";

            var lightGo = new GameObject("SliceLight");
            var light = lightGo.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 1.5f;
            lightGo.transform.rotation = Quaternion.Euler(55f, -30f, 0f);
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.5f, 0.5f, 0.56f);

            var ground = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            ground.name = "Ground";
            Destroy(ground.GetComponent<Collider>());
            ground.transform.localScale = new Vector3(ArenaRadius * 2f, 0.05f, ArenaRadius * 2f);
            ground.transform.position = new Vector3(0f, -0.05f, 0f);
            ground.GetComponent<Renderer>().material = Mat(new Color(0.14f, 0.13f, 0.17f));
            FlatCircle(Ring("ArenaEdge", ArenaRadius, 0.06f, new Color(0.4f, 0.38f, 0.45f)), Vector3.up * 0.01f, ArenaRadius, new Color(0.4f, 0.38f, 0.45f));

            var p = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            p.name = "Player";
            Destroy(p.GetComponent<Collider>());
            p.transform.position = new Vector3(0f, 1f, -5f);
            p.transform.localScale = new Vector3(0.9f, 1f, 0.9f);
            p.GetComponent<Renderer>().material = Mat(Color.cyan);
            Player = p.AddComponent<SlicePlayer>();
            Player.Init(this);

            var b = new GameObject("DokkaebiKing");
            b.transform.position = new Vector3(0f, 0f, 4f);
            Boss = b.AddComponent<SliceBoss>();
            Boss.Init(this);
        }

        // ---------- 전투 판정 ----------

        public void OnTeleStart()
        {
            enc = new SliceEncounter
            {
                Index = attackCount + 1,
                Wager = !wagerOffered ? "없음(제안 전)" : wagerAccepted ? (wagerDone ? "성공 후" : "수락") : "넘김",
                TeleStartTime = Time.time,
                StreakBefore = streak,
                StartedInArea = InArea()
            };
        }

        bool InArea()
        {
            return Vector3.Distance(Player.Flat, Boss.ImpactCenter) < SliceBoss.ImpactRadius + SlicePlayer.Radius;
        }

        public void LogInput(string name)
        {
            if (enc == null) return;
            float t = Time.time - enc.TeleStartTime;
            enc.Inputs.Add($"{name}@{t:+0.00;-0.00}");
            if (enc.FirstInput == "-") enc.FirstInput = $"{name}@{t:+0.00}";
        }

        public void PlayerAttack()
        {
            if (Boss.State == SliceBoss.BossState.Dead) return;
            if (Boss.HandActive && Vector3.Distance(Player.Flat, Boss.HandFlat) < 1.8f)
            {
                if (enc != null && !enc.WeakHit)
                {
                    enc.WeakHit = true;
                    weakCount++;
                    Boss.FlashHand();
                    Float(Boss.HandWorld + Vector3.up * 0.8f, "손 명중", new Color(0.31f, 0.82f, 0.91f), 22);
                    if (wagerAccepted && !wagerDone)
                    {
                        streak++;
                        streakFlash = 1f;
                        enc.Reward = AddReward(enc.Reward, $"손버릇 {streak}/{WagerGoal}");
                        Float(Boss.HandWorld + Vector3.up * 1.6f, $"손버릇 {streak}/{WagerGoal}", new Color(1f, 0.79f, 0.29f), 26);
                        if (streak >= WagerGoal) WagerSuccess();
                    }
                    else enc.Reward = AddReward(enc.Reward, "손 명중");
                }
                return;
            }
            if (Vector3.Distance(Player.Flat, Boss.Flat) < SliceBoss.BodyRadius + 1.5f)
            {
                int mul = (Player.CounterTimer > 0f ? 2 : 1) * (Boss.State == SliceBoss.BossState.Groggy ? 3 : 1);
                float dmg = 2f * mul;
                Boss.Hp -= dmg;
                Boss.FlashHurt();
                Color c = mul >= 3 ? new Color(1f, 0.79f, 0.29f) : mul == 2 ? new Color(0.43f, 0.91f, 0.63f) : Color.white;
                Float(Boss.HeadWorld + Vector3.up * 0.6f + Random.insideUnitSphere * 0.4f, mul > 1 ? $"-{dmg:0} (×{mul})" : $"-{dmg:0}", c, mul > 1 ? 24 : 18);
                if (Boss.Hp <= 0f)
                {
                    Boss.Hp = 0f;
                    Boss.SetState(SliceBoss.BossState.Dead, 99f);
                    End(Flow.Won);
                }
            }
        }

        public void OnImpact()
        {
            if (enc == null) return;
            enc.ImpactOffset = Time.time - enc.TeleStartTime;
            bool inArea = InArea();
            if (inArea && Player.IsParrying)
            {
                parryCount++;
                Boss.Groggy = Mathf.Min(100f, Boss.Groggy + 34f);
                enc.Result = "패링 성공";
                enc.Reward = AddReward(enc.Reward, "그로기 +34");
                Float(Player.transform.position + Vector3.up * 2.2f, "패링! 그로기 +34", new Color(1f, 0.79f, 0.29f), 24);
                if (Boss.Groggy >= 100f)
                {
                    Boss.SetState(SliceBoss.BossState.Groggy, 3f);
                    Banner("그로기! 3초간 공격 피해 ×3", new Color(1f, 0.79f, 0.29f));
                    enc.Reward = AddReward(enc.Reward, "그로기 발동");
                }
                else
                {
                    Boss.SetState(SliceBoss.BossState.Stagger, 0.8f);
                    Banner("패링 성공 → 그로기 +34", new Color(1f, 0.79f, 0.29f));
                }
            }
            else if (inArea && Player.IsInvulnerable && Player.HurtTimer <= 0f)
            {
                DodgeSuccess("무적 회피");
            }
            else if (inArea)
            {
                hitCount++;
                Player.TakeHit(Boss.ImpactCenter);
                enc.Result = "피격";
                string cause = Player.ParryCooldown > 0f ? "패링이 빨랐습니다(손이 내려오는 순간에 J)" : "착탄 원 안에 있었습니다";
                Banner("피격: " + cause, new Color(1f, 0.36f, 0.36f));
                Float(Player.transform.position + Vector3.up * 2.2f, "-1", new Color(1f, 0.36f, 0.36f), 24);
                BreakStreak("피격");
                if (Player.Hp <= 0) End(Flow.Lost);
            }
            else if (enc.StartedInArea)
            {
                DodgeSuccess("범위 밖으로 이동");
            }
            else
            {
                enc.Result = "범위 밖(대응 없음)";
            }

            if (wagerAccepted && !wagerDone && !enc.WeakHit && enc.Result != "피격") BreakStreak("이번 공격에서 손을 못 맞힘");
        }

        void DodgeSuccess(string how)
        {
            dodgeCount++;
            Player.CounterTimer = 1.5f;
            enc.Result = "회피 성공(" + how + ")";
            enc.Reward = AddReward(enc.Reward, "반격 ×2 1.5초");
            Float(Player.transform.position + Vector3.up * 2.2f, "회피! 반격 ×2", new Color(0.43f, 0.91f, 0.63f), 24);
            Banner($"회피 성공({how}) → 1.5초간 반격 피해 ×2", new Color(0.43f, 0.91f, 0.63f));
        }

        void BreakStreak(string reason)
        {
            if (!wagerAccepted || wagerDone) return;
            if (streak > 0)
            {
                Banner($"손버릇 연속 끊김: {reason} ({streak}/{WagerGoal} → 0/{WagerGoal})", new Color(1f, 0.55f, 0.35f));
                streakFlash = 1f;
            }
            if (enc != null) enc.StreakNote = streak > 0 ? "끊김: " + reason : "";
            streak = 0;
        }

        void WagerSuccess()
        {
            wagerDone = true;
            Boss.SetState(SliceBoss.BossState.Yield, 2.5f);
            Banner("도깨비왕: \"약속은 약속이지.\"  내기 성공 → 각인 1 획득", new Color(1f, 0.79f, 0.29f));
            Float(Boss.HeadWorld + Vector3.up * 1.2f, "약속은 약속이지.", new Color(1f, 0.79f, 0.29f), 28);
            log.Add("내기 성공: 손버릇 3/3 → 각인 1 (각인 효과는 다음 단계)");
        }

        public void OnAttackEnd()
        {
            if (enc != null)
            {
                enc.StreakAfter = streak;
                log.Add(enc.ToLine());
                enc = null;
            }
            attackCount++;
            if (!wagerOffered && attackCount >= OfferAfterAttacks && flow == Flow.Fight)
            {
                wagerOffered = true;
                flow = Flow.WagerOffer;
                log.Add("내기 제안: 손버릇(손 약점 3연속 → 각인 1)");
            }
        }

        static string AddReward(string current, string add) => current == "-" ? add : current + ", " + add;

        void End(Flow f)
        {
            if (flow == Flow.Won || flow == Flow.Lost) return;
            flow = f;
            log.Add($"{(f == Flow.Won ? "승리" : "패배")} | 시간 {fightTime:0.0}s | 공격 {attackCount} | 회피 {dodgeCount} 패링 {parryCount} 손 명중 {weakCount} 피격 {hitCount} | 내기 {(wagerAccepted ? (wagerDone ? "성공" : "수락·미완") : wagerOffered ? "넘김" : "제안 전")}");
            log.Write();
        }

        void OnDestroy() { log?.Write(); }

        // ---------- 흐름과 화면 ----------

        void Update()
        {
            var kb = Keyboard.current;
            if (flow == Flow.Fight) fightTime += Time.deltaTime;
            streakFlash -= Time.deltaTime;
            if (kb == null) return;
            if (flow == Flow.Ready && (kb.enterKey.wasPressedThisFrame || kb.numpadEnterKey.wasPressedThisFrame))
            {
                flow = Flow.Fight;
                log.Add("전투 시작");
            }
            if (flow == Flow.WagerOffer)
            {
                if (kb.yKey.wasPressedThisFrame)
                {
                    wagerAccepted = true; flow = Flow.Fight;
                    log.Add("내기 수락");
                    Banner("내기 수락: 손 약점을 3번 연속 맞혀라", new Color(1f, 0.79f, 0.29f));
                }
                else if (kb.nKey.wasPressedThisFrame)
                {
                    flow = Flow.Fight;
                    log.Add("내기 넘김");
                    Banner("내기를 넘겼다. 도깨비왕이 코웃음 친다.", new Color(0.75f, 0.75f, 0.8f));
                }
            }
            if ((flow == Flow.Won || flow == Flow.Lost) && kb.rKey.wasPressedThisFrame)
                SceneManager.LoadScene(SceneManager.GetActiveScene().name);
        }

        void Banner(string text, Color c) { banner = text; bannerColor = c; bannerTime = Time.time; }

        void Float(Vector3 world, string text, Color c, int size)
        {
            floats.Add(new FloatText { World = world, Text = text, Color = c, Born = Time.time, Life = 1.2f, Size = size });
        }

        void EnsureStyles()
        {
            if (label != null) return;
            label = new GUIStyle(GUI.skin.label) { fontSize = 18, richText = true };
            big = new GUIStyle(label) { fontSize = 30, alignment = TextAnchor.MiddleCenter, fontStyle = FontStyle.Bold };
            box = new GUIStyle(GUI.skin.box);
        }

        void Shadowed(Rect r, string text, GUIStyle style, Color c)
        {
            var old = style.normal.textColor;
            style.normal.textColor = new Color(0f, 0f, 0f, c.a * 0.8f);
            GUI.Label(new Rect(r.x + 2, r.y + 2, r.width, r.height), text, style);
            style.normal.textColor = c;
            GUI.Label(r, text, style);
            style.normal.textColor = old;
        }

        void Bar(Rect r, float v, Color c)
        {
            GUI.color = new Color(1f, 1f, 1f, 0.15f);
            GUI.DrawTexture(r, Texture2D.whiteTexture);
            GUI.color = c;
            GUI.DrawTexture(new Rect(r.x, r.y, r.width * Mathf.Clamp01(v), r.height), Texture2D.whiteTexture);
            GUI.color = Color.white;
        }

        void OnGUI()
        {
            EnsureStyles();
            float w = Screen.width, h = Screen.height;
            var center = new GUIStyle(label) { alignment = TextAnchor.MiddleCenter };

            // 보스 체력과 그로기
            Shadowed(new Rect(w / 2 - 200, 10, 400, 24), "도깨비왕", center, Color.white);
            Bar(new Rect(w / 2 - 200, 36, 400, 14), Boss.Hp / SliceBoss.MaxHp, new Color(1f, 0.36f, 0.36f));
            Bar(new Rect(w / 2 - 200, 54, 400, 8), Boss.State == SliceBoss.BossState.Groggy ? 1f : Boss.Groggy / 100f, new Color(1f, 0.79f, 0.29f));
            Shadowed(new Rect(w / 2 + 206, 46, 120, 24), "그로기", label, new Color(1f, 0.79f, 0.29f));

            // 결과 문구(같은 자리)
            if (Time.time - bannerTime < 2.6f)
            {
                float a = Mathf.Clamp01(2.6f - (Time.time - bannerTime));
                Shadowed(new Rect(0, 72, w, 32), banner, new GUIStyle(center) { fontSize = 22, fontStyle = FontStyle.Bold }, new Color(bannerColor.r, bannerColor.g, bannerColor.b, a));
            }

            // 내기 진행(왼쪽 위 고정)
            if (wagerAccepted)
            {
                var r = new Rect(14, 14, 260, 64);
                GUI.color = streakFlash > 0f ? new Color(1f, 0.79f, 0.29f, 0.5f) : new Color(0f, 0f, 0f, 0.55f);
                GUI.DrawTexture(r, Texture2D.whiteTexture);
                GUI.color = Color.white;
                string state = wagerDone ? "성공! 각인 1 획득" : $"손 약점 연속 {streak}/{WagerGoal}";
                Shadowed(new Rect(26, 18, 240, 28), "<b>내기 「손버릇」</b>", label, new Color(1f, 0.79f, 0.29f));
                Shadowed(new Rect(26, 44, 240, 28), state, label, Color.white);
            }

            // 플레이어 체력과 반격 타이머
            for (int i = 0; i < 5; i++)
            {
                GUI.color = i < Player.Hp ? new Color(0.31f, 0.82f, 0.91f) : new Color(1f, 1f, 1f, 0.15f);
                GUI.DrawTexture(new Rect(16 + i * 24, h - 44, 18, 26), Texture2D.whiteTexture);
            }
            GUI.color = Color.white;
            if (Player.CounterTimer > 0f)
            {
                Vector3 sp = cam.WorldToScreenPoint(Player.transform.position + Vector3.up * 1.4f);
                if (sp.z > 0) Shadowed(new Rect(sp.x - 80, h - sp.y - 40, 160, 26), $"반격 ×2  {Player.CounterTimer:0.0}", center, new Color(0.43f, 0.91f, 0.63f));
            }
            Shadowed(new Rect(0, h - 34, w - 16, 26), "WASD 이동 · Space 회피(무적) · J 패링 · K 공격   |   팔을 들면 내려찍기: 착탄 원을 보세요", new GUIStyle(label) { alignment = TextAnchor.MiddleRight, fontSize = 15 }, new Color(0.75f, 0.78f, 0.82f));

            // 떠오르는 문구
            for (int i = floats.Count - 1; i >= 0; i--)
            {
                var f = floats[i];
                float age = Time.time - f.Born;
                if (age > f.Life) { floats.RemoveAt(i); continue; }
                Vector3 sp = cam.WorldToScreenPoint(f.World + Vector3.up * age * 0.8f);
                if (sp.z <= 0) continue;
                var st = new GUIStyle(center) { fontSize = f.Size, fontStyle = FontStyle.Bold };
                Shadowed(new Rect(sp.x - 200, h - sp.y - 20, 400, 40), f.Text, st, new Color(f.Color.r, f.Color.g, f.Color.b, 1f - age / f.Life));
            }

            if (flow == Flow.Ready)
            {
                GUI.color = new Color(0f, 0f, 0f, 0.6f);
                GUI.DrawTexture(new Rect(0, 0, w, h), Texture2D.whiteTexture);
                GUI.color = Color.white;
                Shadowed(new Rect(0, h / 2 - 150, w, 50), "도깨비 내기 · 슬라이스 1 (도형)", new GUIStyle(big) { fontSize = 34 }, new Color(1f, 0.79f, 0.29f));
                Shadowed(new Rect(0, h / 2 - 85, w, 28), "도깨비왕은 팔을 들어 올린 뒤 바닥의 원 안을 내려찍습니다.", center, Color.white);
                Shadowed(new Rect(0, h / 2 - 55, w, 28), "피하기(Space) · 막기(J, 내려찍는 순간) · 들어 올린 손 치기(K, 원 안으로 들어가야 함)", center, Color.white);
                Shadowed(new Rect(0, h / 2 - 25, w, 28), "세 대응은 보상이 다릅니다: 반격 ×2 / 그로기 / 손 명중", center, new Color(0.75f, 0.78f, 0.82f));
                Shadowed(new Rect(0, h / 2 + 5, w, 28), "WASD 이동 · K는 몸통 공격도 됩니다", center, new Color(0.75f, 0.78f, 0.82f));
                Shadowed(new Rect(0, h / 2 + 60, w, 36), "Enter: 시작", new GUIStyle(big) { fontSize = 24 }, Color.white);
            }

            if (flow == Flow.WagerOffer)
            {
                GUI.color = new Color(0f, 0f, 0f, 0.6f);
                GUI.DrawTexture(new Rect(0, 0, w, h), Texture2D.whiteTexture);
                GUI.color = Color.white;
                var r = new Rect(w / 2 - 300, h / 2 - 140, 600, 280);
                GUI.color = new Color(0.1f, 0.09f, 0.12f, 0.95f);
                GUI.DrawTexture(r, Texture2D.whiteTexture);
                GUI.color = Color.white;
                Shadowed(new Rect(r.x, r.y + 16, r.width, 36), "도깨비왕: \"재미없구나. 내기 하나 하자.\"", new GUIStyle(center) { fontSize = 22 }, Color.white);
                Shadowed(new Rect(r.x, r.y + 64, r.width, 40), "「손버릇」", new GUIStyle(big) { fontSize = 32 }, new Color(1f, 0.79f, 0.29f));
                Shadowed(new Rect(r.x, r.y + 110, r.width, 28), "조건: 팔을 든 손(청록 고리)을 3번 연속 맞히기", center, Color.white);
                Shadowed(new Rect(r.x, r.y + 138, r.width, 28), "판돈: 이기면 각인 1", center, Color.white);
                Shadowed(new Rect(r.x, r.y + 172, r.width, 28), "연속이 끊기는 경우: 피격당했을 때 / 한 번의 내려찍기 동안 손을 못 맞혔을 때", new GUIStyle(center) { fontSize = 15 }, new Color(1f, 0.6f, 0.5f));
                Shadowed(new Rect(r.x, r.y + 220, r.width, 36), "Y  수락        N  넘기기", new GUIStyle(big) { fontSize = 24 }, Color.white);
            }

            if (flow == Flow.Won || flow == Flow.Lost)
            {
                GUI.color = new Color(0f, 0f, 0f, 0.7f);
                GUI.DrawTexture(new Rect(0, 0, w, h), Texture2D.whiteTexture);
                GUI.color = Color.white;
                bool won = flow == Flow.Won;
                Shadowed(new Rect(0, h / 2 - 110, w, 50), won ? "도깨비왕 격파" : "쓰러짐", new GUIStyle(big) { fontSize = 40 }, won ? new Color(0.43f, 0.91f, 0.63f) : new Color(1f, 0.36f, 0.36f));
                Shadowed(new Rect(0, h / 2 - 40, w, 30), $"{fightTime:0.0}초 · 회피 {dodgeCount} · 패링 {parryCount} · 손 명중 {weakCount} · 피격 {hitCount}", center, Color.white);
                string wager = wagerAccepted ? (wagerDone ? "내기 성공(각인 1)" : "내기 수락, 미완") : wagerOffered ? "내기 넘김" : "내기 제안 전";
                Shadowed(new Rect(0, h / 2 - 6, w, 30), wager, center, new Color(1f, 0.79f, 0.29f));
                Shadowed(new Rect(0, h / 2 + 50, w, 30), "R: 다시   ·   기록은 ProjectN/PlaytestLogs 에 저장됨", center, new Color(0.75f, 0.78f, 0.82f));
            }
        }

        // ---------- 도형 도우미 ----------

        public static Material Mat(Color c)
        {
            if (litShader == null) litShader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var m = new Material(litShader) { color = c };
            return m;
        }

        public static LineRenderer Ring(string name, float radius, float width, Color c)
        {
            if (lineMat == null) lineMat = new Material(Shader.Find("Sprites/Default"));
            var go = new GameObject(name);
            var lr = go.AddComponent<LineRenderer>();
            lr.sharedMaterial = lineMat;
            lr.useWorldSpace = true;
            lr.loop = true;
            lr.positionCount = 40;
            lr.startWidth = lr.endWidth = width;
            lr.startColor = lr.endColor = c;
            lr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            return lr;
        }

        public static void FlatCircle(LineRenderer lr, Vector3 center, float radius, Color c)
        {
            lr.startColor = lr.endColor = c;
            for (int i = 0; i < lr.positionCount; i++)
            {
                float a = i * Mathf.PI * 2f / lr.positionCount;
                lr.SetPosition(i, center + new Vector3(Mathf.Cos(a) * radius, 0f, Mathf.Sin(a) * radius));
            }
        }

        public static void FaceCircle(LineRenderer lr, Vector3 center, float radius, Color c)
        {
            var cam = Camera.main;
            Vector3 right = cam != null ? cam.transform.right : Vector3.right;
            Vector3 up = cam != null ? cam.transform.up : Vector3.up;
            lr.startColor = lr.endColor = c;
            for (int i = 0; i < lr.positionCount; i++)
            {
                float a = i * Mathf.PI * 2f / lr.positionCount;
                lr.SetPosition(i, center + (right * Mathf.Cos(a) + up * Mathf.Sin(a)) * radius);
            }
        }
    }
}
