const MARCHE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD'])
/** Déplacements selon la position (ZQSD ou WASD), commandes selon la lettre gravée : le M d'un clavier français n'est pas à la place du M américain. */
const touche = (e: KeyboardEvent) => !MARCHE.has(e.code) && /^[tmjvcehf]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.code
/** Clavier, souris, manette, tactile. */
export class Input {
  keys = new Set<string>(); dx = 0; dy = 0; private pressed = new Set<string>(); locked = false; enabled = true; wheel = 0; touch = { x: 0, y: 0, on: false }; isTouch = matchMedia('(pointer: coarse)').matches
  onKey: (c: string) => void = () => {}; onUnlock: () => void = () => {}; private wanted = false
  constructor(readonly el: HTMLElement) {
    addEventListener('keydown', e => { const c = touche(e); if (e.repeat) { if (['Space', 'Tab'].includes(c)) e.preventDefault(); return } this.keys.add(c); this.pressed.add(c); if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault(); this.onKey(c) })
    addEventListener('keyup', e => this.keys.delete(touche(e))); addEventListener('blur', () => this.keys.clear())
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked && this.wanted) { this.wanted = false; this.onUnlock() } })
    addEventListener('mousemove', e => { if (this.locked || this.drag) { this.dx += clampMove(e.movementX); this.dy += clampMove(e.movementY) } })
    el.addEventListener('mousedown', () => { if (this.enabled && !this.locked) { this.lock(); this.drag = true } else if (this.locked) this.pressed.add('Click') }); addEventListener('mouseup', () => { this.drag = false })
    el.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY) }, { passive: true })
    let look = -1, move = -1, lx = 0, ly = 0, ox = 0, oy = 0
    el.addEventListener('touchstart', e => { for (const t of e.changedTouches) { if (t.clientX < innerWidth * .42 && move < 0) { move = t.identifier; ox = t.clientX; oy = t.clientY; this.touch.on = true } else if (look < 0) { look = t.identifier; lx = t.clientX; ly = t.clientY } } }, { passive: true })
    el.addEventListener('touchmove', e => { for (const t of e.changedTouches) { if (t.identifier === move) { this.touch.x = Math.max(-1, Math.min(1, (t.clientX - ox) / 55)); this.touch.y = Math.max(-1, Math.min(1, (t.clientY - oy) / 55)) } else if (t.identifier === look) { this.dx += (t.clientX - lx) * 2.2; this.dy += (t.clientY - ly) * 2.2; lx = t.clientX; ly = t.clientY } } }, { passive: true })
    const end = (e: TouchEvent) => { for (const t of e.changedTouches) { if (t.identifier === move) { move = -1; this.touch = { x: 0, y: 0, on: false } } if (t.identifier === look) look = -1 } }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end)
  }
  private drag = false
  lock() { if (this.isTouch) return; try { const p = this.el.requestPointerLock() as any; this.wanted = true; p?.catch?.(() => { this.wanted = false }) } catch { this.wanted = false } }
  unlock() { this.wanted = false; if (document.pointerLockElement) document.exitPointerLock() }
  hit(c: string) { return this.pressed.has(c) }
  tap(c: string) { this.pressed.add(c); this.onKey(c) }
  axis(): [number, number, boolean] {
    const k = (...c: string[]) => c.some(x => this.keys.has(x)) ? 1 : 0; let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), run = !!k('ShiftLeft', 'ShiftRight')
    if (this.touch.on) { x = this.touch.x; y = -this.touch.y; run = Math.hypot(x, y) > .95 }
    const g = navigator.getGamepads?.()[0]; if (g) { const z = (v: number) => Math.abs(v) < .16 ? 0 : v; x += z(g.axes[0]); y -= z(g.axes[1]); this.dx += z(g.axes[2]) * 16; this.dy += z(g.axes[3]) * 12; if (g.buttons[10]?.pressed || g.buttons[5]?.pressed) run = true; const map: Record<number, string> = { 0: 'Space', 2: 'KeyE', 3: 'KeyT', 8: 'KeyM', 1: 'KeyC', 11: 'KeyV', 4: 'Enter', 12: 'KeyJ', 13: 'KeyH' }; for (const b in map) { const on = g.buttons[+b]?.pressed; if (on && !this.pad.has(+b)) { this.pad.add(+b); this.tap(map[b]) } else if (!on) this.pad.delete(+b) } }
    const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l, run] : [x, y, run]
  }
  private pad = new Set<number>()
  /** Mouvement de l'image qui vient de s'écouler, pour ce qui s'exécute après elle. */
  vu = { dx: 0, dy: 0, wheel: 0 }
  flush() { this.vu = { dx: this.dx, dy: this.dy, wheel: this.wheel }; this.dx = this.dy = this.wheel = 0; this.pressed.clear() }
}
const clampMove = (v: number) => Math.abs(v) > 280 ? 0 : v
