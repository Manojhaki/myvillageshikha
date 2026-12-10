import { mkdir, open, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chapterStories } from '../docs/game/story.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const audioDir = path.join(root, 'docs', 'game', 'audio');
const stagingDir = path.join(root, 'node_modules', '.cache', 'shikha-game-audio');
const auditionsDir = path.join(stagingDir, 'auditions');
const outputFormat = 'mp3_44100_128';

const clips = Object.entries(chapterStories).flatMap(([chapter, story]) =>
  story.notes.map(note => ({ id: `maya-${chapter}-${note.at}`, text: note.text }))
);
clips.push(
  { id: 'maya-ending', text: chapterStories[3].after },
  {
    id: 'fx-lantern', seconds: 1,
    text: 'A little brass lantern lights in a quiet village courtyard. A delicate metal tick opens into one soft warm shimmer, then fades into silence. Close, intimate game cue.',
  },
  {
    id: 'fx-water', seconds: 2.4,
    text: 'A thin trickle of spring water reaches a shallow stone basin. A small first drop, a brief clear bubbling ribbon against stone, then a soft taper. Isolated close-up water foley.',
  },
  {
    id: 'fx-madal', seconds: 1.2,
    text: 'One single gentle palm stroke on a Nepali madal, a double-headed hand drum. Warm rounded attack on the bass head, a short natural skin resonance fading into silence. A single isolated struck note.',
  },
);

const help = `Generate missing game sound effects with ElevenLabs.
  npm run audio:generate -- --dry-run
  npm run audio:generate -- --only fx-water
  npm run audio:generate -- --only narration --dry-run
  npm run audio:generate -- --only maya-1-3 --voice-id <voice-id>

--dry-run           Print filenames, scripts and durations without using the API.
--only <selection>  Select effects (default), local narration auditions, or one clip ID.
--replace           Regenerate selected clips, including existing MP3s.
--voice-id <id>     Required for narration generation unless ELEVENLABS_VOICE_ID is set.

Effects go to docs/game/audio/. Narration auditions go to node_modules/.cache/shikha-game-audio/auditions/.
Generation reads ELEVENLABS_API_KEY from the shell, then .env.local, then the CLI's root .env.`;

async function exists(file) {
  try {
    return (await stat(file)).isFile();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function generate(client, clip, outputDir, voiceId, replace) {
  const filename = `${clip.id}.mp3`;
  const target = path.join(outputDir, filename);
  const pending = path.join(stagingDir, filename + '.part');
  // Reserve the output before making a billable call. The partial file is outside docs/.
  const file = await open(pending, 'wx').catch(error => {
    if (error.code === 'EEXIST') throw new Error(`A generation is already reserved at ${pending}. If its process stopped, remove that partial file before retrying.`);
    throw error;
  });
  let published = false;
  try {
    if (!replace && await exists(target)) return;
    const stream = clip.seconds
      ? await client.textToSoundEffects.convert({
          text: clip.text, durationSeconds: clip.seconds, promptInfluence: 0.65,
          modelId: 'eleven_text_to_sound_v3', outputFormat,
        })
      : await client.textToSpeech.convert(voiceId, {
          text: `[Nepali accent] ${clip.id === 'maya-ending' ? '[softly]' : '[curious]'} ${clip.text}`,
          modelId: 'eleven_v4', languageCode: 'en', outputFormat,
          voiceSettings: { stability: 0.5, similarityBoost: 0.75 },
        });
    const audio = Buffer.from(await new Response(stream).arrayBuffer());
    const mp3Header = audio.toString('ascii', 0, 3) === 'ID3' || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0);
    if (audio.length < 4 || !mp3Header) throw new Error('The response did not contain MP3 audio.');
    await file.writeFile(audio);
    await file.close();
    await rename(pending, target);
    published = true;
    console.log(`Saved ${path.relative(root, target)}`);
  } finally {
    await file.close();
    if (!published) await unlink(pending);
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    'dry-run': { type: 'boolean' }, only: { type: 'string' }, replace: { type: 'boolean' },
    'voice-id': { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help) return console.log(help);
  const selection = values.only ?? 'effects';
  const selected = clips.filter(clip => selection === clip.id || selection === (clip.seconds ? 'effects' : 'narration'));
  if (!selected.length) throw new Error(`Unknown selection. Choose narration, effects, or ${clips.map(clip => clip.id).join(', ')}.`);
  const isAudition = !selected[0].seconds;
  const outputDir = isAudition ? auditionsDir : audioDir;
  const pending = [];
  for (const clip of selected) {
    const target = path.join(outputDir, clip.id + '.mp3');
    const present = await exists(target);
    if (values['dry-run']) {
      const action = present && !values.replace ? 'Keep' : 'Generate';
      const size = clip.seconds ? `${clip.seconds} s` : `${clip.text.length} characters`;
      console.log(`${action} ${path.relative(root, target)} (${size})\n  ${clip.text}`);
    }
    if (values.replace || !present) pending.push(clip);
  }
  if (values['dry-run']) return;
  if (!pending.length) return console.log('All selected MP3s already exist.');

  for (const name of ['.env.local', '.env']) {
    const envFile = path.join(root, name);
    if (await exists(envFile)) process.loadEnvFile(envFile);
  }
  const voiceId = (values['voice-id'] || process.env.ELEVENLABS_VOICE_ID || '').trim();
  if (isAudition && !voiceId) throw new Error('Choose an audition voice using --voice-id or ELEVENLABS_VOICE_ID.');
  if (!process.env.ELEVENLABS_API_KEY) throw new Error('Set ELEVENLABS_API_KEY in the shell, .env.local, or the root .env.');
  const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js');
  const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY, maxRetries: 0 });
  await mkdir(stagingDir, { recursive: true });
  await mkdir(outputDir, { recursive: true });
  for (const clip of pending) {
    console.log(`Generating ${clip.id}.mp3`);
    await generate(client, clip, outputDir, voiceId, values.replace);
  }
}

main().catch(error => {
  // Only report the provider's status, never its request headers or credentials.
  if (error.statusCode) {
    const detail = error.body?.detail?.status || error.body?.detail?.code;
    console.error(`ElevenLabs returned HTTP ${error.statusCode}${detail ? ' (' + detail + ')' : ''}.`);
  } else console.error(error.message);
  process.exitCode = 1;
});
