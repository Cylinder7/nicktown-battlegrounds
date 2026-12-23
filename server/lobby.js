import { Room } from './room.js';
import { cleanCode } from '../shared/protocol.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 40;

/** Finds or opens the right room for each person, and closes empty ones. */
export class Lobby {
  constructor(rnd = Math.random) { this.rooms = new Map(); this.rnd = rnd; }
  newCode() {
    for (;;) {
      const c = Array.from({ length: 5 }, () => LETTERS[Math.floor(this.rnd() * LETTERS.length)]).join('');
      if (!this.rooms.has(c)) return c;
    }
  }
  open(mode, code = this.newCode()) {
    if (this.rooms.size >= MAX_ROOMS) return null;
    const r = new Room({ code, mode, rnd: this.rnd });
    this.rooms.set(code, r);
    return r;
  }
  /** Returns { room, me } or { error }. */
  join({ mode, code, bots, name, char }, send) {
    let room;
    if (mode === 'practice') { room = this.open('practice'); }
    else if (mode === 'private') {
      const c = code == null || code === '' ? null : cleanCode(code);
      if (code && !c) return { error: 'badcode' };
      room = c ? this.rooms.get(c) ?? this.open('private', c) : this.open('private');
    } else {
      room = [...this.rooms.values()].filter((r) => r.mode === 'public' && !r.full).sort((a, b) => b.humans - a.humans)[0] ?? this.open('public');
    }
    if (!room) return { error: 'busy' };
    if (room.full) return { error: 'full' };
    const me = room.add({ name, char, send });
    if (mode === 'practice') room.setBots(Number.isInteger(bots) ? Math.max(1, bots) : 3);
    return { room, me };
  }
  leave(room, id) { room.remove(id); if (!room.humans) this.rooms.delete(room.code); }
  tick(dt) { for (const r of this.rooms.values()) r.tick(dt); }
}
