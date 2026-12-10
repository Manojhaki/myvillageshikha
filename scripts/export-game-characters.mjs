import { mkdir, writeFile } from 'node:fs/promises';
import { createCharacterMesh } from '../docs/game/character-mesh.js';
import { buildMaya } from '../docs/game/maya-model.js';
import { buildFox } from '../docs/game/fox-model.js';

// Interchange copies of the playable mesh, including one locomotion cycle.
// glTF uses metres, a Y-up axis and counterclockwise front faces.
const directory = new URL('../artwork/models/', import.meta.url);
const metresPerUnit = .022;
const frameCount = 8;
const basePose = {phase:0,stride:0,time:0,pulse:0,reduced:false,sketching:false,listen:0,place:0,status:'lost'};
const padded = n => (n+3) & ~3;

function frame(build, overrides) {
  const mesh = createCharacterMesh();
  build(mesh,{...basePose,...overrides});
  return mesh;
}
function linearColor(value) {
  return Math.round(255*(value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4));
}
function makeGLB(name, build, clipName, duration) {
  const neutral = frame(build,{});
  const animation = Array.from({length:frameCount},(_,i) =>
    frame(build,{status:'following',stride:1,phase:i*2*Math.PI/frameCount}));
  if (animation.some(mesh => mesh.count!==neutral.count)) throw Error(name+' has inconsistent walk topology');
  const samples = [neutral,...animation];
  const json = {
    asset:{version:'2.0',generator:'My Village Shikha'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name,mesh:0}],meshes:[],materials:[{name:'Painted character colors',doubleSided:true,
      pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.85}}],
    animations:[],accessors:[],bufferViews:[],buffers:[],
  };
  const chunks = [];
  let cursor=0;
  function accessor(data,type,componentType,components,{limits=false,normalized=false,target}={}) {
    const bytes=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const view={buffer:0,byteOffset:cursor,byteLength:bytes.length};
    if (target) view.target=target;
    const a={bufferView:json.bufferViews.push(view)-1,componentType,count:data.length/components,type};
    if (normalized) a.normalized=true;
    if (limits) {
      a.min=Array(components).fill(Infinity); a.max=Array(components).fill(-Infinity);
      for (let i=0; i<data.length; i++) {
        const k=i%components;
        a.min[k]=Math.min(a.min[k],data[i]); a.max[k]=Math.max(a.max[k],data[i]);
      }
    }
    chunks.push(bytes,Buffer.alloc(padded(bytes.length)-bytes.length));
    cursor+=padded(bytes.length);
    return json.accessors.push(a)-1;
  }
  const positions=[], normals=[], colors=[], unique=new Map(), indices=[];
  const targets=animation.map(()=>({positions:[],normals:[]}));
  for (let triangle=0; triangle<neutral.count; triangle+=3) {
    // Swapping Y and Z reverses handedness, so reverse each triangle as well.
    for (const vertex of [triangle,triangle+2,triangle+1]) {
      const i=vertex*3, order=[i,i+2,i+1];
      const color=order.map((_,k)=>linearColor(neutral.colors[i+k]));
      const poses=samples.map(mesh => {
        const position=order.map(k=>mesh.positions[k]*metresPerUnit);
        const normal=order.map(k=>mesh.normals[k]);
        const length=Math.hypot(...normal);
        return {position,normal:length ? normal.map(n=>n/length) : [0,1,0]};
      });
      // Weld only vertices whose position and normal agree in every pose.
      const key=color.join(',')+'|'+poses.flatMap(p=>[...p.position,...p.normal]).map(v=>Math.round(v*1e6)).join(',');
      if (!unique.has(key)) {
        unique.set(key,unique.size);
        positions.push(...poses[0].position); normals.push(...poses[0].normal); colors.push(...color,255);
        targets.forEach((target,k)=>{
          target.positions.push(...poses[k+1].position.map((v,j)=>v-poses[0].position[j]));
          target.normals.push(...poses[k+1].normal.map((v,j)=>v-poses[0].normal[j]));
        });
      }
      indices.push(unique.get(key));
    }
  }
  const vector=(values,limits=false) => accessor(new Float32Array(values),'VEC3',5126,3,{limits,target:34962});
  const indexType=unique.size>65535 ? Uint32Array : Uint16Array;
  const primitive={
    attributes:{POSITION:vector(positions,true),NORMAL:vector(normals),
      COLOR_0:accessor(new Uint8Array(colors),'VEC4',5121,4,{normalized:true,target:34962})},
    indices:accessor(new indexType(indices),'SCALAR',indexType===Uint32Array?5125:5123,1,{target:34963}),
    material:0,targets:targets.map(t=>({POSITION:vector(t.positions,true),NORMAL:vector(t.normals)})),
  };
  json.meshes.push({name,weights:Array(frameCount).fill(0),primitives:[primitive]});
  const times=[], weights=[];
  for (let i=0; i<=frameCount; i++) {
    times.push(duration*i/frameCount);
    for (let j=0;j<frameCount;j++) weights.push(Number(j===i%frameCount));
  }
  const input=accessor(new Float32Array(times),'SCALAR',5126,1,{limits:true});
  const output=accessor(new Float32Array(weights),'SCALAR',5126,1);
  json.animations.push({name:clipName,samplers:[{input,output,interpolation:'LINEAR'}],
    channels:[{sampler:0,target:{node:0,path:'weights'}}]});
  json.buffers.push({byteLength:cursor});
  const text=Buffer.from(JSON.stringify(json)), metadata=Buffer.alloc(padded(text.length),0x20);
  text.copy(metadata);
  const header=Buffer.alloc(20), section=Buffer.alloc(8);
  header.write('glTF'); header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+metadata.length+cursor,8);
  header.writeUInt32LE(metadata.length,12); header.write('JSON',16);
  section.writeUInt32LE(cursor); section.write('BIN\0',4);
  return Buffer.concat([header,metadata,section,...chunks]);
}
await mkdir(directory,{recursive:true});
for (const [name,build,clip,duration] of [['Maya',buildMaya,'Walk',.8],['Fox-cub',buildFox,'Trot',.54]]) {
  const model=makeGLB(name,build,clip,duration);
  await writeFile(new URL(name+'.glb', directory),model);
  console.log(name+'.glb ('+Math.round(model.length/1024)+' KiB)');
}
