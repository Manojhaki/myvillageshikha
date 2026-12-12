import { createCharacterMesh } from './character-mesh.js';
import { groundHeight } from './terrace-camera.js';

const tau=Math.PI*2;
const petal=['#ff6974','#ffc83e','#fff095','#ef5484'];
const little={segments:5,rings:3};
function flower(mesh,x,y,z,i,size) {
  const h=(8+4*Math.sin(i))*size, v=y+size;
  mesh.taper([x,y,z],[x+2,v,z+h],.67,.42,'#5da551',{segments:4});
  for(const s of [-1,1]) {
    mesh.face([[x,y,z],[x+6*size*s,y,z+h*.74],[x+3*s,y+2,z+h*.32]],'#80bc43');
  }
  for(let j=0;j<5;j++) {
    const a=j*tau/5+i;
    mesh.ellipsoid([x+2+2.6*size*Math.cos(a),v+size*Math.sin(a),z+h+2.6*size*Math.sin(a)],
      [2.14*size,1.12*size,2*size],petal[i%4],little);
  }
  mesh.ellipsoid([x+2,v+1.28,z+h],[1.81*size,1.1*size,1.83*size],'#ffe738',little);
}

function bird(mesh,x,y,z,t,a) {
  const at=(u,v,h)=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a),z+h];
  mesh.taper(at(0,-6,0),at(0,3,1),.75,1.8,'#284766',little);
  mesh.ellipsoid(at(0,3,1),[1.95,2.1,2.1],'#267ca1',little);
  mesh.taper(at(0,4,1),at(0,7,.75),1,.12,'#ffb447',little);
  for(const s of [-1,1]) {
    const flap=Math.sin(t*12.5)*.95;
    const shoulder=at(s,2,1),elbow=at(5*s,1,2+3*flap);
    const tip=at(11*s,-4,2+9*flap),back=at(4*s,-3,1+2*flap);
    mesh.face([shoulder,elbow,back,at(0,-4,0)],'#66cce0');
    mesh.face([elbow,tip,back],'#f5f0bb');
    mesh.face([at(s*2,-1,0),at(s*3,-10,0),at(0,-4,0)],'#19486e');
  }
}

function note(mesh,dx,dy,h) {
  mesh.ellipsoid([dx,dy,h],[4.14,2.56,2.8],'#ffda64',little);
  mesh.taper([dx+3,dy,h],[dx+3,dy,h+13],.92,.74,'#fff0b2',little);
  mesh.face([[dx+3,dy,h+13],[dx+9,dy,h+9],[dx+8,dy,h+5],[dx+3,dy,h+9]],'#ff975b');
}

function lantern(mesh,x,y,z) {
  mesh.taper([x,y,z],[x,y,z+10],3.1,3.5,'#ffd365',{segments:6});
  for(const h of [0,10])mesh.taper([x,y,z+h-.8],[x,y,z+h+1.2],4.2,3.3,'#bd4928',{segments:6});
  mesh.taper([x,y,z-4],[x,y,z],.46,.64,'#f95736',little);
}

// Small, reusable local meshes share the same sun, fog and occlusion as the
// world. The roots of the plants stay fixed as the player turns or walks away.
export function createValleyMagic() {
  const meshes=new WeakMap();
  return (game,camera,reduced)=>{
    const result=[];
    const terrain=camera.groundHeight??groundHeight;
    const t=reduced?0:game.time;
    function patch(source,hero,x,y,permanent) {
      if(Math.hypot(x-game.player.x,y-game.player.y)>395)return;
      let mesh=meshes.get(source);
      if(!mesh){mesh=createCharacterMesh();meshes.set(source,mesh);}
      const age=permanent?game.time-(source.restoredAt??-10):source.age;
      const fade=permanent?1:Math.min(1,(source.duration-source.age)*2.3);
      const rise=reduced?1:Math.min(1,age*2.2);
      const z=terrain(x,y);
      mesh.reset(x,y,z,0,.8);
      if(hero==='bhumi'||hero==='pintu') {
        const field=permanent || hero==='pintu';
        const count=field ? (permanent?13:8):source.tracks.length;
        for(let i=0;i<count;i++) {
          const a=i*tau/count;
          const r=permanent?49+8*Math.cos(i*3):30;
          const dx=field?Math.cos(a)*r:source.tracks[i].x-x+(i%2?6:-6);
          const dy=field?Math.sin(a)*r:source.tracks[i].y-y;
          const up=terrain(x+dx,y+dy)-z;
          const size=fade*(reduced?1:Math.min(1,field?Math.max(0,age*3-i*.12):(age-source.tracks[i].time)*4));
          if(size<.03)continue;
          if(hero==='bhumi')flower(mesh,dx,dy,up,i,size*1.42);
          else {
            mesh.taper([dx,dy,up],[dx,dy,up+10*size],.68,.3,'#559032',little);
            for(const s of [-1,1])mesh.ellipsoid([dx+s*3*size,dy,up+size*8],
              [4.7*size,1.65*size,1.62*size],s<0?'#aac942':'#579d48',{...little,roll:-s*.46});
            mesh.ellipsoid([dx,dy,up+size*12],[3.3*size,3.2*size,3.42*size],'#ffa627',little);
          }
        }
      } else if(hero==='maya') {
        for(let i=0;i<4;i++) {
          const a=i*tau/4+t*.86;
          const r=34+12*i;
          bird(mesh,r*Math.cos(a),r*Math.sin(a),37+9*i+6*Math.sin(a*2)+rise*17-70*(1-fade),t+i,a);
        }
      } else if(hero==='aama') {
        for(let i=0;i<6;i++){
          const a=i*tau/6+t*.2;
          const h=10+rise*(30+17*Math.sin(1.2*t+i*4))+82*(1-fade);
          lantern(mesh,52*Math.cos(a),42*Math.sin(a),h);
        }
      } else if(hero==='mukunda') {
        for(let i=0;i<7;i++) {
          const a=i*tau/7+t*.74,dx=57*Math.cos(a),dy=50*Math.sin(a);
          const h=20+22*rise+16*Math.sin(6*t+i*1.7)-25*(1-fade);
          note(mesh,dx,dy,h);
        }
      }
      // The second gift becomes part of the place, even on later visits.
      // Build it into this patch so a memory needs no extra draw call.
      if(permanent && source.remembered) {
        const mix=reduced?1:Math.min(1,(game.time-(source.rememberedAt??-5))*1.7);
        if(source.partner==='maya') {
          for(let i=0;i<2;i++) {
            const a=i*Math.PI+t*1.12;
            bird(mesh,65*Math.cos(a),43*Math.sin(a),22+47*mix+7*Math.sin(a*2),t+i,a);
          }
          // A tiny woven nest tucked in below the flight path.
          const h=terrain(x+35,y+25)-z;
          for(let j=0;j<4;j++)mesh.taper([35,25,h+j*1.6],[35,25,h+j*1.6+2],6+j,7+j,j%2?'#9a532d':'#deb062',{segments:9});
          for(const dx of [33,37])mesh.ellipsoid([dx,25,h+7],[1.9,2.1,2.9],'#bfefe8',little);
        } else if(source.partner==='aama') {
          for(let i=0;i<5;i++){
            const a=i*tau/5+t*.28;
            lantern(mesh,77*Math.cos(a),60*Math.sin(a),18+mix*38+9*Math.sin(t*2+i));
          }
        } else if(source.partner==='mukunda') {
          for(let i=0;i<3;i++) {
            const a=i*tau/3+t*1.5;
            note(mesh,38*Math.cos(a),33*Math.sin(a),23+mix*32+12*Math.sin(t*6+i));
          }
        } else {
          for(let i=0;i<9;i++){
            const a=(i+.5)*tau/9,dx=69*Math.cos(a),dy=59*Math.sin(a),h=terrain(x+dx,y+dy)-z;
            if(source.partner==='bhumi')flower(mesh,dx,dy,h,i,Math.max(.05,mix*1.5));
            else mesh.ellipsoid([dx,dy,h+2],[3.3,2.8,2.6],'#ffca55',little);
          }
        }
      }
      if(mesh.count)result.push(mesh);
    }
    if(game.level.explore)for(const site of game.sites) {
      if(site.status==='done')patch(site,site.friend,site.x,site.y-33,true);
    }
    const gift=game.gift;
    if(gift) {
      // Flower roots are in world coordinates. Keep the patch near the newest
      // footprints so the first step cannot cull an entire long trail.
      const follow=gift.hero==='maya' || gift.hero==='aama' || gift.hero==='bhumi';
      const spot=follow?game.player:gift;
      patch(gift,gift.hero,spot.x,spot.y,false);
    }
    return result;
  };
}
