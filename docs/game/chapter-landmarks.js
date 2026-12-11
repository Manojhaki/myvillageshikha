import { groundHeight } from './terrace-camera.js';
import {
  tau, mix, point, noise, pick, color, face, disk, ring, sides, plinth, timber, boulder,
  mark, ribbonNodes, band,
} from './terrace-geometry.js';

const bark = '#84644b';
const moss = ['#829257','#768950','#97a45e'];
const masonry = ['#88978e','#81928c','#9aab9e','#758780'];

// Tapered sections share an end ring, so even the fork has real volume viewed from either side.
function limb(props, joints, shade) {
  let previous;
  for (const [x,y,z,radius] of joints) {
    const next=ring(x,y,z,radius,radius*.86,6,12,.2,.15);
    if (previous) sides(props,previous,next,shade);
    previous=next;
  }
  face(props,previous,color(shade,22));
}

function stump(props,site) {
  const x=site.x+42,y=site.y-4,z=groundHeight(x,y);
  const root=ring(x,y,z-1,21,16,9,6,.2,.3);
  const waist=ring(x-1,y,z+14,14,12,9,6,.2,.22);
  const cut=ring(x-2,y+1,z+24,14,11.8,9,6,.2,.22);
  sides(props,root,waist,'#68553e'); sides(props,waist,cut,bark);
  face(props,cut,'#c49b67');
  for (let i=0;i<8;i++) {
    const angle=i*tau/8;
    const toe=point(x+Math.cos(angle)*29,y+Math.sin(angle)*22,.5);
    face(props,[root[i],toe,waist[i]],'#756044');
    if (i%2===0) {
      const [cx,cy,cz]=cut[i];
      const mound=ring(cx,cy,cz+1,5,3.5,5,i,angle,.24);
      face(props,mound,pick(moss,i));
    }
  }
  // The worn pot ring is visible on the flat end grain.
  for (const r of [8.7,5.2,2.6]) {
    const rim=ring(x-2,y+1,z+24.3,r,r*.79,12,1,.2,.08);
    const inner=ring(x-2,y+1,z+24.3,r-.85,(r-.85)*.79,12,1,.2,.08);
    sides(props,rim,inner,'#997349',2);
  }
  for (const [dx,dy,h,r] of [[9,9,10,4],[11,7,15,3],[-10,9,9,3]]) {
    plinth(props,x+dx,y+dy,z+h,r,r*.8,1.7,'#d8bb83',.8,6);
  }
}

function fern(props,site) {
  const x=site.x+9,y=site.y-48,z=groundHeight(x,y);
  const leaves=['#719250','#8ba859','#5f8651','#7e9d55'];
  for (let i=0;i<8;i++) {
    const a=i*tau/8+.18, dx=Math.cos(a),dy=Math.sin(a), span=21+noise(i+17)*14;
    const stem=t=>[x+dx*span*t,y+dy*span*t,z+span*(1.8*t-1.4*t*t)];
    for (let j=0;j<7;j++) {
      const t=j/7, base=stem(t),next=stem((j+1)/7);
      timber(props,base,next,.9,'#849754');
      if (!j) continue;
      const width=span*(.04+.2*Math.sin(t*Math.PI));
      for (const side of [-1,1]) {
        const tip=[next[0]-dy*width*side+dx*2,next[1]+dx*width*side+dy*2,next[2]+width*.5];
        face(props,[base,tip,next],pick(leaves,i+j+side));
      }
    }
  }
  // A pair of scrolled fiddleheads rises above the splayed leaves.
  for (const [dx,dy,height,r] of [[0,-1,41,7.8],[-9,3,30,5.4]]) {
    const cx=x+dx, cy=y+dy;
    timber(props,[cx-3,cy,z],[cx+r,cy,z+height-5],1.8,'#a4ab5b');
    let prev=[cx+r,cy,z+height-5];
    for (let k=1;k<=17;k++) {
      const t=k/17, a=t*tau*1.4,rad=r*(1-t*.9);
      const q=[cx+Math.cos(a)*rad,cy-t,z+height-5+Math.sin(a)*rad];
      timber(props,prev,q,1.65-t*.5,'#c3bc6b');
      prev=q;
    }
  }
}

function forkedTree(props,site) {
  const x=site.x+47,y=site.y-10,z=groundHeight(x,y);
  const stem=(dx,dy,h,r)=>[x+dx,y+dy,z+h,r];
  limb(props,[stem(0,0,-2,15),stem(-3,0,16,8),stem(0,0,33,6)],bark);
  limb(props,[stem(0,0,30,6),stem(-13,1,42,4.2),stem(-22,-2,54,2.7),
    stem(-21,-3,65,1.9)],'#916e50');
  limb(props,[stem(0,-1,31,5.7),stem(12,-2,44,4.2),stem(16,-2,58,2.9),
    stem(26,-3,69,1.8)],'#8c674b');
  limb(props,[stem(14,-1,50,2.8),stem(7,-1,58,1.7),stem(8,-1,65,.8)],'#876a4f');
  limb(props,[stem(-15,1,44,2.4),stem(-27,1,47,1.5),stem(-32,2,53,.8)],'#8e7156');
  for (let i=0;i<6;i++) {
    const a=i*tau/6,dx=Math.cos(a),dy=Math.sin(a);
    face(props,[point(x+dx*24,y+dy*19,0),[x+dx*9-2,y+dy*7,z+11],
      point(x+dx*10-dy*4,y+dy*9+dx*4,0)],pick([bark,'#796047','#9c7c56'],i));
  }
}

function floweringShrub(props,x,y,size,seed) {
  const z=groundHeight(x,y);
  const pink=['#d87980','#c16575','#e29a99'];
  for (let i=0;i<3;i++) {
    const a=i*2.15+seed,r=size*(.68+noise(i+seed)*.22);
    const cx=x+Math.cos(a)*size*.53,cy=y+Math.sin(a)*size*.34;
    const base=ring(cx,cy,z-.8,r*.55,r*.43,6,seed,a,.12);
    const rim=ring(cx,cy,z+r*.57,r,r*.74,6,seed,a,.24);
    const top=ring(cx,cy,z+r*1.13,r*.39,r*.36,6,seed,a,.17);
    sides(props,base,rim,'#416c52'); sides(props,rim,top,'#588052'); face(props,top,'#759657');
    for (let j=0;j<4;j++) {
      const angle=a+j*tau/4,h=r*(.85+.14*noise(i+j));
      const bx=cx+Math.cos(angle)*r*.63,by=cy+Math.sin(angle)*r*.53;
      // Cluster the little trumpet heads into one readable spray of colour.
      for(let k=0;k<3;k++) {
        const turn=k*2.4+i,s=r*.17,px=bx+Math.cos(turn)*s,py=by+Math.sin(turn)*s;
        const head=ring(px,py,z+h+s*.95,s,s*.85,5,i+k,turn,.15);
        const throat=[px-s*.14,py+s*.18,z+h-.1];
        for (let n=0;n<head.length;n++) face(props,[throat,head[n],head[(n+1)%head.length]],pink[(j+k)%3]);
        face(props,head,color(pink[(j+k)%3],9));
      }
    }
  }
}

function ridgeShelter(props,exit) {
  const x=exit.x,y=exit.y-77,z=groundHeight(x,y);
  const local=(u,v,h)=>[x+u,y+v,z+h];
  const w=37,d=19,eave=37;
  for (const u of [-w,w]) for (const v of [-d,d]) {
    plinth(props,x+u,y+v,z-3,7,7,7,'#8a9080',.9);
    timber(props,local(u,v,3),local(u,v,eave),2.4,'#886444');
    timber(props,local(u,v,eave-10),local(u-Math.sign(u)*10,v,eave),1.4,'#ab835b');
  }
  for (const v of [-d,d]) timber(props,local(-w-4,v,eave),local(w+4,v,eave),2.6,bark);
  const roof=['#527475','#628587','#6d8987','#587979'];
  for (const side of [-1,1]) for (let i=0;i<9;i++) {
    const a=-w-7+i*(w+7)*2/9,b=a+(w+7)*2/9;
    face(props,[local(a,0,eave+18),local(b,0,eave+18),local(b,side*(d+7),eave-1),
      local(a,side*(d+7),eave-1)],pick(roof,i+side));
  }
  timber(props,local(-w-9,0,eave+18),local(w+9,0,eave+18),1.7,'#91a29a');
  timber(props,local(-29,-d+4,10),local(29,-d+4,10),3.2,'#b18458');
  for (const u of [-22,22]) timber(props,local(u,-d+4,0),local(u,-d+4,10),2.4,bark);
  for (const [dx,dy,r] of [[-32,7,4.8],[-28,13,3.3]]) {
    plinth(props,x+dx,y+dy,z,r*.76,r*.76,r,'#bb895f',1.35,8);
    plinth(props,x+dx,y+dy,z+r,r,r,r*.76,'#cb9a6c',.67,8);
  }
}

export function buildRememberedPath(ground,props,level) {
  const [stumpSite,fernSite,branchSite]=level.landmarks;
  stump(props,stumpSite); fern(props,fernSite); forkedTree(props,branchSite);
  floweringShrub(props,level.start.x+51,level.start.y-71,17,18);
  floweringShrub(props,stumpSite.x+59,stumpSite.y+35,14,35);
  ridgeShelter(props,level.exit);
  // The first flight points toward the mossy hollow and is flush enough for Maya's stride.
  const a=level.start,b=level.routes[0][1],length=Math.hypot(b.x-a.x,b.y-a.y);
  const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  for (let k=0;k<6;k++) {
    const cx=mix(a.x,b.x,.27+k*.09),cy=mix(a.y,b.y,.27+k*.09),w=19+noise(k)*8;
    const tread=(span,along,h)=>point(cx-dy*span+dx*along,cy+dx*span+dy*along,h);
    const near=[tread(-w,0,2.4),tread(w,0,2.4)];
    face(ground,[...near,tread(w-2,4,2.6),tread(-w+1,5,2.6)],pick(['#afa88a','#c0b596','#a8a18a'],k),5);
    face(props,[...near,tread(w,-.4,0),tread(-w,-.4,0)],'#857856');
  }
}

function channel(ground,props,path) {
  const nodes=ribbonNodes(path,18);
  band(ground,nodes,()=>[-12.7,12.7],'#99a394',4,7);
  band(ground,nodes,()=>[-9.5,9.5],'#5b716b',5,9);
  for (let i=1;i<nodes.length;i++) {
    const a=nodes[i-1],b=nodes[i];
    for (const side of [-1,1]) {
      const width=10+noise(i+side)*1.2, height=3.4+noise(i+7)*1.7;
      const f=(t,offset,h)=>{
        const p=a.at(side*offset,h),q=b.at(side*offset,h);
        return p.map((v,j)=>mix(v,q[j],t));
      };
      const innerA=f(.025,width,height),innerB=f(.98,width,height);
      const stone=pick(masonry,i+side);
      face(props,[innerA,innerB,f(.98,width+3.7,height),f(.025,width+3.7,height)],stone);
      face(props,[innerA,innerB,f(.98,width,1),f(.025,width,1)],color(stone,-17));
    }
  }
}

function villageBasin(ground,props,center) {
  const {x,y,radiusX:rx,radiusY:ry}=center;
  disk(ground,x,y,rx+5,ry+4,'#959d88',4,71,0);
  disk(ground,x,y,rx,ry,'#748278',5,71,0);
  for (let i=0;i<31;i++) {
    const a=i*tau/31,b=(i+1)*tau/31;
    if (a>tau-.87 && a<tau-.28) continue; // The feeder enters through the north-east lip.
    const p=(angle,rim,h)=>point(x+(rx+rim)*Math.cos(angle),y+(ry+rim)*Math.sin(angle),h);
    const h=5.5+noise(i)*2,aa=a+.009,bb=b-.009;
    const top=[p(aa,-1,h),p(bb,-1,h),p(bb,6,h+1),p(aa,6,h+1)];
    face(props,top,pick(masonry,i+65));
    face(props,[top[0],top[1],p(bb,-1,.5),p(aa,-1,.5)],'#67776f');
    face(props,[top[3],top[2],p(bb,6,-.5),p(aa,6,-.5)],'#778176');
  }
  for (let i=0;i<19;i++) {
    const a=i*2.4,r=.81*Math.sqrt(noise(i+2));
    mark(ground,x+rx*Math.cos(a)*r,y+ry*Math.sin(a)*r,4+noise(i)*3,2,.2,
      pick(['#818b79','#687d75','#919782'],i),5,i);
  }
  // A water jar and a little cup wait on a washing slab above the bank.
  const px=x-82,py=y+56,z=groundHeight(px,py);
  plinth(props,px,py,z-.5,15,10,2.8,'#a4a698',1,6);
  plinth(props,px,py,z+2.3,4.5,4.5,7,'#a76749',1.62,10);
  plinth(props,px,py,z+9.3,7.3,7.3,6,'#c78458',.48,10);
  plinth(props,px,py,z+15.3,3.5,3.5,2,'#c7996a',1.18,10);
  face(props,ring(px,py,z+17.4,3.1,3.1,10,0,Math.PI/4),'#654933');
  plinth(props,px+9,py+1,z+2.3,2.1,2.1,3.1,'#b38b61',1.35,7);
}

function springEye(props,source) {
  const x=source.x,y=source.y-14,z=groundHeight(x,y);
  const lower=ring(x,y,z-2,25,14,7,1,.18,.24);
  const upper=ring(x-4,y-4,z+25,21,10,7,1,.18,.31);
  sides(props,lower,upper,'#70867c'); face(props,upper,'#a6b2a0');
  // An incised spiral on the south-facing slab catches the light above its small stone spout.
  const plane=(u,h)=>[x+u,y+15-h*.12,z+h];
  face(props,[plane(-14,3),plane(15,3),plane(14,22),plane(-12,25)],'#8f9c88');
  let prev=plane(0,14);
  for (let i=1;i<=26;i++) {
    const t=i/26,a=t*tau*1.62,r=8*t;
    const p=plane(Math.cos(a)*r,14+Math.sin(a)*r*.86);
    const relief=q=>[q[0],q[1]+.45,q[2]];
    timber(props,relief(prev),relief(p),.72,'#566e65');
    prev=p;
  }
  boulder(props,x-24,y+4,11,3,'#819382');
  boulder(props,x+20,y-4,14,5,'#899580');
}

function outletGate(props,corner,wooden) {
  const x=corner.x,y=corner.y;
  // The crosshead is raised; the returning water stays visible underneath it.
  for (const side of [-1,1]) {
    const px=x+side*14,py=y-3+side*3,z=groundHeight(px,py);
    plinth(props,px,py,z-1,8,8,7,'#808f82',.87,5);
    if (wooden) {
      timber(props,point(px,py,5),point(px,py,25),2,'#876548');
    } else {
      plinth(props,px,py,z+5,6.4,6.4,13,'#849580',.75,5);
      plinth(props,px,py,z+18,5.2,5.1,2,'#9ba46b',.9,5);
    }
  }
  const h=wooden?25:18;
  timber(props,point(x-18,y-7,h),point(x+18,y+1,h),2.5,wooden?'#9d7a56':'#90a08b');
  if (wooden) {
    timber(props,point(x+6,y,8),point(x+6,y,32),1.3,'#b89772');
    timber(props,point(x+1,y,32),point(x+11,y,32),1.7,'#9c7753');
  }
}

export function buildSpring(ground,props,level) {
  const [first,second,last]=level.waterPaths;
  for (const path of level.waterPaths) channel(ground,props,path);
  const basin=level.basinSurface;
  villageBasin(ground,props,basin);
  channel(ground,props,[last.at(-1),{x:basin.x+102,y:basin.y-20}]);
  springEye(props,first[0]);
  outletGate(props,second[0],false);
  outletGate(props,last[0],true);
  for (const [i,site] of level.landmarks.entries()) {
    const x=site.x-35,y=site.y-17;
    for (const [j,r] of [8,5.5,3].entries()) {
      boulder(props,x-j*8,y+j*4,r,j+14,pick(masonry,i+j));
    }
  }
}
