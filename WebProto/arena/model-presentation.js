// Modular visual assets and attachments. No gameplay state or collision dimensions.
import * as THREE from 'three';
import { resolveAnimationProfile } from './animation-profiles.js';

const characterVisuals = new Map(), visualAssets = new Map(), attachmentWarnings = new Set();
export function registerCharacterVisual(id, definition = {}) { characterVisuals.set(id, { ...definition }); }
export function resolveCharacterVisual(id, fallback) { return { ...fallback, ...(characterVisuals.get(id) || {}) }; }
export function registerVisualAsset(name, gltf) {
  if (!gltf?.scene?.isObject3D) throw new TypeError('GLTF scene이 필요합니다: ' + name);
  gltf.scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(gltf.scene);
  const clips = gltf.clips || Object.fromEntries((gltf.animations || []).map((c) => [c.name, c]));
  visualAssets.set(name, { scene: gltf.scene, clips, height: gltf.height ?? bounds.max.y - bounds.min.y });
}
export function resolveVisualSource(name, builtins = {}) { return visualAssets.get(name) || builtins[name]; }
export function getModelSocket(M, name) {
  const paths = M.presentation?.profile.sockets[name] || [name];
  for (const path of Array.isArray(paths) ? paths : [paths]) { const node = M.obj.getObjectByName(path); if (node) return node; }
  return null;
}
function cloneMaterial(source) {
  if (source.isMeshStandardMaterial || source.isMeshPhysicalMaterial) return source.clone();
  return new THREE.MeshStandardMaterial({ color: source.color?.clone() || 0xffffff, map: source.map || null, transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest, side: source.side });
}
export function mountModelAttachment(M, definition, builtins = {}) {
  const socket = getModelSocket(M, definition.socket || 'rightHand');
  const source = definition.object || resolveVisualSource(definition.source, builtins)?.scene;
  if (!socket || !source) throw new Error('소켓 또는 소품이 없습니다: ' + (definition.id || definition.source));
  let skinned = false; source.traverse((o) => { if (o.isSkinnedMesh) skinned = true; });
  if (skinned) throw new Error('부착 소품은 static mesh여야 합니다. 리깅 모델은 registerVisualAsset으로 교체하세요.');
  const id = definition.id || definition.source;
  if (!id) throw new Error('소품 id가 필요합니다.');
  removeModelAttachment(M, id);
  const object = source.clone(true), mats = [], geometries = [];
  object.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const copy = (mat) => {
      const clone = cloneMaterial(mat), opacity = Number.isFinite(M.opacity) ? M.opacity : 1;
      clone.opacity *= opacity; clone.transparent ||= opacity < 0.99; clone.depthWrite &&= opacity > 0.5;
      if (M.flash > 0 && M.mats[0]?.emissive) { clone.emissive.copy(M.mats[0].emissive); clone.emissiveIntensity = M.flash; }
      mats.push(clone); M.mats.push(clone); return clone;
    };
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    if (definition.ownGeometry) { o.geometry = o.geometry.clone(); geometries.push(o.geometry); }
  });
  if (definition.position) object.position.fromArray(definition.position);
  if (definition.rotation) object.rotation.fromArray([...definition.rotation, 'XYZ']);
  if (Array.isArray(definition.scale)) object.scale.fromArray(definition.scale); else if (Number.isFinite(definition.scale)) object.scale.setScalar(definition.scale);
  socket.add(object); M.presentation.attachments.set(id, { object, mats, geometries });
  return object;
}
export function removeModelAttachment(M, id) {
  const record = M.presentation?.attachments.get(id); if (!record) return;
  record.object.removeFromParent(); record.mats.forEach((m) => m.dispose()); record.geometries.forEach((g) => g.dispose());
  const owned = new Set(record.mats); M.mats = M.mats.filter((m) => !owned.has(m)); M.presentation.attachments.delete(id);
}
export function enhanceModelPresentation(M, kit, look = {}, builtins = {}) {
  const profile = resolveAnimationProfile(kit.id, M.style, look.animation);
  M.presentation = { profile, attachments: new Map(), missingSockets: [], failedAttachments: [] };
  for (const socket of Object.keys(profile.sockets)) if (!getModelSocket(M, socket)) M.presentation.missingSockets.push(socket);
  const owned = new Set(M.mats), equipment = /Sword|Axe|Shield|Crossbow|Blade|Knife|Wrench|Spear/;
  M.obj.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!owned.has(mat) || !mat.isMeshStandardMaterial) continue;
      mat.roughness = equipment.test(o.name) ? profile.material.equipmentRoughness : profile.material.bodyRoughness;
      mat.metalness = equipment.test(o.name) ? profile.material.equipmentMetalness : Math.min(mat.metalness, 0.04);
    }
  });
  for (const definition of [...profile.attachments, ...(look.attachments || [])]) {
    try { mountModelAttachment(M, definition, builtins); }
    catch (error) {
      const failure = { id: definition.id || definition.source || 'unnamed', message: error.message };
      M.presentation.failedAttachments.push(failure);
      const key = `${failure.id}:${failure.message}`;
      if (!attachmentWarnings.has(key)) { attachmentWarnings.add(key); console.warn('[ProjectN model] 소품을 생략했습니다:', failure.id, failure.message); }
    }
  }
  return profile;
}
export function disposeModelPresentation(M) {
  if (!M.presentation) return;
  for (const id of [...M.presentation.attachments.keys()]) removeModelAttachment(M, id);
  M.presentation = null;
}
