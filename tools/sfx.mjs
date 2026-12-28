// Bruitages : node tools/sfx.mjs [nom…]. Ne régénère que les sons absents ou demandés. Clé : ELEVENLABS_API_KEY.
import { readFile, writeFile, access, mkdir } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const run = promisify(execFile), only = process.argv.slice(2)
const S = {
  vent: [8, 'Steady soft desert wind over sand dunes, airy, no music, seamless loop', 1],
  chantier: [9, 'Ancient open-air stone quarry, many copper chisels tapping on limestone, distant male workers talking, no machines, seamless loop', 1],
  torche: [5, 'Close burning wooden torch, soft flame crackle and flutter, seamless loop', 1],
  halage: [2.2, 'Group of twenty men shouting one single rhythmic heave-ho grunt together while pulling a heavy load, outdoors', 0],
  pierre: [3, 'Huge heavy stone block on a wooden sledge dragging and grinding on wet sand and wood', 0],
  temps: [5, 'Magical deep time-warp whoosh rising then swirling sand and low sub boom, cinematic', 0],
  or: [2, 'Short warm magical shimmer chime, small golden bells, discovery', 0],
  sable: [2.5, 'Four separate slow footsteps on dry soft sand, close, clean, no background', 0],
  dalle: [2.5, 'Four separate slow leather boot footsteps on stone floor in a stone corridor, clean', 0],
  boum: [3, 'Single deep cinematic low drum impact with long stone chamber reverb tail', 0],
  papier: [1.2, 'Old parchment paper unfolding quickly', 0],
  galop: [6, 'Two horses galloping fast on dry sand, close, pulling a light wooden chariot, wooden wheels rattling and leather harness creaking, no voices, no music, seamless loop', 1],
  henni: [2, 'Single horse neighs once, outdoors, clean, no background', 0],
  aile: [3, 'Small beetle wings buzzing gently, close, seamless loop', 1],
}
await mkdir('raw/sfx', { recursive: true })
for (const [n, [secs, text, loop]] of Object.entries(S)) {
  if (only.length ? !only.includes(n) : await access(`public/audio/s/${n}.mp3`).then(() => true, () => false)) continue
  const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, duration_seconds: secs, prompt_influence: .45, loop: !!loop, model_id: 'eleven_text_to_sound_v2' }) })
  if (!r.ok) { console.log(n, r.status, (await r.text()).slice(0, 200)); continue }
  await writeFile(`raw/sfx/${n}.mp3`, Buffer.from(await r.arrayBuffer())); await run('ffmpeg', ['-v', 'error', '-y', '-i', `raw/sfx/${n}.mp3`, '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11', '-ar', '44100', '-b:a', loop ? '96k' : '80k', `public/audio/s/${n}.mp3`]); console.log('ok', n)
}
