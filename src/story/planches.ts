import type { Game } from '../game'
import { debut, fin } from './jeux'
import { clamp, lerp, smooth } from '../world/noise'
import { selon } from './medailles'

const ENCRE = '#1f130a', OCRE = '#a63a1c', NIL = '#1c6f6b', R = Math.PI / 180
type X = CanvasRenderingContext2D
const ligne = (x: X, p: number[][], ferme = false) => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); if (ferme) x.closePath() }
const mot = (x: X, t: string, a: number, b: number, s: number, c = ENCRE, al: CanvasTextAlign = 'left', f = '"IM Fell DW Pica"') => { x.fillStyle = c; x.textAlign = al; x.font = `${s}px ${f}`; x.fillText(t, a, b) }
/** Ouvrier à l'encre, penché dans le sens de l'effort. */
export function homme(x: X, a: number, b: number, h: number, ang: number, t: number, tire = 1) { x.save(); x.translate(a, b); x.rotate(ang); x.scale(tire, 1); x.strokeStyle = x.fillStyle = ENCRE; x.lineWidth = h * .11; const p = Math.sin(t) * h * .2, l = h * .26; x.beginPath(); x.moveTo(p, 0); x.lineTo(0, -h * .45); x.lineTo(-p, 0); x.moveTo(0, -h * .45); x.lineTo(l, -h * .82); x.moveTo(l * .8, -h * .72); x.lineTo(-h * .12, -h * .58); x.stroke(); x.beginPath(); x.arc(l * 1.25, -h * .95, h * .11, 0, 7); x.fill(); x.fillStyle = '#f3e4bd'; x.fillRect(-h * .10, -h * .50, h * .20, h * .17); x.restore() }
const pyramide = (x: X, cx: number, y: number, d: number, h: number) => { x.fillStyle = '#e6cd94'; ligne(x, [[cx - d, y], [cx, y - h], [cx + d, y]], true); x.fill(); x.fillStyle = '#7a4d1c33'; ligne(x, [[cx, y - h], [cx + d, y], [cx + d * .2, y]], true); x.fill() }

/** Troisième mystère : trouver une pente qui convienne à l'équipe et au plateau. */
export async function rampe(g: Game) {
  const m = debut(g), P = g.ui.planche(), U = g.ui.epreuve('levage'), x = P.x; U.jauge(null); g.audio.play('papier', { gain: .5 }); void g.say('r1')
  const SOL = 720, CX = 1210, D = 380, H = 485, HB = 198, PX = CX - D * (1 - HB / H), PY = SOL - HB, W = 24525; let th = 32 * R, pot = 0, essais = 0, rate: 'raide' | 'longue' | null = null, t = 0; const vus = new Set<string>()
  const force = () => W * (Math.sin(th) + .2 * Math.cos(th)), capa = () => pot > .5 ? 14000 : 7000, pied = () => PX - HB / Math.tan(th), BORD = 60
  const dessin = (k: number, chute = 0) => {
    P.debut(); x.lineWidth = 2; const px = pied(), v = pied() < BORD; pyramide(x, CX, SOL, D, H); x.strokeStyle = ENCRE; x.lineWidth = 1; x.globalAlpha = .4; for (let y = 14; y < HB; y += 14) { const q = D * (1 - y / H); ligne(x, [[CX - q, SOL - y], [CX + q, SOL - y]]); x.stroke() } x.setLineDash([8, 9]); ligne(x, [[PX, PY], [CX, SOL - H], [CX + D * (1 - HB / H), PY]]); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.lineWidth = 2.4; ligne(x, [[PX, PY], [CX + D * (1 - HB / H), PY], [CX + D, SOL], [CX - D, SOL]], true); x.stroke()
    // rampe
    x.fillStyle = v ? '#b0482a66' : '#b98d5a'; const g0 = Math.max(-40, px), y0 = SOL - Math.max(0, (g0 - px) * Math.tan(th)); ligne(x, [[g0, SOL], [g0, y0], [PX, PY], [CX - D, SOL]], true); x.fill(); x.stroke(); x.lineWidth = 1; x.globalAlpha = .35; for (let q = g0 + 20; q < PX + 40; q += 34) { const h = Math.min(HB, (q - px) * Math.tan(th)); ligne(x, [[q, SOL], [q - 12, SOL - h * .8]]); x.stroke() } x.globalAlpha = 1; x.lineWidth = 2.4; ligne(x, [[0, SOL], [1600, SOL]]); x.stroke(); x.strokeStyle = OCRE; x.lineWidth = 2; x.setLineDash([4, 8]); ligne(x, [[BORD, SOL - 250], [BORD, SOL + 24]]); x.stroke(); x.setLineDash([]); mot(x, 'bord du plateau', BORD + 10, SOL - 232, 22, OCRE)
    const c = Math.cos(th), s = Math.sin(th), au = (d: number): [number, number] => [px + d * c, SOL - d * s], L = HB / s, i0 = px < BORD ? (BORD - px) / c + 60 : 90, d = lerp(i0, L - 6, k) - chute
    if (pot > 0) { x.globalAlpha = pot; x.strokeStyle = '#5a3414'; x.lineWidth = 7; for (let q = i0 + 40; q < L - 20; q += Math.max(80, L / 7)) { const [a, b] = au(q); ligne(x, [[a, b + 4], [a - s * 0, b - 46]]); x.stroke() } x.globalAlpha = 1 }
    // bloc, corde, équipe
    const [a, b] = au(d); x.save(); x.translate(a, b); x.rotate(-th + (chute ? Math.sin(t * 20) * .05 : 0)); x.fillStyle = '#f3e4bd'; x.strokeStyle = ENCRE; x.lineWidth = 2.4; x.fillRect(-30, -46, 60, 38); x.strokeRect(-30, -46, 60, 38); x.lineWidth = 5; ligne(x, [[-38, -5], [36, -5], [44, -12]]); x.stroke(); x.restore(); x.lineWidth = 2; x.strokeStyle = '#7a5426'; const n = 9
    if (pot > .5) { const q = Math.min(L - 14, d + Math.max(90, L * .16)), [e, f] = au(q); ligne(x, [[a + 36 * c, b - 22 - 36 * s], [e, f - 40], ...[0].map(() => au(d - 70 - n * 24)).map(([u, w]) => [u, w - 26])]); x.stroke(); for (let i = 0; i < n; i++) { const [u, w] = au(d - 80 - i * 24); if (d - 80 - i * 24 > -80) homme(x, u, Math.min(w, SOL), 40, -th * .6, t * 9 + i * 1.7, -1) } }
    else { const [e, f] = au(d + 60 + n * 26); ligne(x, [[a + 36 * c, b - 22 - 36 * s], [e, f - 24]]); x.stroke(); for (let i = 0; i < n; i++) { const [u, w] = d + 70 + i * 26 < L ? au(d + 70 + i * 26) : [PX + (d + 70 + i * 26 - L), PY]; x.save(); if (chute) x.globalAlpha = 1; homme(x, u, w, 40, chute ? .9 : .12, t * (chute ? 16 : 6) + i * 1.7); x.restore() } }
    // chiffres
    x.strokeStyle = OCRE; x.lineWidth = 3; if (px > BORD - 30) { x.beginPath(); x.arc(px, SOL, 120, -th, 0); x.stroke() } mot(x, `Pente : ${Math.round(Math.tan(th) * 100)} %`, 330, 330, 52, OCRE, 'center'); const ho = Math.ceil(force() / (capa() / 20)), lo = Math.round((PX - px) * 230 / (2 * D)); mot(x, `Il faut ${ho} hommes, tu en as 20`, 330, 374, 27, ho > 20 ? OCRE : NIL, 'center'); mot(x, `Longueur : ${lo} m`, 330, 412, 27, v ? OCRE : NIL, 'center')
  }
  for (;;) {
    let dt = await g.frame(); t += dt; const [ax] = g.input.axis(); th = clamp(th + ax * dt * .20 * (th / .4 + .25), 2.6 * R, 38 * R); if (g.fast) { th = pot > .5 ? 16 * R : vus.has('raide') ? 4 * R : 32 * R; (m as any).e = true } if (essais >= 2 && vus.size > 1 && pot === 0 || essais >= 4 && pot === 0) { void g.say('r4'); for (let k = 0; k < 1;) { dt = await g.frame(); k += dt / (g.fast ? .1 : 1.5); t += dt; pot = Math.max(.01, Math.min(1, k)); dessin(0) } pot = 1; m.oui() }
    U.dit(`Règle la pente avec <kbd>Q</kbd> et <kbd>D</kbd>, puis <kbd>E</kbd> pour tirer${pot ? '. Les poteaux doublent la force' : ''}`); dessin(0); if (!m.oui()) continue; essais++; const f = force(), long = pied() < BORD, rai = f > capa()
    if (long || rai) { rate = long && !(rai && Math.tan(th) > .2) ? 'longue' : 'raide'; vus.add(rate); if (rate === 'raide') { g.audio.play('halage', { gain: .8 }); for (let k = 0; k < 1;) { dt = await g.frame(); t += dt; k += dt / 1.1; dessin(.16 * Math.sin(Math.min(1, k) * 1.4)) } g.audio.play('pierre', { gain: .7 }); for (let c = 0; c < 1;) { dt = await g.frame(); t += dt; c += dt / .7; dessin(.16, c * c * 150) } g.audio.play('boum', { gain: .6 }); if (g.quiet) await g.say('r2') } else if (g.quiet) await g.say('r3'); m.oui(); continue }
    void g.say('r5'); for (let k = 0, u = 9; k < 1;) { dt = await g.frame(); t += dt; u += dt; if (u > 1.7) { u = 0; g.audio.play('halage', { gain: .6 }); g.audio.play('pierre', { gain: .25, at: .9, dur: 1.2 }) } k += dt / (g.fast ? .3 : 7); dessin(smooth(0, 1, k)); U.dit('Tirez !') } break
  }
  g.audio.play('boum', { gain: .5 }); await g.until(() => g.quiet); U.fin(); await g.sceller('levage', { m: selon(essais, 2, 4), fait: `rampe trouvée en ${essais} essai${essais > 1 ? 's' : ''}`, or: 'deux essais au plus' }); P.fin(); await fin(g, m)
}

/** Sixième mystère : monter la pyramide de Snéfrou sans qu'elle s'ouvre. */
export async function pente(g: Game) {
  const m = debut(g), P = g.ui.planche(), U = g.ui.epreuve('pente'), x = P.x, SOL = 740, CX = 800, K = 4.15, B = 94.7; g.audio.play('papier', { gain: .5 }); void g.say('b1'); let t = 0, chutes = 0, haut = 0; U.or('Pour l’or : 106 m, sans effondrement')
  for (;;) {
    let h = 0, d = B, th = 54.4, f = 0, dit = false, son = 0; const prof: [number, number][] = [[B, 0]], fis: { x: number; y: number; a: number; l: number }[] = []
    const dessin = (tr = 0, tombe = 0) => {
      P.debut(); x.save(); x.translate((Math.random() - .5) * tr, (Math.random() - .5) * tr); const G2 = prof.map(([a, b]) => [CX - a * K, SOL - b * K * (1 - tombe * .75)]), D2 = prof.map(([a, b]) => [CX + a * K * (1 + tombe * .25), SOL - b * K * (1 - tombe * .75)]); x.fillStyle = '#e6cd94'; ligne(x, [...G2, ...[...D2].reverse()], true); x.fill(); x.fillStyle = '#7a4d1c30'; ligne(x, [[CX + 40, SOL], ...[...D2]], true); x.fill(); x.strokeStyle = ENCRE; x.lineWidth = 1; x.globalAlpha = .35; for (let i = 2; i < prof.length; i += 3) { ligne(x, [G2[i], D2[i]]); x.stroke() } x.globalAlpha = 1; x.lineWidth = 2.8; ligne(x, G2); x.stroke(); ligne(x, D2); x.stroke()
      x.strokeStyle = OCRE; for (const c of fis) { x.lineWidth = 1.2 + f * 2.6; x.beginPath(); let a = CX + c.x * K, b = SOL - c.y * K; x.moveTo(a, b); for (let i = 0; i < 5; i++) { a += Math.cos(c.a + (i % 2 ? .7 : -.6)) * c.l * f * 9; b -= Math.sin(c.a + (i % 2 ? .7 : -.6)) * c.l * f * 9; x.lineTo(a, b) } x.stroke() } x.restore()
      x.strokeStyle = ENCRE; x.lineWidth = 2.8; ligne(x, [[0, SOL], [1600, SOL]]); x.stroke(); x.strokeStyle = NIL; x.lineWidth = 2; x.setLineDash([10, 10]); const y1 = SOL - 100 * K; ligne(x, [[180, y1], [1420, y1]]); x.stroke(); x.setLineDash([]); mot(x, '100 m : le minimum du roi', 184, y1 - 10, 25, NIL)
      if (h < 99 && d > .5 && !tombe) { x.strokeStyle = OCRE; x.lineWidth = 2; x.setLineDash([5, 8]); const top = h + d * Math.tan(th * R); ligne(x, [[CX - d * K, SOL - h * K], [CX, SOL - top * K], [CX + d * K, SOL - h * K]]); x.stroke(); x.setLineDash([]); mot(x, `sommet prévu : ${Math.round(top)} m`, CX, Math.max(215, SOL - top * K - 12), 25, OCRE, 'center'); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) homme(x, CX + s * (d * K * (.25 + i * .19)), SOL - h * K, 26, 0, t * 7 + i * 2, s) }
      mot(x, `${th.toFixed(0)}°`, 1360, 640, 92, OCRE, 'center'); mot(x, 'pente posée', 1360, 676, 24, ENCRE, 'center'); mot(x, `${Math.round(h)} m`, 240, 640, 64, ENCRE, 'center'); mot(x, 'hauteur', 240, 676, 24, ENCRE, 'center'); mot(x, 'sol mou, qui s’enfonce', 184, SOL + 34, 24)
    }
    let perdu = false; while (d > .4) {
      const dt = await g.frame(), [ax] = g.input.axis(); t += dt; const libre = h > 25; if (libre) th = clamp(th + ax * dt * 9, 36, 58); if (g.fast && f > .5) th = Math.max(43, th - dt * 40); const v = g.fast ? 40 : 4.4 + h * .02, dh = Math.min(v * dt, d * Math.tan(th * R)); h += dh; d -= dh / Math.tan(th * R); if (h - prof[prof.length - 1][1] > 1.3) prof.push([d, h]); const ex = th - 45; f = Math.max(0, f + (dh / 4.7) * (ex > 0 ? ex / 9.4 * .048 * (1 + h / 40) * 1.05 : -.02)); if (f > .12 && fis.length < 4 + f * 16) fis.push({ x: (Math.random() - .5) * d * 1.5, y: h * (.1 + Math.random() * .7), a: Math.PI * (.3 + Math.random() * .4), l: .5 + Math.random() * .7 })
      if ((son -= dt) < 0) { son = f > .35 ? 1.1 : .8; g.audio.play(f > .35 ? 'pierre' : 'dalle', { gain: .18 + f * .3, dur: .5, rate: f > .35 ? .7 : 1.2 }) } if (f > .42 && !dit) { dit = true; g.audio.hush(); void g.say('b2') } U.jauge(f, f > .4); U.dit(!libre ? 'Les premières assises sont posées à 54 degrés…' : f > .4 ? 'Ça craque ! <kbd>Q</kbd> pour adoucir la pente' : '<kbd>Q</kbd> plus doux, <kbd>D</kbd> plus raide : garde les fissures sous contrôle'); dessin(f > .4 ? f * 7 : 0); if (f >= 1) { perdu = true; break }
    }
    if (!perdu) prof.push([0, h]); if (perdu) { g.audio.play('boum', { gain: 1 }); for (let k = 0; k < 1;) { const dt = await g.frame(); t += dt; k += dt / .9; dessin(14 * (1 - k), smooth(0, 1, k)) } chutes++; await g.say('b4'); continue } if (h < 100) { dessin(); await g.say('b5'); continue }
    haut = h; g.audio.play('or', { gain: .6 }); void g.say('b3'); let k = 0; await g.until(() => { dessin(); mot(x, `${Math.round(h)} mètres. La vraie : 105.`, CX, 860, 34, NIL, 'center'); k++; return k > 40 && g.quiet }); break
  }
  U.fin(); await g.sceller('pente', { m: chutes ? selon(chutes, 0, 1) : selon(-haut, -106, -102), fait: `${Math.round(haut)} m de haut${chutes ? `, après ${chutes} effondrement${chutes > 1 ? 's' : ''}` : ', du premier coup'}`, or: '106 m, sans effondrement' }); P.fin(); await fin(g, m)
}
