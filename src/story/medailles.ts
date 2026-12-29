export const METAUX = ['', 'Cuivre', 'Argent', 'Or'] as const
export type Medaille = 1 | 2 | 3
/** Résultat d'une épreuve : la médaille, ce qu'on a fait, ce qu'il faut pour l'or. */
export interface Bilan { m: Medaille; fait: string; or: string }
/** Or jusqu'à `a`, argent jusqu'à `b`, cuivre ensuite. */
export const selon = (v: number, a: number, b: number): Medaille => v <= a ? 3 : v <= b ? 2 : 1
export const medaille = (m: number, cls = '') => `<svg class="medaille m${m} ${cls}" viewBox="0 0 32 40"><path class="ruban" d="M9 1h14l-4 14h-6z"/><circle cx="16" cy="26" r="12"/><circle class="in" cx="16" cy="26" r="9"/><path class="in" d="M16 19.500a2.500 2.500 0 1 0 .1 0M11 27q5-4 10 0v3q-5 4-10 0z"/></svg>`
