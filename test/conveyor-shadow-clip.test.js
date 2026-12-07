import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachConveyorShadowClip, syncConveyorShadowClip } from '../src/conveyor-shadow-clip.js';

test('road mask follows the complete art transform and atlas crop', () => {
  const material = new THREE.MeshBasicMaterial();
  const uniforms = attachConveyorShadowClip(material);
  const texture = new THREE.Texture({ width: 2100, height: 1300 });
  texture.offset.set(0, 57 / 1300);
  texture.repeat.set(1, 1243 / 1300);
  const parent = new THREE.Group();
  parent.rotation.y = 0.3;
  parent.position.set(1, 0, 2);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, -0.045, -4);
  plane.scale.set(13.55, 7.95, 1);
  parent.add(plane);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(4, 8, 12);
  camera.lookAt(0, 0, 0);
  syncConveyorShadowClip(uniforms, plane, camera);
  const world = plane.localToWorld(new THREE.Vector3(0.2, -0.3, 0));
  const local = world.applyMatrix4(uniforms.conveyorShadowWorldToLocal.value);
  assert.ok(local.distanceTo(new THREE.Vector3(0.2, -0.3, 0)) < 1e-10);
  assert.deepEqual(uniforms.conveyorShadowTextureRect.value.toArray(), [0, 57 / 1300, 1, 1243 / 1300]);
  assert.equal(uniforms.conveyorShadowEnabled.value, true);
  assert.equal(uniforms.conveyorShadowOrthographic.value, false);
  assert.ok(uniforms.conveyorShadowCameraPosition.value.distanceTo(camera.position) < 1e-10);
  plane.visible = false; // spatial/imported mesh tracks have no flat sprite mask
  syncConveyorShadowClip(uniforms, plane);
  assert.equal(uniforms.conveyorShadowEnabled.value, false);
});

test('one shadow material supports both batched and individual meshes', () => {
  const material = new THREE.MeshBasicMaterial();
  const uniforms = attachConveyorShadowClip(material);
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.basic.vertexShader,
    fragmentShader: THREE.ShaderLib.basic.fragmentShader
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.conveyorShadowMap, uniforms.conveyorShadowMap);
  assert.match(shader.vertexShader, /#ifdef USE_INSTANCING\s+conveyorShadowWorld = instanceMatrix/);
  assert.match(shader.fragmentShader, /road\.a < 0\.001/);
  // Real sRGB road grey is retained; the pale lip and black outlines are not.
  const toLinear = v => new THREE.Color(v, v, v).convertSRGBToLinear().r;
  const range = uniforms.conveyorShadowSurfaceRange.value;
  assert.ok(toLinear(118 / 255) > range.x && toLinear(118 / 255) < range.y);
  assert.ok(toLinear(226 / 255) > range.y);
  assert.ok(toLinear(5 / 255) < range.x);
});
