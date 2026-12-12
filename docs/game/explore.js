import { heroes } from './heroes.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const duration=6;
export function inCircle(game) {
  return game.level.explore && game.progress===game.sites.length && distance(game.player,game.level.meadow)<86;
}

function gather(game) {
  const {x,y,name}=game.level.meadow;
  game.pinned=name;
  game.companion=null;
  game.gatherUntil=game.time+32;
  game.walkers.forEach((walker,i)=>{
    const a=(i+.5)*Math.PI*2/5;
    walker.spot={x:x+87*Math.cos(a),y:y+84*Math.sin(a)};
    walker.wait=0;
  });
}

export function exploreDestination(game) {
  if(game.pinned===game.level.start.name)return game.level.start;
  if(game.pinned===game.level.meadow.name)return game.level.meadow;
  return game.sites.find(s=>s.name===game.pinned);
}

export function startExploring(game,restored=[],memories=[]) {
  game.walkers=Object.entries(game.level.walks).map(([hero,path],i)=>({
    hero,path,x:path[0].x,y:path[0].y,index:1,wait:.6+i*.23,speed:hero==='pintu'?84:48+4*i,
  }));
  for(const site of game.sites) {
    const done=restored.includes(site.friend);
    site.status=done?'done':'quiet';
    site.remembered=done && memories.includes(site.friend);
    if(done)site.turns=0;
  }
  game.progress=game.sites.filter(s=>s.status==='done').length;
  game.memories=game.sites.filter(s=>s.remembered).length;
  game.companion=null;
  game.song=0;
  game.gatherUntil=0;
  game.message='Wander anywhere. Say Jhorle to a friend or a glowing spiral.';
  game.messageUntil=6;
}

export function nearbySite(game) {
  return game.sites.find(s=>distance(game.player,s)<92);
}
function neighbour(game) {
  let closest=null,d=100;
  for(const npc of game.walkers) {
    if(npc.hero===game.hero)continue;
    const gap=distance(game.player,npc);
    if(gap<d){closest=npc;d=gap;}
  }
  return closest;
}
function tell(game,text) {
  game.message=text;
  game.messageUntil=game.time+4.1;
}

export function exploreAction(game) {
  if(inCircle(game))return 'Play song';
  const site=nearbySite(game);
  if(site?.status==='turning')return 'Turn';
  if(site?.status==='joined')return game.hero===site.friend ? heroes[site.friend].action : 'Ask friend';
  if(site?.status==='done')return 'Encore';
  return 'Jhorle';
}

export function exploreHint(game) {
  const site=nearbySite(game);
  if(site) {
    const hero=heroes[site.friend];
    if(site.status==='quiet')return site.name+' · Say Jhorle';
    if(site.status==='turning')return 'Turn until the two gold dots meet';
    if(site.status==='joined')return hero.name+' · '+hero.action+(site.friend!==game.hero?' or ask for help':'');
    if(site.remembered)return site.name+' · In harmony';
    if(game.hero===site.partner)return 'Try '+heroes[site.partner].action+' here';
    return site.wonder;
  }
  if(inCircle(game))return game.song>0?'The Forest Spirit answers':'Play a song together';
  if(game.companion && game.pinned)return 'Follow '+heroes[game.companion.hero].name;
  const npc=neighbour(game);
  if(npc)return 'Say Jhorle to '+heroes[npc.hero].name;
  if(game.pinned)return 'To '+game.pinned;
  if(game.progress===game.sites.length)return 'The forest sings with Shikha';
  if(game.player.y<375)return 'The listening forest';
  return game.player.y<634?'The high meadows':'Shikha village';
}

function setGift(game,hero) {
  const {x,y}=game.player;
  game.gift={hero,age:0,duration,x,y,tracks:[{x,y,time:0}]};
  game.giftNumber++;
  game.giftWait=1.25;
  if(hero==='pintu'){
    game.boost=Math.max(game.boost,3.8);
    if(game.level.explore && !game.pinned && !nearbySite(game)){
      const seeds=game.sites.find(site=>site.friend==='pintu');
      game.pinned=seeds.name;
      tell(game,'Pintu has picked up the scent of the seed terraces!');
    }
  }
  if(hero==='aama')for(const wisp of game.wisps)wisp.dispelled=Math.max(wisp.dispelled,8);
  if(hero==='mukunda') {
    for(const wisp of game.wisps)if(distance(game.player,wisp)<240)wisp.dispelled=Math.max(wisp.dispelled,5);
  }
}

function restore(game,site) {
  setGift(game,site.friend);
  site.status='done';
  site.restoredAt=game.time;
  game.progress++;
  if(game.progress===game.sites.length) {
    gather(game);
    tell(game,'All five spirals are whole! Meet your friends in Spiral meadow.');
    game.messageUntil+=2;
  } else tell(game,site.answer);
}

export function usePower(game) {
  if(game.giftWait>0 || game.finished || game.finale)return false;
  const site=game.level.explore && nearbySite(game);
  if(site && site.status==='joined' && site.friend===game.hero)restore(game,site);
  else {
    setGift(game,game.hero);
    if(site && site.status==='done') {
      if(site.partner===game.hero && !site.remembered) {
        site.remembered=true;
        site.rememberedAt=game.time;
        game.memories++;
        tell(game,site.memory);
        game.messageUntil+=3;
      } else if(!site.remembered)tell(game,site.wonder);
    }
    else if(site && site.status==='joined')tell(game,'Try '+heroes[site.friend].name+' or choose Ask friend.');
    else if(site && site.status!=='done')tell(game,site.status==='quiet'?'Say Jhorle to meet this place.':'Turn the spiral until the gold dots meet.');
    else if(game.hero==='maya' && game.level.explore && !game.pinned) {
      const nearest=game.sites.filter(s=>s.status!=='done').sort((a,b)=>distance(a,game.player)-distance(b,game.player))[0];
      if(nearest)game.pinned=nearest.name;
    }
  }
  return true;
}

export function greet(game) {
  const site=nearbySite(game);
  game.cooldown=game.recharge=.38;
  if(inCircle(game)) {
    gather(game);
    game.pinned=null;
    game.song=12;
    game.cooldown=game.recharge=8;
    tell(game,'Jhorle! The meadow answers with five notes, one for each friend.');
    return;
  }
  if(site) {
    if(site.status==='quiet') {
      site.status='turning';
      tell(game,site.clue);
    } else if(site.status==='turning') {
      site.turnedAt=game.time;
      if(--site.turns===0) {
        site.status='joined';
        tell(game,'The lines meet! '+(site.friend===game.hero?'Use '+heroes[site.friend].action+'.':
          'Ask '+heroes[site.friend].name+' for help or switch characters.'));
      } else tell(game,'Look for the two golden dots. Turn again.');
    } else if(site.status==='joined') restore(game,site);
    else {
      setGift(game,site.friend);
      tell(game,site.answer);
    }
    return;
  }
  const npc=neighbour(game);
  if(!npc) {
    tell(game,'Jhorle! A small light answers from the trees.');
    return;
  }
  const home=game.sites.find(s=>s.friend===npc.hero);
  game.pinned=home.name;
  game.companion=npc;
  npc.wait=1.1;
  tell(game,heroes[npc.hero].name+' will show you the way to '+home.name+'.');
}

export function updatePower(game,dt) {
  game.giftWait=Math.max(0,game.giftWait-dt);
  const gift=game.gift;
  if(!gift)return;
  gift.age+=dt;
  if(gift.age>=gift.duration) { game.gift=null;return; }
  const {x,y}=game.player;
  if(distance(game.player,gift.tracks.at(-1))>14) {
    gift.tracks.push({x,y,time:gift.age});
    if(gift.tracks.length>16)gift.tracks.shift();
  }
}

export function updateExploration(game,nav,dt) {
  game.song=Math.max(0,game.song-dt);
  const pin=exploreDestination(game);
  if(pin && distance(game.player,pin)<82)game.pinned=null;
  if(!game.pinned || game.companion?.hero===game.hero)game.companion=null;
  for(const npc of game.walkers) {
    if(npc.hero===game.hero)continue;
    const leading=npc===game.companion && pin;
    if(npc.wait>0){npc.wait-=dt;continue;}
    const gathering=game.time<game.gatherUntil && npc.spot;
    const goal=leading?pin:gathering || npc.path[npc.index];
    const gap=distance(npc,goal);
    if(gap<(gathering?5:22)) {
      if(!leading && !gathering) {
        npc.index=(npc.index+1)%npc.path.length;
        npc.wait=1.4;
      }
      continue;
    }
    const apart=distance(game.player,npc);
    if(leading && apart>161)continue;
    // Reuse the exact player navigation and terrain boundaries. Route queries
    // are staggered and steering still advances on every physics slice.
    if(!npc.turn || npc.goal!==goal || npc.refresh<game.time || distance(npc,npc.turn)<6) {
      npc.turn=nav.nextTurn(npc,goal);npc.goal=goal;npc.refresh=game.time+.19;
    }
    const length=distance(npc,npc.turn);
    if(length<.001)continue;
    const speed=leading ? Math.max(45,163-Math.max(0,apart-78)*1.51) : gathering?149:npc.speed;
    // Ease into each stop, without changing the route along the inside of bends.
    const desired=Math.min(speed,Math.max(20,(gap-(gathering?5:22))*4));
    npc.pace=(npc.pace??0)+(desired-(npc.pace??0))*(-Math.expm1(-dt*11));
    const factor=Math.min(1,npc.pace*dt/length);
    nav.move(npc,npc.x+(npc.turn.x-npc.x)*factor,npc.y+(npc.turn.y-npc.y)*factor);
  }
}
