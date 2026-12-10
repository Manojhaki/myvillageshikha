const musicVolume = .22;
const effectVolumes = { lantern: .48, water: .48, madal: .63 };
const audioURL = name => new URL('./audio/' + name + '.mp3', import.meta.url).href;

export function createTrailAudio(music) {
  let enabled = false, context = null;
  const samples = new Map(), activeTones = new Set();
  music.volume = musicVolume;

  function resumeMusic() {
    if (enabled && !document.hidden) music.play().catch(() => {});
  }

  function silence() {
    music.pause();
    for (const sample of samples.values()) {
      sample.version++;
      sample.player.pause();
    }
    for (const tone of activeTones) tone.stop();
    activeTones.clear();
  }

  function setEnabled(next) {
    enabled = next;
    if (!enabled) { silence(); return; }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        context ??= new AudioContext();
        context.resume().catch(() => {});
      }
    } catch { /* Recorded audio can play without Web Audio. */ }
    for (const [name, volume] of Object.entries(effectVolumes)) {
      if (samples.has(name)) continue;
      const player = new Audio();
      player.preload = 'auto';
      player.volume = volume;
      player.src = audioURL('fx-' + name);
      samples.set(name, { player, version: 0 });
      player.load();
    }
    resumeMusic();
  }

  function tone(from, to, volume, duration, offset = 0, attack = .017) {
    const time = context.currentTime + offset;
    const source = context.createOscillator(), envelope = context.createGain();
    source.type = 'sine';
    source.frequency.setValueAtTime(from, time);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, time + Math.min(.065,duration));
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + duration);
    source.connect(envelope).connect(context.destination);
    activeTones.add(source);
    source.onended = () => { activeTones.delete(source); source.disconnect(); envelope.disconnect(); };
    source.start(time);
    source.stop(time + duration);
  }

  function synthesize(name) {
    if (!enabled || document.hidden || context?.state !== 'running') return;
    if (name === 'madal') {
      // A hand-drum stroke combines simultaneous, decaying resonances.
      tone(176,106,.24,.46,0,.004);
      tone(365,228,.13,.16,0,.004);
      tone(610,417,.045,.065,0,.004);
    } else if (name === 'water') {
      tone(675,475,.07,.14); tone(870,605,.046,.16,.12); tone(620,452,.045,.2,.29);
    } else {
      const notes = name === 'lantern' ? [392,587] : [440,554,659];
      notes.forEach((note,i) => tone(note,note,.1,.55,i*.1));
    }
  }

  function effect(name) {
    if (!enabled || document.hidden) return;
    const sample = samples.get(name);
    // A slow download must not move a cue past its animation. Choose exactly
    // one sound for this occurrence; a buffer that arrives later is used next time.
    if (!sample || sample.player.error || (sample.player.readyState < 2 && context?.state === 'running')) {
      synthesize(name);
      return;
    }
    const version = ++sample.version;
    sample.player.currentTime = 0;
    sample.player.play().catch(error => {
      if (error.name !== 'AbortError' && version === sample.version) synthesize(name);
    });
  }

  return { get enabled() { return enabled; }, setEnabled, effect, silence, resumeMusic };
}
