using System;
using UnityEditor;
using UnityEngine;

namespace ProjectN.Resources.Editor
{
    // Palette indices are data: lossy compression or mip filtering can select
    // a different palette entry. This also keeps tiny color lookup tables exact.
    public sealed class PaletteTextureImport : AssetPostprocessor
    {
        public override uint GetVersion() => 1;

        private void OnPreprocessTexture()
        {
            if (!assetPath.EndsWith(".png", StringComparison.OrdinalIgnoreCase)) return;
            bool sheet = assetPath.StartsWith("Assets/DGB/PatchResources/units/monster/", StringComparison.Ordinal);
            bool retainedCharacterTexture = assetPath.StartsWith("Assets/DGB/Texture2D/character_", StringComparison.Ordinal);
            if (!sheet && !retainedCharacterTexture) return;

            var importer = (TextureImporter)assetImporter;
            importer.textureCompression = TextureImporterCompression.Uncompressed;
            importer.crunchedCompression = false;
            importer.filterMode = FilterMode.Point;
            importer.mipmapEnabled = false;
            // Leave sRGB and sprite slicing intact: indices are linear, palettes are sRGB.
            foreach (string platform in new[] { "Standalone", "Android", "iPhone", "WebGL" })
            {
                var settings = importer.GetPlatformTextureSettings(platform);
                if (!settings.overridden) continue;
                settings.format = TextureImporterFormat.RGBA32;
                settings.textureCompression = TextureImporterCompression.Uncompressed;
                settings.crunchedCompression = false;
                importer.SetPlatformTextureSettings(settings);
            }
        }
    }
}
