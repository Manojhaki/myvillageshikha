import { createCharacterMesh } from './character-mesh.js';
import { buildHero, buildOwl } from './village-cast.js';
import { buildFox } from './fox-model.js';
import { groundHeight } from './terrace-camera.js';
import { strideLength } from './gait.js';
import { PULSE_DURATION } from './trail.js';

const tau=Math.PI*2;
const cardinals={down:0,right:Math.PI/2,up:Math.PI,left:-Math.PI/2};
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const mix=(a,b,t)=>a+t*(b-a);
const angleDelta=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Interpolate joint poses in local 3D, then apply the current heading and
// ground slope. Only two samples per rig are retained, regardless of refresh rate.
function orient(state, x, y, z, terrain, t, hop) {
  const {from,to,world,heading,bank,lean}=state;
  const c=Math.cos(heading), s=Math.sin(heading);
  const local=from.count===to.count ? from : to;
  const length=to.count*3;
  if (world.positions.length<length) {
    world.positions=new Float32Array(to.positions.length);
    world.normals=new Float32Array(to.normals.length);
  }
  const p=local.positions, n=local.normals, q=to.positions, m=to.normals;
  const dest=world.positions, normals=world.normals;
  const gradeX=(terrain(x+6,y)-terrain(x-6,y))/12;
  const gradeY=(terrain(x,y+6)-terrain(x,y-6))/12;
  for (let i=0;i<length;i+=3) {
    const h=mix(p[i+2],q[i+2],t);
    const weight=Math.max(0,h-9);
    const u=mix(p[i],q[i],t)+bank*weight;
    const v=mix(p[i+1],q[i+1],t)+lean*weight;
    const dx=c*u+s*v, dy=-s*u+c*v;
    dest[i]=x+dx; dest[i+1]=y+dy;
    dest[i+2]=z+h+hop+(gradeX*dx+gradeY*dy)*Math.max(0,1-h/18);
    const nx=mix(n[i],m[i],t),ny=mix(n[i+1],m[i+1],t);
    normals[i]=c*nx+s*ny; normals[i+1]=-s*nx+c*ny;
    normals[i+2]=mix(n[i+2],m[i+2],t)-bank*nx-lean*ny;
  }
  world.count=to.count;
  world.colors=to.colors;
  Object.assign(world.anchor,{x,y,z});
  const a=local.emitter??to.emitter, b=to.emitter;
  if (b) {
    const h=mix(a.z,b.z,t),weight=Math.max(0,h-9);
    const u=mix(a.x,b.x,t)+bank*weight, v=mix(a.y,b.y,t)+lean*weight;
    world.emitter={x:x+c*u+s*v,y:y-s*u+c*v,z:z+h+hop};
  } else world.emitter=null;
  return world;
}

export function createTrailCharacters() {
  const motion=new WeakMap(), firstCall=new WeakMap(), hosts=new WeakMap();

  function model(actor,game,hero,camera,dt,reduced,software,sketching=false) {
    const fox=hero==='fox', owl=hero==='owl', player=actor===game.player;
    const terrain=camera.groundHeight??groundHeight;
    const {x,y}=actor,z=terrain(x,y)+(owl?15:0);
    let state=motion.get(actor);
    if(!state) {
      const heading=fox?[-.78,.6,-1.05][actor.place]:-.54;
      state={x,y,heading,target:heading,phase:0,stride:0,bank:0,lean:0,speed:0,facing:actor.facing,
        from:createCharacterMesh(),to:createCharacterMesh(),world:{positions:new Float32Array(0),normals:new Float32Array(0),anchor:{}},
        status:actor.status,key:null};
      motion.set(actor,state);
    }
    const dx=x-state.x,dy=y-state.y,travel=Math.hypot(dx,dy);
    state.x=x;state.y=y;
    if(fox && state.status!=='following' && actor.status==='following' && !firstCall.has(game)) {
      firstCall.set(game,{actor,time:game.time});
    }
    state.status=actor.status;
    const call=firstCall.get(game);
    const listen=call?.actor===actor ? clamp(1-(game.time-call.time)/1.35,0,1):0;
    const near=Math.hypot(x-game.player.x,y-game.player.y)<133;
    const speed=dt>0 && travel<80 && !(state.end && game.time-state.end>.2) ? travel/dt:0;
    if(speed>2)state.target=Math.atan2(dx,dy);
    else if(player && state.facing!==actor.facing) state.target=cardinals[actor.facing]??state.target;
    else if(!player && !fox && near)state.target=Math.atan2(game.player.x-x,game.player.y-y);
    else if(owl)state.target=reduced?0:.4*Math.sin(game.time);
    if(listen>.5)state.target=Math.atan2(game.player.x-x,game.player.y-y);
    state.facing=actor.facing;
    const turn=angleDelta(state.target-state.heading);
    const follow=reduced?1:-Math.expm1(-Math.max(0,dt)*(player?18:12));
    state.heading+=turn*follow;
    state.stride=mix(state.stride,reduced?0:Math.min(1,speed/(player?145:102)),follow);
    const rate=tau/strideLength(hero);
    if(!reduced && travel<80)state.phase=(player ? actor.distance*rate : state.phase+travel*rate)%tau;
    const accel=dt>0?clamp((speed-state.speed)/(dt*1700),-1,1):0;
    const spring=reduced?1:-Math.expm1(-dt*10);
    state.speed=speed;
    state.bank=mix(state.bank,clamp(turn,-1,1)*state.stride*.105,spring);
    state.lean=mix(state.lean,reduced?0:state.stride*.056+accel*.062,spring);
    const scale=camera.project(x,y,z).scale;
    const detail=player?(software ? .82:1):scale<.57 ? .51:(software ? .65:.78);
    const load=player && game.chapter===4 ? game.progress:0;
    const key=[hero,detail,actor.status,reduced,sketching,load].join('|');
    const gift=game.gift;
    const circleDance=game.song>0 && !reduced && Math.hypot(x-game.level.meadow.x,y-game.level.meadow.y)<135;
    const dancing=!player && !reduced && gift?.hero==='mukunda' && Math.hypot(x-gift.x,y-gift.y)<240;
    const greeting=!player && near && speed<2 && !reduced;
    const active=player && (game.pulse>0 || gift?.age<.62);
    const reset=state.key!==key || game.time<state.start || game.time-state.end>.2;
    const duration=player ? 1/32 : speed>5||dancing||circleDance||listen ? 1/23:1/12;
    if(reset || active!==state.active || (!reduced && game.time>=state.end)) {
      const start=reset||game.time-state.end>duration||active!==state.active ? game.time:state.end;
      const ahead=start+duration-game.time;
      const build=(mesh,delay)=>{
        const time=reduced?0:game.time+delay;
        const pose={hero,load,heading:state.heading,phase:circleDance?time*6.54:state.phase+speed*rate*delay,
          stride:circleDance?Math.max(.48,state.stride):state.stride,time,
          pulse:player?clamp((Math.max(game.pulse,gift ? .62-gift.age:0)-delay)/PULSE_DURATION,0,1):
            greeting?Math.max(0,1-(time%3.5)/.8):0,
          reduced,sketching,listen,place:actor.place??0,status:actor.status};
        mesh.reset(0,0,0,0,detail);
        if(owl)buildOwl(mesh,time);
        else (fox?buildFox:buildHero)(mesh,pose);
      };
      const old=state.from;state.from=state.to;state.to=old;
      if(reset)build(state.from,0);
      build(state.to,reduced?0:ahead);
      state.start=start;state.end=start+duration;state.key=key;state.active=active;
    }
    const t=reduced?1:clamp((game.time-state.start)/(state.end-state.start),0,1);
    const beat=game.time*6.54;
    const hop=circleDance ? Math.sin(beat)**2*4.7*Math.min(1,game.song*2,(12-game.song)*3) : dancing?Math.sin(gift.age*7.2)**2*4.6*Math.min(1,(gift.duration-gift.age)*3):0;
    return orient(state,x,y,z,terrain,t,hop);
  }

  return function update(game,camera,dt,reduced,software=false) {
    const sketching=game.chapter===2 && game.sites[game.progress]?.status==='studying';
    const characters=[model(game.player,game,game.hero,camera,dt,reduced,software,sketching)];
    for(const cub of game.cubs)characters.push(model(cub,game,'fox',camera,dt,reduced,software));
    if(game.level.freeOrder || game.level.explore) {
      let villagers=game.walkers??hosts.get(game);
      if(!villagers) {
        const {landmarks,exit,lookout}=game.level;
        villagers=[...landmarks,exit,lookout].map(p=>({
          hero:p.host??'owl',x:p.x+(p===lookout?34:49),y:p.y-(p===lookout?28:36)
        }));
        hosts.set(game,villagers);
      }
      for(const npc of villagers) {
        if(npc.hero===game.hero || Math.hypot(npc.x-game.player.x,npc.y-game.player.y)>410)continue;
        const pos=camera.project(npc.x,npc.y);
        const view=camera.view?.();
        if(view && (pos.depth<2 || pos.x < -65*pos.scale || pos.x>view.centerX*2+65*pos.scale ||
          pos.y< -35*pos.scale || pos.y>view.centerY*2+85*pos.scale))continue;
        characters.push(model(npc,game,npc.hero,camera,dt,reduced,software));
      }
    }
    return characters;
  };
}
