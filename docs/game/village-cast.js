import { footPose } from './gait.js';
import { portrait, lantern, buildMaya } from './maya-model.js';

// All heights are in trail units. The same joint positions drive clothing,
// accessories and the lantern emitter, even as the actor turns.
const TAU = Math.PI*2;
const gold='#efb74d', red='#be3039', ink='#302735', cream='#ffe6be', skin='#e89d60';
const leaves=['#477349','#9db448','#f7b445','#32735d','#db6037','#c5b848'];
const angles = n => Array.from({length:n},(_,i)=>i*TAU/n);
const hem = angles(20);
function ball(m,p,r,c,options={}) {
  m.ellipsoid(p,r,c,{segments:7,rings:4,...options});
}
function line(m,a,b,r,c,end=r) {
  m.taper(a,b,r,end,c,{segments:5,caps:false});
}
function cord(m,points,r,c) {
  for(let i=1;i<points.length;i++) line(m,points[i-1],points[i],r,c);
}

function headdress(m,head,orb,pose,gait) {
  const elder=pose.hero==='aama', boy=pose.hero==='mukunda';
  const hair=elder?'#9b9186':'#30242a';
  const band=(z,w,d)=>hem.map(a=>head([Math.cos(a)*w,Math.sin(a)*d-.6,z]));
  orb([0,-2.05,53.5],[9.1,7.9,7.5],hair,{segments:14,rings:8});
  for(const side of [-1,1]) {
    orb([side*5.5,3.3,55.7],[4.8,2.25,2.2],hair,{roll:side*.76});
    orb([side*7.9,.8,52.4],[1.14,1.8,3.5],hair);
  }
  if (boy) {
    for(let j=-2;j<=2;j++) orb([j*2.4,5.25,55.9+Math.abs(j)*.33],[1.7,1.43,2.35],hair,{roll:-.68});
    const rim=band(56,9.8,8.7), top=band(63,8.4,7.3);
    for (const p of top) p[2]+=3.45- Math.abs(p[0])*.58;
    m.rings([rim,band(60,9.5,8.4),top],ink,{smooth:false});
    m.rings([band(56.3,9.9,8.85),band(57.15,9.82,8.8)],red,{caps:false});
    m.rings([band(60.7,9.56,8.45),band(61.25,9.43,8.34)],gold,{caps:false});
    for(const a of angles(12)) {
      const at=(d,z,r=0)=>head([(9.83+r)*Math.cos(a+d),(8.76+r)*Math.sin(a+d)-.6,z]);
      m.face([at(-.21,59),at(0,57.24),at(.21,59),at(0,60.78)],red);
      m.face([at(-.11,59,.16),at(0,58,.16),at(.11,59,.16),at(0,60,.16)],gold);
    }
  } else if (elder) {
    orb([0,-2,55.9],[9.9,8.65,6.2],cream,{segments:14,rings:8});
    orb([0,-8,49],[7.6,5,6.2],'#eac799');
    for(const s of [-1,1]) {
      orb([s*2.4,-9.7,43],[2.67,1.9,6.5],cream,{roll:-s*.36});
      const frames=angles(16).map(a=>head([s*3.49+3.11*Math.cos(a),7.73-.57*s*Math.cos(a),50.6+2.77*Math.sin(a)]));
      cord(m,[...frames,frames[0]],.26,'#4c3333');
      line(m,head([s*6.55,7.2,50.7]),head([s*8.55,1,50]),.23,'#503937');
      orb([s*5.9,2.5,54.6],[1.6,2.95,4.25],'#c0aea0',{roll:-s*.65});
    }
    line(m,head([-1,8,50.5]),head([1,8,50.5]),.27,ink);
    m.rings([band(56.2,10,8.9),band(57,9.99,8.85)],red,{caps:false});
    for(const a of angles(9)) {
      const x=8.43*Math.cos(a),y=-2+7.42*Math.sin(a);
      for(const d of angles(5)) orb([x+.68*Math.cos(d),y+.68*Math.sin(d),59.2],[.47,.47,.52],red,{segments:5,rings:3});
      orb([x,y,59.47],[.46,.46,.51],gold);
    }
  } else {
    for(const a of angles(11)) {
      const x=9*Math.cos(a),y=-4+5*Math.sin(a);
      if(y>0 && Math.abs(x)<6)continue;
      const tip=[x*1.38+gait*2,y-3.9,21+5*Math.cos(3*a)];
      line(m,head([x*.77,y,55]),head([x,y-2,39]),2.34,hair,2.6);
      line(m,head([x,y-2,39]),head(tip),2.6,'#433035',.28);
    }
    m.rings([band(53.85,9.32,8.05),band(56.6,9.65,8.35)],red);
    orb([0,7.55,55.16],[.84,.5,.84],gold);
    for(let i=-5;i<=5;i++) {
      const a=i*.297, x=6.3*Math.sin(a), z=55+6.1*Math.cos(a);
      orb([x*1.55,-2+(i%2),z+1.5],[2.25,1.25,6.9],leaves[(i+6)%6],{roll:a});
      line(m,head([x,-.45,z-1]),head([x*2.13,-.45,z+5*Math.cos(a)]),.2,gold,.05);
    }
  }
}

function drum(m,z,flat) {
  // A double-ended madal for Mukunda, a round hand drum for Bhumi.
  const x=flat?8:-4,y=flat?6:8;
  const end=flat?1.6:7.8, r=flat?7.2:4.6;
  const at=(d,a=0,size=0)=>flat ? [x+size*Math.cos(a),y+d,z+size*Math.sin(a)] :
    [x+d,y+size*Math.cos(a),z+size*Math.sin(a)+.21*d];
  m.taper(at(-end),at(0),r*.93,r*1.13,'#99552d');
  m.taper(at(0),at(end),r*1.13,r,'#723b24');
  for(const s of [-1,1]) {
    m.taper(at(s*(end-.58)),at(s*(end+.1)),r*1.08,r*1.05,gold);
    m.taper(at(s*end),at(s*(end+.24)),r*.9,r*.91,cream);
    m.taper(at(s*(end+.24)),at(s*(end+.35)),r*.33,r*.32,flat?red:'#59322a');
  }
  for(const a of angles(12)) {
    const mid=at(0,a+.22,r*1.16);
    cord(m,[at(-end,a,r*1.03),mid,at(end,a,r*1.06)],.18,'#ffce74');
  }
}

function villager(m,pose) {
  const {phase,stride,hero,time,pulse}=pose;
  const gait=Math.cos(phase+.54)*stride, bob=stride*(.55-.85*Math.cos(2*phase-1.42))+.16*Math.sin(time*2.5);
  const boy=hero==='mukunda', elder=hero==='aama';
  const dress=boy?ink:elder?'#9e203a':'#477041';
  const ring=(z,w,d=w*.78)=>hem.map((a,i)=>[w*Math.cos(a)*(i%2?1:.94),d*Math.sin(a),z+bob]);
  const band=(z,w,h,c)=>m.rings([ring(z,w),ring(z+h,w-.25)],c,{caps:false});
  for(const side of [-1,1]) {
    const {y:advance,lift,tilt}=footPose(phase,side,stride,hero);
    const ankle=[4*side,advance,lift+3.5],knee=[side*4,advance*.46+lift*.9,13+bob+lift*.52];
    m.taper(ankle,knee,1.84,2.31,boy?cream:skin);
    m.taper(knee,[3.45*side,0,23+bob],2.26,3.07,skin);
    ball(m,[4*side,ankle[1]+1,2.02+lift],[2.63,4.41,2.12],boy||elder?'#613c29':skin,{tilt});
    if (boy) {
      m.taper(knee,[3.6*side,0,22.7+bob],4.12,3.92,cream);
      m.taper([side*4,knee[1],knee[2]-2.1],[side*4,knee[1],knee[2]-1.23],2.33,2.38,red);
    } else if(!elder) {
      ball(m,ankle,[2.46,2.32,1.19],gold);
    }
  }
  m.rings([ring(19,7),ring(25,6.25),ring(36.8,8.4),ring(40,4.6)],dress);
  band(21,7.6,2.6,red); band(22,7.7,.48,gold);
  if (!boy) {
    m.rings([ring(5.7,12),ring(15,10.5),ring(24,6.8)],elder?ink:'#72823f',{smooth:false});
    if (elder) {
      for(const z of [6,7.3,10.5])band(z,12.4-(z-6)*.14,.86,z===7.3?red:gold);
      for(const a of hem) ball(m,[11.64*Math.cos(a),9.08*Math.sin(a),9+bob],[.91,.74,.96],red);
      m.rings([ring(14,11.2).slice(0,11),ring(24,7.6).slice(0,11)],cream,{caps:false});
      band(14,11.48,.94,red);
      m.rings([ring(28,10.2),ring(36,10.8),ring(40,5.8)],'#a5293e');
      band(28,10.42,1,gold);
    } else {
      for(let j=0;j<3;j++) for(const [i,a] of angles(14).entries()) {
        const z=15+j*6+bob, w=11.35-j*1.64;
        const at=(d,r,h)=>[Math.cos(a+d)*r,Math.sin(a+d)*r*.84,z+h+.8*gait*Math.cos(a)];
        const tip=at(.19,w+2,-10),mid=at(.09,w+1.56,-3),base=at(0,w-1.4,2.9);
        m.face([base,at(-.28,w+.2,-3),tip,mid],leaves[(i+j*2)%6]);
        m.face([base,mid,tip,at(.36,w+.22,-3)],leaves[(i+j*2+1)%6]);
      }
    }
    for(let i=-5;i<=5;i++)ball(m,[i*1.26,7-.112*i*i,32+Math.abs(i)*1.22+bob],[.93,1,.97],elder?gold:cream);
  } else {
    m.face([[-4.5,4,39+bob],[4.5,4,39+bob],[0,7.2,30+bob]],cream);
    for(const side of [-1,1]) {
      const sash=[[-6,side*3.4,39+bob],[0,side*6.4,30+bob],[7,side*4,21+bob],[8,side*4.2,16+bob]];
      cord(m,sash,1.99,red);
      cord(m,sash.map(([x,y,z])=>[x,y+side*1.83,z]),.31,gold);
      cord(m,[[6,side*3,39+bob],[.5,side*7,31+bob],[-5,side*7.5,23+bob]],1.33,'#a36b35');
    }
  }
  const strike=Math.sin(pulse*Math.PI);
  for(const s of [-1,1]) {
    const elbow=[s*9.52,1.6-s*gait*2.2,29.6+bob];
    const grip=[s*11,5.2-s*gait*3,24+bob+strike*9.5];
    if(boy && s===-1) grip.splice(0,3,-12,7,29+bob-5*strike);
    if(!elder&&!boy) grip.splice(0,3,s*10,7,30+bob+(s<0?strike*4:0));
    m.taper([s*6,0,36.6+bob],elbow,3.19,2.32,boy?cream:dress);
    m.taper(elbow,grip,2.26,1.45,elder?ink:skin);
    ball(m,grip,[1.92,2,2.09],skin);
    if(s===1 && (boy||elder))lantern(m,grip,gait,pulse);
    if(s===-1 && !elder&&!boy) {
      line(m,grip,[7,11,30+bob+5*(1-strike)],.56,'#b8803c');
      m.lamp([8,11,30+bob]);
    }
  }
  if(!elder) drum(m,bob+(boy?24:30),!boy);
  portrait(m,bob,pose,gait,headdress);
}

function pintu(m,pose) {
  const {phase,stride,time,pulse}=pose;
  const bob=stride*(.67-1.15*Math.cos(phase*2-1.3))+.22*Math.sin(time*2.5);
  const tan='#e7a25e', brown='#79402f', pink='#fe8b88';
  const sniff=pose.reduced?0:Math.sin(pulse*Math.PI);
  const z=19+bob, head=z+7-5.6*sniff+.48*stride*Math.cos(phase*2);
  const lid=pose.reduced?1:Math.max(.08,Math.min(1,Math.abs(time%3.7-2.87)/.11));
  ball(m,[0,-2,z],[11.9,16.6,11.9],tan,{segments:16,rings:10});
  for(const s of [-1,1]) {
    for(const [y,h,w] of [[-10,3,4.5],[-2,6,3.8],[4,-1,4.95],[-6,-3,2.2]]) {
      ball(m,[s*10.2,y,z+h],[1.82,w,w*1.16],brown,{yaw:(y+2)*.04*s,roll:-s*h*.06});
    }
    for(const front of [-1,1]) {
      const {lift,y:advance}=footPose(phase+(front<0 ? .23:0),front*s,stride,'pintu');
      const y=front*10-2;
      const ankle=[s*6.64,y+advance,4.5+lift];
      m.taper(ankle,[s*7,y,16+bob],2.86,4.1,tan);
      for(const toe of [-1,1]) ball(m,[ankle[0]+toe*1.4,ankle[1]+.8,2.48+lift],[1.69,3.55,2.46],'#502e2a');
    }
  }
  const curl=Array.from({length:19},(_,i)=>[Math.sin(i*.51)*i*.24,-17-i*.39,z+3+i*.36+Math.cos(i*.51)*i*.22+Math.sin(time*5)*i*.07]);
  cord(m,curl,.97,brown);
  ball(m,[0,11,head],[13.74,12.36,12.85],tan,{segments:16,rings:10});
  for(const s of [-1,1]) {
    const ear=(x,y,h)=>[x*s,y,head+h+stride*Math.sin(2*phase-.4+s*.1)*x*.12];
    const rim=[ear(5,11,9),ear(11,10,14),ear(20,9,18),ear(18,12,10),ear(13,13,5),ear(8,13,6)];
    rim.forEach((p,i)=>{
      const q=rim[(i+1)%rim.length];
      m.face([p,q,ear(13,12,10)],pink);m.face([p,q,ear(13,6,10)],tan);
      line(m,p,q,.55,'#eca568');
    });
    const eye=[s*6.3,21.45,head+3.1];
    ball(m,eye,[3,1.56,3.74*lid],'#fff5d0',{yaw:s*-.35});
    ball(m,[s*6,22.5,head+3.16],[2.08,1.3,2.95*lid],'#3e2826');
    ball(m,[s*6.35-.64,23.64,head+3.1+1.42*lid],[.8,.44,.8*lid],'#fffdeb');
    ball(m,[s*6,19.37,head+7.62],[2.5,.67,.68],brown,{roll:s*.32});
  }
  ball(m,[0,21.5,head-4],[4.83,1.97,2.75],'#672923');
  ball(m,[0,22.61,head-5.24],[3.04,1.26,1.32],pink);
  ball(m,[0,23,head-.6],[6.54,4.08,4.6],tan);
  ball(m,[0,26.78,head-.5],[5.57+sniff*.67,1.49,3.81],pink);
  for(const s of [-1,1])ball(m,[s*2.27,28,head-.33],[1.02,.63,1.84],brown);
  m.taper([0,3,z],[0,5.25,z],12.32,12.29,red,{segments:16});
  lantern(m,[12,4.4,z+1],stride*Math.sin(phase),pulse);
}

export function buildHero(m,pose) {
  if(pose.hero==='maya')buildMaya(m,pose);
  else if(pose.hero==='pintu')pintu(m,pose);
  else villager(m,pose);
  if(pose.load) {
    const pig=pose.hero==='pintu', y=pig?-7:-9.5;
    const z=(pig?29:21)+pose.stride*(.64-.82*Math.cos(pose.phase*2-1.68));
    m.taper([0,y,z],[0,y,z+13],4.85,7.8,'#b67a3d');
    for(let i=0;i<5;i++)m.taper([0,y,z+i*3],[0,y,z+i*3+.9],5.31+i*.68,5.5+i*.68,gold);
    for(let i=0;i<pose.load*3;i++)ball(m,[4*Math.sin(i*2.4),y+4*Math.cos(i*2.4),z+13+i*.42],[2,2,2],i%2?'#f88d28':'#ffcb65');
  }
}

export function buildOwl(m,t) {
  const turn=.55*Math.sin(t*1.5);
  ball(m,[0,0,11],[9.8,8.3,11],'#845031');
  ball(m,[0,5.5,11],[7,4.5,8.6],'#ffdb8e');
  ball(m,[0,1,21],[11,9.8,10.5],'#784630');
  for(const s of [-1,1]) {
    ball(m,[s*8,0,12],[3.2,6,8],'#55322c',{roll:-s*.25});
    line(m,[s*6,1,26],[s*10,1,34],4,'#573429',.1);
    const x=s*4.55+turn;
    ball(m,[x,8.5,22],[5.76,3.26,5.9],'#fee3b0');
    ball(m,[x,11,22],[3.54,1.64,3.89],'#fcb536');
    ball(m,[x,12,22],[2.57,1.23,3.24],'#302227');
    ball(m,[x-.63,13,23],[.92,.61,1],'#ffffff');
    ball(m,[s*3.9,3,1.1],[2.6,2.9,1.78],gold);
  }
  line(m,[turn,10,19],[turn,13,15],1.9,gold,.24);
}
