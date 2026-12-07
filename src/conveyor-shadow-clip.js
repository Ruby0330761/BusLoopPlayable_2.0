import * as THREE from 'three';

// Match ConveyorShadowMask.shader's source-image grey range. The road texture
// is sRGB, so WebGL decodes its channels to linear before our sampler reads it.
const toLinear = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
export const CONVEYOR_SHADOW_SURFACE_RANGE = Object.freeze([toLinear(0.42), toLinear(0.60)]);

export function attachConveyorShadowClip(material) {
  const uniforms = {
    conveyorShadowEnabled: { value: false },
    conveyorShadowMap: { value: null },
    conveyorShadowWorldToLocal: { value: new THREE.Matrix4() },
    conveyorShadowCameraPosition: { value: new THREE.Vector3() },
    conveyorShadowCameraDirection: { value: new THREE.Vector3(0, -1, 0) },
    conveyorShadowOrthographic: { value: true },
    conveyorShadowTextureRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    conveyorShadowSurfaceRange: { value: new THREE.Vector2(...CONVEYOR_SHADOW_SURFACE_RANGE) }
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform mat4 conveyorShadowWorldToLocal;
uniform vec3 conveyorShadowCameraPosition;
uniform vec3 conveyorShadowCameraDirection;
uniform bool conveyorShadowOrthographic;
varying vec2 vConveyorShadowUv;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 conveyorShadowWorld = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        conveyorShadowWorld = instanceMatrix * conveyorShadowWorld;
      #endif
      conveyorShadowWorld = modelMatrix * conveyorShadowWorld;
      vec3 conveyorShadowLocal = (conveyorShadowWorldToLocal * conveyorShadowWorld).xyz;
      vec3 conveyorShadowRay = conveyorShadowOrthographic ? conveyorShadowCameraDirection
        : conveyorShadowWorld.xyz - conveyorShadowCameraPosition;
      conveyorShadowRay = (conveyorShadowWorldToLocal * vec4(conveyorShadowRay, 0.0)).xyz;
      // Intersect the camera ray with the road, as a screen-space stencil would.
      // Projecting straight down leaks at the lip when a shadow is above it.
      if (abs(conveyorShadowRay.z) > 0.00001) {
        conveyorShadowLocal -= conveyorShadowRay * (conveyorShadowLocal.z / conveyorShadowRay.z);
      }
      vConveyorShadowUv = conveyorShadowLocal.xy + 0.5;
    `);
    shader.fragmentShader = `uniform bool conveyorShadowEnabled;
uniform sampler2D conveyorShadowMap;
uniform vec4 conveyorShadowTextureRect;
uniform vec2 conveyorShadowSurfaceRange;
varying vec2 vConveyorShadowUv;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      if (conveyorShadowEnabled && all(greaterThanEqual(vConveyorShadowUv, vec2(0.0)))
          && all(lessThanEqual(vConveyorShadowUv, vec2(1.0)))) {
        vec2 roadUv = conveyorShadowTextureRect.xy + vConveyorShadowUv * conveyorShadowTextureRect.zw;
        vec4 road = texture2D(conveyorShadowMap, roadUv);
        float surface = min(road.r, min(road.g, road.b));
        if (road.a < 0.001 || surface < conveyorShadowSurfaceRange.x || surface > conveyorShadowSurfaceRange.y) discard;
      }
    `);
  };
  material.customProgramCacheKey = () => 'conveyor-passenger-shadow-clip-v1';
  material.needsUpdate = true;
  return uniforms;
}

export function syncConveyorShadowClip(uniforms, plane, camera) {
  if (!uniforms) return;
  const texture = plane?.material?.map;
  uniforms.conveyorShadowEnabled.value = Boolean(plane?.visible && texture?.image);
  if (!uniforms.conveyorShadowEnabled.value) return;
  plane.updateWorldMatrix(true, false);
  uniforms.conveyorShadowWorldToLocal.value.copy(plane.matrixWorld).invert();
  if (camera) {
    camera.getWorldPosition(uniforms.conveyorShadowCameraPosition.value);
    camera.getWorldDirection(uniforms.conveyorShadowCameraDirection.value);
    uniforms.conveyorShadowOrthographic.value = Boolean(camera.isOrthographicCamera);
  }
  uniforms.conveyorShadowMap.value = texture;
  uniforms.conveyorShadowTextureRect.value.set(texture.offset.x, texture.offset.y, texture.repeat.x, texture.repeat.y);
}
