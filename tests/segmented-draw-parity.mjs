// Compare calls made by the actual Canvas renderer with the generated LÖVE draw function.
import {readFile,writeFile} from 'node:fs/promises';
import {luaFiles} from './state-fixtures/runner.mjs';
import {minifyLua} from '../export/lua-utils.js';
const exported = text => process.env.LUA_TEST_MINIFY ? minifyLua(text) : text;
const source=(await readFile('export/templates/renderer.js.tpl','utf8')).replace(/^export\s+/gm,'');
const Renderer=new Function(source+'\nreturn Renderer;')();
const cases=[];
for(const subtype of ['kenney16_blocker','kenney16_hill_poker','kenney16_red_hot_poker'])
 for(const n of [1,2,3,4])for(const ratio of [0,.005,.3,1])for(const vx of [0,21])for(const face of ['aghast','angry','happy','stunned']){
  const full=(n+1)*32;
  const e={subtype,_segments:n,_face:face,_walkPhase:2.3,_dying:cases.length%5===0,x:160,y:320-full*ratio,h:full*ratio,vx,tileId:'fallback',
   props:{segmentTileId:'body',faceTileIds:Object.fromEntries(['aghast','angry','happy','stunned','hurt'].map(s=>[s,'face-'+s]))}};
  const calls=[];
  const r=Object.create(Renderer.prototype);
  r.tileSize=32;r.ctx={save(){},restore(){},beginPath(){},clip(){},rect(x,y,w,h){calls.push({kind:'clip',x,y,w,h});}};
  r.drawTile=(tile,x,y,w,h)=>calls.push({kind:tile,x,y,w,h});
  r.drawSegmentedEnemy(e,e.x,e.y);
  cases.push({e,calls});
 }
if(process.argv[2])for(const [name,text]of Object.entries(luaFiles({map:{tileSize:32,tiles:['....','####']},entities:[]})))await writeFile(process.argv[2]+'/'+name,exported(text));
console.log(JSON.stringify({cases}));
