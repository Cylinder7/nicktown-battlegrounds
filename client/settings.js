const KEY = 'nicktown';
const moves = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaults = { name: '', char: 'isaac', sens: 1, volume: 0.7, shake: moves, flash: moves };
function load() { try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...defaults }; } }
export const settings = load();
export function save(patch) { Object.assign(settings, patch); try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private window */ } }
