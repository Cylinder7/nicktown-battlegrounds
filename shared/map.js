// Nicktown square. Collision boxes only; the client dresses each `kind` up.
const boxes = [];
const pads = [];
/** Box centred on (cx, cz) with its underside at y. */
function box(kind, cx, y, cz, w, h, d, extra) {
  boxes.push({ kind, x0: cx - w / 2, x1: cx + w / 2, y0: y, y1: y + h, z0: cz - d / 2, z1: cz + d / 2, ...extra });
}
function pad(x, y, z, v) { pads.push({ x, y, z, r: 1, v }); }

export const ARENA = 30;

box('ground', 0, -1, 0, 120, 1, 120);
// fences (taller to bump into than they look)
box('fence', 0, 0, -ARENA - 0.5, 62, 14, 1); box('fence', 0, 0, ARENA + 0.5, 62, 14, 1);
box('fence', -ARENA - 0.5, 0, 0, 1, 14, 62); box('fence', ARENA + 0.5, 0, 0, 1, 14, 62);

// fountain
box('fountainRim', 0, 0, -3, 7, 0.9, 1); box('fountainRim', 0, 0, 3, 7, 0.9, 1);
box('fountainRim', -3, 0, 0, 1, 0.9, 5); box('fountainRim', 3, 0, 0, 1, 0.9, 5);
box('fountainWater', 0, 0, 0, 5, 0.4, 5);
box('fountainColumn', 0, 0.4, 0, 1.4, 2.2, 1.4);
box('fountainTop', 0, 2.6, 0, 2.6, 0.4, 2.6);

// garage (north-west) with a crate climb and a roof hut
box('garage', -19, 0, -20, 14, 4.4, 12);
box('garageLip', -19, 4.4, -25.8, 14, 0.7, 0.4); box('garageLip', -25.8, 4.4, -20, 0.4, 0.7, 12);
box('hut', -22.5, 4.4, -23, 3.5, 2.4, 3.2);
box('crate', -10.9, 0, -23.5, 1.6, 1.6, 1.6); box('crate', -10.9, 0, -21.7, 1.6, 1.6, 1.6);
box('crate', -10.9, 1.6, -23.5, 1.6, 1.6, 1.6);
box('crate', -8.4, 0, -16.2, 1.4, 1.4, 1.4);
pad(-16, 0, -12, 13.5);

// diner (north-east) with a bouncy awning
box('diner', 19, 0, -21, 16, 4, 10);
box('awning', 19, 2.5, -15, 12, 0.3, 2, { bounce: 11.5 });
box('dinerSign', 19, 4, -17.2, 7, 2.2, 0.6);
box('vent', 24, 4, -23, 2, 1.3, 2); box('vent', 13.5, 4, -23.5, 1.5, 1, 1.5);
pad(9, 0, -19, 13);

// basketball court (south-west) with bleachers
for (let i = 0; i < 4; i++) box('bleacher', -28.6 + i * 1.1, 0, 19, 1.1, 2 - i * 0.5, 11);
box('hoopPost', -16, 0, 27.6, 0.4, 3.4, 0.4); box('hoopBoard', -16, 3, 27.1, 2.2, 1.3, 0.2);
box('hoopPost', -16, 0, 10.4, 0.4, 3.4, 0.4); box('hoopBoard', -16, 3, 10.9, 2.2, 1.3, 0.2);
pad(-9.5, 0, 26, 12);

// soccer pitch (south-east) with stands
for (const s of [-1, 1]) {
  const x = 19 + s * 8.4;
  box('goalPost', x, 0, 17, 0.2, 2.4, 0.2); box('goalPost', x, 0, 21, 0.2, 2.4, 0.2);
  box('goalBar', x, 2.4, 19, 0.2, 0.2, 4.2);
}
for (let i = 0; i < 4; i++) box('stand', 19, 0, 28.9 - i * 1.1, 13, 2 - i * 0.5, 1.1);
pad(9.5, 0, 26, 12);

// street furniture
box('carBody', -8, 0, 7.5, 4.4, 0.95, 2, { tint: '#8c3a3a' }); box('carCab', -8.2, 0.95, 7.5, 2.3, 0.65, 1.7, { tint: '#8c3a3a' });
box('carBody', 9.2, 0, -8.5, 2, 0.95, 4.4, { tint: '#3b6f8f' }); box('carCab', 9.2, 0.95, -8.3, 1.7, 0.65, 2.3, { tint: '#3b6f8f' });
box('carBody', 25, 0, 4, 4.4, 0.95, 2, { tint: '#b98f3d' }); box('carCab', 25.2, 0.95, 4, 2.3, 0.65, 1.7, { tint: '#b98f3d' });
box('dumpster', -27.5, 0, -6, 2, 1.5, 3.4); box('dumpster', 27.8, 0, -9.5, 2, 1.5, 3.4);
box('bench', -6.5, 0, -5.5, 0.8, 0.5, 2.6); box('bench', 6.5, 0, 5.5, 0.8, 0.5, 2.6);
box('bench', 6, 0, -5.8, 2.6, 0.5, 0.8); box('bench', -20, 0, 6.2, 2.6, 0.5, 0.8);
box('busPost', -25, 0, 2.6, 0.2, 2.6, 0.2); box('busPost', -21, 0, 2.6, 0.2, 2.6, 0.2);
box('busRoof', -23, 2.6, 2, 4.8, 0.2, 2.2); box('busBack', -23, 0.5, 2.9, 4.2, 1.9, 0.1);
export const LAMPS = [[-7, -9.5], [7.5, 9.5], [-12, 3], [13, 0], [-3, 16], [3, -17], [-28.5, -10], [28.5, 11]];
for (const [x, z] of LAMPS) box('lamp', x, 0, z, 0.3, 5, 0.3);

export const SPAWNS = [
  [0, 0, 10], [0, 0, -10], [-14, 0, 0], [15, 0, 3], [-16, 0, 19], [19, 0, 19], [-14, 4.4, -18], [17, 4, -20],
  [-27, 0, -12], [27, 0, -3], [0, 0, 26], [4, 0, -26],
];

export const MAP = { boxes, pads };
