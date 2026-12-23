import { Room } from '../server/room.js';
import { DT } from '../shared/constants.js';
import { resetPlayer } from '../shared/movement.js';
import { History } from '../server/history.js';

export const FLAT = { boxes: [{ kind: 'ground', x0: -200, x1: 200, y0: -1, y1: 0, z0: -200, z1: 200 }], pads: [] };
export const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, viewTime: 1e9, ...o });

/** A room on flat ground with people standing where you put them: [char, x, z, yaw]. */
export function setup(...who) {
  const room = new Room({ map: FLAT, spawns: [[0, 0, 0]], rnd: () => 0.5 });
  const log = []; const ev = room.event.bind(room);
  room.event = (type, d) => { log.push({ e: type, ...d }); ev(type, d); };
  const es = who.map(([char, x, z, yaw = 0]) => {
    const e = room.add({ name: char, char, send: () => {} });
    resetPlayer(e.p, x, 0, z, yaw); e.history = new History(); e.history.push(0, e.p);
    e.keys = { yaw }; e.seq = 0;
    return e;
  });
  const run = (secs, each) => {
    for (let i = 0; i < Math.round(secs / DT); i++) {
      each?.(i);
      for (const e of es) if (room.players.has(e.id)) room.command(e.id, [cmd({ ...e.keys, seq: ++e.seq })]);
      room.tick(DT);
    }
  };
  /** Press buttons for a moment, then let go. */
  const press = (e, buttons, secs = 0.05) => { const k = e.keys; e.keys = { ...k, buttons: (k.buttons ?? 0) | buttons }; run(secs); e.keys = k; };
  return { room, es, run, press, log };
}
