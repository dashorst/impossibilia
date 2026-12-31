import * as THREE from 'three';

export const MAX_LAMPS = 10;

/** Uniforms every material shares by reference. */
export const U = {
  uTime: { value: 0 },
  /** World length of one metre as the viewer feels it. Light, print and fog constants are measured in it. */
  uUnit: { value: 1 },
  uEye: { value: new THREE.Vector3() },
  uFocus: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
  uSunColor: { value: new THREE.Color(1, 1, 1) },
  uSkyAmb: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uMidAmb: { value: new THREE.Color(0.5, 0.5, 0.5) },
  uLowAmb: { value: new THREE.Color(0.3, 0.25, 0.2) },
  uFogColor: { value: new THREE.Color(0.8, 0.8, 0.8) },
  uFog: { value: new THREE.Vector4(0.002, 0.05, 0, 0.3) },
  uNoise: { value: null as THREE.Data3DTexture | null },
  uW: { value: new THREE.Vector4() },
  uW2: { value: new THREE.Vector4() },
  uZenith: { value: new THREE.Color(0.2, 0.4, 0.8) },
  uHorizon: { value: new THREE.Color(0.9, 0.8, 0.7) },
  uNadir: { value: new THREE.Color(0.6, 0.6, 0.6) },
  uCloud: { value: new THREE.Vector4(0.5, 0.2, 1, 1) },
  uCloudTint: { value: new THREE.Color(1, 1, 1) },
  uShadow0: { value: null as THREE.Texture | null },
  uShadow1: { value: null as THREE.Texture | null },
  uShadowM0: { value: new THREE.Matrix4() },
  uShadowM1: { value: new THREE.Matrix4() },
  /** Shadows inside something the walker is in that has a light of its own. */
  uShadowI: { value: null as THREE.Texture | null },
  uShadowMI: { value: new THREE.Matrix4() },
  uShadowP: { value: new THREE.Vector4(0.02, 0.1, 2.2, 1) },
  uHatchPx: { value: 5 },
  /** Plane under the walker's feet; ground below it is never cut away. */
  uFeet: { value: new THREE.Vector4(0, 1, 0, -1e9) },
  uCut: { value: new THREE.Vector4(1, 1, 0, 0) },
  uLampPos: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
  uLampCol: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Color()) },
  uLampN: { value: 0 },
};
