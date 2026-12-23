// Metres, seconds, radians. A yaw of 0 looks along +z; forward = (sin yaw, cos yaw).
export const DT = 1 / 60;
export const TICK_HZ = 60;
export const SNAPSHOT_HZ = 20;
export const INTERP_DELAY = 0.1;
export const MAX_REWIND = 0.35;

export const MAX_PLAYERS = 8;
export const KOS_TO_WIN = 10;
export const RESPAWN_TIME = 3;
export const RESULTS_TIME = 10;
export const PUBLIC_FILL = 4; // bots keep the public match at this many fighters
export const KO_CREDIT_TIME = 8;

export const BTN = { JUMP: 1, ATTACK: 2, BLOCK: 4, DASH: 8, S1: 16, S2: 32, ULT: 64 };

export const BODY = { r: 0.4, h: 1.85, step: 0.55 };

export const MOVE = {
  groundAccel: 75, groundStop: 80, airAccel: 32, airStop: 6, overspeedDrag: 26, stunDrag: 14,
  jumpV: 9, doubleJumpV: 8.4, gravUp: 22, gravDown: 30, gravCut: 55, maxFall: 28,
  coyote: 0.1, jumpBuffer: 0.12,
  dashSpeed: 20, dashTime: 0.2, dashCarry: 0.55, dashInvuln: 0.22, dashCooldown: 1.5,
  blockScale: 0.4, slowScale: 0.6, turnRate: 18,
};

export const GUARD = { max: 40, regen: 12, regenDelay: 1.2, breakStun: 1.2, reduce: 0.85 };
export const ULT_MAX = 100;
