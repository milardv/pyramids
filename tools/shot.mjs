// Captures : node tools/shot.mjs <script.js> [largeur] [hauteur]. Le script reçoit { page, snap, game } et pilote le jeu.
import puppeteer from 'puppeteer-core'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
const [file, w = 1280, h = 720, url = 'http://localhost:5196/?dev'] = process.argv.slice(2)
await mkdir('raw/shots', { recursive: true })
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`], defaultViewport: { width: +w, height: +h } })
try {
  const page = await b.newPage(); const seen = new Set()
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warn' || t.startsWith('>')) && !seen.has(t)) { seen.add(t); console.log(m.type(), t.slice(0, 1800)) } }); page.on('pageerror', e => console.log('ERREUR', e.message, e.stack?.slice(0, 600)))
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction('window.ok', { timeout: 20000, polling: 200 })
  const snap = async n => { await page.screenshot({ path: `raw/shots/${n}.jpg`, type: 'jpeg', quality: 82 }); }
  await (await import(pathToFileURL(file).href)).default({ page, snap, ev: (f, ...a) => page.evaluate(f, ...a) })
} catch (e) { console.log('ECHEC', e.message) } finally { await b.close() }
