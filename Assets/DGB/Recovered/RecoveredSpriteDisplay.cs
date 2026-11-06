using UnityEngine;

namespace ProjectN.Resources
{
    // Reuses the extracted display component's GUID and serialized palette fields.
    // Other missing game components are deliberately left alone.
    [ExecuteAlways, DisallowMultipleComponent]
    public sealed class RecoveredSpriteDisplay : MonoBehaviour
    {
        [SerializeField] private Texture2D _baseLUT;
        [SerializeField] private Texture2D _lookupTexture;
        [SerializeField] private bool isCompressed = true;
        [SerializeField] private Color BaseColor = Color.white;

        private static readonly int PaletteId = Shader.PropertyToID("_RecoveredPalette");
        private static readonly int CompressedId = Shader.PropertyToID("_RecoveredCompressed");
        private static readonly int TintId = Shader.PropertyToID("_RecoveredTint");
        private SpriteRenderer spriteRenderer;
        private MaterialPropertyBlock properties;
        private Texture lastPalette;
        private Color lastTint;
        private bool lastCompressed;
        private Material lastMaterial;

        private void OnEnable() => Apply(true);
        private void OnValidate() => Apply(true);
        private void OnDidApplyAnimationProperties() => Apply(true);
        private void LateUpdate() => Apply(false);

        public void RefreshDisplay() => Apply(true);

        private void Apply(bool force)
        {
            if (!spriteRenderer)
                spriteRenderer = GetComponent<SpriteRenderer>();
            if (!spriteRenderer)
                return;

            var material = spriteRenderer.sharedMaterial;
            if (!material || !material.shader || material.shader.name != "DGB/Recovered/MonsterSprite")
                return;

            var palette = _lookupTexture ? _lookupTexture : _baseLUT;
            bool compressed = isCompressed && palette;
            if (!force && palette == lastPalette && BaseColor == lastTint &&
                compressed == lastCompressed && material == lastMaterial)
                return;

            properties ??= new MaterialPropertyBlock();
            spriteRenderer.GetPropertyBlock(properties);
            properties.SetTexture(PaletteId, palette ? palette : Texture2D.whiteTexture);
            properties.SetFloat(CompressedId, compressed ? 1f : 0f);
            properties.SetColor(TintId, BaseColor);
            spriteRenderer.SetPropertyBlock(properties);

            lastPalette = palette;
            lastTint = BaseColor;
            lastCompressed = compressed;
            lastMaterial = material;
        }
    }
}
