import { point, face, sides, ring, timber, plinth, tau, mark, noise, color, boulder } from './terrace-geometry.js';

// Layered faceted volumes keep fruit, leaves and flowers legible at trail scale.
function bud(props,x,y,z,w,h,c,n=6) {
  const belt=ring(x,y,z,w,w*.89,n,1);
  const cap=ring(x-w*.1,y,z+h*.73,w*.65,w*.62,n,3);
  sides(props,ring(x,y,z-h*.86,w*.46,w*.5,n,5),belt,color(c,-18));
  sides(props,belt,cap,c);
  face(props,cap,color(c,17));
}

function doko(props,x,y,crop) {
  const z=point(x,y)[2];
  plinth(props,x,y,z-1,6,6,18,'#b57b3b',1.71,10);
  for(let i=0;i<5;i++) {
    const r=6.4+i;
    plinth(props,x,y,z+i*4,r,r,1.25,i%2?'#94572c':'#e3b358',1.05,10);
  }
  const rim=ring(x,y,z+17,10.8,10.8,10,0);
  const heel=ring(x,y,z,6.6,6.6,10,0);
  for (let j=0;j<10;j++)timber(props,rim[j],heel[j],.52,'#f6ca82');
  for(let i=0;i<9;i++) {
    const a=i*2.4, r=Math.sqrt(i)*2.6;
    const px=x+r*Math.cos(a),py=y+r*Math.sin(a);
    if(crop==='Millet') {
      const head=[px+(px-x)*.68,py,z+31+noise(i)*8];
      timber(props,[px,py,z+16],head,.76,'#f1c86c');
      for(const j of [-1,0,1])timber(props,head,[head[0]+j*2,py+j,z+40+noise(i)*8-Math.abs(j)*3],1.15,'#a6472d');
    } else bud(props,px,py,z+21-.42*r,3.25,crop==='Maize'?6:3.7,crop==='Maize'?'#efbf37':'#ff8d29',5);
  }
}

function dryingRack(props,x,y) {
  const a=point(x-25,y,40),b=point(x+25,y,40);
  for(const s of [-1,1]) {
    const top=s<0?a:b;
    for(const d of [-1,1])timber(props,point(x+25*s,y+d*8,-1),top,1.74,'#804733');
  }
  timber(props,a,b,1.9,'#c78e52');
  for(let i=0;i<14;i++) {
    const px=x-21+i*3.23, z=point(px,y,40)[2];
    const h=z-9-noise(i)*9;
    timber(props,[px,y,z],[px,y+1,h],.53,'#f5db99');
    if(i%5<3) {
      bud(props,px,y+1,h,1.85,6.6,i%2?'#ed9b25':'#fec640',5);
      timber(props,[px,y+1,h+5],[px+2,y+2,h+9],1,'#ffe491');
    } else for(let j=0;j<5;j++) {
      timber(props,[px,y,h+j*2],[px+Math.sin(i+j)*2,y+2,h+j*2-3],1.15,j%2?'#be3130':'#e34d2e');
    }
  }
}

function fruitTree(props,x,y,seed,fruit) {
  const z=point(x,y)[2], fork=[x-4,y,z+32];
  timber(props,[x,y,z-2],fork,5.6,'#644134');
  timber(props,[x+2,y+2,z],fork,1.43,'#af7448');
  for(let i=0;i<7;i++) {
    const a=i*tau/6, r=i===6?1:20;
    const cx=x+r*Math.cos(a),cy=y+Math.sin(a)*r*.81,cz=z+(i===6?73:46+noise(i+seed)*15);
    timber(props,fork,[cx,cy,cz],2.5,'#71493a');
    const shade=fruit?['#658538','#90a139','#387553']:['#206455','#29856b','#529346'];
    bud(props,cx,cy,cz,18+noise(i)*6,19,shade[i%3],7);
    for(let j=0;j<4;j++) {
      const angle=a+j*1.47;
      const px=cx+Math.cos(angle)*17,py=cy+Math.sin(angle)*17;
      bud(props,px,py,cz+6-j*3,fruit?3.73:5,fruit?4.3:3.4,
        fruit?(j%2?'#ff972e':'#ffc140'):(j%2?'#db4352':'#fb8081'),5);
    }
  }
}

function littleLamp(props,x,y,h) {
  const z=point(x,y)[2];
  timber(props,point(x,y,-2),point(x,y,h+1),1.46,'#704432');
  plinth(props,x,y,z+h,6.4,6.4,2,'#b57635',.86,6);
  plinth(props,x,y,z+h+2,4.3,4.3,9.2,'#ffcf62',1,6);
  plinth(props,x,y,z+h+11,6.4,6.4,4,'#b4442e',.24,6);
  for(const j of [-1,1])timber(props,[x+j*4,y+1,z+h],[x+j*4,y+1,z+h+12],.55,'#804536');
}

function garland(props,x,y,width,base) {
  const at=t=>point(x+width*t,y,base-9*Math.cos(t*Math.PI));
  for(const s of [-.5,.5])timber(props,point(x+width*s,y),at(s),1.75,'#704029');
  for(let i=0;i<31;i++) {
    const [u,v,w]=at(i/30-.5);
    bud(props,u,v,w,2.62,2.2,i%6<3?'#ffb423':'#e74c2b',5);
    if(i%5===0)timber(props,[u,v,w],[u+2,v,w-9],1.36,'#598336');
  }
}

function drumStand(props,x,y,count) {
  const z=point(x,y)[2];
  plinth(props,x,y,z-2,23,18,7,'#6a6866',.86,8);
  plinth(props,x,y,z+5,13,13,7,'#844734',1.35,12);
  plinth(props,x,y,z+12,17.6,17.6,9,'#ac3d2d',.89,12);
  plinth(props,x,y,z+21,16.4,16.4,2,'#ffcd68',1,12);
  plinth(props,x,y,z+23,14.7,14.7,.53,'#ffdfa2',1,12);
  plinth(props,x,y,z+23.56,5,5,.35,'#633830',1,10);
  const mid=ring(x,y,z+12,18.2,18.2,12,0);
  const rim=ring(x,y,z+22,16.6,16.6,12,0,Math.PI/12);
  for(let j=0;j<12;j++) {
    timber(props,mid[j],rim[j],.65,'#ecaf62');
    timber(props,mid[j],rim[(j+11)%12],.62,'#ffd981');
  }
  for(let i=0;i<count;i++)littleLamp(props,x+22*(i-(count-1)/2),y-24,26+7*(i%2));
}

function flowerPatch(props,x,y,seed) {
  for(let i=0;i<7;i++) {
    const a=2.4*i+seed;
    const px=x+Math.sin(a)*i*1.66,py=y+Math.cos(a)*i;
    const top=point(px+2,py,5+noise(seed+i)*9);
    timber(props,point(px,py),top,.52,'#406b3c');
    face(props,[point(px,py),point(px-5,py,6),point(px-1,py,5)],'#7c983e');
    bud(props,...top,2.3,2.36,i%3===0?'#ff8f26':i%3===1?'#ffc23b':'#ffe781',5);
  }
}

export function dressValley(ground,props,level) {
  const {id,start,landmarks,lookout,exit}=level;
  if(level.explore) {
    dryingRack(props,840,707);
    garland(props,570,698,57,44);
    doko(props,601,699,'Oranges');
    doko(props,799,710,'Millet');
    for(const side of [-1,1]) {
      littleLamp(props,start.x+side*76,start.y-72,34);
      flowerPatch(props,start.x+side*77,start.y-65,side+9);
      flowerPatch(props,start.x+side*62,start.y-63,side+12);
    }
    for(let i=0;i<5;i++)for(let k=0;k<9;k++) {
      const u=start.x+(k-4)*14+i%2*6, v=start.y-50+i*11;
      mark(ground,u,v,7.4,5,.04,'#c3a480',4,13*k+i);
    }
    // A distinct 3D silhouette for each place. The illuminated, turnable
    // spiral is projected from a point just above its physical base.
    for(const [i,{x,y,friend}] of landmarks.entries()) {
      const v=y-51;
      mark(ground,x,v,29,19,0,'#76704b',3,i);
      if(friend==='mukunda')drumStand(props,x,v,4);
      if(friend==='bhumi')fruitTree(props,x,v,22,false);
      if(friend==='aama') {
        plinth(props,x,v,point(x,v)[2]-1,19,16,8,'#785647',.86,10);
        for(const side of [-1,1])littleLamp(props,x+side*14,v,18);
      }
      if(friend==='pintu') {
        doko(props,x-8,v,'Millet');doko(props,x+11,v,'Oranges');
      }
      if(friend==='maya') {
        boulder(props,x,v,27,28,'#77796f');
        boulder(props,x-16,v-3,16,2,'#8b956e');
      }
      for(const side of [-1,1]) {
        flowerPatch(props,x+side*32,v-4,i+side);
        flowerPatch(props,x+side*44,v+8,i+side*4);
      }
    }
  } else if(id===1) {
    dryingRack(props,862,728);
    garland(props,670,730,54,29);
    doko(props,819,737,'Millet');
    fruitTree(props,599,689,4,true);
  } else if(id===2) {
    dryingRack(props,364,599);
    doko(props,244,699,'Millet');
    fruitTree(props,108,728,3,true);
  } else if(id===3) {
    doko(props,612,794,'Oranges');
    dryingRack(props,466,769);
    fruitTree(props,923,741,4,false);
  } else {
    const village=id===4;
    fruitTree(props,lookout.x,lookout.y-50,3,village);
    const [ox,oy,oz]=point(lookout.x+34,lookout.y-28);
    plinth(props,ox,oy,oz-2,9,9,16,'#744837',.91,9);
    plinth(props,ox,oy,oz+14,8.6,8.6,1.4,'#dca463',1,9);
    for(const [i,{x,y,crop,beats}] of landmarks.entries()) {
      if(village) {
        for(const s of [-1,1])doko(props,x+s*10,y-48,crop);
        if(i===0)for(const d of [-1,0,1])fruitTree(props,x+d*66-31,y-122-d*31,8+d,true);
        else if(i===1)garland(props,x,y-78,86,46);
        else dryingRack(props,x,y-80);
      } else {
        drumStand(props,x,y-50,beats);
        fruitTree(props,x+(i===0?55:65),y-129,i,false);
        for(const s of [-1,1]) {
          boulder(props,x+s*41,y-63,14,i+4,'#576f64');
          boulder(props,x+s*46,y-66,11,i+6,'#668647');
        }
      }
    }
    if(village) {
      dryingRack(props,exit.x+109,exit.y-80);
      garland(props,exit.x,exit.y-83,111,51);
      for(const s of [-1,1])doko(props,exit.x+9*s,exit.y-50,s<0?'Oranges':'Maize');
      fruitTree(props,560,635,2,true);
    } else {
      drumStand(props,exit.x,exit.y-50,5);
      garland(props,exit.x,exit.y-97,135,59);
      for(const s of [-1,1]) {
        littleLamp(props,start.x+s*80,start.y-56,39);
        fruitTree(props,start.x+s*132,start.y-(s<0?65:130),6+s,false);
      }
    }
  }
  const margin=level.clearingRadius??60;
  for(const [i,p] of [start,...landmarks,...(start===exit?[]:[exit])].entries()) {
    for(const s of [-1,1]) {
      const x=p.x+s*(margin+12), y=p.y-32;
      mark(ground,x,y,19,9,.42,'#657542',2,i+4);
      flowerPatch(props,x,y,i+s);
    }
  }
}
