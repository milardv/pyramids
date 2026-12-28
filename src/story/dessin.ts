import { homme } from './planches'

export const ENCRE = '#1f130a', OCRE = '#a63a1c', NIL = '#1c6f6b', SABLE = '#e6cd94', CLAIR = '#f6ebcb', GRANITE = '#b9836f', ROC = '#b98d5a', NUIT = '#1f2c3d', OR = '#e0982f'
/** Taille de la feuille des écriteaux. */
export const LARGE = 1000, HAUT = 520
export type Pt = [number, number]
const doux = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t) }
export const entre = (a: number, b: number, k: number) => a + (b - a) * k
export const hasard = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }

/** Un croquis animé : `p` avance de temps en temps (0, 1, 2), `t` tourne en continu. */
export class Dessin {
  p = 0; t = 0
  constructor(readonly x: CanvasRenderingContext2D) {}
  /** Avancée du passage au temps i, adoucie ; `a` et `b` en découpent une partie. */
  k(i: number, a = 0, b = 1) { return doux((this.p - i + 1 - a) / (b - a)) }
  /** Présence limitée au temps i. */
  seul(i: number) { return Math.min(this.k(i), 1 - this.k(i + 1)) }
  avec(alpha: number, f: () => void) { if (alpha < .01) return; const x = this.x, a = x.globalAlpha; x.globalAlpha = a * Math.min(1, alpha); f(); x.globalAlpha = a }
  a(px: number, py: number, f: () => void, rot = 0, s = 1) { const x = this.x; x.save(); x.translate(px, py); if (rot) x.rotate(rot); if (s !== 1) x.scale(s, s); f(); x.restore() }
  private chemin(p: Pt[], ferme: boolean) { const x = this.x; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); if (ferme) x.closePath() }
  forme(p: Pt[], fond: string | null = CLAIR, trait: string | null = ENCRE, w = 2.4) { const x = this.x; this.chemin(p, true); if (fond) { x.fillStyle = fond; x.fill() } if (trait) { x.strokeStyle = trait; x.lineWidth = w; x.stroke() } }
  trait(p: Pt[], c = ENCRE, w = 2.4, dash?: number[]) { const x = this.x; if (dash) x.setLineDash(dash); this.chemin(p, false); x.strokeStyle = c; x.lineWidth = w; x.stroke(); if (dash) x.setLineDash([]) }
  /** Position à la fraction k d'une ligne brisée, et début de cette ligne. */
  suit(p: Pt[], k: number): { au: Pt; fait: Pt[] } { const L = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); let r = Math.max(0, Math.min(1, k)) * L.reduce((a, b) => a + b, 0); const fait: Pt[] = [p[0]]; for (let i = 0; i < L.length; i++) { if (r <= L[i] || i === L.length - 1) { const u = L[i] ? Math.min(1, r / L[i]) : 1, au: Pt = [entre(p[i][0], p[i + 1][0], u), entre(p[i][1], p[i + 1][1], u)]; fait.push(au); return { au, fait } } r -= L[i]; fait.push(p[i + 1]) } return { au: p[0], fait } }
  trace(p: Pt[], k: number, c = ENCRE, w = 2.4, dash?: number[]) { if (k <= .002) return p[0]; const s = this.suit(p, k); this.trait(s.fait, c, w, dash); return s.au }
  rect(a: number, b: number, w: number, h: number, fond: string | null = CLAIR, trait: string | null = ENCRE, l = 2.4) { const x = this.x; if (fond) { x.fillStyle = fond; x.fillRect(a, b, w, h) } if (trait) { x.strokeStyle = trait; x.lineWidth = l; x.strokeRect(a, b, w, h) } }
  rond(a: number, b: number, r: number, fond: string | null = ENCRE, trait: string | null = null, w = 2.4) { const x = this.x; x.beginPath(); x.arc(a, b, Math.max(0, r), 0, 7); if (fond) { x.fillStyle = fond; x.fill() } if (trait) { x.strokeStyle = trait; x.lineWidth = w; x.stroke() } }
  mot(t: string, a: number, b: number, s = 25, c = ENCRE, al: CanvasTextAlign = 'left') { const x = this.x; x.fillStyle = c; x.textAlign = al; x.font = `${s}px "IM Fell DW Pica"`; x.fillText(t, a, b) }
  titre(t: string, a: number, b: number, s = 34, c = OCRE, al: CanvasTextAlign = 'center') { const x = this.x; x.fillStyle = c; x.textAlign = al; x.font = `${s}px "IM Fell DW Pica SC"`; x.fillText(t, a, b) }
  fleche(a: number, b: number, c: number, d: number, col = OCRE, w = 4) { const g = Math.atan2(d - b, c - a), s = 7 + w * 2; this.trait([[a, b], [c - Math.cos(g) * s * .6, d - Math.sin(g) * s * .6]], col, w); this.forme([[c, d], [c - Math.cos(g - .42) * s, d - Math.sin(g - .42) * s], [c - Math.cos(g + .42) * s, d - Math.sin(g + .42) * s]], col, null) }
  /** Cote entre deux points, à l'horizontale ou à la verticale. */
  cote(a: number, b: number, c: number, d: number, t: string, col = OCRE, s = 26) { const v = Math.abs(a - c) < 1; this.trait([[a, b], [c, d]], col, 2.4); for (const [u, w] of [[a, b], [c, d]]) this.trait(v ? [[u - 7, w], [u + 7, w]] : [[u, w - 7], [u, w + 7]], col, 2.4); v ? this.mot(t, a + 13, (b + d) / 2 + 8, s, col) : this.mot(t, (a + c) / 2, b + 30, s, col, 'center') }
  /** Silhouette debout. `bras` : 0 le long du corps, 1 levés. */
  debout(a: number, b: number, h: number, c = ENCRE, bras = 0, sens = 1) { const x = this.x; this.a(a, b, () => { x.scale(sens, 1); x.strokeStyle = x.fillStyle = c; x.lineWidth = h * .10; x.beginPath(); x.moveTo(-h * .08, 0); x.lineTo(-h * .03, -h * .46); x.lineTo(h * .08, 0); x.moveTo(0, -h * .46); x.lineTo(0, -h * .8); x.moveTo(h * .20, entre(-h * .46, -h * .98, bras)); x.lineTo(0, -h * .76); x.lineTo(-h * .16, -h * .46); x.stroke(); x.beginPath(); x.arc(0, -h * .92, h * .09, 0, 7); x.fill(); x.fillStyle = CLAIR; x.fillRect(-h * .09, -h * .5, h * .18, h * .17) }) }
  tire(a: number, b: number, h: number, ang = 0, sens = 1, vite = 6, i = 0) { homme(this.x, a, b, h, ang, this.t * vite + i * 1.7, sens) }
  /** Pyramide en coupe, avec ses rangs. */
  pyramide(cx: number, y: number, d: number, h: number, fond = SABLE, rangs = 0) { this.forme([[cx - d, y], [cx, y - h], [cx + d, y]], fond); if (rangs) this.avec(.28, () => { for (let i = 1; i < rangs; i++) { const v = i / rangs; this.trait([[cx - d * (1 - v), y - h * v], [cx + d * (1 - v), y - h * v]], ENCRE, 1) } }); this.avec(.16, () => this.forme([[cx, y - h], [cx + d, y], [cx + d * .28, y]], '#5a3415', null)) }
  sol(y: number, a = 0, b = LARGE) { this.trait([[a, y], [b, y]], ENCRE, 2.8) }
  hachures(a: number, y: number, b: number, n = 24) { this.avec(.4, () => { for (let i = 0; i < n; i++) { const u = entre(a, b, (i + .5) / n); this.trait([[u, y], [u - 10, y + 13]], ENCRE, 1.3) } }) }
  /** Fond de ciel nocturne. */
  nuit(a: number, b: number, w: number, h: number, alpha = 1) { this.avec(alpha, () => { this.rect(a, b, w, h, NUIT, null); for (let i = 0; i < 60; i++) this.avec(.4 + .5 * Math.abs(Math.sin(this.t * .8 + i)), () => this.rond(a + hasard(i) * w, b + hasard(i + 90) * h, 1 + hasard(i + 40) * 1.5, '#f6ebcb')) }) }
  soleil(a: number, b: number, r: number) { this.rond(a, b, r, OR); this.avec(.7, () => { for (let i = 0; i < 12; i++) { const g = i / 12 * 6.283 + this.t * .15; this.trait([[a + Math.cos(g) * r * 1.3, b + Math.sin(g) * r * 1.3], [a + Math.cos(g) * r * 1.62, b + Math.sin(g) * r * 1.62]], OR, 3) } }) }
}
