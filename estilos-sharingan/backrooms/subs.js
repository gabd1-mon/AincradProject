// Legendas de TV da época (Line 21 / CEA-608): mono, branco em caixa preta por linha; descrições de som entre colchetes numa linha própria
import { CAPS, SDH } from './subs_data.js';
export { CAPS, SDH };
export function drawCaps(x, t) {
  const c = CAPS.find(c => t >= c.t0 && t < c.t1);
  const s = SDH.find(c => t >= c.t0 && t < c.t1);
  const rows = []; if (s) rows.push(s.text); if (c) rows.push(...c.rows);
  if (!rows.length) return;
  const fs = 46, cw = fs * .6, rh = 62, cx = 540, yb = 1432;
  x.font = `600 ${fs}px 'IBM Plex Mono'`; x.textBaseline = 'middle';
  const n = rows.length;
  rows.forEach((r, i) => {
    const y = yb - (n - 1 - i) * rh, w = (r.length + 2) * cw, x0 = Math.round(cx - w / 2);
    x.fillStyle = '#000'; x.fillRect(x0, Math.round(y - rh / 2), Math.round(w), rh);
    x.fillStyle = '#f2f2f2'; x.fillText(r, x0 + cw, y + 2);
  });
}
// Para readcheck / conferência
export function capText(t) { const c = CAPS.find(c => t >= c.t0 && t < c.t1); return c ? c.rows.join(' ') : ''; }
