// Downloads the CC0 Poly Haven props and surfaces the game uses. Run: node tools/fetch-props.mjs
import fs from 'node:fs/promises';import path from 'node:path';
const models=['korean_fire_extinguisher_01','power_box_01','caged_hanging_light','vintage_radio_transceiver','pipe_wrench','metal_toolbox','small_lpg_tank','medical_box','screwdriver'];
const textures=['rusty_painted_metal','green_metal_rust','metal_grate_rusty','brown_leather','coast_sand_01','rock_pitted_mossy','rusty_metal_02'];
const H={headers:{'User-Agent':'trench-game-asset-fetch'}};
const get=async u=>{const r=await fetch(u,H);if(!r.ok)throw Error(r.status+' '+u);return r};
const save=async(u,f)=>{await fs.mkdir(path.dirname(f),{recursive:true});await fs.writeFile(f,Buffer.from(await(await get(u)).arrayBuffer()))};
let bytes=0;
for(const m of models){const j=await(await get('https://api.polyhaven.com/files/'+m)).json();const g=j.gltf['1k'].gltf;const d=`public/props/${m}`;
 await save(g.url,`${d}/${m}.gltf`);for(const [n,f] of Object.entries(g.include)){if(n.includes('..'))throw Error('bad path');await save(f.url,`${d}/${n}`);bytes+=f.size}console.log(m)}
for(const t of textures){const j=await(await get('https://api.polyhaven.com/files/'+t)).json();
 for(const [k,n] of [['Diffuse','diff'],['nor_gl','nor'],['arm','arm']]){const f=j[k]?.['1k']?.jpg;if(!f){console.log('  no',t,k);continue}await save(f.url,`public/textures/${t}_${n}.jpg`);bytes+=f.size}console.log(t)}
console.log((bytes/1e6).toFixed(1)+' MB');
