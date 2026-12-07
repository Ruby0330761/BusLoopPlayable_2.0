import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { UNITY_LOOP_LAYOUTS } from '../src/unity-loop-layouts.js';
import { CONVEYOR_LAYOUTS } from '../src/conveyor-layouts.js';
import { SCENE_TUNING } from '../src/scene-tuning.js';
import { mapArtworkPath } from '../src/scene-layout.js';
import { getMechanismResourcePaths } from '../src/mechanism-resources.js';
import { normalizeSessionStages } from '../src/playable-session-config.js';

test('all 15 supplied textures own independent selectable paths and export art', () => {
  assert.deepEqual(Object.values(UNITY_LOOP_LAYOUTS).map(l=>l.textureFile),
    ['01','02','03','04','05','06','07','08','11','12','13','15','20','21','22'].map(n=>`Loop_${n}.png`));
  for (const imported of Object.values(UNITY_LOOP_LAYOUTS)) {
    const layout=CONVEYOR_LAYOUTS[imported.id];
    assert.ok(SCENE_TUNING.conveyorLayouts[layout.id]);
    assert.ok(existsSync(`public${layout.assets.loopScene}`));
    assert.ok(getMechanismResourcePaths([], {conveyorLayout:layout.id}).includes(layout.assets.loopScene));
    assert.doesNotThrow(()=>normalizeSessionStages([{id:'test',levelKey:'level1',scene:{conveyorLayout:layout.id}}]));
    assert.equal(layout.artworkPaths.queues.length,layout.queueCapacities.length);
    assert.ok(layout.queueCapacities.reduce((a,b)=>a+b,0)>=layout.conveyorCapacity);
    assert.ok(layout.artworkPaths.conveyor.length>=10);
    for (const points of [layout.artworkPaths.conveyor,...layout.artworkPaths.queues]) {
      assert.ok(points.length>=2);
      assert.ok(points.every(p=>p.length===2 && p.every(Number.isFinite)));
    }
  }
  assert.equal(CONVEYOR_LAYOUTS.loop01.artworkPaths.queues.length,1);
  assert.equal(CONVEYOR_LAYOUTS.loop11.sourcePrefab,null);
  assert.match(CONVEYOR_LAYOUTS.loop11.pathSource,/image-derived/);
  assert.equal(CONVEYOR_LAYOUTS.loop07.label,'Loop_07_1');
  assert.equal(CONVEYOR_LAYOUTS.loop07.assets.loopScene,'/assets/unity/conveyors/Loop_07_1_q80.webp');
  assert.equal(CONVEYOR_LAYOUTS.starLoop.assets.loopScene,'/assets/unity/conveyors/Loop_07_q80.webp');
  assert.equal(CONVEYOR_LAYOUTS.heartLoop.assets.loopScene,'/assets/unity/conveyors/Loop_footage2_q80.webp');
});

test('resolved Unity snapshot paths survive import with exact point order and space',()=>{
  const snapshot=JSON.parse(readFileSync('artifacts/unity-loop-snapshot.json','utf8'));
  for (const source of snapshot) {
    const layout=Object.values(UNITY_LOOP_LAYOUTS).find(l=>l.textureFile===source.textureFile);
    assert.deepEqual(layout.artworkPaths.conveyor,source.roles.find(r=>r.kind==='conveyor').points);
    assert.deepEqual(layout.artworkPaths.queues,source.roles.filter(r=>r.kind==='queue').sort((a,b)=>a.index-b.index).map(r=>r.points));
  }
});

test('sprite placement and saved tuning nudges share the same passenger transform',()=>{
  const baseline={offsetX:0.6,offsetZ:0.9,scaleX:0.8,scaleZ:0.8};
  const art={x:2,z:-4,width:10,depth:8};
  assert.deepEqual(mapArtworkPath([[0,0],[1,1]],art,baseline,baseline),[{x:-3,z:0},{x:7,z:-8}]);
  assert.deepEqual(mapArtworkPath([[0,0],[1,1]],art,{...baseline,offsetX:1.6},baseline),[{x:-2,z:0},{x:8,z:-8}]);
  assert.deepEqual(mapArtworkPath([[0.5,0.5]],{...art,x:4,width:20},baseline,baseline),[{x:4,z:-4}]);
});
