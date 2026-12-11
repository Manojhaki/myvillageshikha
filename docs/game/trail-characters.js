import { createCharacterMesh } from './character-mesh.js';
import { buildMaya } from './maya-model.js';
import { buildFox } from './fox-model.js';
import { groundHeight } from './terrace-camera.js';
import { PULSE_DURATION } from './trail.js';

const tau = Math.PI * 2;
const cardinals = { down:0, right:Math.PI/2, up:Math.PI, left:-Math.PI/2 };
const clamp = (value, low, high) => Math.max(low,Math.min(high,value));

function orient(local, world, x, y, z, heading) {
  const c=Math.cos(heading), s=Math.sin(heading);
  const length=local.count*3;
  if (world.positions.length<length) {
    world.positions=new Float32Array(local.positions.length);
    world.normals=new Float32Array(local.normals.length);
  }
  const p=local.positions, n=local.normals, dest=world.positions, normals=world.normals;
  for (let i=0; i<length; i+=3) {
    dest[i]=x+c*p[i]+s*p[i+1];
    dest[i+1]=y-s*p[i]+c*p[i+1];
    dest[i+2]=z+p[i+2];
    normals[i]=c*n[i]+s*n[i+1];
    normals[i+1]=-s*n[i]+c*n[i+1];
    normals[i+2]=n[i+2];
  }
  world.count=local.count;
  world.colors=local.colors;
  Object.assign(world.anchor,{x,y,z});
  const light=local.emitter;
  world.emitter=light && {x:x+c*light.x+s*light.y,y:y-s*light.x+c*light.y,z:z+light.z};
}

export function createTrailCharacters() {
  const motion = new WeakMap();
  const firstCall = new WeakMap();
  function model(actor, game, isMaya, camera, dt, reduced, software, sketching) {
    let state=motion.get(actor);
    if (!state) {
      const heading=isMaya ? -.54 : [-.78,.6,-1.05][actor.place];
      state={x:actor.x,y:actor.y,heading,target:heading,phase:0,stride:0,facing:actor.facing,
        local:createCharacterMesh(),world:{positions:new Float32Array(0),normals:new Float32Array(0),anchor:{}},
        status:actor.status,poseKey:null,lastPose:-Infinity};
      motion.set(actor,state);
    }
    const dx=actor.x-state.x, dy=actor.y-state.y, distance=Math.hypot(dx,dy);
    state.x=actor.x; state.y=actor.y;
    if (!isMaya && state.status!=='following' && actor.status==='following' && !firstCall.has(game)) {
      firstCall.set(game,{actor,time:game.time});
    }
    state.status=actor.status;
    const call=firstCall.get(game);
    const listen=call?.actor===actor ? clamp(1-(game.time-call.time)/1.35,0,1) : 0;
    if (distance>.025 && distance<80) state.target=Math.atan2(dx,dy);
    else if (isMaya && state.facing!==actor.facing) state.target=cardinals[actor.facing]??state.target;
    if (!isMaya && listen>.5) state.target=Math.atan2(game.player.x-actor.x,game.player.y-actor.y);
    state.facing=actor.facing;
    const turn=Math.atan2(Math.sin(state.target-state.heading),Math.cos(state.target-state.heading));
    const blend=reduced ? 1 : -Math.expm1(-Math.max(0,dt)*14);
    state.heading+=turn*blend;
    const speed=dt>0 && distance<80 ? distance/dt : 0;
    state.stride+=((reduced?0:Math.min(1,speed/(isMaya?140:170)))-state.stride)*blend;
    if (!reduced && distance<80) state.phase=(state.phase+distance*tau/(isMaya?79:59))%tau;
    const height=(camera.groundHeight ?? groundHeight)(actor.x,actor.y);
    const scale=camera.project(actor.x,actor.y,height).scale;
    const detail=isMaya ? (software ? .82 : 1) : scale<.57 ? .51 : (software ? .71 : .90);
    const key=[detail,actor.status,reduced,sketching].join('|');
    // Pose local geometry at animation frame rate. World movement and turning
    // are still interpolated on every display frame.
    const interval=isMaya || scale>=.8 ? 1/25 : 1/12;
    if (state.poseKey!==key || (!reduced && game.time-state.lastPose>=interval) ||
        (game.pulse>0)!==state.shining || game.time<state.lastPose) {
      const pose={heading:state.heading,phase:state.phase,stride:state.stride,time:reduced?0:game.time,
        pulse:clamp(game.pulse/PULSE_DURATION,0,1),reduced,sketching,listen,
        place:actor.place??0,status:actor.status};
      state.local.reset(0,0,0,0,detail);
      (isMaya?buildMaya:buildFox)(state.local,pose);
      state.poseKey=key; state.lastPose=game.time; state.shining=game.pulse>0;
      state.needsTransform=true;
    }
    const world=state.world;
    if (state.needsTransform || world.heading!==state.heading || world.anchor.x!==actor.x || world.anchor.y!==actor.y) {
      orient(state.local,world,actor.x,actor.y,height,state.heading);
      world.heading=state.heading; state.needsTransform=false;
    }
    return world;
  }
  return function update(game,camera,dt,reduced,software=false) {
    const sketching=game.chapter===2 && game.sites[game.progress]?.status==='studying';
    const characters=[model(game.player,game,true,camera,dt,reduced,software,sketching)];
    for (const cub of game.cubs) characters.push(model(cub,game,false,camera,dt,reduced,software,false));
    return characters;
  };
}
