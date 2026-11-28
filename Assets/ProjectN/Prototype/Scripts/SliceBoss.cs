using UnityEngine;

namespace ProjectN.Prototype
{
    /// <summary>도형 도깨비왕: 내려찍기 하나(예고 → 착탄 → 회복), 경직, 그로기, 내기 승복.</summary>
    public class SliceBoss : MonoBehaviour
    {
        public enum BossState { Idle, Tele, Recover, Stagger, Groggy, Yield, Dead }

        public const float BodyRadius = 1.3f;
        public const float TeleTime = 1.0f;
        public const float RecoverTime = 1.2f;
        public const float ImpactRadius = 1.8f;
        public const float MaxHp = 100f;

        public BossState State = BossState.Idle;
        public float Hp = MaxHp;
        public float Groggy;
        public Vector3 ImpactCenter;
        public float StateTime;
        public float StateDuration = 1.5f;

        SliceGame game;
        Transform body, head, horn, arm, hand, bat, areaDisc;
        Renderer bodyR, handR, discR;
        LineRenderer handRing, areaRing;
        Vector3 forward = Vector3.back;
        float handFlash, hurtFlash;

        public Vector3 Flat => new Vector3(transform.position.x, 0f, transform.position.z);
        public bool HandActive => State == BossState.Tele;
        public Vector3 HandFlat => new Vector3(hand.position.x, 0f, hand.position.z);
        public Vector3 HandWorld => hand.position;
        public Vector3 HeadWorld => head.position;

        public void Init(SliceGame owner)
        {
            game = owner;
            Color skin = new Color(0.30f, 0.24f, 0.36f);
            body = Part(PrimitiveType.Cube, skin, out bodyR);
            head = Part(PrimitiveType.Sphere, skin, out _);
            horn = Part(PrimitiveType.Cylinder, new Color(0.85f, 0.81f, 0.89f), out _);
            arm = Part(PrimitiveType.Cylinder, new Color(0.36f, 0.29f, 0.44f), out _);
            hand = Part(PrimitiveType.Sphere, new Color(0.85f, 0.81f, 0.89f), out handR);
            bat = Part(PrimitiveType.Cylinder, new Color(0.55f, 0.38f, 0.22f), out _);
            areaDisc = Part(PrimitiveType.Cylinder, new Color(0.2f, 0.2f, 0.2f), out discR);
            areaDisc.localScale = new Vector3(ImpactRadius * 2f, 0.01f, ImpactRadius * 2f);
            areaDisc.gameObject.SetActive(false);
            handRing = SliceGame.Ring("HandRing", 0.55f, 0.06f, new Color(0.31f, 0.82f, 0.91f));
            areaRing = SliceGame.Ring("AreaRing", ImpactRadius, 0.08f, Color.white);
            handRing.gameObject.SetActive(false);
            areaRing.gameObject.SetActive(false);
            SetState(BossState.Idle, 1.5f);
            Pose(0f);
        }

        Transform Part(PrimitiveType type, Color color, out Renderer r)
        {
            var go = GameObject.CreatePrimitive(type);
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(transform, true);
            r = go.GetComponent<Renderer>();
            r.material = SliceGame.Mat(color);
            return go.transform;
        }

        public void SetState(BossState s, float duration)
        {
            State = s;
            StateTime = 0f;
            StateDuration = duration;
        }

        void Update()
        {
            float dt = Time.deltaTime;
            handFlash -= dt;
            hurtFlash -= dt;
            if (game.InputEnabled && State != BossState.Dead) Tick(dt);
            Pose(dt);
        }

        void Tick(float dt)
        {
            StateTime += dt;
            Vector3 toPlayer = game.Player.Flat - Flat;
            switch (State)
            {
                case BossState.Idle:
                    if (toPlayer.sqrMagnitude > 0.01f) forward = Vector3.RotateTowards(forward, toPlayer.normalized, 4f * dt, 0f);
                    if (toPlayer.magnitude > 4.2f) transform.position += forward * 2f * dt;
                    if (StateTime >= StateDuration) BeginTele();
                    break;
                case BossState.Tele:
                    if (StateTime >= StateDuration)
                    {
                        game.OnImpact();
                        if (State == BossState.Tele) SetState(BossState.Recover, RecoverTime);
                    }
                    break;
                case BossState.Recover:
                case BossState.Stagger:
                case BossState.Yield:
                    if (StateTime >= StateDuration) EndAttack();
                    break;
                case BossState.Groggy:
                    if (StateTime >= StateDuration) { Groggy = 0f; EndAttack(); }
                    break;
            }
        }

        void BeginTele()
        {
            Vector3 toPlayer = game.Player.Flat - Flat;
            float d = Mathf.Clamp(toPlayer.magnitude, BodyRadius + 1.2f, 4.2f);
            forward = toPlayer.sqrMagnitude > 0.01f ? toPlayer.normalized : forward;
            ImpactCenter = Flat + forward * d;
            SetState(BossState.Tele, TeleTime);
            game.OnTeleStart();
        }

        void EndAttack()
        {
            game.OnAttackEnd();
            if (State != BossState.Dead) SetState(BossState.Idle, Random.Range(1.0f, 1.6f));
        }

        public void FlashHand() { handFlash = 0.2f; }
        public void FlashHurt() { hurtFlash = 0.08f; }

        void Pose(float dt)
        {
            transform.rotation = Quaternion.identity;
            Vector3 up = Vector3.up;
            Vector3 right = Vector3.Cross(up, forward).normalized;
            Vector3 pos = Flat;
            float sink = 0f, lean = 0f;
            if (State == BossState.Groggy) { sink = 1.1f; lean = -0.6f; }
            if (State == BossState.Yield) { sink = 0.7f; lean = 0.5f; }
            if (State == BossState.Stagger) lean = -0.5f;
            if (State == BossState.Dead) { sink = 1.4f; lean = -1f; }

            body.position = pos + up * (1.5f - sink * 0.5f) + forward * lean * 0.4f;
            body.rotation = Quaternion.LookRotation(forward, up) * Quaternion.Euler(lean * 20f, 0f, 0f);
            body.localScale = new Vector3(2.4f, 3f - sink, 2f);
            Vector3 headPos = pos + up * (3.6f - sink) + forward * (0.3f + lean * 0.6f);
            head.position = headPos;
            head.localScale = Vector3.one * 1.4f;
            Place(horn, headPos + up * 0.5f, headPos + up * 1.2f + forward * 0.2f, 0.18f);

            Vector3 shoulder = pos + right * 1.4f + up * (2.7f - sink) + forward * 0.3f;
            Vector3 handRest = pos + right * 1.7f + up * (1.1f - sink * 0.5f) + forward * 0.8f;
            Vector3 handPos = handRest;
            Vector3 batTip = handRest + up * 1.5f + forward * 0.4f;
            if (State == BossState.Tele)
            {
                float k = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(StateTime / (TeleTime * 0.6f)));
                Vector3 raised = ImpactCenter + up * 3.6f;
                handPos = Vector3.Lerp(handRest, raised, k);
                batTip = handPos + up * 1.7f - forward * 0.6f;
            }
            else if (State == BossState.Recover)
            {
                handPos = ImpactCenter + up * 0.45f;
                batTip = handPos + forward * 1.8f + up * 0.1f;
            }
            hand.position = handPos;
            hand.localScale = Vector3.one * (handFlash > 0f ? 0.95f : 0.7f);
            Place(arm, shoulder, handPos, 0.45f);
            Place(bat, handPos, batTip, 0.35f);

            bool tele = State == BossState.Tele;
            Color skin = new Color(0.30f, 0.24f, 0.36f);
            if (tele) skin = Color.Lerp(skin, new Color(0.55f, 0.45f, 0.25f), 0.5f);
            if (State == BossState.Groggy) skin = new Color(0.55f, 0.48f, 0.22f);
            if (State == BossState.Yield) skin = new Color(0.65f, 0.55f, 0.2f);
            if (hurtFlash > 0f) skin = Color.white;
            bodyR.material.color = skin;
            handR.material.color = handFlash > 0f ? Color.white : (tele ? new Color(0.31f, 0.82f, 0.91f) : new Color(0.85f, 0.81f, 0.89f));

            handRing.gameObject.SetActive(tele);
            if (tele) SliceGame.FaceCircle(handRing, handPos, handFlash > 0f ? 0.8f : 0.6f, handFlash > 0f ? Color.white : new Color(0.31f, 0.82f, 0.91f));

            bool showArea = tele || State == BossState.Recover;
            areaDisc.gameObject.SetActive(showArea);
            areaRing.gameObject.SetActive(showArea);
            if (showArea)
            {
                float k = tele ? Mathf.Clamp01(StateTime / TeleTime) : 1f;
                areaDisc.position = ImpactCenter + up * 0.01f;
                discR.material.color = State == BossState.Recover ? new Color(0.55f, 0.15f, 0.15f) : Color.Lerp(new Color(0.18f, 0.18f, 0.2f), new Color(0.5f, 0.42f, 0.36f), k);
                SliceGame.FlatCircle(areaRing, ImpactCenter + up * 0.03f, ImpactRadius, State == BossState.Recover ? new Color(1f, 0.36f, 0.36f) : Color.Lerp(new Color(1f, 1f, 1f, 0.4f), Color.white, k));
            }
        }

        static void Place(Transform t, Vector3 a, Vector3 b, float thickness)
        {
            Vector3 d = b - a;
            t.position = (a + b) * 0.5f;
            t.rotation = Quaternion.FromToRotation(Vector3.up, d.sqrMagnitude > 0.0001f ? d.normalized : Vector3.up);
            t.localScale = new Vector3(thickness, d.magnitude * 0.5f, thickness);
        }
    }
}
