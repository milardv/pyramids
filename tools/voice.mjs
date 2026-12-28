// Voix : node tools/voice.mjs [id…]. Ne régénère que les répliques absentes ou demandées. Clé : ELEVENLABS_API_KEY.
import { readFile, writeFile, access, mkdir } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const run = promisify(execFile), only = process.argv.slice(2)
const VOICE = { conteur: ['JBFqnCBsd6RMkjVDRZzb', .5], khep: ['cgSgspJ2msm6clMCkdW9', .38], merer: ['pqHfZKP75CvOlQylNhV4', .35] }
const lines = JSON.parse(await readFile('src/story/lines.json', 'utf8')); await mkdir('raw/voice', { recursive: true })
const todo = []; for (const id in lines) { const has = await access(`public/audio/v/${id}.mp3`).then(() => true, () => false); if (only.length ? only.includes(id) : !has) todo.push(id) }
async function one(id) {
  const [who, text] = lines[id], [voice, stability] = VOICE[who]
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_flash_v2_5', language_code: 'fr', voice_settings: { stability, similarity_boost: .8, style: .3, speed: who === 'conteur' ? .92 : 1 } }) })
  if (!r.ok) { console.log(id, r.status, (await r.text()).slice(0, 200)); return }
  await writeFile(`raw/voice/${id}.mp3`, Buffer.from(await r.arrayBuffer()))
  await run('ffmpeg', ['-v', 'error', '-y', '-i', `raw/voice/${id}.mp3`, '-af', 'silenceremove=start_periods=1:start_threshold=-48dB,loudnorm=I=-17:TP=-1.5:LRA=9', '-ac', '1', '-ar', '44100', '-b:a', '72k', `public/audio/v/${id}.mp3`]); console.log('ok', id)
}
await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()) }))
