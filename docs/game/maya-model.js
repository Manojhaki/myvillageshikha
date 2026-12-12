// Maya faces +y. Her flower, braid and notebook stay on her right (screen left
// from the front), as they do in the original Magar Maya cardboard cutout.
import { footPose } from './gait.js';
const TAU = Math.PI * 2;
const lerp = (a,b,t) => a+(b-a)*t;
const C = {
  skin:'#b9764e', skinLit:'#d89461', face:'#dc9966', blush:'#c8805d', lip:'#9e4d3e',
  hair:'#302924', hairShade:'#282421', hairLight:'#45362c', strand:'#5a4434',
  red:'#a73240', ruby:'#bc4149', wine:'#782c37', darkRed:'#84313a',
  gold:'#dbac59', goldLight:'#f4cd78', brass:'#a77538', green:'#38734f',
  skirt:'#32383a', shadowPleat:'#292d32', paper:'#e6cda1', leather:'#92643e',
};

const segments = n => Array.from({length:n},(_,i)=>i*TAU/n);
const outline = segments(14), pleats = segments(18);
function betweenPoints(a,b,t) { return a.map((v,i)=>lerp(v,b[i],t)); }

// Profiles are bottom to top, with a radius for x, depth for y and a y offset.
function section(profile,z) {
  const hi=profile.findIndex(p=>p[0]>=z);
  if(hi<=0) return (hi===0?profile[0]:profile.at(-1)).slice(1);
  const a=profile[hi-1],b=profile[hi],t=(z-a[0])/(b[0]-a[0]);
  return [lerp(a[1],b[1],t),lerp(a[2],b[2],t),lerp(a[3],b[3],t)];
}

function profileRing(row) {
  const [z,rx,ry,cy]=row;
  return outline.map(a=>[rx*Math.cos(a),cy+ry*Math.sin(a),z]);
}

function forwardSurface(profile,x,z) {
  const [rx,ry,cy]=section(profile,z);
  return cy+ry*Math.sqrt(Math.max(.025,1-(x/rx)**2));
}

// Raised ribbon following a rounded surface. Width is measured across the
// backbone in x/z, so diagonal locks and braid borders keep their thickness.
function ribbon(mesh,spine,front,shade,height=.22,at=p=>p) {
  const bands=spine.map(([x,z,width],i)=>{
    const a=spine[Math.max(0,i-1)], b=spine[Math.min(spine.length-1,i+1)];
    const dx=b[0]-a[0],dz=b[1]-a[1], length=Math.hypot(dx,dz)||1;
    const px=-dz/length*width,pz=dx/length*width;
    return [[x-px,z-pz,.05],[x,z,height],[x+px,z+pz,.05]].map(([u,v,rise])=>at([u,front(u,v)+rise,v]));
  });
  for(let i=1;i<bands.length;i++)for(let k=0;k<2;k++)
    mesh.face([bands[i-1][k],bands[i][k],bands[i][k+1],bands[i-1][k+1]],shade);
}

function cord(mesh,points,radius,shade,n=5) {
  for(let i=1;i<points.length;i++)mesh.taper(points[i-1],points[i],radius,radius,shade,{segments:n,caps:false});
}

function patch(mesh,center,rim,shade) {
  for(let i=0;i<rim.length;i++)mesh.face([center,rim[i],rim[(i+1)%rim.length]],shade);
}

const headProfile=[
  [42.8,1.7,2,1],[43.65,3.8,3.3,.76],[45.15,6.08,4.82,.56],
  [47.3,7.57,5.71,.45],[49.9,8.2,6.29,.23],[52.6,8.2,6.35,.15],
  [55.4,7.7,5.97,.08],[57.5,6.37,5.03,0],[59.05,4.03,3.51,-.1],[59.7,1.5,1.46,-.1],
];
const faceY=(x,z)=>forwardSurface(headProfile,x,z);

function eyes(mesh,head,side,gaze,opening) {
  const cx=side*3.28,cz=50.65;
  const ey=(x,z,lift=.22)=>{
    const h=cz+(z-cz)*opening;
    return head([x,faceY(x,h)+lift,h]);
  };
  // On a curved cheek the outer corner recedes towards the temple.
  const rim=[[-2.04,.01],[-1.52,.85],[-.63,1.43],[.47,1.51],
    [1.38,1.14],[2.08,.40],[1.76,-.40],[.98,-.98],[-.05,-1.19],[-1.23,-.79]];
  const outline=rim.map(([u,v])=>ey(cx+side*u,cz+v+u*.055,.18));
  patch(mesh,ey(cx,cz,.33),outline,'#f9e8c8');
  // Conform the iris and glints to the same eye surface instead of attaching
  // spherical eyeballs to the head.
  const irisX=cx+gaze, irisZ=cz+.05;
  function eyeDisk(dx,dz,rx,rz,lift,shade,n) {
    const x=irisX+dx,z=irisZ+dz;
    const contour=segments(n).map(a=>ey(x+rx*Math.cos(a),z+rz*Math.sin(a),lift));
    patch(mesh,ey(x,z,lift+.11),contour,shade);
  }
  eyeDisk(0,.02,1.26,1.24,.60,'#71503b',12);
  eyeDisk(0,.12,.83,.93,.84,'#302822',10);
  eyeDisk(-.32,.52,.32,.35,1.10,'#fff3d4',8);
  eyeDisk(.40,-.39,.16,.16,1.05,'#f1c992',6);
  const lash=rim.slice(0,6).map(([u,v],i)=>[cx+side*u,cz+(v+u*.055)*opening,[.055,.115,.17,.17,.16,.075][i]]);
  lash.push([cx+side*2.29,cz+.66*opening,.025]);
  ribbon(mesh,lash,(x,z)=>faceY(x,z)+.32,'#413027',.18,head);
  const brow=[[-1.73,.08,.10],[-.94,.46,.26],[.02,.57,.31],[1.0,.44,.24],[1.87,.03,.055]]
    .map(([u,v,w])=>[cx+side*u,53.13+v,w]);
  ribbon(mesh,brow,(x,z)=>faceY(x,z)+.12,C.hair,.2,head);
  const cheekX=side*5.25,cheekZ=47.65;
  const cheekRim=segments(10).map(a=>ey(cheekX+Math.cos(a)*1.19,cheekZ+Math.sin(a)*.57,.09));
  patch(mesh,ey(cheekX,cheekZ,.13),cheekRim,'#ce8760');
}

function hair(mesh,head,bob,phase,stride) {
  const scalpR=8.96,scalpD=7.27,scalpZ=52.15,scalpH=8.61;
  // A continuous cap has a high asymmetric forehead and a low rounded nape.
  const hairEnd=a=>{
    const forward=Math.sin(a),side=Math.cos(a);
    const front=Math.max(0,forward);
    return 46.45+9.1*front**1.52+side*front*1.62;
  };
  const at=(a,t)=>{
    const until=Math.acos((hairEnd(a)-scalpZ)/scalpH),angle=lerp(until,.072,t);
    return head([scalpR*Math.sin(angle)*Math.cos(a),-.17+scalpD*Math.sin(angle)*Math.sin(a),scalpZ+scalpH*Math.cos(angle)]);
  };
  const angles=segments(16);
  mesh.rings([0,.27,.54,.81,1].map(t=>angles.map(a=>at(a,t))),C.hairShade,{caps:true,smooth:true});
  const hairY=(x,z)=>-.16+scalpD*Math.sqrt(Math.max(.025,1-(x/scalpR)**2-((z-scalpZ)/scalpH)**2));
  const locks=[
    [[1.35,59.45,.25],[-.1,59.2,1.03],[-2.67,58.3,1.28],[-5.05,56.55,1.12],[-6.64,54.38,.81],[-7.39,52.3,.14]],
    [[.7,59.62,.24],[-1.7,59.17,.62],[-4.21,58.0,.87],[-6.42,56.12,.8],[-7.66,54.1,.43],[-8.14,51.85,.09]],
    [[1.56,59.3,.30],[3.42,58.75,.91],[5.41,57.17,1.03],[6.96,55,.73],[7.65,52.8,.13]],
    [[2.15,59.67,.14],[4.25,58.9,.44],[6.39,57.04,.56],[7.82,54.8,.32],[8.10,52.7,.06]],
  ];
  locks.forEach((s,i)=>ribbon(mesh,s,(x,z)=>hairY(x,z)+.1,i%2?C.hairLight:'#3c3028',.53,head));
  ribbon(mesh,[[1.0,58.8,.12],[-.03,57.93,.57],[-1.45,57.12,.66],[-2.31,56.01,.33],[-3.14,55.31,.035]],
    (x,z)=>hairY(x,z)+.4,C.hairLight,.28,head);
  ribbon(mesh,[[1.36,59.26,.07],[.9,58.55,.13],[.32,57.78,.06]],
    (x,z)=>hairY(x,z)+.19,'#986c4c',.13,head);
  // Sweep a few bands over the rear volume, where the walking player sees the parting.
  for(let i=0;i<5;i++) {
    const endAngle=Math.PI+.32+i*.61;
    const strip=(t,w)=>{
      const a=lerp(endAngle-.39,endAngle+.38,t)+.25*Math.sin(t*Math.PI);
      return at(a+w,t);
    };
    const stops=[.09,.31,.55,.79,.91];
    for(let j=1;j<stops.length;j++) {
      const a=stops[j-1],b=stops[j],wide=(i%2?.027:.018)*Math.sin((a+.07)*Math.PI);
      // The head moves with these bevels; inflate around the moving head center.
      const raised=p=>[p[0]*1.018,p[1]*1.018,p[2]+.105];
      mesh.face([strip(a,-wide),strip(b,-wide),strip(b,wide),strip(a,wide)].map(raised),
        i%2?'#3d332e':'#42372e');
    }
  }
  const start=head([-6.17,-2.1,48.25]),end=[-4.71,4.66,34.1+bob];
  const sway=Math.sin(phase)*stride, cross=segments(5);
  for(const phaseShift of [0,Math.PI]) {
    const rings=Array.from({length:13},(_,i)=>{
      const t=1-i/12,angle=t*Math.PI*4.8+phaseShift;
      const size=lerp(1.52,.78,t), braid=lerp(.89,.49,t);
      const spineX=lerp(start[0],end[0],t)-1.58*Math.sin(t*Math.PI)+sway*t*.46;
      const spineY=lerp(start[1],end[1],t)+Math.sin(t*Math.PI)*1.52;
      const z=lerp(start[2],end[2],t);
      return cross.map(a=>[spineX+braid*Math.cos(angle)+size*Math.cos(a),
        spineY+braid*.77*Math.sin(angle)+size*.83*Math.sin(a),z]);
    });
    mesh.rings(rings,phaseShift?C.hairLight:C.hair,{caps:false});
  }
  const [bx,by,bz]=end;
  mesh.taper([bx+sway*.48,by,bz-.42],[bx+sway*.51,by+.13,bz-1.08],.91,.89,C.gold,{segments:7});
  mesh.taper([bx+sway*.51,by+.13,bz-1.08],[bx-.18+sway*.63,by+.45,bz-2.8],.79,.16,C.hairLight,{segments:7});
}

export function portrait(mesh,bob,pose,gait,headdress) {
  const glance=pose.sketching ? -.13 : Math.sin(pose.time*.61)*.055+gait*.032;
  const gesture=pose.reduced?0:Math.sin(pose.pulse*Math.PI);
  const pitch=pose.sketching ? -.19 : .065+Math.sin(pose.time*.89)*.021+
    gesture*(pose.hero==='aama' ? .14:-.10)+.025*pose.stride*Math.sin(pose.phase*2);
  const blink=(pose.time+(pose.hero==='aama'?1.4:pose.hero==='bhumi' ? .9:0))%4.37;
  const opening=pose.reduced?1:.06+.94*Math.min(1,Math.abs(blink-3.28)/.095);
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cs=Math.cos(glance),ss=Math.sin(glance);
  const head=([x,y,z])=>{
    const dy=y*cp-(z-43)*sp, dz=y*sp+(z-43)*cp;
    return [x*cs-dy*ss,x*ss+dy*cs,41.62+dz+bob];
  };
  const orb=(p,r,c,opts={})=>mesh.ellipsoid(head(p),r,c,{segments:7,rings:4,...opts,tilt:pitch+(opts.tilt||0),yaw:glance+(opts.yaw||0)});
  mesh.taper([0,.15,39.1+bob],[0,.36,43.65+bob],2.16,2.30,C.skinLit,{segments:9,caps:false});
  mesh.rings(headProfile.map(row=>profileRing(row).map(head)),C.face,{caps:true,smooth:true});
  for(const side of [-1,1]) {
    orb([side*7.77,.45,48.83],[1.37,1.69,2.24],C.skinLit);
    const inner=segments(8).map(a=>head([side*(8.27+.53*Math.cos(a)),1.56+.18*Math.cos(a),48.9+.96*Math.sin(a)]));
    patch(mesh,head([side*8.3,1.84,48.9]),inner,'#bc7851');
    eyes(mesh,head,side,pose.sketching ? -.19 : .055*Math.sin(pose.time*.7),opening);
    if (pose.hero === 'mukunda') continue;
    const swing=pose.stride*Math.sin(pose.phase-.45)*.36, x=side*8.11+swing;
    orb([side*8.15,1.08,47.67],[.49,.55,.54],C.goldLight,{segments:5,rings:3});
    mesh.taper(head([side*8.15,1.08,47.49]),head([x,1.13,46.5]),.18,.2,C.brass,{segments:4,caps:false});
    const gem=[[-.76,.03],[-.47,-.72],[0,-.92],[.47,-.72],[.76,.03],[.36,.56],[0,1.09],[-.36,.56]]
      .map(([u,v])=>head([x+u,1.23,45.97+v]));
    patch(mesh,head([x,1.72,45.86]),gem,C.goldLight);
    patch(mesh,head([x,.80,45.86]),[...gem].reverse(),C.gold);
  }
  orb([0,6.10,49.15],[.75,.72,1.30],C.face,{segments:8,rings:4,tilt:-.13});
  orb([.06,6.50,48.59],[.92,.88,.60],'#e3a16a',{segments:8,rings:4});
  const mouth=[[-2.07,46.57,.055],[-1.27,46.15,.115],[-.28,45.99,.14],[.76,46.08,.13],[1.56,46.35,.10],[2.05,46.75,.035]];
  ribbon(mesh,mouth,(x,z)=>faceY(x,z)+.12,C.lip,.12,head);
  ribbon(mesh,[[-.70,45.9,.025],[0,45.82,.08],[.71,45.94,.025]],(x,z)=>faceY(x,z)+.17,'#e6a074',.08,head);
  if (headdress) return headdress(mesh,head,orb,pose,gait);
  hair(mesh,head,bob,pose.phase,pose.stride);
  // Five individual warm-red petals curl around a saffron center.
  const flower=[-7.79,3.98,53.14];
  const flowerPoint=(u,v,d)=>head([flower[0]+u*.79-d*.61,flower[1]+u*.61+d*.79,flower[2]+v]);
  for(let i=0;i<5;i++) {
    const a=i*TAU/5+.21,dx=Math.cos(a),dz=Math.sin(a);
    const contour=[[.15,.04],[.80,-.67],[1.77,-.70],[2.13,-.23],[2.04,.44],[1.51,.78],[.79,.63]]
      .map(([r,v])=>flowerPoint(dx*r-dz*v,dz*r+dx*v,.16*Math.abs(v)));
    patch(mesh,flowerPoint(dx*1.16,dz*1.16,.47),contour,i%2?'#c83e4b':'#da5158');
    patch(mesh,flowerPoint(dx*1.04,dz*1.04,-.27),[...contour].reverse(),'#9f3341');
  }
  orb([flower[0]-.14,flower[1]+.49,flower[2]],[.54,.49,.53],C.goldLight,{segments:6,rings:3});
}

const bodice=[
  [26,5.52,3.52,-.12],[29.4,5.04,3.33,0],[33.4,5.37,3.76,.12],
  [36.8,6.23,3.82,.03],[38.72,6.83,3.15,-.13],[40.25,3.47,2.55,0],
];

function clothes(mesh,pose,bob,gait) {
  const front=(x,z)=>forwardSurface(bodice,x,z);
  const at=([x,y,z])=>[x,y,z+bob];
  mesh.rings(bodice.map(r=>profileRing(r).map(at)),C.red,{caps:false});
  // Soft knife pleats open at the hem and come together at the waistband.
  const skirtPoint=(a,z,extra=0)=>{
    const t=Math.min(1,Math.max(0,(28.7-z)/23));
    const fold=.3*Math.cos(a*9)*t**.82;
    const spread=t*(1+.14*(1-t));
    const rx=lerp(5.23,10.70,spread)+fold+extra;
    const ry=lerp(3.37,7.12,spread)+fold*.74+extra;
    const hemShift=(pose.stride*.23*Math.sin(pose.phase*2+a)+.12*Math.sin(3*a))*t;
    return [Math.cos(a)*rx-gait*.27*t,Math.sin(a)*ry-.09+gait*.48*t,
      z+bob*(1-.5*t)+hemShift];
  };
  const skirtRings=[5.7,12.6,20.8,28.7].map(z=>pleats.map(a=>skirtPoint(a,z)));
  mesh.rings(skirtRings,C.skirt,{caps:false,smooth:false});
  mesh.face([...skirtRings[0]].reverse(),C.shadowPleat);
  function hemBand(lo,hi,shade) {
    mesh.rings([lo,hi].map(z=>pleats.map(a=>skirtPoint(a,z,.09))),shade,{caps:false,smooth:false});
  }
  hemBand(5.85,6.52,C.ruby); hemBand(6.55,7.06,C.gold);
  hemBand(10.1,10.74,C.gold); hemBand(10.75,11.17,C.ruby);
  for(const a of segments(12)) {
    mesh.face([skirtPoint(a-.073,8.55,.16),skirtPoint(a,9.47,.16),
      skirtPoint(a+.073,8.55,.16),skirtPoint(a,7.64,.16)],C.gold);
  }
  const wrapEnd=a=>21.1+5.5*Math.cos(a)+1.64*(1-Math.sin(a))+.75*Math.cos(2*a);
  const wrapPoint=(a,z,lift=0)=>{
    if(z>28.4) {
      const [rx,ry,cy]=section(bodice,z);
      return [(rx+.34+lift)*Math.cos(a),(ry+.34+lift)*Math.sin(a)+cy,z+bob];
    }
    return skirtPoint(a,z,.43+lift);
  };
  const angles=segments(16);
  mesh.rings([0,.52,1].map(t=>angles.map(a=>wrapPoint(a,lerp(wrapEnd(a),30.2,t)))),C.ruby,{caps:false});
  for(const [lo,hi,shade] of [[0,.37,C.goldLight],[.72,1.0,C.gold]]) {
    mesh.rings([lo,hi].map(t=>angles.map(a=>wrapPoint(a,wrapEnd(a)+t,.18))),shade,{caps:false});
  }
  for(const a of segments(16)) {
    const z=wrapEnd(a)+1.66;
    mesh.face([wrapPoint(a-.044,z,.15),wrapPoint(a+.014,z+.62,.15),
      wrapPoint(a+.065,z+.86,.15),wrapPoint(a+.032,z+.30,.15)],C.gold);
    mesh.face([wrapPoint(a-.045,z+.13,.17),wrapPoint(a-.071,z+.55,.17),
      wrapPoint(a-.064,z+.90,.17),wrapPoint(a-.019,z+.61,.17)],C.gold);
  }
  // A gold-woven shawl crosses the crimson blouse and continues over her back.
  const sash=[[4.68,39.28,.64],[4.14,37.62,1.13],[2.58,35.8,1.16],[.31,33.24,1.18],
    [-2.31,30.66,.99],[-4.64,28.59,.26]];
  ribbon(mesh,sash,(x,z)=>front(x,z)+.29,C.wine,.36,at);
  ribbon(mesh,sash.map(([x,z,w])=>[x+w*.56,z-w*.26,w*.14]),(x,z)=>front(x,z)+.6,C.gold,.10,at);
  for(const side of [-1,1]) {
    const collar=[[side*2.31,40.18],[side*2.83,39.53],[side*2.22,38.45],[side*.05,36.61]];
    ribbon(mesh,collar.map(([x,z])=>[x,z,.18]),(x,z)=>front(x,z)+.13,C.goldLight,.16,at);
  }
  const neckPanel=[[-2.49,40.16],[2.49,40.16],[1.8,38.83],[0,37.23],[-1.8,38.83]];
  patch(mesh,at([0,front(0,39)+.12,39]),neckPanel.map(([x,z])=>at([x,front(x,z)+.10,z])),C.skinLit);
  // The necklaces hang clear of the crossing drape.
  const chain=[[-2.46,40.13],[-3.04,38.23],[-2.90,36.36],[-2.18,34.52],[-1.14,33.26],
    [0,32.80],[1.16,33.27],[2.19,34.54],[2.92,36.37],[3.02,38.22],[2.48,40.13]];
  const goldPoints=chain.map(([x,z])=>at([x,front(x,z)+.97,z]));
  ribbon(mesh,chain.map(([x,z])=>[x,z,.14]),(x,z)=>front(x,z)+.82,C.brass,.17,at);
  for(let i=1;i<goldPoints.length-1;i++) {
    const [x,y,z]=goldPoints[i],r=(i===5?.62:.46);
    const rim=segments(6).map(a=>[x+r*Math.cos(a),y+.11,z+r*1.11*Math.sin(a)]);
    patch(mesh,[x,y+.46,z],rim,i%2?C.gold:C.goldLight);
  }
  const greenLine=chain.map(([x,z])=>{
    const v=z+.90*(1-Math.min(1,Math.abs(x)/3));
    return [x*.77,v,.17];
  });
  ribbon(mesh,greenLine,(x,z)=>front(x,z)+.62,C.green,.22,at);
  // The back has the corresponding woven red panel crossing the shoulder blades.
  ribbon(mesh,sash,(x,z)=>-front(x,z)-.32,C.wine,-.35,at);
  ribbon(mesh,sash.map(([x,z,w])=>[x+w*.62,z-w*.32,w*.13]),(x,z)=>-front(x,z)-.58,C.gold,-.12,at);
}

function sandals(mesh,side,phase,stride) {
  const {y:advance,lift,tilt}=footPose(phase,side,stride,'maya');
  const x=side*3.47, y=.64+advance, z=lift;
  const ankle=[x,y-.55,1.93+z];
  const knee=[x*.87,1.13+advance*.43+lift*.91,11.1+lift*.37];
  mesh.taper(ankle,knee,1.23,1.52,C.skinLit,{segments:7,caps:false});
  const foot=(hz,rx,ry,cy)=>segments(8).map(a=>[x+rx*Math.cos(a),
    y+cy+ry*Math.sin(a),z+hz+tilt*ry*Math.sin(a)]);
  mesh.rings([foot(.15,1.97,3.39,.5),foot(.89,1.94,3.43,.50)],'#6e4d36');
  mesh.ellipsoid([x,y+.55,z+1.65],[1.78,2.96,1.13],C.skinLit,{segments:8,rings:4,tilt:tilt-.08});
  const bridge=t=>[x+(t-.5)*3.42,y+1.44+Math.abs(t-.5)*.23,
    z+1.37+1.48*Math.sin(t*Math.PI)];
  const sandalBand=(points,shade)=>{
    for(let j=1;j<points.length;j++) {
      const a=points[j-1],b=points[j];
      mesh.face([[a[0],a[1]-.27,a[2]+.06],[b[0],b[1]-.27,b[2]+.06],
        [b[0],b[1]+.27,b[2]+.06],[a[0],a[1]+.27,a[2]+.06]],shade);
    }
  };
  sandalBand([0,.28,.52,.74,1].map(bridge),'#916e43');
  sandalBand([[x-1.55,y+.6,z+1.46],[x-1.39,y-1.22,z+2.20],[x,y-2.15,z+2.37],
    [x+1.41,y-1.15,z+2.13],[x+1.54,y+.53,z+1.49]],'#8e673e');
}

// A leather hardback with an ochre village spiral pressed into its cover.
function journal(mesh,open,bob) {
  if(open) {
    const book=(u,v,rise=0)=>[u,6.98+v,29.18+bob+.46*v+Math.abs(u)*.17+rise];
    for(const side of [-1,1]) {
      const sidePage=(z,size)=>[book(side*.03,-2.9,z),book(side*size,-2.7,z),
        book(side*(size-.2),3.02,z),book(side*.03,3.06,z)];
      mesh.face(sidePage(-.28,5.35),C.leather);
      mesh.face(sidePage(0,5.1),side===1?'#e7d2a5':'#ebd8b1');
      for(let i=0;i<3;i++) {
        const u=side*(1+i*.53),v=.24+i*.36;
        mesh.face([book(u,v,.058),book(u+side*1.38,v+.38,.058),
          book(u+side*1.35,v+.46,.058),book(u,v+.13,.058)],'#b29b76');
      }
    }
    cord(mesh,[book(0,-2.92,.04),book(0,3.06,.04)],.11,C.leather,4);
    return;
  }
  const cx=-3.98, cy=4.91, cz=30.71+bob;
  const p=(u,v,w)=>[cx+u*.951+w*.308,cy+v+w*.025,cz-u*.308+w*.951];
  const rect=(v,rx,rz)=>[p(-rx,v,-rz),p(rx,v,-rz),p(rx,v,rz),p(-rx,v,rz)];
  const back=rect(-.61,2.63,4.25),pages=rect(.30,2.49,4.03),cover=rect(.52,2.63,4.25);
  mesh.face(back,C.leather);
  for(let i=0;i<4;i++)mesh.face([back[i],back[(i+1)%4],pages[(i+1)%4],pages[i]],C.paper);
  mesh.face(cover,C.leather);
  mesh.face([p(-2.65,-.67,-4.23),p(-2.65,.56,-4.23),p(-2.65,.56,4.23),p(-2.65,-.67,4.23)],'#6f4f37');
  const spiral=Array.from({length:12},(_,i)=>{
    const t=i/11,a=t*Math.PI*2.56,r=.10+1.36*t;
    return [-.08,.08].map(off=>p((r+off)*Math.cos(a)+.2,.65,(r+off)*Math.sin(a)+.18));
  });
  for(let i=1;i<spiral.length;i++)mesh.face([spiral[i-1][0],spiral[i][0],spiral[i][1],spiral[i-1][1]],'#694c35');
}

export function lantern(mesh,grip,swing,pulse) {
  const tilt=swing*.097+Math.sin(pulse*Math.PI)*.04;
  const pl=(u,v,z)=>[grip[0]+u+Math.sin(tilt)*z,grip[1]+v+swing*.06*z,grip[2]+z];
  const ring=(z,rx,ry)=>segments(6).map(a=>pl(rx*Math.cos(a),ry*Math.sin(a),z));
  mesh.rings([ring(-9.98,2.08,1.63),ring(-9.61,2.62,1.97),ring(-8.98,2.18,1.7)],'#95703e',{smooth:false});
  const panes=[ring(-9.01,1.78,1.50),ring(-7.32,2.11,1.67),ring(-5.05,1.72,1.42)];
  mesh.rings(panes,pulse>.2?'#ffe19a':'#ffc875',{caps:false});
  mesh.rings([ring(-5.17,2.13,1.72),ring(-4.88,2.56,1.94),ring(-3.84,1.33,1.06),
    ring(-3.48,.83,.72)],'#a77d44',{smooth:false});
  for(let i=0;i<6;i+=2) {
    cord(mesh,[panes[0][i],panes[1][i],panes[2][i]],.185,'#96683a',4);
  }
  const hook=[[-1.57,-4.43],[-1.57,-2.21],[-1.11,-.92],[0,-.51],[1.11,-.92],[1.57,-2.21],[1.57,-4.43]];
  cord(mesh,hook.map(([x,z])=>pl(x,0,z)),.235,'#b58c50',4);
  mesh.lamp(pl(0,0,-7.05));
}

function arms(mesh,pose,bob,gait) {
  const at=([x,y,z])=>[x,y,z+bob];
  // The book arm stays folded while the lantern arm counter-swings the legs.
  for(const side of [-1,1]) {
    const bookSide=side<0, active=pose.sketching;
    const shoulder=at([side*6.04,-.22,37.95]);
    const elbow=at(bookSide?[-7.76,1.41,30.59]:active?[7.72,2.41,31.15]:[8.14,.86-gait*1.63,30.34]);
    const hand=at(bookSide?(active?[-4.82,6.8,28.47]:[-4.70,5.56,28.89]):
      active?[3.23+.40*Math.sin(pose.time*3.0),7.50,32.02]:[9.13,2.07-gait*2.89,23.17+pose.pulse*1.61]);
    const cuff=betweenPoints(elbow,hand,.81);
    mesh.ellipsoid(shoulder,[2.15,2.04,1.82],C.red,{segments:6,rings:3});
    mesh.taper(shoulder,elbow,2.15,1.62,C.red,{segments:9,caps:false});
    mesh.ellipsoid(elbow,[1.64,1.64,1.66],C.red,{segments:6,rings:3});
    mesh.taper(elbow,cuff,1.61,1.72,C.ruby,{segments:8,caps:false});
    mesh.taper(betweenPoints(elbow,cuff,.80),betweenPoints(elbow,cuff,.85),1.75,1.75,C.gold,{segments:8,caps:false});
    mesh.taper(betweenPoints(elbow,cuff,.95),cuff,1.76,1.75,C.goldLight,{segments:8,caps:false});
    mesh.taper(cuff,hand,1.12,.99,C.skinLit,{segments:7,caps:false});
    mesh.ellipsoid(hand,bookSide||active?[1.27,.91,1.05]:[1.04,.9,1.35],C.skinLit,{segments:7,rings:3});
    mesh.ellipsoid([hand[0]-side*.70,hand[1]+.48,hand[2]+.12],[.50,.49,.79],C.face,{segments:5,rings:3,roll:-side*.45});
    if(bookSide)continue;
    if(active) {
      const tip=[hand[0]-.91,hand[1]+1.15,hand[2]-2.0],top=[hand[0]+1.15,hand[1]-.70,hand[2]+2.84];
      mesh.taper(tip,betweenPoints(tip,top,.12),.03,.20,'#5e4838',{segments:5});
      mesh.taper(betweenPoints(tip,top,.12),top,.20,.22,'#c59a5b',{segments:5});
    } else lantern(mesh,hand,-Math.cos(pose.phase-.24)*pose.stride,pose.pulse);
  }
}

export function buildMaya(mesh,pose) {
  if(pose.reduced)pose={...pose,phase:0,stride:0,time:0};
  const gait=Math.cos(pose.phase+.54)*pose.stride;
  const bob=pose.stride*(.58-.83*Math.cos(2*pose.phase-1.42))+Math.sin(pose.time*1.85)*.13;
  sandals(mesh,-1,pose.phase,pose.stride); sandals(mesh,1,pose.phase,pose.stride);
  clothes(mesh,pose,bob,gait);
  journal(mesh,pose.sketching,bob);
  arms(mesh,pose,bob,gait);
  portrait(mesh,bob,pose,gait);
}
