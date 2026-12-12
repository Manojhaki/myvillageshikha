// A scale drawing of each walkable route, shared with the illustrated fallback.
export function valleyMap(level) {
  const canvas = document.createElement('canvas');
  canvas.width = 1500; canvas.height = 1000;
  const ctx = canvas.getContext('2d');
  const woods = level.id === 5;
  if(level.explore) {
    const valley=ctx.createLinearGradient(0,0,0,1000);
    valley.addColorStop(0,'#1c4642');valley.addColorStop(.47,'#52825c');valley.addColorStop(1,'#c1a455');
    ctx.fillStyle=valley;
  } else ctx.fillStyle = woods ? '#496f5c' : '#9b9c5c';
  ctx.fillRect(0,0,1500,1000);
  for(let i=0;i<26;i++) {
    ctx.beginPath();
    for(let x=0;x<=1510;x+=10)ctx.lineTo(x,i*47+Math.sin(x/110+i*.48)*49-60);
    ctx.lineWidth=17;ctx.strokeStyle=i%2?'#fedd7b24':'#355f4333';ctx.stroke();
  }
  for(let i=0;i<180;i++) {
    const x=i*661%1500, y=(i*i*121+64)%1000;
    if(level.explore && y>615 && i%4!==0)continue;
    ctx.fillStyle=i%2?'#254f45':'#36664c';
    ctx.beginPath();ctx.moveTo(x,y-35);ctx.lineTo(x+20,y+18);ctx.lineTo(x-20,y+18);ctx.fill();
  }
  ctx.lineJoin=ctx.lineCap='round';
  for(const [width,color] of [[98,'#71513166'],[82,'#c9965c'],[66,'#ebc789'],[6,'#956036']]) {
    ctx.beginPath();ctx.lineWidth=width;ctx.strokeStyle=color;
    if(width===6)ctx.setLineDash([10,23]);
    for(const [start,...points] of level.routes) {
      ctx.moveTo(start.x,start.y);
      for(const p of points)ctx.lineTo(p.x,p.y);
    }
    ctx.stroke();
  }
  return canvas;
}
