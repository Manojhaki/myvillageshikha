// The same names and silhouettes as the five cardboard portraits in /assets.
export const heroes = {
  maya: { name:'Maya', action:'Draw', icon:'#i-book', magic:'Draw a trail of birds toward a discovery.', power:'Keen eye', tint:'#ffe595',
    help:'See farther along the trail and sketch signs twice as fast.' },
  mukunda: { name:'Mukunda', action:'Drum', icon:'#i-drum', magic:'Play the madal and invite friends to dance.', power:'Madal echo', tint:'#ffaf7b',
    help:'Reach distant friends and gathering spots with a drumbeat.' },
  pintu: { name:'Pintu', action:'Sniff', icon:'#i-paw', magic:'Sniff out hidden seeds and race along their tracks.', power:'Quick trot', tint:'#ffbcb1',
    help:'Run a third faster on all paths, even with a full basket.' },
  aama: { name:'Aama', action:'Sing', icon:'#i-lamp', magic:'Send lanterns into the air and calm the mist.', power:'Hearth song', tint:'#fff2cb',
    help:'Relight the lantern twice as fast and keep mist away longer.' },
  bhumi: { name:'Bhumi', action:'Bloom', icon:'#i-leaf', magic:'Grow a path of flowers as you walk.', power:'Forest step', tint:'#98f5bb',
    help:'Climb at full speed, carry any load and shield cubs from mist.' },
};

export function heroArt(id) {
  return id === 'maya' ? './art/maya-cover.webp' : '../assets/magar-' + id + '-cardboard-v2.png';
}
