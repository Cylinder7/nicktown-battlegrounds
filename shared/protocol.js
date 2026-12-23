// Message shapes. Everything is JSON text over one WebSocket.
export const FLAG = { GROUND: 1, BLOCK: 2, DEAD: 4, INV: 8, INVIS: 16, SLOW: 32, DASH: 64 };

export const encodeCmd = (c) => [c.seq, r3(c.mx), r3(c.mz), r4(c.yaw), r4(c.pitch), c.buttons, r3(c.viewTime)];
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const r4 = (v) => Math.round(v * 10000) / 10000;

/** The browser runs the rounded command too, so both sides simulate the same numbers. */
export function decodeCmd(a) {
  if (!Array.isArray(a) || a.length !== 7 || !a.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const [seq, mx, mz, yaw, pitch, buttons, viewTime] = a;
  if (!Number.isInteger(seq) || seq < 0 || !Number.isInteger(buttons) || buttons < 0 || buttons > 127) return null;
  if (Math.abs(mx) > 1.01 || Math.abs(mz) > 1.01 || Math.abs(yaw) > 1e4 || Math.abs(pitch) > 1.6) return null;
  return { seq, mx, mz, yaw, pitch, buttons, viewTime };
}

export function cleanName(v) {
  const s = String(typeof v === 'string' ? v : '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, 16).join('').trim() || 'Player';
}
export const cleanCode = (v) => (typeof v === 'string' && /^[A-Z0-9]{4,6}$/.test(v.toUpperCase()) ? v.toUpperCase() : null);
