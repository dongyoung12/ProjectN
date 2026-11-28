using UnityEngine;
using UnityEngine.InputSystem;

namespace ProjectN.Prototype
{
    /// <summary>도형 플레이어: 이동, 회피(무적), 패링, 공격.</summary>
    public class SlicePlayer : MonoBehaviour
    {
        public const float Radius = 0.45f;
        public int Hp = 5;
        public float ParryTimer, ParryCooldown, DodgeTimer, DodgeCooldown, InvulTimer, AttackCooldown, AttackFlash, CounterTimer, HurtTimer;
        public Vector3 Facing = Vector3.forward;

        SliceGame game;
        Renderer body;
        Transform nose;
        Vector3 dodgeDir;
        Vector3 knock;

        public bool IsParrying => ParryTimer > 0f;
        public bool IsDodging => DodgeTimer > 0f;
        public bool IsInvulnerable => InvulTimer > 0f;
        public Vector3 Flat => new Vector3(transform.position.x, 0f, transform.position.z);

        public void Init(SliceGame owner)
        {
            game = owner;
            body = GetComponent<Renderer>();
            var n = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(n.GetComponent<Collider>());
            n.transform.SetParent(transform, false);
            n.transform.localScale = new Vector3(0.25f, 0.25f, 0.5f);
            n.transform.localPosition = new Vector3(0f, 0.3f, 0.55f);
            n.GetComponent<Renderer>().sharedMaterial = SliceGame.Mat(new Color(0.1f, 0.12f, 0.15f));
            nose = n.transform;
        }

        void Update()
        {
            float dt = Time.deltaTime;
            ParryTimer -= dt; ParryCooldown -= dt; DodgeCooldown -= dt; InvulTimer -= dt;
            AttackCooldown -= dt; AttackFlash -= dt; CounterTimer -= dt; HurtTimer -= dt;
            UpdateColor();
            if (!game.InputEnabled) return;

            var kb = Keyboard.current;
            if (kb == null) return;

            Vector3 move = Vector3.zero;
            if (kb.wKey.isPressed) move.z += 1f;
            if (kb.sKey.isPressed) move.z -= 1f;
            if (kb.dKey.isPressed) move.x += 1f;
            if (kb.aKey.isPressed) move.x -= 1f;
            if (move.sqrMagnitude > 0f) move.Normalize();

            if (kb.spaceKey.wasPressedThisFrame && DodgeCooldown <= 0f && !IsDodging)
            {
                dodgeDir = move.sqrMagnitude > 0f ? move : (Flat - game.Boss.Flat).normalized;
                DodgeTimer = 0.25f; InvulTimer = 0.3f; DodgeCooldown = 0.6f;
                game.LogInput("회피");
            }
            if (kb.jKey.wasPressedThisFrame)
            {
                if (ParryCooldown <= 0f) { ParryTimer = 0.2f; ParryCooldown = 0.5f; }
                game.LogInput("패링");
            }
            if (kb.kKey.wasPressedThisFrame && AttackCooldown <= 0f && !IsDodging)
            {
                AttackCooldown = 0.35f; AttackFlash = 0.12f;
                Vector3 toBoss = game.Boss.Flat - Flat;
                if (toBoss.sqrMagnitude > 0.01f) Facing = toBoss.normalized;
                game.LogInput("공격");
                game.PlayerAttack();
            }

            Vector3 velocity;
            if (IsDodging)
            {
                DodgeTimer -= dt;
                velocity = dodgeDir * 14f;
            }
            else
            {
                velocity = move * 6f;
                if (move.sqrMagnitude > 0f && AttackFlash <= 0f) Facing = move;
            }
            velocity += knock;
            knock = Vector3.MoveTowards(knock, Vector3.zero, 30f * dt);

            Vector3 p = transform.position + velocity * dt;
            Vector3 flat = new Vector3(p.x, 0f, p.z);
            if (flat.magnitude > SliceGame.ArenaRadius) flat = flat.normalized * SliceGame.ArenaRadius;
            Vector3 fromBoss = flat - game.Boss.Flat;
            float minDist = SliceBoss.BodyRadius + Radius;
            if (!IsDodging && fromBoss.magnitude < minDist) flat = game.Boss.Flat + fromBoss.normalized * minDist;
            transform.position = new Vector3(flat.x, transform.position.y, flat.z);
            transform.rotation = Quaternion.LookRotation(Facing, Vector3.up);
        }

        public void TakeHit(Vector3 from)
        {
            Hp--;
            InvulTimer = 1f; HurtTimer = 0.4f; CounterTimer = 0f;
            Vector3 away = Flat - from;
            away.y = 0f;
            knock = (away.sqrMagnitude > 0.01f ? away.normalized : -Facing) * 12f;
        }

        void UpdateColor()
        {
            Color c = new Color(0.31f, 0.82f, 0.91f);
            if (CounterTimer > 0f) c = new Color(0.43f, 0.91f, 0.63f);
            if (IsParrying) c = new Color(1f, 0.79f, 0.29f);
            if (HurtTimer > 0f) c = new Color(1f, 0.36f, 0.36f);
            else if (IsInvulnerable && Mathf.FloorToInt(Time.time * 20f) % 2 == 0) c *= 0.55f;
            if (body != null) body.material.color = c;
            if (nose != null) nose.localScale = AttackFlash > 0f ? new Vector3(0.25f, 0.25f, 1.4f) : new Vector3(0.25f, 0.25f, 0.5f);
            if (nose != null) nose.localPosition = AttackFlash > 0f ? new Vector3(0f, 0.3f, 1.0f) : new Vector3(0f, 0.3f, 0.55f);
        }
    }
}
