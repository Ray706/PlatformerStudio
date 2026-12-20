// PR61.6/7: run the SAME simulation as the exported window, without a display.
// RUN_RUST_FIXTURES=1 node tests/rust-state-fixtures.mjs /tmp/pr61-native
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildRustProjectFiles } from '../export/rust-export.js';
import { fixtureMap, expandInputs, runHtml } from './state-fixtures/runner.mjs';

const out = process.argv[2] || '/tmp/pr61-native';
const base = JSON.parse(await readFile(new URL('./state-fixtures/player-default-config.json', import.meta.url), 'utf8'));
const cases = [];
for (const name of ['player-default-config','player-walk-config','player-jump-config','goal-tile-under-plain-layer','bonus-door-exit','sign-exit-centre']) {
  cases.push(JSON.parse(await readFile(new URL('./state-fixtures/' + name + '.json', import.meta.url), 'utf8')));
}
cases.push(JSON.parse(await readFile(new URL('./state-fixtures/enemy-spawner-seed.json', import.meta.url), 'utf8')));
for (const ts of [16,32,64]) {
  const make = (id, entities, inputs = [{frames:80}]) => ({ ...base, id, map: {...base.map,tileSize:ts},
    entities:[{id:'sp',type:'spawnpoint',subtype:'player',x:4,y:8,tileId:'player'},...entities], inputs, expect: [] });
  cases.push(make('items-'+ts, [
    {id:'coin',type:'item',subtype:'coin',x:4,y:8,props:{score:275}},
    {id:'heart',type:'item',subtype:'heart',x:4,y:8,props:{hp:5}},
    {id:'life',type:'item',subtype:'1up',x:4,y:8},
    {id:'key',type:'item',subtype:'key_blue',x:4,y:8,props:{key_color:'red'}},
    {id:'bomb',type:'item',subtype:'bomb',x:4,y:8,props:{kenney16SpriteSet:'bomb'}},
    {id:'fruit',type:'item',subtype:'pf_fruit_apple',x:4,y:8,props:{effect:'heal'}}
  ]));
  cases.push(make('checkpoint-'+ts,[{id:'save',type:'goalpost',subtype:'save_point',x:4,y:8,props:{nextMapId:'must-not-exit'}}]));
  for (const direction of ['up','down','left','right']) {
    const spring = make('spring-'+direction+'-'+ts,[{id:'spring',type:'obstacle',subtype:'spring',tileId:'spring',x:4,y:direction==='down'?10:8,
      props:{force:direction==='left'||direction==='right'?1800:750,kenney16SpringDirection:direction}}],
      direction==='down'?[{frames:1},{frames:7,hold:['jump']}]:[{frames:1}]);
    if (direction==='down') spring.entities[0].y=11.1;
    cases.push(spring);
  }
}
const packageData = fx => {
  const {md} = fixtureMap(fx);
  return {...md,project:{activeLevelId:'fixture',levels:[{...md,id:'fixture'}]}};
};
const {files} = buildRustProjectFiles({name:'Parity',mapData:packageData(base)});
assert(files['src/simulation.rs'].includes('w: ts*0.8, h: ts*0.9'), 'match actual Engine.spawnPlayer, not the level base record');
assert(files['src/main.rs'].includes('Simulation::new(&map, &level)'), 'game and fixture share construction');
assert(files['src/main.rs'].includes('* tile_size;'), 'draw authored entity coordinates in tile units');
{
  const entities=JSON.parse(buildRustProjectFiles({name:'P',mapData:packageData(cases[7])}).files['map.json']).project.levels[0].entities;
  assert.equal(entities.find(e=>e.id==='coin')?.props?.score,275);
}
if (process.env.RUN_RUST_FIXTURES !== '1') {
  console.log('rust-state-fixtures: source/data checks passed; native trace comparison skipped (set RUN_RUST_FIXTURES=1)');
} else {
  for (const [file,content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(out,file)),{recursive:true});await writeFile(path.join(out,file),content);
  }
  const build=spawnSync('cargo',['build','--bins'],{cwd:out,encoding:'utf8',timeout:170000});
  assert.equal(build.status,0,build.stderr || String(build.error));
  let frames=0;
  for (const fx of cases) {
    const map=JSON.parse(buildRustProjectFiles({name:'Parity',mapData:packageData(fx)}).files['map.json']);
    const native=spawnSync(path.join(out,'target/debug/fixtures'),[],{input:JSON.stringify({map,inputs:expandInputs(fx)}),encoding:'utf8'});
    assert.equal(native.status,0,native.stderr);
    const actual=JSON.parse(native.stdout).trace;
    const expected=await runHtml(fx);
    assert.equal(actual.length,expected.length);
    for (let i=0;i<expected.length;i++) {
      for (const key of ['x','y','vx','vy','grounded','score','coins','lives','health','inventory','flags','checkpoint','spawnX','spawnY','exit','level','enemies']) {
        const a=actual[i][key],b=expected[i][key];
        if (typeof b==='number') assert(Math.abs(a-b)<0.00001,fx.id+' frame '+(i+1)+' '+key+': '+a+' != '+b);
        else assert.deepEqual(a,b,fx.id+' frame '+(i+1)+' '+key);
      }
      frames++;
    }
    if (fx.id.startsWith('items-')) { assert.equal(actual.at(-1).coins,1);assert.equal(actual.at(-1).score,775); }
    if (fx.id.startsWith('spring-')) {
      const dir=fx.id.split('-')[1], horizontal=dir==='left'||dir==='right';
      const force=(horizontal?1800:750)*fx.map.tileSize/32*(dir==='up'||dir==='left'?-1:1);
      assert(actual.some(row=>Math.abs(row[horizontal?'vx':'vy']-force)<0.00001), fx.id+' must actually launch');
    }
  }
  console.log('rust-state-fixtures: '+cases.length+' native/HTML scenarios, '+frames+' frames passed; both game and fixture binaries built');
}
