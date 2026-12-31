// The light of env.js in a small, steady form, so that figure tests do not depend on work in progress elsewhere (?env=game uses the real one).
import * as THREE from 'three';
const el = 13 * Math.PI / 180, az = 38 * Math.PI / 180, DIR = new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
export function setupEnvironment(renderer, scene, { shadowSize = 2048, shadowRange = 4 } = {}) {
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.72, 0.44), 7.5), S = shadowRange; sun.castShadow = true; sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 100 }); const hemi = new THREE.HemisphereLight(new THREE.Color(0.36, 0.5, 0.78), new THREE.Color(0.23, 0.17, 0.12), 1.15); scene.add(sun, sun.target, hemi);
  return { sun, hemi, follow(t) { sun.target.position.copy(t); sun.position.copy(t).addScaledVector(DIR, 40); sun.target.updateMatrixWorld(); } };
}
