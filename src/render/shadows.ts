// Soft shadows under what moves: the crew, the iron roughneck, the tongs, the
// top drive and the crews' trucks. The rig's own shadows are baked into its
// light (tools/blender/rigkit/), but the moving parts had none, so they
// looked like they were floating.
//
// Each shadow is a soft rounded patch lying just over the floor or the pad:
// a dark one right under a thing, and for people and trucks in daylight a
// longer one away from the sun. That one follows the bake's sun, not the
// clock's, so it lies the same way as the mast's baked shadow. All of them
// are one instanced draw call, so they run on every phone (no shadow map).
//
// Presentation only. Numbers live in render.json (shadows).

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';

const S = tuning.shadows;

/** Adds one patch: its middle, half sizes across (x) and along (z) before the rounded edge, that edge's radius, its turn (0 = along z), and how dark, 0 to 1. */
export type AddShadow = (x: number, y: number, z: number, halfX: number, halfZ: number, radius: number, yaw: number, dark: number) => void;

export interface Shadows {
  mesh: THREE.Mesh;
  /** Starts a frame's shadows. `sun` is how much sun gets through, 0 (night, overcast) to 1. */
  begin(sun: number): void;
  add: AddShadow;
  /** Something `highM` tall and `radius` round standing at a spot: its dark contact patch and its shadow from the sun. */
  stand(x: number, y: number, z: number, radius: number, highM: number): void;
  /** Shows the frame's shadows. */
  end(): void;
  /** For the tests: patches shown now. */
  readonly count: number;
  dispose(): void;
}

const VERTEX = /* glsl */ `
attribute vec4 aSize; // half across, half along, edge radius, darkness
varying vec2 vAt;
varying vec4 vSize;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  float reach = aSize.z + ${S.softM.toFixed(3)};
  vec3 local = vec3(position.x * (aSize.x + reach), 0.0, position.z * (aSize.y + reach));
  vAt = local.xz;
  vSize = aSize;
  vec4 world = modelMatrix * instanceMatrix * vec4(local, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform float uFloorHalf;
varying vec2 vAt;
varying vec4 vSize;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  // On the rig floor, a shadow ends where the floor does.
  if (vWorld.y > -0.5 && max(abs(vWorld.x), abs(vWorld.z)) > uFloorHalf) discard;
  float d = length(max(abs(vAt) - vSize.xy, 0.0)) - vSize.z;
  float a = vSize.w * (1.0 - smoothstep(-${S.softM.toFixed(3)}, ${S.softM.toFixed(3)}, d));
  #ifdef USE_FOG
    a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
/** Which way a shadow falls (radians round, 0 = toward +z) and how long it is per metre of height. */
const [sunX, sunY, sunZ] = S.sunFrom as [number, number, number];
const FALLS = Math.atan2(-sunX, -sunZ);
const LONG = Math.hypot(sunX, sunZ) / sunY;

export function createShadows(floorHalf: number): Shadows {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const sizes = new THREE.InstancedBufferAttribute(new Float32Array(S.most * 4), 4);
  sizes.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aSize', sizes);
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uFloorHalf: { value: floorHalf } }]),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: true,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, S.most);
  mesh.name = 'shadows';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  let sunNow = 0;

  const add: AddShadow = (x, y, z, halfX, halfZ, radius, yaw, dark) => {
    if (mesh.count >= S.most || dark < 0.01) return;
    m.compose(at.set(x, y + S.overM, z), turn.setFromAxisAngle(UP, yaw), ONE);
    mesh.setMatrixAt(mesh.count, m);
    sizes.setXYZW(mesh.count, halfX, halfZ, radius, dark);
    mesh.count++;
  };

  return {
    mesh,
    begin(sun) {
      sunNow = sun;
      mesh.count = 0;
    },
    add,
    stand(x, y, z, radius, highM) {
      add(x, y, z, 0, 0, radius * S.contactWide, 0, S.contactDark);
      const half = (highM * LONG) / 2;
      add(x + Math.sin(FALLS) * half, y, z + Math.cos(FALLS) * half, 0, half, radius, FALLS, S.sunDark * sunNow);
    },
    end() {
      mesh.instanceMatrix.needsUpdate = true;
      sizes.needsUpdate = true;
    },
    get count() {
      return mesh.count;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
