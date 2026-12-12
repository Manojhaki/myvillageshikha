import { HOME, HEARTH, CEDAR_TRUNK, LANDMARKS, chapterConfig } from './chapters.js';
import { groundHeight } from './terrace-camera.js';
import { springGroundHeight } from './chapter-elevation.js';
import {
  tau, mix, point, noise, color, pick, face, disk,
  ribbonNodes, band, ring, sides, plinth, timber, boulder, mark,
} from './terrace-geometry.js';
import { dressValley } from './valley-props.js';
import { buildRememberedPath, buildSpring } from './chapter-landmarks.js';

const land = ['#486853', '#54765a', '#496f57', '#3d6254', '#5e7959'];
const slate = ['#646f69', '#727c70', '#69746e', '#566561', '#7e8575'];
const stone = ['#776f5c', '#8a816b', '#817b68', '#6a6b5c', '#8f8772'];
const flags = ['#bd7551', '#c8b47c', '#59898b', '#bd9251', '#68947a'];

function terrain(ground, palette, distantColor) {
  const nx = 25, ny = 18, rows = [];
  for (let j = 0; j <= ny; j++) {
    const row = [];
    for (let i = 0; i <= nx; i++) {
      const n = i * 32 + j;
      const x = -320 + i * 86 + (noise(n) - .5) * 22;
      const y = -213 + j * 78 + (noise(n + 311) - .5) * 21;
      row.push(point(x, y));
    }
    rows.push(row);
  }
  // The valley folds away at the sides. Its soft silhouette spans well beyond
  // any reachable camera position, including the high terrace at Cedar Hollow.
  for(const [i,row] of rows.entries()) {
    const west=row[0],east=row.at(-1);
    const extend=(p,sign,step)=>{
      const x=p[0]+sign*[270,650,1250][step],y=p[1]+Math.sin(i*.65+step)*21;
      return [x,y,p[2]-[12,40,93][step]+Math.sin(i*.48+step)*[26,46,65][step]];
    };
    row.unshift(extend(west,-1,2),extend(west,-1,1),extend(west,-1,0));
    row.push(extend(east,1,0),extend(east,1,1),extend(east,1,2));
  }
  const near=rows[0];
  rows.unshift(near.map(([x,y,z])=>[x,y-264+Math.sin(x/142)*49,z-121+Math.sin(x/172)*37]),
    near.map(([x,y,z])=>[x,y-101+Math.sin(x/208)*31,z-35+Math.cos(x/123)*22]));
  for (let j = 0; j < rows.length-1; j++) {
    for (let i = 0; i < rows[j].length-1; i++) {
      const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1];
      const n = i * 31 + j, [x,y] = a;
      const field = Math.sin(x / 240 + y / 190) * .62 + Math.cos(x / 146 - y / 229) * .35;
      const paletteIndex = Math.min(4, Math.floor((field + 1) * 2.5));
      const distant=y < -150 || x < -320 || x>1810;
      const base = distant ? color(distantColor,field*5) : color(palette[Math.max(0,paletteIndex)],y<65?3:0);
      const triangles = (i + j) % 2 ? [[a,b,c],[b,d,c]] : [[a,b,d],[a,d,c]];
      triangles.forEach((tri,k) => face(ground, tri, color(base, (noise(n + k * 539) - .5) * 6)));
    }
  }
}

function roundCorners(path) {
  const centers=[path[0]];
  for(let i=1;i<path.length-1;i++) {
    const a=path[i-1],b=path[i],c=path[i+1];
    centers.push({x:mix(b.x,a.x,.19),y:mix(b.y,a.y,.19)},
      {x:mix(b.x,c.x,.19),y:mix(b.y,c.y,.19)});
  }
  return [...centers,path.at(-1)];
}


function paths(ground, level, clearings, dirt, verge) {
  for (const [index,path] of level.routes.entries()) {
    const nodes = ribbonNodes(roundCorners(path),34);
    const width = i => (level.freeOrder || level.explore ? 31 : level.trailRadius ?? 35) + Math.sin(i * .53 + index) * 3;
    band(ground,nodes,i=>[-width(i)-7-noise(i)*4,width(i)+8+noise(i+4)*3],verge,2,4);
    band(ground,nodes,i=>[-width(i)+noise(i)*3,width(i)-noise(i+4)*3],dirt,3,2);
    for (let i = 1; i < nodes.length-1; i++) {
      const n = index*83+i, node = nodes[i];
      const length = 4 + noise(n + 3)*9, edge = (noise(n)*2-1)*29;
      const [x,y] = node.at(edge,0), dx = node.ny * length, dy = -node.nx * length;
      face(ground,[point(x-dx,y-dy,1.8),point(x+dx*.3-node.nx*2.2,y+dy*.3-node.ny*2.2,1.8),
        point(x+dx,y+dy,1.8),point(x-dx*.4+node.nx*1.7,y-dy*.4+node.ny*1.7,1.8)],
        pick(['#bb9f75','#998461','#c3aa80'],n),4);
    }
  }
  clearings.forEach(({x,y},i) => {
    const r = level.freeOrder || level.explore ? 61 : level.clearingRadius ? level.clearingRadius + 8 : i === 0 ? 74 : 62;
    disk(ground,x,y,r+5,r-2,verge,2,i,.22);
    disk(ground,x,y,r-2,r-10,dirt,3,i,.21);
  });
  if (level.id !== 1) return;
  // A shallow glacial runnel passes beneath the bridge then pools in the inner meadow.
  const stream = [[1036,-200],[1050,-50],[1012,72],[994,132],[973,192],
    [955,244],[921,287],[910,328],[876,365],[867,389]].map(([x,y])=>({x,y}));
  const nodes = ribbonNodes(stream,40);
  band(ground,nodes,i=>[-15-Math.sin(i*.9)*3,17],'#526e69',1,6);
  band(ground,nodes,i=>[-10-Math.sin(i*.9)*2,11],'#739e9b',2,4);
  for (let i=1;i<nodes.length-1;i+=3) {
    const a=nodes[i], b=nodes[i+1];
    face(ground,[a.at(-4,.95),a.at(-2,.95),b.at(1,.95),b.at(.4,.95)],'#9eb7a7',2);
  }
  disk(ground,865,389,26,19,'#71948a',2,97);
}


function crown(props,x,y,z,width,depth,height,angle,shade,seed) {
  const rim=ring(x,y,z,width,depth,5,seed,angle,.4);
  const tip=[x-width*.23,y-depth*.08,z+height];
  for(let j=0;j<rim.length;j++) {
    const k=(j+1)%rim.length;
    const west=(x-(rim[j][0]+rim[k][0])*.5)/width;
    face(props,[rim[j],rim[k],tip],color(shade,west*11+(j%2)*3));
  }
}

function cedar(props,x,y,height,seed,shade) {
  const z=groundHeight(x,y), a=noise(seed)*tau, lean=(noise(seed+2)-.5)*height*.09;
  const trunk=ring(x,y,z-1,height*.048,height*.046,4,seed,a);
  const trunkTop=ring(x+lean*.25,y,z+height*.55,height*.028,height*.025,4,seed,a);
  sides(props,trunk,trunkTop,'#635744',10);
  for (const [tier,[base,tip,spread]] of [[.25,.65,.31],[.46,.84,.262],[.66,1,.19]].entries()) {
    const cx=x+lean*(base+.15), cy=y+(noise(seed+tier)-.5)*height*.035;
    const rim=ring(cx,cy,z+base*height,height*spread,height*spread*.88,5,
      seed+tier*7,a+tier*.35,.34);
    const peak=[x+lean*tip,cy-height*.025,z+height*tip];
    rim.forEach((p,i)=>{
      p[2]+=(noise(seed+i+tier*9)-.5)*height*.077;
    });
    for (let i=0;i<rim.length;i++) {
      const j=(i+1)%rim.length, west=(cx-(rim[i][0]+rim[j][0])*.5)/(height*spread);
      face(props,[rim[i],rim[j],peak],color(shade,west*9+tier*4+(noise(seed+i*9)-.5)*4));
    }
  }
  // Deodar branches reach sideways in irregular shelves. The exposed warm
  // elbows and little drooping fans break the cone silhouette against the sky.
  const branchCount=height>70?5:3;
  for(let i=0;i<branchCount;i++) {
    const angle=a+i*2.67, f=.22+i*.095, reach=height*(.38-i*.025)*(.86+.28*noise(seed+i*6));
    const dx=Math.cos(angle)*reach,dy=Math.sin(angle)*reach*.84;
    const joint=[x+dx*.54,y+dy*.55,z+height*f-.025*height];
    const tip=[x+dx,y+dy,z+height*(f+.045)];
    const base=[x+lean*f,y,z+height*f];
    face(props,[[base[0],base[1],base[2]-height*.018],joint,tip,
      [base[0],base[1],base[2]+height*.018]],'#77644b');
    crown(props,tip[0],tip[1],tip[2],height*(.19-i*.011),height*.13,
      height*(.112-i*.008),angle,color(shade,i*2+7),seed+i*13);
  }
}

function distanceToPath(x,y,routes) {
  let nearest=Infinity;
  for (const path of routes) for (let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
    nearest=Math.min(nearest,Math.hypot(x-a.x-t*dx,y-a.y-t*dy));
  }
  return nearest;
}

function rhododendron(props,x,y,height,seed) {
  const z=groundHeight(x,y), fork=[x+2,y,z+height*.42];
  timber(props,point(x,y),fork,height*.045,'#77644c');
  for (let i=0;i<4;i++) {
    const a=seed+i*2.4, spread=i===3?0:height*.23;
    const cx=x+Math.cos(a)*spread, cy=y+Math.sin(a)*spread*.78;
    const base=z+height*(i===3?.82:.64+noise(i+seed)*.09), r=height*(i===3?.23:.26);
    timber(props,fork,[cx,cy,base],height*.026,'#806a4d');
    const lower=ring(cx,cy,base-height*.11,r*.85,r*.63,7,seed+i,a,.2);
    const rim=ring(cx,cy,base,r,r*.82,7,seed+i,a,.19);
    const top=ring(cx-r*.1,cy,base+r*.51,r*.51,r*.44,7,seed+i,a,.22);
    sides(props,lower,rim,'#48674c'); sides(props,rim,top,'#628052');
    face(props,top,'#81945f');
    // Small groups of ochre-pink florets emerge from the evergreen canopy.
    for(const j of [0,2,4,6]) {
      const [bx,by,bz]=rim[j];
      for(let k=0;k<4;k++) {
        const a=k*1.57+j, s=r*(.1+.06*noise(k+seed));
        const u=bx+s*Math.sin(a),v=bz+s*Math.cos(a);
        face(props,[[u-s,by,v],[u,by-1,v+s],[u+s,by,v+1],[u,by+1,v-s*.67]],k%2?'#ff8067':'#d83e59');
      }
    }
  }
}

function forest(ground,props,routes,groves,woodland,aprons) {
  // The tall cedars bracket the runner's eyeline. The foreground stays clear where
  // the route bends directly north or overlaps itself.
  let serial=0;
  for (const [cx,cy,size] of groves) {
    const count=cy>890?1:2+(noise(cx)>.56?1:0);
    for (let i=0;i<count;i++) {
      const seed=261+(++serial)*1.87;
      const x=cx+(i===0?0:(noise(seed)-.5)*83),y=cy+(i===0?0:(noise(seed+3)-.5)*68);
      if (distanceToPath(x,y,routes)<72 || aprons.some(p=>Math.hypot(x-p.x,y-p.y)<p.radius+8)) continue;
      const shade=pick(y<220?['#52736c','#52766f','#4a6a65']:['#294f48','#365b4d','#3b6152','#315544'],seed);
      const height=size*(i===0?1:.55+noise(seed+1)*.3);
      mark(ground,x+height*.11,y+height*.08,height*.36,height*.18,.28,'#3e604c',1,seed);
      if (woodland && (serial % 3 === 1)) rhododendron(props,x,y,height,seed);
      else cedar(props,x,y,height,seed,shade);
    }
  }
}

function tuft(props,x,y,size,seed,bloom=false) {
  const z=groundHeight(x,y)-.3;
  const palette=noise(seed)>.57 ? ['#a39863','#c5aa72','#9a8e5d','#d2b780']
    : ['#74835a','#889362','#697c52','#a8ab70'];
  for(let i=0;i<4;i++) {
    const s=seed+i*7.2, lean=(noise(s+2)-.5)*size, w=size*(.105+noise(s)*.11);
    const bx=x+(noise(s+1)-.5)*size*.76, by=y+(noise(s+4)-.5)*size*.56;
    const tip=[bx+lean,by+(noise(s+3)-.5)*size*.32,z+size*(.45+noise(s+19)*.72)];
    face(props,[[bx-w,by,z],[bx+w,by+.4,z],tip],pick(palette,s+1),0,[0,0,1]);
  }
  if(bloom) {
    for(let i=0;i<3;i++) {
      const bx=x+(i-1)*size*.4,by=y+(i%2)*size*.32,h=size*(.7+noise(seed+i)*.44);
      const [ex,ey,ez]=[bx+size*.19,by,z+h];
      face(props,[[bx-.53,by,z],[bx+.53,by,z],[ex+.33,ey,ez],[ex-.33,ey,ez]],'#647954',0,[0,0,1,1]);
      const r=size*.18;
      face(props,[[ex-r,ey,ez],[ex,ey-.45,ez+r*.8],[ex+r,ey,ez],[ex,ey+.17,ez-r*.7]],
        i%2===0?'#fff198':'#fb9649',0,[1,1,1,1]);
    }
  }
}

function verges(ground,props,level,clearings) {
  const basin = level.basinSurface;
  const onBank = (x,y) => !basin || (Math.hypot((x-basin.x)/(basin.radiusX+12),
    (y-basin.y)/(basin.radiusY+12)) > 1 && distanceToPath(x,y,level.waterPaths) >= 16);
  level.routes.forEach((path,route)=>{
    const nodes=ribbonNodes(roundCorners(path),24);
    for(let i=1;i<nodes.length-1;i++) {
      const n=route*251+i*2.69, node=nodes[i], angle=Math.atan2(-node.nx,node.ny);
      const side=noise(n)> .49?1:-1;
      const [x,y]=node.at(side*(38+noise(n+18)*15),0);
      // Crossroads open up where trails meet; leave the overlapping approaches bare.
      if(distanceToPath(x,y,level.routes)<31 || !onBank(x,y)
        ||clearings.some(p=>Math.hypot(x-p.x,y-p.y)<52))continue;
      mark(ground,x,y,7+noise(n+3)*8,2.8+noise(n+6)*3.1,angle,
        pick(['#97906a','#96936c','#898b65','#a19874'],n+14),3,n);
      if(noise(n+5)>.18)tuft(props,x,y,6+noise(n+7)*7,n,noise(n+1)>.84);
      if(noise(n+12)>.57) {
        const [cx,cy]=node.at(side*(51+noise(n)*17),0);
        const tx=cx+node.ny*6, ty=cy-node.nx*6;
        if(onBank(tx,ty)) tuft(props,tx,ty,7+noise(n+45)*6,n+31);
      }
      if(noise(n+26)>.64) {
        const [sx,sy]=node.at(side*(26+noise(n+8)*8),0);
        mark(ground,sx,sy,2.6+noise(n+40)*3.4,1.2+noise(n+7)*1.6,angle+.4,
          pick(['#bcaa83','#90856e','#cfb894'],n),4,n+1);
      }
    }
  });
  for(const [i,spot] of clearings.entries()) {
    const rim=level.clearingRadius ? level.clearingRadius+8 : i===0?71:62;
    for(let k=0;k<23;k++) {
      const seed=spot.x+k*4.71,a=(k+noise(seed)*.7)*tau/23,r=rim*(.89+noise(seed+10)*.18);
      const x=spot.x+Math.cos(a)*r,y=spot.y+Math.sin(a)*r*.9;
      if(distanceToPath(x,y,level.routes)<37 || !onBank(x,y))continue;
      mark(ground,x,y,8+noise(seed+9)*8,3+noise(seed+13)*3,a+Math.PI*.5,
        pick(['#939169','#a09871','#8c8b65'],seed),3,seed);
      tuft(props,x,y,7+noise(seed)*7,seed,k%4===0);
    }
  }
}

function terraceFields(props,routes,fields,crops,basin,furrow='#869475') {
  // The contour banks are irregular dry-stone lips with a narrow planted bed
  // behind each one. Keep them out of the walkable aprons around the paths.
  fields.forEach(([x0,x1,y0,rows,gap,bend],j)=>{
    for (let row=0;row<rows;row++) {
      const nodes=Array.from({length:7},(_,k)=>{
        const t=k/6, x=mix(x0,x1,t)+Math.sin(row*.46+t*2)*5;
        return {x, y:y0+row*gap+Math.sin(t*4.1+j)*bend+Math.sin(t*7+row*.25)*3};
      });
      const h=Math.max(4,gap*.42), crop=crops[(row+j)%crops.length];
      for (let i=1;i<nodes.length;i++) {
        const a=nodes[i-1],b=nodes[i];
        if(Math.min(distanceToPath(a.x,a.y,routes),distanceToPath(b.x,b.y,routes))<65)continue;
        if (basin && Math.abs((a.x+b.x)/2-basin.x)<158 && Math.abs((a.y+b.y)/2-basin.y)<76) continue;
        const topA=point(a.x,a.y,h),topB=point(b.x,b.y,h);
        const backA=point(a.x,a.y-gap*.72,2),backB=point(b.x,b.y-gap*.72,2);
        face(props,[backA,backB,topB,topA],color(crop,noise(i+j)*4));
        face(props,[point(a.x,a.y+.6,-1),point(b.x,b.y+.6,-1),topB,topA],
          pick(['#646c56','#536756','#69725a'],i+row));
        // One contour line through the field catches the low evening sun.
        if(row%2===0)face(props,[point(a.x,a.y-gap*.33,h*.75),point(b.x,b.y-gap*.33,h*.75),
          point(b.x,b.y-gap*.24,h*.86),point(a.x,a.y-gap*.24,h*.86)],furrow);
      }
    }
  });
}

function drystone(props,path,height=19,width=9) {
  const nodes=ribbonNodes(path.map(([x,y])=>({x,y})),27);
  for(let row=0;row<2;row++) {
    const rowNodes=row===0?nodes:[nodes[0],...nodes.slice(1).map((b,i)=>{
      const a=nodes[i];
      return {x:mix(a.x,b.x,.52), y:mix(a.y,b.y,.52), nx:(a.nx+b.nx)/2, ny:(a.ny+b.ny)/2};
    }),nodes.at(-1)];
    for(let i=1;i<rowNodes.length;i++) {
      const a=rowNodes[i-1],b=rowNodes[i], dx=b.x-a.x,dy=b.y-a.y;
      const h=height*.5, zbase=row*h-1, wobble=(noise(a.x+i)-.5)*2.8;
      const block=(node,f,t,lift)=>point(node.x+node.nx*width*f+dx*t,node.y+node.ny*width*f+dy*t,zbase+lift);
      const foot=[block(a,-.86,.012,0),block(b,-.86,-.012,0),block(b,1,-.012,0),block(a,1,.012,0)];
      const lid=[block(a,-.74,.025,h+.6),block(b,-.74,-.025,h+wobble),
        block(b,.89,-.025,h+wobble),block(a,.89,.025,h+.6)];
      const base=pick(slate,i*2.78+row*7+a.y);
      // Three exposed sides matter even for a wall that curves back on itself.
      for (const k of [1,2,3]) {
        const n=(k+1)%4;
        face(props,[foot[k],foot[n],lid[n],lid[k]],color(base,k===2?-4:-13));
      }
      face(props,lid,row===1?color(base,17):color(base,8));
    }
  }
}

function house(props,x,y,w,d,h,angle,seed,walls,roof) {
  const z=groundHeight(x,y), ca=Math.cos(angle),sa=Math.sin(angle);
  const p=(u,v,up)=>[x+u*ca-v*sa,y+u*sa+v*ca,z+up];
  const loop=(sx,sy,up)=>[p(-sx,-sy,up),p(sx,-sy,up),p(sx,sy,up),p(-sx,sy,up)];
  const ground=loop(w/2,d/2,-6), foundation=loop(w/2,d/2,6);
  sides(props,ground,foundation,'#777468');
  const plate=loop(w/2,d/2,h),front=d/2;
  const wallsStart=props.length;
  sides(props,foundation,plate,walls,12);
  // Ochre plaster, dark structural timber and little amber window panes.
  const f=(u,v)=>p(u,front+.55,v);
  const facadeStart=props.length;
  face(props,[f(-w/2,6),f(w/2,6),f(w/2,9),f(-w/2,9)],'#b77b53');
  const door=-w*.19,dw=w*.15;
  face(props,[f(door-dw/2,6),f(door+dw/2,6),f(door+dw/2,h*.73),f(door-dw/2,h*.73)],'#4b4841');
  face(props,[f(door-dw/2+1,7),f(door-dw*.2,7),f(door-dw*.2,h*.68),f(door-dw/2+1,h*.68)],'#80634a');
  for (const u of [-w*.37,w*.19,w*.36]) {
    const rw=w*.047,lo=h*.44,hi=h*.72;
    face(props,[f(u-rw-1,lo-1),f(u+rw+1,lo-1),f(u+rw+1,hi+1),f(u-rw-1,hi+1)],'#554537');
    face(props,[p(u-rw,front+.8,lo),p(u+rw,front+.8,lo),p(u+rw,front+.8,hi),p(u-rw,front+.8,hi)],
      seed%2?'#f0bf79':'#ccb17c');
    face(props,[p(u-.6,front+.95,lo),p(u+.6,front+.95,lo),p(u+.6,front+.95,hi),p(u-.6,front+.95,hi)],'#73583d');
    face(props,[p(u-rw-1.2,front+1.3,lo),p(u+rw+1.2,front+1.3,lo),
      p(u+rw+1.2,front+1.3,lo-1.4),p(u-rw-1.2,front+1.3,lo-1.4)],'#6d5543');
  }
  for(const u of [-w*.47,w*.47])face(props,[f(u-1,6),f(u+1,6),f(u+1,h),f(u-1,h)],'#826b51');
  face(props,[f(-w/2,h*.82),f(w/2,h*.82),f(w/2,h*.86),f(-w/2,h*.86)],'#927453');
  // The software painter groups inlaid trim with the facade it is painted on.
  // The GL path uses the physical millimetre offsets for these same details.
  props[wallsStart+2].sortAt=p(0,front,(h+6)/2);
  for(let i=facadeStart;i<props.length;i++)props[i].sortAt=p(0,front+1+(i-facadeStart)*.02,(h+6)/2);
  const peak=h+d*.37;
  const roofX=w*.5+7, roofY=d*.5+7;
  face(props,[p(-w/2,-d/2,h),p(-w/2,0,peak-1),p(-w/2,d/2,h)],color(walls,-7));
  for(const side of [-1,1]) {
    const eave=h-2, ridge=peak+1;
    const top=[p(-roofX,0,ridge),p(roofX,0,ridge),p(roofX,side*roofY,eave),p(-roofX,side*roofY,eave)];
    face(props,top,color(roof,side<0?5:-2));
    face(props,[top[3],top[2],p(roofX,side*roofY,eave-2),p(-roofX,side*roofY,eave-2)],'#494b44');
    for(const t of [.38,.72]) {
      const zt=mix(ridge,eave,t)+.45,v=side*roofY*t;
      face(props,[p(-roofX,v,zt),p(roofX,v,zt),p(roofX,v+side,mix(ridge,eave,t+1/roofY)+.45),
        p(-roofX,v+side,mix(ridge,eave,t+1/roofY)+.45)],color(roof,side<0?10:7));
    }
    for(let row=0;row<3;row++) {
      const v0=row/3, v1=(row+1)/3;
      for(let k=1;k<6;k++) {
        const u=mix(-roofX,roofX,(k+(row%2)*.38)/6),raise=.55;
        face(props,[p(u,side*roofY*v0,mix(ridge,eave,v0)+raise),p(u+.8,side*roofY*v0,mix(ridge,eave,v0)+raise),
          p(u+1.2,side*roofY*v1,mix(ridge,eave,v1)+raise),p(u+.35,side*roofY*v1,mix(ridge,eave,v1)+raise)],
          color(roof,side===1?-7:-4));
      }
    }
  }
  timber(props,p(-roofX-1,0,peak+1.2),p(roofX+1,0,peak+1.2),1.45,color(roof,16));
  face(props,[p(w/2,-d/2,h),p(w/2,d/2,h),p(w/2,0,peak-1)],color(walls,-16));
  const chimney=p(w*.33,-d*.21,peak-5);
  plinth(props,chimney[0],chimney[1],chimney[2],4,4,11,'#817768',.94);
  const step=p(door,front+3,4);
  plinth(props,step[0],step[1],step[2],dw*.88,5,1.7,'#a79d82',1);
  if(w>=60) {
    // The deep rust plinth, lime bands and carved lintels are raised above
    // the plaster so the sun can cast little shadows across the facade.
    const trim=(lo,hi,left,right,depth,shade)=>face(props,[p(left,front+depth,lo),p(right,front+depth,lo),
      p(right,front+depth,hi),p(left,front+depth,hi)],shade);
    trim(6,h*.28,-w*.5,w*.5,1,'#b44e32');
    trim(h*.28,h*.30,-w*.5,w*.5,1.2,'#ffe1a2');
    trim(h*.79,h*.86,-w*.5,w*.5,1.5,'#713c25');
    for(const u of [-w*.37,w*.19,w*.36]) {
      const rw=w*.047;
      trim(h*.45,h*.71,u-rw,u+rw,1.1,'#f4a445');
      trim(h*.44,h*.73,u-.66,u+.66,1.25,'#633620');
      trim(h*.58,h*.60,u-rw,u+rw,1.26,'#633620');
      for(const j of [-1,1])trim(h*.42,h*.74,u+j*rw-1,u+j*rw+1,1.4,'#703421');
      timber(props,p(u-rw-2,front+2,h*.74),p(u+rw+2,front+2,h*.74),1.3,'#653723');
    }
    trim(5,h*.7,door-dw*.53,door+dw*.53,1.35,'#482d26');
    trim(6,h*.67,door-dw*.46,door+dw*.09,1.46,'#945031');
    for(let j=0;j<9;j++) {
      const u=(j-4)*w*.114;
      timber(props,p(u,front,h*.83),p(u,front+6,h-1),1.1,'#693921');
    }
  }
  if(seed===1 || w>=85) {
    // A little timber porch casts its own shade across the main doorway.
    const awning=17, rafters=[door-16,door+16], high=h*.78,low=h*.66;
    for (const u of rafters) {
      timber(props,p(u,front+awning-1,2),p(u,front+awning-1,low),1.15,'#75583e');
      timber(props,p(u,front+awning-1,low-6),p(u,front+awning-6,low),.8,'#8d6d49');
    }
    for(let k=0;k<7;k++) {
      const u=door-19+k*38/7,un=u+38/7;
      face(props,[p(u,front,high),p(un,front,high),p(un,front+awning,low),p(u,front+awning,low)],
        pick(['#ad8055','#9a734f','#b28a5d','#a77e53'],k+6));
    }
    timber(props,p(door-19,front+awning,low),p(door+19,front+awning,low),1.25,'#6e573e');
  }
  return [chimney[0],chimney[1],chimney[2]+11];
}

function village(ground,props,cottage) {
  cottage(802,681,112,59,72,.05,1,'#e6c69d','#587171');
  cottage(667,688,86,48,57,-.15,2,'#dfc399','#6f6c60');
  cottage(924,688,76,46,44,.18,3,'#d4ac80','#6a7977');
  house(props,520,106,50,31,28,.14,4,'#a6a38d','#677c77');
  house(props,570,94,41,35,26,-.13,5,'#a7a18a','#68796e');
  flagLine(props,[point(705,720),point(753,712),point(789,725)],24);
  drystone(props,[[612,747],[627,753],[650,752],[673,747]],11,5.5);
  drystone(props,[[839,751],[864,748],[886,743],[909,748]],12,5);
  disk(ground,HEARTH.x,HEARTH.y,16,14,'#6a6254',4,15);
  for(let i=0;i<8;i++) {
    const a=i*tau/8;
    boulder(props,HEARTH.x+Math.cos(a)*13,HEARTH.y+Math.sin(a)*10,5+noise(i)*1.6,i,stone[i%stone.length]);
  }
  timber(props,point(HEARTH.x-5,HEARTH.y-4,3),point(HEARTH.x+7,HEARTH.y+3,5),2,'#644d39');
  timber(props,point(HEARTH.x-5,HEARTH.y+5,4),point(HEARTH.x+5,HEARTH.y-5,4),2,'#75533b');
  // Irregular courtyard flagstones give the doorstep its own surface.
  for(let row=0;row<3;row++)for(let i=0;i<7;i++) {
    const seed=i+row*23, x=HOME.x-44+i*12+(row%2)*5, y=HOME.y-51+row*9+noise(seed)*3;
    const rx=6+noise(seed+9)*3;
    mark(ground,x,y,rx,3.8+noise(seed+5)*2,noise(seed+33)*.28,
      pick(['#b09b78','#bba584','#a29373','#c2af8b'],seed+1),4,seed);
  }
  // The little courtyard retains evidence of the household between rescues.
  for(const [px,py,r] of [[755,725,4.2],[748,724,5],[712,724,3.5]]) {
    const z=groundHeight(px,py);
    plinth(props,px,py,z, r*.7,r*.7,r,'#997356',1.45,7);
    plinth(props,px,py,z+r,r,r,r*.7,'#b17e5b',.69,7);
  }
}

function bridge(ground,props) {
  const {x,y}=LANDMARKS[1];
  const dx=.961,dy=.277;
  const p=(along,across,h)=>point(x+along*dx-across*dy,y+along*dy+across*dx,h);
  const deck=along=>3.3+2.1*(1-Math.min(1,(along/57)**2));
  const sx=56, sy=43;
  for (let i=0;i<12;i++) {
    const a=mix(-sx,sx,i/12), b=mix(-sx,sx,(i+1)/12);
    const slab=[p(a,-sy,deck(a)),p(b,-sy,deck(b)),p(b,sy,deck(b)),p(a,sy,deck(a))];
    face(ground,slab,pick(['#b1ab93','#9d9e8c','#a9a890','#b8b39a'],i+81),5);
    face(props,[slab[2],slab[3],p(a,sy,deck(a)-4),p(b,sy,deck(b)-4)],'#858976');
    if(i%2===0)face(ground,[p(a,-sy,deck(a)+.2),p(a+1,-sy,deck(a+1)+.2),p(a+1,sy,deck(a+1)+.2),p(a,sy,deck(a)+.2)],'#808878',5);
  }
  for (const side of [-1,1]) {
    const sideY=side*(sy-2);
    for(const i of [-1,0,1]) {
      const end=p(i*53,sideY,0);
      plinth(props,end[0],end[1],end[2],5.5,5.5,17,'#868d7f',.9);
      plinth(props,end[0],end[1],end[2]+17,6.2,6.2,2.9,'#acb3a1',.93);
    }
    for(const i of [-1,0]) timber(props,p(i*53,sideY,13),p((i+1)*53,sideY,13),1.55,'#756952');
  }
  for(const [u,v,r] of [[-62,-61,8],[65,57,7],[-21,99,9],[24,-97,6]]) {
    const b=p(u,v,0);
    boulder(props,b[0],b[1],r,u+v,'#70837c');
  }
}

function flagLine(props,poles,height) {
  for(const [i,p] of poles.entries())timber(props,p,[p[0]-1.5,p[1],p[2]+height+i*2],1.45,'#73614b');
  for(let j=1;j<poles.length;j++) {
    const a=poles[j-1],b=poles[j];
    const flagPoint=(t,lower=0)=>[mix(a[0],b[0],t)-1.5+lower*.11,mix(a[1],b[1],t)+lower*.12,
      mix(a[2]+height+(j-1)*2,b[2]+height+j*2,t)-Math.sin(Math.PI*t)*5-lower];
    const count=Math.max(3,Math.round(Math.hypot(a[0]-b[0],a[1]-b[1])/10.5));
    for(let k=0;k<count;k++) {
      const t=k/count,next=(k+1)/count;
      timber(props,flagPoint(t),flagPoint(next),.59,'#837c60');
      face(props,[flagPoint(mix(t,next,.18)),flagPoint(mix(t,next,.83)),
        flagPoint(mix(t,next,.77),height*.24+noise(k+j)*2),flagPoint(mix(t,next,.17),height*.21+noise(k)*2)],
        flags[(k+j)%flags.length],0,[0,0,2,2]);
    }
  }
}

function meadow(props) {
  // A small whitewashed wayside shrine sits above the flag line, leaving the
  // cub's glade open. Its square footing and brass taper are visible from below.
  const x=1273,y=398,z=groundHeight(x,y);
  plinth(props,x,y,z-2,21,21,7,'#737a68',1);
  plinth(props,x,y,z+5,18,18,5,'#bbb79d',1);
  plinth(props,x,y,z+10,14,14,13,'#ddd1ab',.81);
  plinth(props,x,y,z+23,11,11,2.8,'#ac7052');
  plinth(props,x,y,z+25.8,8.5,8.5,6,'#d7c197',.75);
  plinth(props,x,y,z+31.8,5.5,5.5,10,'#bc995d',.19,6);
  face(props,[[x-2.7,y+8.9,z+14],[x+2.7,y+8.9,z+14],[x+2.2,y+8.25,z+18.3],
    [x,y+7.9,z+20],[x-2.2,y+8.25,z+18.3]],'#80634d');
  flagLine(props,[point(1157,418),point(1216,394),point(1304,422)],34);
}

function hollow(props) {
  drystone(props,[[125,430],[158,409],[198,394],[234,389],[266,378],[300,365]],25,10);
  drystone(props,[[179,523],[198,516],[217,502],[227,489]],16,8);
  [[119,478,16],[211,373,12],[244,396,9],[172,522,8],[335,371,13],[365,353,7]].forEach(([x,y,r],i)=>
    boulder(props,x,y,r,i+38,pick(slate,i)));
  // The cub waits in the open west of this lightning-split cedar. Passing along
  // y=482 puts the trunk briefly between the camera and Maya at x=316.
  const {x,y}=CEDAR_TRUNK, z=groundHeight(x,y),a=.34;
  const roots=ring(x,y,z-2,11.5,9,6,65,a,.16);
  const knee=ring(x-.5,y,z+12,6.7,6.1,6,65,a,.13);
  const split=ring(x-2,y+.4,z+37,5,4.2,6,65,a,.13);
  const broken=ring(x-4,y,z+52,2.9,2.6,6,65,a,.17);
  broken.forEach((p,i)=>{p[2]+=noise(i)*6-2;});
  sides(props,roots,knee,'#785c45');
  sides(props,knee,split,'#83684f');
  sides(props,split,broken,'#886e55');
  face(props,broken,'#b2956c');
  for(const [i,p] of roots.entries()) {
    const u=(p[0]-x),v=(p[1]-y);
    face(props,[point(x+u*1.8,y+v*1.65),[p[0]+2,p[1]+.3,p[2]+.4],
      [knee[i][0],knee[i][1],knee[i][2]+4]],i%2===0?'#796148':'#665840');
  }
  timber(props,[x-2,y,z+30],[x+7,y-2,z+44],2.7,'#82694e');
  timber(props,[x+7,y-2,z+44],[x+14,y-3,z+49],1.6,'#8e7657');
  crown(props,x+13,y-3,z+49,9,6,6,.3,'#597057',31);
  face(props,[[x-3.3,y+4,z+29],[x-2.6,y+3.9,z+45],[x-.9,y+4,z+36],
    [x-.6,y+4.7,z+28]],'#66543e');

  // Worn treads turn with the eastern approach to the clearing. Each low
  // front lip and irregular top reads as stone while feet stay on the trail.
  for(let i=0;i<4;i++) {
    const cx=299+i*10,cy=447-i*6;
    const tread=(u,v,lift)=>point(cx+u*.51+v*.84,cy+u*.86-v*.54,lift);
    const lo=-13-noise(i)*5,hi=15+noise(i+2)*5;
    const top=[tread(lo,0,2.2),tread(mix(lo,hi,.4),-1,2.2),tread(hi,.2,2.2),
      tread(hi-1.5,4.5,2.3),tread(lo+1.7,5,2.1)];
    face(props,top,pick(['#b4a384','#a8987f','#a79a7f'],i+10));
    face(props,[top[4],top[3],tread(hi-1.5,4.7,-.1),tread(lo+1.7,5.2,-.1)],'#857b67');
  }
}

// Field rows are drawn along contours, with openings where the footpaths and rills pass.
const scenery = {
  6: {
    cottages:[[833,665,101,-.09],[562,652,87,.095],[290,859,104,.14],[1180,837,123,.13],
      [1348,548,72,-.18],[103,658,88,-.1],[524,946,97,.04],[1279,795,60,.15]],
    land:['#488461','#679247','#819748','#538350','#a2a848'],distant:'#649076',
    dirt:'#c59461',verge:'#909243',crops:['#daa334','#edb43e','#ad9233'],furrow:'#eec663',
    fields:[[14,276,708,6,17,12],[60,340,557,6,19,13],[1138,1490,703,6,18,15],
      [697,1128,921,4,18,14],[185,542,942,3,15,10],[1051,1412,892,4,16,19],[2,259,454,6,17,12]],
    groves:Array.from({length:55},(_,i)=>[
      46+(i%11)*141+noise(6*i)*63,22+Math.floor(i/11)*120+noise(7*i)*44,84+noise(2*i)*92]),
  },
  4: {
    cottages:[[835,672,132,.12],[959,640,71,-.15],[565,890,93,-.17],[500,179,125,.08],
      [1170,221,108,-.14],[1312,341,121,.12],[384,883,78,-.06]],
    land:['#8da044','#989f47','#809a50','#b6ac56','#728e48'], distant:'#9ea877',
    dirt:'#c9986f', verge:'#b19c56', crops:['#db982b','#efb438','#c88d34','#ddaa54'], furrow:'#fbd470',
    fields:[[93,446,184,5,18,14],[373,622,400,3,17,13],[438,629,574,4,19,15],
      [725,1086,75,4,19,15],[846,1110,407,4,21,17],[1170,1455,595,6,16,15],
      [963,1380,900,4,17,13],[166,570,840,6,21,15],[780,941,601,4,19,10]],
    groves:[[81,352,98],[178,288,80],[330,167,86],[616,86,68],[943,132,97],[1303,275,96],
      [1391,452,108],[1408,752,95],[416,860,70],[162,710,90],[909,467,60],[594,448,71],[876,877,69]],
  },
  5: {
    land:['#305c55','#406e53','#57784e','#316959','#426f60'], distant:'#497067',
    dirt:'#ac7650', verge:'#747338', crops:[], fields:[],
    groves:Array.from({length:68},(_,i)=>[
      55+(i%10)*155+noise(7*i)*50,67+Math.floor(i/10)*143+noise(8*i)*40,69+noise(3*i)*74]),
  },
  1: {
    land, distant:'#617e73', dirt:'#ab9067', verge:'#858667',
    crops:['#6d815f','#72896b','#647f65','#788a64'],
    fields:[
      [563,868,551,4,18,11],[36,241,601,5,22,9],[359,577,564,3,15,7],
      [1046,1298,812,4,20,12],[1310,1542,527,5,18,13],[388,623,103,3,19,6],
      [834,1041,73,4,17,12],[54,312,183,4,21,8],[603,854,933,3,19,8],
    ],
    groves:[
      [136,442,107],[181,392,96],[252,337,109],[184,548,86],[386,316,89],
      [475,209,71],[652,128,83],[809,105,65],[1110,114,74],[1305,238,87],
      [1336,401,91],[1415,478,84],[1396,597,88],[1253,711,76],[1104,865,70],
      [923,919,48],[620,932,49],[348,850,80],[252,744,77],[152,660,78],
      [548,635,64],[689,385,58],[1000,567,60],[1307,81,62],[1525,840,100],
    ],
  },
  2: {
    land:['#77834f','#899052','#808b57','#697a4c','#96975d'], distant:'#85947b',
    dirt:'#c6a57a', verge:'#969363', crops:['#e0b75d','#caaa58','#a1a260','#dfbb69'], furrow:'#edcd83',
    fields:[
      [265,530,629,4,18,14],[460,792,560,5,19,16],[740,1067,444,5,21,18],
      [1190,1510,191,4,19,13],[660,930,97,4,16,8],[406,727,931,4,20,6],
      [235,503,453,4,17,12],[845,1142,689,4,18,9],[240,590,116,3,19,11],
      [-123,65,607,6,18,11],[228,524,697,2,15,6],
    ],
    groves:[
      [52,629,74],[58,412,105],[89,260,104],[97,148,76],[240,172,91],
      [457,118,79],[647,60,96],[795,56,71],[945,82,90],[1119,98,100],
      [1254,209,85],[1331,321,94],[1441,478,88],[1459,655,75],
      [1321,932,53],[1025,966,47],[737,983,55],[484,950,58],[125,905,66],
      [319,645,56],[404,535,73],[592,427,82],[769,343,69],[941,378,70],[1031,531,59],
    ],
  },
  3: {
    land:['#557e70','#718e78','#5c8271','#53776d','#769078'], distant:'#78988e',
    dirt:'#afa590', verge:'#899584', crops:['#769d83','#76a38c','#69937e','#8ba58a'],
    fields:[
      [390,740,390,5,18,9],[732,1120,325,5,20,14],[873,1244,490,4,19,10],
      [240,598,689,5,16,13],[456,772,577,4,19,9],[1050,1410,741,5,17,15],
      [741,1124,110,4,17,12],[65,329,345,4,18,9],[78,273,862,4,21,14],
    ],
    groves:[
      [34,525,75],[98,631,74],[93,364,82],[187,268,85],[313,189,83],
      [467,120,65],[647,96,72],[958,161,68],[1120,236,63],[1360,404,85],
      [1409,611,97],[1296,861,72],[1070,967,49],[605,990,52],
      [317,907,64],[405,743,47],[605,691,52],[952,442,52],
    ],
  },
};

export function createTerraceWorld(chapter = 1) {
  const level=chapterConfig(chapter), theme=scenery[chapter];
  const ground=[],props=[],chimneys=[];
  const clearings=[level.start,...level.landmarks];
  if (level.exit!==level.start && chapter!==1) clearings.push(level.exit);
  if (level.lookout) clearings.push(level.lookout);
  const corridors=level.routes.concat(level.waterPaths);
  terrain(ground,theme.land,theme.distant);
  paths(ground,level,clearings,theme.dirt,theme.verge);
  terraceFields(props,corridors,theme.fields,theme.crops,level.basinSurface,theme.furrow);
  const aprons=level.freeOrder || level.explore ? [...level.clearings,...clearings.map(p=>({...p,radius:level.clearingRadius}))] : [];
  forest(ground,props,corridors,theme.groves,chapter===2||chapter===5||level.explore,aprons);
  verges(ground,props,level,clearings);
  undergrowth(props,level,corridors);
  dressValley(ground,props,level);
  const cottage=(x,y,w,d,h,angle,seed,walls,roof)=>{
    const flue=house(props,x,y,w,d,h,angle,seed,walls,roof);
    if(w>73)chimneys.push(flue);
  };
  if (chapter===1) {
    hollow(props);
    village(ground,props,cottage);
    bridge(ground,props);
    meadow(props);
  } else if (chapter===2) {
    buildRememberedPath(ground,props,level);
    house(props,423,594,61,36,31,-.17,2,'#d4b788','#777c72');
    house(props,513,570,43,31,25,.08,3,'#c6a77d','#697e77');
    drystone(props,[[253,703],[273,689],[290,685],[307,677]],16,5);
    drystone(props,[[1056,776],[1080,771],[1100,773]],14,5);
    flagLine(props,[point(1071,758),point(1130,742),point(1180,755)],30);
  } else if(level.explore) {
    for(const [x,y,w,a] of theme.cottages) {
      cottage(x,y,w,w*.52,w*.67,a,x,'#f5d598',x%2?'#356475':'#584d4e');
    }
    drystone(props,[[510,690],[535,692],[565,694],[601,691]],12,6);
    drystone(props,[[789,703],[820,708],[860,706],[881,700]],13,6);
    flagLine(props,[point(602,694),point(710,674),point(785,706)],65);
    flagLine(props,[point(1126,770),point(1201,765),point(1275,760)],47);
    for(const [x,y] of [[167,250],[554,397],[905,345],[787,334],[1389,335],[644,70],[824,78]]) {
      if(distanceToPath(x,y,corridors)>87)rhododendron(props,x,y,110,x);
    }
  } else if (chapter===4) {
    for(const [x,y,w,a] of theme.cottages) {
      cottage(x,y,w,w*.52,w*.63,a,x,'#ffe2b0',x%2?'#3e6971':'#526475');
    }
    drystone(props,[[849,725],[881,721],[909,706],[929,686]],16,6);
    flagLine(props,[point(512,247),point(607,190),point(731,133)],47);
  } else if (chapter===5) {
    for(const [x,y] of [[122,309],[550,371],[408,524],[838,603],[908,723],[112,794],[436,891],
        [369,129],[774,125],[1010,157],[1384,315],[1419,659],[1159,611],[728,600]]) {
      rhododendron(props,x,y,77+noise(x)*31,x);
    }
    house(props,1216,871,69,39,37,-.18,1,'#db9c6a','#375858');
  } else {
    buildSpring(ground,props,level);
    cottage(597,756,81,45,49,.12,1,'#c2b99c','#586e74');
    house(props,491,739,73,45,42,-.08,3,'#b8a88e','#66797b');
    house(props,1057,441,49,30,23,-.13,2,'#bbad92','#6d827e');
    drystone(props,[[527,770],[549,775],[573,775]],12,5);
    drystone(props,[[744,188],[770,177],[798,174],[833,181]],17,7);
    // Keep authored offsets (stairs, trunks, roof ridges) above the spring's
    // height field. Adjacent faces and facade sort anchors can share vertices.
    const placed=new Set();
    function place(p) {
      if (placed.has(p)) return;
      placed.add(p);
      p[2]+=springGroundHeight(p[0],p[1])-groundHeight(p[0],p[1]);
    }
    for (const surface of [ground,props]) for (const f of surface) {
      for (const p of f.points) place(p);
      if (f.sortAt) place(f.sortAt);
    }
    chimneys.forEach(place);
    return {ground,props,chimneys,groundHeight:springGroundHeight};
  }
  return {ground,props,chimneys};
}

// Stagger visible clumps across the valley rather than repeating rows of
// vegetation. Keep the playable shoulders low enough to see a walking piglet.
function undergrowth(props,level,corridors) {
  const isForest=level.id===5, harvest=level.id===4;
  const open=[level.start,level.exit,...level.landmarks,...(level.clearings??[])];
  if(level.lookout)open.push(level.lookout);
  const garden=isForest || harvest || level.explore;
  const houses=scenery[level.id].cottages ?? [];
  const basin=level.basinSurface;
  for(let i=0;i<(garden?800:390);i++) {
    const seed=121+i*11.7;
    const x=-68+noise(seed)*1638,y=-35+noise(seed+1)*1084;
    const d=distanceToPath(x,y,corridors);
    if(d<39 || (basin && Math.hypot((x-basin.x)/148,(y-basin.y)/65)<1)) continue;
    if(houses.some(([u,v,r])=>Math.hypot(x-u,y-v)<r*.69))continue;
    const space=open.some(p=>Math.hypot(x-p.x,y-p.y)<(p.radius??level.clearingRadius??72)+13);
    if(space && d<64)continue;
    const n=noise(seed+4);
    if(garden && !space && d>94 && n<.17 && (isForest || (level.explore && y<475) || d>128)) {
      const size=43+noise(seed+6)*53;
      if(i%3===1)rhododendron(props,x,y,size,seed);
      else cedar(props,x,y,size,seed,pick(['#26584c','#326445','#37776a','#22514a'],seed+5));
      continue;
    }
    if(!space && d>74 && n>.89) {
      const size=5+noise(i)*13;
      boulder(props,x,y,size,seed,isForest?'#51695b':'#8d8260');
      boulder(props,x+size*.83,y+3,size*.71,seed+1,isForest?'#647648':'#9a9373');
    }
    const flowers=noise(seed+15)>.77;
    for (let k=0;k<(garden?4:2);k++) {
      const u=x+(noise(seed+26+k)-.5)*36,v=y+(noise(seed+51+k)-.5)*21;
      tuft(props,u,v,5+noise(seed+18+k)*(garden?12:8),seed+15*k,flowers);
    }
    // Little fans of split leaves and light-catching tips beneath the cedars.
    if(n<.68 && garden && d>49) {
      const root=point(x,y,-.25);
      for(let j=0;j<8;j++) {
        const a=j*2.39, span=7+noise(seed+j)*11;
        const dx=Math.cos(a)*span,dy=Math.sin(a)*span,h=4+noise(seed+j+4)*12;
        const mid=point(x+dx*.51,y+dy*.51,h);
        const tip=point(x+dx,y+dy,h*.48);
        const edge=point(x+dx*.5-dy*.28,y+dy*.5+dx*.28,h*.77);
        face(props,[root,mid,tip,edge],pick(isForest?['#438766','#6b9948','#9dad3c','#378366']:['#6e9234','#adba38','#78a453'],seed+j),0,[0,.6,1,.55]);
      }
    }
  }
  // Colored swaths of ripening grain in terraces outside the path network.
  if(harvest || level.id===2 || level.explore)for(const [a,b,y,rows,gap,bend] of scenery[level.id].fields) {
    for(let row=0;row<rows;row++)for(let x=a;x<b;x+=7) {
      const v=y+gap*row+Math.sin((x-a)/(b-a)*4.1+y)*bend*.7;
      if(distanceToPath(x,v,corridors)<74 || houses.some(([u,w,r])=>Math.hypot(x-u,v-w)<r*.72)) continue;
      const tip=point(x+3,v,12+noise(x+v)*11);
      face(props,[point(x-3,v,2),point(x+3,v+1,2),tip],row%2?'#e3ac35':'#d39a31',0,[0,0,1]);
      face(props,[tip,[tip[0]-2,v,tip[2]+4],[tip[0]+1,v,tip[2]+8],[tip[0]+3,v,tip[2]+4]],'#ffe479',0,[1,1,1,1]);
    }
  }
}
