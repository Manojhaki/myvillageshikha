// These are the three foxes from Maya's trail: russet coats, four dark socks,
// warm paper-white ruffs and a broad, pale brush at the end of each tail.
const coats = [
  { fur:'#cf793d', crown:'#d98745', flank:'#c5743c', inner:'#eed4a5', cream:'#fae8be', sock:'#51382e' },
  { fur:'#d97436', crown:'#df8540', flank:'#c96634', inner:'#f4d6aa', cream:'#fff0c9', sock:'#50342b' },
  { fur:'#bc6739', crown:'#cc7741', flank:'#a85e38', inner:'#e4c99f', cream:'#efdfbd', sock:'#513931' },
];
const circle = Math.PI*2;
const mix = (a,b,t) => a+(b-a)*t;
const clamp = x => Math.min(1,Math.max(0,x));
const identity = p => p;

// Cross-sections progressing toward +y; the negative sine keeps their normals outward.
function sections(mesh, profiles, color, segments, transform=identity) {
  const rings = profiles.map(([y,z,rx,rz]) => Array.from({length:segments},(_,i) => {
    const a = i*circle/segments;
    return transform([rx*Math.cos(a),y,z-rz*Math.sin(a)]);
  }));
  mesh.rings(rings,color);
}

function brush(mesh, p, standing, gait, bob, coat) {
  const side = p.place === 1 ? -1 : 1;
  const resting = [[0,-6.5,8],[2.1,-9.1,6.8],[5.7,-11,6.4],[8.8,-10.8,7.8],
    [11.1,-9.3,10.3],[12.1,-7.2,12.9],[12.3,-5.4,15.2],[11.6,-4,17.3]];
  const extended = [[0,-6.8,10.2],[.9,-9.6,10.1],[2.1,-12.9,10.6],[3.2,-16.1,11.8],
    [4.7,-19,13.3],[6.3,-21.3,14.8],[7.5,-22.4,16.3],[8.6,-23.4,17.6]];
  const radii = [1.5,2.6,3.8,4.15,3.95,3.43,2.20,.12];
  const points = resting.map((a,i) => {
    const b=extended[i], weight=i/(resting.length-1);
    const wag = Math.sin(p.time*1.5-weight*.9+p.place)*.85 + Math.sin(p.phase-weight)*gait*1.3;
    return [side*mix(a[0],b[0],standing)+wag*weight*weight,
      mix(a[1],b[1],standing),mix(a[2],b[2],standing)+bob*(1-weight)+p.listen*weight*1.3];
  });
  const n = mesh.detail < .75 ? 8 : 10;
  const rings = points.map((point,j) => {
    const before=points[Math.max(0,j-1)], after=points[Math.min(j+1,points.length-1)];
    const v=after.map((value,k)=>value-before[k]), length=Math.hypot(...v);
    const [x,y,z]=v.map(value=>value/length), horizontal=Math.hypot(x,y);
    const nx=-y/horizontal,ny=x/horizontal;
    return Array.from({length:n},(_,i)=>{
      const a=i*circle/n,c=radii[j]*Math.cos(a),s=radii[j]*.92*Math.sin(a);
      // A gently notched shared edge gives the white tip its characteristic blaze.
      const fringe=j===5?(i%2 ? -.85 : .69):0;
      return [point[0]+nx*c-z*ny*s+x*fringe,point[1]+ny*c+z*nx*s+y*fringe,
        point[2]+horizontal*s+z*fringe];
    });
  });
  // The guard hairs lighten ahead of the pale tip. Two staggered edges keep
  // the sunlit tuft soft even when it occupies only a few screen pixels.
  const amber = rings[4].map((point,i)=>point.map((v,axis)=>
    mix(v,rings[5][i][axis],i%2 ? .47 : .67)));
  mesh.rings([...rings.slice(0,5),amber],coat.flank,{caps:false});
  mesh.rings([amber,rings[5]],p.place===2?'#cb9669':'#ddaa72',{caps:false});
  mesh.rings(rings.slice(5),coat.cream);
}

function legs(mesh, p, standing, gait, bob, coat) {
  for (const side of [-1,1]) for (const front of [false,true]) {
    // Opposing diagonals swing together in a trot. The planted half-cycle
    // stays on the ground; the other folds through the knee and lifts.
    const angle=p.phase+((side>0)===front ? 0 : Math.PI);
    const swing=Math.cos(angle)*gait, lift=Math.max(0,Math.sin(angle))*gait*2.25;
    const x=side*(front?2.64:3.85), hipY=front?3.2:-5.35;
    const footY=(front ? 4.75 : mix(-2.7,-6.1,standing))+swing*2.85;
    const paw=[x,footY+.66,1.08+lift];
    if (front) {
      const elbow=[x,3.2+swing*.75,5.08+bob+lift*.37];
      const ankle=[x,footY-.1,2.25+lift];
      mesh.taper([x,hipY,12.8+bob],elbow,1.85,1.44,coat.fur,{segments:7,caps:false});
      mesh.taper(elbow,ankle,1.45,1.12,coat.sock,{segments:7,caps:false});
    } else {
      const knee=[x,-3.8+swing*.65,6.1+bob*.42+lift*.34];
      const hock=[x,footY-1.65,3.0+lift*.71];
      mesh.ellipsoid([x*.9,hipY,7.4+standing*1.65+bob],[2.6,3.5,4.35],
        coat.flank,{segments:8,rings:4,tilt:-.29});
      mesh.taper(knee,hock,1.65,1.03,coat.flank,{segments:6,caps:false});
      mesh.taper(hock,[x,footY,1.3+lift],1.04,.85,coat.sock,{segments:6,caps:false});
    }
    mesh.ellipsoid(paw,[1.7,2.13,1.1],coat.sock,{segments:8,rings:3});
  }
}

function chest(mesh, standing, bob, coat) {
  const outline=[[-3.9,4.1,15.3],[-4.12,4.5,13.25],[-3.03,5,12.1],[-3.2,4.9,10.9],
    [-1.88,5.13,11.36],[-1.8,5.17,9.85],[-.92,5.36,10.17],[0,5.12,8.05],
    [1.28,5.39,10.45],[2.0,5.17,9.94],[2.92,4.96,12.04],[3.73,4.6,11.83],[4.05,4.3,14.53]];
  const tip=point=>[point[0],point[1]+standing*.65,point[2]+bob];
  const middle=tip([0,5.99,13.37]);
  outline.forEach((a,i)=>mesh.face([middle,tip(a),tip(outline[(i+1)%outline.length])],coat.cream));
}

function ear(mesh, side, transform, listen, shy, place, coat) {
  const alert=listen*(side===1?.87:1);
  const splay=(place===1?1.47:.85) + shy*1.65 - alert*.8;
  function vertex(u,forward,z) {
    const flex=z/8;
    return transform([side*(4.26+u*1.25+splay*flex),-1.15+forward-u*.31+(.87*alert-2.4*shy)*flex,
      2.43+z*(1-.17*shy)+alert*.13]);
  }
  const shape=[[-2.4,.06,0],[-2.21,.19,2.08],[-1.56,.23,4.03],[.34,.05,8.17],
    [.64,.02,8.70],[.91,.03,8.56],[1.63,.1,7.04],[2.52,.12,4.02],[2.68,.13,2.04],[2.21,.16,.21]];
  const front=shape.map(([u,y,z])=>vertex(u,y+.27,z));
  const rim=shape.map(([u,y,z])=>vertex(u,y-1.32+.07*z,z));
  for(let i=0;i<front.length;i++) {
    const next=(i+1)%front.length;
    mesh.face([front[i],front[next],rim[next],rim[i]],i===4?'#714934':coat.flank);
  }
  const shoulder=shape.map(([u,y,z])=>vertex(.20+u*.72,y-1.86+.07*z,1.16+z*.70));
  const back=vertex(.15,-2.11,3.45);
  mesh.rings([rim,shoulder],coat.flank,{caps:false});
  shoulder.forEach((a,i)=>mesh.face([shoulder[(i+1)%shoulder.length],a,back],coat.flank));
  const ridge=vertex(.28,.91,2.91);
  front.forEach((a,i)=>mesh.face([a,front[(i+1)%front.length],ridge],coat.crown));
  const lining=[[-1.7,.84,1.42],[-1.18,.9,3.66],[.55,.43,7.39],[1.46,.7,4.28],
    [1.82,.74,2.00],[.66,.99,2.43],[.82,1.01,1.69],[-.2,1.04,2.16]];
  const pale=vertex(.17,1.13,3.29);
  const inner=lining.map(point=>vertex(...point));
  inner.forEach((a,i)=>mesh.face([a,inner[(i+1)%inner.length],pale],coat.inner));
}

function eye(mesh, side, transform, listen, coat) {
  // The orbit faces out as well as forward, keeping an eye readable in profile.
  const nx=side*.57, ny=.82, up=.18;
  const point=(u,v,bump)=>transform([side*3.83+u*1.10*ny+nx*(bump-v*up),
    4.04-u*1.10*nx+ny*(bump-v*up),1.27+v*1.10+up*bump]);
  function oval(u,v,width,height,bump,count) {
    return Array.from({length:count},(_,i)=>{
      const a=i*circle/count;
      return point(u+width*Math.cos(a),v+height*Math.sin(a),bump);
    });
  }
  const n=mesh.detail<.75?7:10;
  const base=oval(0,0,1.8,1.98,0,n),lip=oval(0,0,1.72,1.89,.30,n);
  mesh.rings([base,lip],'#593c2d',{caps:false});
  mesh.face(lip,'#fff0cc');
  const gaze=-side*(.12+listen*.15);
  mesh.face(oval(gaze,.11,1.32,1.64,.35,n),'#a16935');
  mesh.face(oval(gaze-side*.045,.20,1.07,1.39,.41,n),'#2d2520');
  mesh.face(oval(gaze-.39,.82,.37,.42,.45,7),'#fff9df');
  // Short, tapered brow reflects the same inquisitive expression as the paper artwork.
  mesh.face([point(-1.28,2.40,.03),point(-.17,2.79,.07),point(1.24,2.49,.02),
    point(.39,2.89,.02),point(-.48,2.98,.01)],coat.sock);
}

function cheek(mesh, side, toHead, coat) {
  // A tapered cream cheek with cut-fur corners, wrapped from jaw to muzzle.
  const outline=[[.15,7.85,-1.60],[1.72,7.0,-1.09],[3.72,5.54,-.57],
    [5.92,3.52,-.48],[7.13,1.20,-.16],[6.76,.66,-1.2],[7.67,-.05,-1.76],
    [6.83,-.38,-2.43],[7.11,-.93,-3.05],[5.42,1.25,-4.1],[3.61,3.55,-4.68],
    [1.4,6.1,-4.02],[.18,7.63,-3.13]];
  const point=([x,y,z])=>toHead([side*x,y,z]);
  const middle=point([4.94,4.85,-2.45]), border=outline.map(point);
  border.forEach((v,i)=>mesh.face([v,border[(i+1)%border.length],middle],coat.cream));
}

function head(mesh,p,standing,shy,bob,coat) {
  const yaw=(p.place===1?-.12:.08)+p.listen*(p.place===1?.22:-.22)
    + Math.sin(p.time*.63+p.place)*.035;
  const pitch=.03+shy*.06+p.listen*.11+Math.sin(p.phase)*p.stride*.028;
  const roll=(p.place===1?-.06:.025)+p.listen*(p.place===1?-.1:.08);
  const cz=Math.cos(yaw),sz=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),
    cy=Math.cos(roll),sy=Math.sin(roll);
  const y0=5.0+2.0*standing, z0=20.45-1.02*standing-1.2*shy+bob;
  function toHead([x,y,z]) {
    const y1=y*cx-z*sx,z1=y*sx+z*cx,x2=x*cy+z1*sy;
    return [x2*cz-y1*sz,y0+x2*sz+y1*cz,z0+z1*cy-x*sy];
  }
  const n=mesh.detail<.75?8:12;
  sections(mesh,[[-5.12,.37,2.7,3.38],[-3.3,.48,5.81,4.96],[-.63,.4,7.04,5.28],
    [1.46,.22,6.75,5.00],[3.22,-.12,5.47,4.19],[4.87,-.82,3.49,3.14],
    [5.83,-1.51,2.14,1.88]],coat.crown,n,toHead);
  sections(mesh,[[3.97,-2.52,2.85,1.97],[6.29,-2.52,2.05,1.47],
    [7.81,-2.12,1.51,1.1],[8.77,-1.83,1.10,.73]],coat.cream,8,toHead);
  for(const side of [-1,1]) {
    cheek(mesh,side,toHead,coat);
    ear(mesh,side,toHead,p.listen,shy,p.place,coat);
    eye(mesh,side,toHead,p.listen,coat);
  }
  const nose=[[-1.24,8.68,-1.44],[-.71,8.82,-1.01],[.71,8.82,-1.01],
    [1.24,8.68,-1.44],[.62,8.89,-2.07],[0,9.08,-2.37],[-.62,8.89,-2.07]].map(toHead);
  const noseFront=toHead([0,9.28,-1.57]);
  nose.forEach((v,i)=>mesh.face([v,nose[(i+1)%nose.length],noseFront],i===1?'#624635':'#44312a'));
  for(const side of [-1,1]) {
    const smile=[[0,8.95,-2.25],[0,8.74,-2.56],[side*.46,8.56,-2.73],
      [side*.87,8.40,-2.67],[side*1.19,8.1,-2.48],[side*.89,8.40,-2.86],
      [side*.45,8.52,-2.92],[0,8.69,-2.76]].map(toHead);
    mesh.face(smile,'#5a3d2e');
  }
}

export function buildFox(mesh, pose) {
  const coat=coats[pose.place] || coats[0];
  const gait=pose.reduced ? 0 : clamp(pose.stride);
  const shy=pose.status==='scared' ? 1 : 0;
  const standing=pose.status==='following' ? .67+.33*gait : shy*.5;
  const p=pose.reduced ? {...pose,time:0,phase:0,stride:0} : pose;
  const bob=(1-Math.cos(p.phase*2))*.31*gait + Math.sin(p.time*1.86+p.place)*.15;
  brush(mesh,p,standing,gait,bob,coat);
  legs(mesh,p,standing,gait,bob,coat);
  sections(mesh,[[-8.49,7.97+standing*1.95+bob,2.5,3.03],
    [-6.65,8.65+standing*1.58+bob,4.50,5.21],[-3.61,9.55+standing+bob,4.88,5.17],
    [.10,10.72+bob,4.38,5.0],[2.48,11.66+bob,4.24,5.05],[4.18,13.08+bob,3.41,4.33],
    [5.06,14.01+bob,2.40,3.35]],coat.fur,mesh.detail<.75?7:10);
  chest(mesh,standing,bob,coat);
  head(mesh,p,standing,shy,bob,coat);
}
