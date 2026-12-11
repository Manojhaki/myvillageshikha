import { newGame, stepGame, chapterHint, lanternAction, skipFinale, PULSE_COOLDOWN, WORLD } from './trail.js';
import { bindControls } from './controls.js';
import { chapterStories } from './story.js';
import { animateCoverCub } from './cub-gesture.js';
import { createTrailAudio } from './audio.js';

const $ = id => document.getElementById(id);
const gameEl = $('game'), canvas = $('scene'), dialog = $('panel'), music = $('music');
const content = $('panel-content'), actions = $('panel-actions');
const pulseButton = $('pulse'), pulseRim = pulseButton.querySelector('.rim-fill');
const coarsePointer = matchMedia('(any-pointer: coarse)');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const assets = {
  map: './art/trail-map.webp',
  curious: './art/cub-curious.webp', playful: './art/cub-playful.webp',
  skyline: './art/forest-dusk.webp', hillside: './art/hillside.webp',
  remembered: './art/remembered-path.webp', spring: './art/forgotten-spring.webp',
};
const mapKeys = { 1: 'map', 2: 'remembered', 3: 'spring' };
const images = {}, pendingImages = new Map(), runs = new Map();
let terraceScene, paintedScene;
const chapterIds = Object.keys(chapterStories).map(Number);
const bookmarkKey = 'shikha-lantern-journal-v1';
function readJournal() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(bookmarkKey)); } catch { /* Private browsing may disable storage. */ }
  return {
    next: chapterIds.includes(stored?.next) ? stored.next : 1,
    marks: chapterIds.map(id => {
      const n = stored?.marks?.[id - 1];
      return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0;
    }),
    complete: chapterIds.map(id => stored?.complete?.[id - 1] === true),
  };
}
const journal = readJournal();
function saveJournal(next) {
  const saved = readJournal();
  for (const id of chapterIds) {
    journal.marks[id - 1] = Math.max(journal.marks[id - 1], saved.marks[id - 1]);
    journal.complete[id - 1] ||= saved.complete[id - 1];
  }
  journal.next = next;
  try { localStorage.setItem(bookmarkKey, JSON.stringify(journal)); } catch { /* Keep the in-memory journal. */ }
}
let scene, game, frame = 0, priorTime = 0, mode = 'title', wantPulse = false;
let panelBack, screenVersion = 0;
const audio = createTrailAudio(music);
motionPreference.addEventListener('change', event => scene?.setReducedMotion(event.matches));
animateCoverCub($('cub-listening-strip'));
for (let i = 0; i < 19; i++) {
  const firefly = document.createElement('i');
  const size = 2 + i % 3;
  Object.assign(firefly.style, {
    left: (8 + (i * 37) % 88) + '%', top: (18 + (i * 23) % 65) + '%',
    width: size + 'px', height: size + 'px', animationDelay: -(i % 7) + 's',
  });
  $('fireflies').append(firefly);
}

function setMode(next) {
  screenVersion++;
  mode = next;
  gameEl.dataset.mode = next;
}
function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}
function feedback(message) {
  setText($('play-message'), message);
}
function updateSoundSwitch() {
  const button = $('sound');
  button.setAttribute('aria-pressed', String(audio.enabled));
  button.setAttribute('aria-label', audio.enabled ? 'Turn sound off' : 'Turn sound on');
  button.querySelector('use').setAttribute('href', audio.enabled ? '#i-sound' : '#i-muted');
  button.querySelector('span').textContent = audio.enabled ? 'Sound on' : 'Sound off';
}
function toggleSound() {
  audio.setEnabled(!audio.enabled);
  updateSoundSwitch();
  if (mode === 'pause') showPause();
}

const controls = bindControls({
  surface: canvas, stick: $('stick'), knob: $('knob'), pulseButton,
  isPlaying: () => mode === 'play', onPulse: () => { if (!game.finale && game.cooldown === 0) wantPulse = true; },
  onPause: () => { if (mode === 'play') showPause(); else if (dialog.open) closePanel(); },
  onMap: () => { if (mode === 'map') closePanel(); else if (mode === 'play' && !game.finale) showMap(); },
  onSound: toggleSound, getPlayerScreen: () => scene?.getPlayerScreen(),
  getMouseMove: (dx, dy) => scene?.mouseMove?.(dx, dy),
});
function freeze() {
  cancelAnimationFrame(frame);
  frame = 0; priorTime = 0; wantPulse = false; controls.reset();
}
function drawHud() {
  const finale = Boolean(game.finale);
  if ($('hud').dataset.finale !== String(finale)) {
    $('hud').dataset.finale = String(finale);
    $('open-journal').hidden = !finale;
  }
  const quest = $('quest-name').closest('.quest');
  const deliveredLastOutlet = game.chapter === 3 && game.progress === game.sites.length;
  if (quest.hidden !== deliveredLastOutlet) quest.hidden = deliveredLastOutlet;
  setText($('count'), game.progress + ' / 3');
  setText($('objective-text'), chapterHint(game));
  const label = lanternAction(game);
  setText($('pulse-label'), label);
  const disabled = String(game.cooldown > 0);
  if (pulseButton.getAttribute('aria-disabled') !== disabled) pulseButton.setAttribute('aria-disabled', disabled);
  const offset = String(Math.round(100 * game.cooldown / PULSE_COOLDOWN));
  if (pulseRim.style.strokeDashoffset !== offset) pulseRim.style.strokeDashoffset = offset;
  const start = game.level.start;
  const firstSteps = game.time < 7 && Math.hypot(game.player.x - start.x, game.player.y - start.y) < 24;
  const moveHint = coarsePointer.matches ? 'Drag the thumbstick to follow the golden trail.' : 'Use WASD or the arrow keys to follow the golden trail.';
  feedback(game.messageUntil > game.time ? game.message : firstSteps ? moveHint : '');
}
function tick(now) {
  if (mode !== 'play') return;
  const elapsed = priorTime ? Math.min((now - priorTime) / 1000, 0.1) : 0;
  priorTime = now;
  const { x, y } = controls.readMove();
  const wasInFinale = Boolean(game.finale);
  const shining = !wasInFinale && wantPulse && game.cooldown === 0;
  const before = game.progress;
  stepGame(game, x, y, elapsed, wantPulse);
  wantPulse = false;
  const firstRelease = game.chapter === 3 && before === 0 && game.flow?.segment === 0;
  if (shining && !firstRelease) audio.effect('lantern');
  if (game.progress > before) {
    audio.effect(firstRelease ? 'water' : 'progress');
    if (game.progress > journal.marks[game.chapter - 1]) {
      journal.marks[game.chapter - 1] = game.progress;
      saveJournal(game.chapter);
    }
  }
  scene.draw(game, elapsed);
  drawHud();
  if (!wasInFinale && game.finale) {
    controls.reset();
    audio.effect('madal');
    $('open-journal').focus({ preventScroll: true });
  }
  if (game.finished) showEnding();
  else frame = requestAnimationFrame(tick);
}
function play() {
  if (dialog.open) dialog.close();
  freeze();
  setMode('play');
  $('cover').hidden = true;
  $('hud').hidden = false;
  setText($('quest-name'), chapterStories[game.chapter].counter);
  $('quest-icon').setAttribute('href', chapterStories[game.chapter].icon);
  drawHud();
  (game.finale ? $('open-journal') : canvas).focus({ preventScroll: true });
  audio.resumeMusic();
  frame = requestAnimationFrame(tick);
}
function loadImage(name) {
  if (!pendingImages.has(name)) {
    const image = new Image();
    image.src = assets[name];
    pendingImages.set(name, image.decode().then(() => { images[name] = image; }).catch(error => {
      pendingImages.delete(name);
      throw error;
    }));
  }
  return pendingImages.get(name);
}
async function startChapter(id, button, status) {
  if (button.disabled) return;
  // Start from the player's tap or keypress, before chapter loading yields the user gesture.
  audio.start();
  const version = screenVersion;
  button.disabled = true;
  setText(status, 'Opening the trail…');
  try {
    void loadImage(id === 1 ? 'skyline' : 'hillside').catch(() => {});
    let nextScene;
    try {
      const { createTerraceScene } = await import('./terrace-scene.js');
      if (version !== screenVersion) return;
      terraceScene ??= createTerraceScene(canvas, images, motionPreference.matches, id);
      terraceScene.setChapter(id);
      nextScene = terraceScene;
    } catch (error) {
      console.warn('Loading the illustrated trail for this browser.', error);
      const [{ createScene }] = await Promise.all([import('./scene.js'),loadImage(mapKeys[id])]);
      if (version !== screenVersion) return;
      nextScene = paintedScene ??= createScene(canvas, images, motionPreference.matches);
    }
    if (version !== screenVersion) return;
    scene = nextScene;
    scene.setReducedMotion(motionPreference.matches);
    const existing = runs.get(id);
    game = existing && !existing.finished ? existing : newGame(id);
    runs.set(id, game);
    scene.snap();
    saveJournal(id);
    setText(status, '');
    play();
  } catch (error) {
    if (version === screenVersion) setText(status, 'Couldn’t open the trail. Try the chapter button again.');
    console.error('Could not open The Lantern Trail', error);
  } finally { button.disabled = false; }
}
function panel(kind, heading, back, emblem = '#i-lamp') {
  freeze();
  setMode(kind);
  panelBack = back;
  $('panel-title').textContent = heading;
  $('journal-heading').hidden = true;
  dialog.classList.toggle('map-panel', kind === 'map');
  dialog.querySelector('.panel-emblem use').setAttribute('href', emblem);
  content.replaceChildren(); actions.replaceChildren();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function action(label, fn, primary = false) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = primary ? 'amber-button' : 'text-button';
  button.textContent = label; button.addEventListener('click', fn); actions.append(button);
  if (primary) button.focus({ preventScroll: true });
  return button;
}
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function illustration(src, alt, className) {
  const image = el('img', '', className);
  image.src = src;
  image.alt = alt;
  return image;
}
function showHelp() {
  const fromTitle = mode === 'title';
  panel(fromTitle ? 'help-title' : 'help-play', 'How to play', fromTitle ? title : showPause);
  content.append(el('p', fromTitle ? 'Follow the golden trail marker. Maya’s lantern calls foxes, lights up trail signs, and helps her find where the old water channels are blocked.' : chapterStories[game.chapter].instructions));
  content.insertAdjacentHTML('beforeend',
    '<ul class="key-list keyboard-guide"><li><b>Move</b> WASD, arrow keys, or hold the mouse ahead of Maya.</li><li><b>Shine</b> Space or the lantern button.</li><li><b>Trail map</b> M &nbsp; · &nbsp; <b>Pause</b> Esc</li></ul>' +
    '<ul class="key-list touch-guide"><li><b>Move</b> Drag the left thumbstick.</li><li><b>Shine</b> Tap the lantern with your right thumb.</li><li><b>Trail map</b> Tap the folded map at the top.</li></ul>');
  action(fromTitle ? 'Back to title' : 'Back to pause', closePanel, true);
}
function showPause() {
  panel('pause', 'Trail paused', play);
  const story = chapterStories[game.chapter];
  content.append(el('p', 'Chapter ' + game.chapter + ' · ' + story.title, 'setting'),
    el('p', game.chapter === 3 && game.progress === game.sites.length ? chapterHint(game) : story.counter + ' · ' + game.progress + ' of 3'));
  action('Resume trail', play, true);
  action('How to play', showHelp);
  action('Choose chapter', () => showChapters(showPause));
  action(audio.enabled ? 'Turn sound off' : 'Turn sound on', toggleSound);
  action('Title screen', title);
}
function showChapters(back = title) {
  panel('chapters', 'Choose a chapter', back, '#i-book');
  const list = el('div', '', 'chapter-list');
  for (const id of chapterIds) {
    const story = chapterStories[id];
    const card = el('button', '', 'chapter-card');
    card.type = 'button';
    const label = el('span');
    label.append(el('small', 'Chapter ' + id + (journal.complete[id - 1] ? ' · Completed' : '')),
      el('strong', story.title), el('span', story.setting));
    card.append(illustration(story.illustration, '', ''), label, el('b', '›'));
    card.addEventListener('click', () => showIntro(id, () => showChapters(back)));
    list.append(card);
  }
  content.append(list);
  list.querySelector('button').focus({ preventScroll: true });
}
function showIntro(id, back) {
  const story = chapterStories[id];
  panel('intro', story.title, back, story.icon);
  content.append(illustration(story.illustration, story.illustrationAlt, 'chapter-art'),
    el('p', 'Chapter ' + id + ' · ' + story.setting, 'setting'),
    el('p', story.intro), el('p', story.instructions, 'chapter-instruction'));
  const status = el('p', '', 'chapter-loading');
  status.setAttribute('role', 'status');
  const existing = runs.get(id);
  const label = existing && !existing.finished ? 'Resume chapter' : journal.complete[id - 1] ? 'Replay chapter' : 'Start chapter';
  const button = action(label, () => startChapter(id, button, status), true);
  action('Spiral Journal', () => showNotes(id, () => showIntro(id, back)));
  content.append(status);
}
function showNotes(id, back) {
  const story = chapterStories[id];
  panel('notes', 'Maya’s Spiral Journal', back, '#i-book');
  content.append(el('p', 'Chapter ' + id + ' · ' + story.title, 'setting'));
  const notes = story.notes.filter(note => note.at <= journal.marks[id - 1]);
  if (!notes.length) {
    const prompt = ['Bring the cubs home', 'Sketch the first trail sign', 'Open the first outlet'][id - 1];
    content.append(el('p', prompt + ' to add Maya’s first entry for this chapter.'));
  }
  for (const note of notes) {
    const entry = el('article', '', 'field-entry');
    if (note.art) entry.append(illustration(note.art, '', 'field-sketch'));
    entry.append(el('h3', note.title), el('p', note.text));
    content.append(entry);
  }
  action('Back', back, true);
}
function showMap() {
  const { chapter, level } = game;
  panel('map', 'Trail map', play, '#i-map');
  content.append(el('p', 'Chapter ' + chapter + ' · ' + chapterStories[chapter].title, 'setting'));
  const sheet = el('div', '', 'map-sheet'), key = el('div', '', 'map-key');
  sheet.style.backgroundImage = 'url("' + assets[mapKeys[chapter]] + '")';
  sheet.setAttribute('aria-hidden', 'true');
  function mark(point, symbol, you = false) {
    const marker = el('span', symbol, you ? 'map-mark maya' : 'map-mark');
    marker.style.left = point.x / WORLD.width * 100 + '%';
    marker.style.top = point.y / WORLD.height * 100 + '%';
    sheet.append(marker);
  }
  if (chapter === 2) {
    mark(level.start, 'S');
    key.append(el('span', 'S · ' + level.start.name));
  }
  const destination = chapter === 1 ? 'H' : chapter === 2 ? 'R' : 'B';
  mark(level.exit, destination);
  key.append(el('span', destination + ' · ' + level.exit.name));
  level.landmarks.forEach((place, i) => {
    const done = chapter === 1 ? game.cubs[i].status === 'home' : game.sites[i].status === 'done';
    mark(place, done ? '✓' : String(i + 1));
    key.append(el('span', (i + 1) + ' · ' + place.name + (done ? ' ✓' : '')));
  });
  mark(game.player, '', true);
  key.append(el('span', '● Maya', 'you'));
  content.append(sheet, key);
  action('Return to trail', play, true);
  action('Spiral Journal', () => showNotes(chapter, showMap));
}
function showEnding() {
  const id = game.chapter;
  const story = chapterStories[id];
  journal.complete[id - 1] = true;
  saveJournal(id < chapterIds.length ? id + 1 : (chapterIds.find(n => !journal.complete[n - 1]) ?? 1));
  panel('ending', story.ending, title, story.icon);
  if (id === 1) {
    const parade = el('div', '', 'end-cubs');
    parade.setAttribute('aria-hidden', 'true');
    for (const name of ['playful', 'curious', 'playful']) parade.append(illustration(assets[name], '', ''));
    content.append(parade);
  } else if (id === 3) {
    $('journal-heading').hidden = false;
    content.append(illustration('./art/spring-sketch.webp', 'Maya’s pencil drawing of the spring stone and its spiral.', 'ending-sketch'));
  }
  content.append(el('p', story.after));
  if (id < chapterIds.length) action('Next · ' + chapterStories[id + 1].title, () => showIntro(id + 1, showEnding), true);
  else action('Read earlier entries', () => showNotes(id, showEnding), true);
  action(id === 1 ? 'Walk the trail again' : 'Replay chapter', () => {
    game = newGame(id);
    runs.set(id, game);
    saveJournal(id);
    scene.snap();
    play();
  });
  action('Choose chapter', () => showChapters(showEnding));
  action('Back to village', () => { location.href = '../'; });
}
function updateCover() {
  $('begin').firstChild.textContent = game && !game.finished ? 'Continue trail ' :
    journal.next > 1 ? 'Begin chapter ' + journal.next + ' ' : 'Begin the trail ';
}
function title() {
  freeze();
  if (dialog.open) dialog.close();
  setMode('title');
  $('cover').hidden = false;
  $('hud').hidden = true;
  setText($('load-note'), '');
  updateCover();
  $('begin').focus({ preventScroll: true });
}
function closePanel() { if (dialog.open) panelBack(); }
updateSoundSwitch();
updateCover();
$('begin').addEventListener('click', () => {
  const id = game && !game.finished ? game.chapter : journal.next;
  if (id !== 1 && !runs.has(id)) showIntro(id, title);
  else startChapter(id, $('begin'), $('load-note'));
});
$('chapters').addEventListener('click', () => showChapters(title));
$('cover-help').addEventListener('click', showHelp);
$('sound').addEventListener('click', toggleSound);
$('map-toggle').addEventListener('click', showMap);
$('open-journal').addEventListener('click', () => {
  if (mode === 'play' && skipFinale(game)) showEnding();
});
$('pause-toggle').addEventListener('click', showPause);
$('close-panel').addEventListener('click', closePanel);
dialog.addEventListener('cancel', event => { event.preventDefault(); closePanel(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.silence();
  else audio.resumeMusic();
});
window.addEventListener('pagehide', audio.silence);
