/** Small DOM helpers */

/** @template T @param {string} sel @param {ParentNode} [root] @returns {T} */
export function $(sel, root = document) {
  const el = root.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return /** @type {T} */ (el);
}

/** @param {HTMLElement} el */
export function show(el) { el.classList.remove('hidden'); }
/** @param {HTMLElement} el */
export function hide(el) { el.classList.add('hidden'); }

/** @param {unknown} v */
export function clamp01(v){
  const x = typeof v === 'number' ? v : Number(v);
  return Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
}
