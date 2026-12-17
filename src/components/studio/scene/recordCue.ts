import type { AlbumId } from './MusicAlbums';

// The software frame loop can pipeline two small submissions while a record
// is changing. Continuous listening must never keep the scene in motion mode.
export const changingRecords = new WeakSet<object>();

export type Phase = 'idle' | 'fade' | 'lift' | 'park' | 'brake' | 'return' | 'shelved'
  | 'fetch' | 'spin' | 'swing' | 'lower' | 'contact';

// All distances are relative to the AR-XA origin, in millimetres. Sleeves
// are spaced 23 mm apart in the cube centred 250 mm left of the deck.
export const slotX = (id: AlbumId) => (id - 5.5) * 23 - 250;
export const slotY = -185.5;
export const seatY = 99.6;
const rpm = Math.PI * 10 / 9;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));

// One physical transport survives every request. Only the record in transit
// or on the platter leaves its numbered sleeve. A replacement request changes
// the destination without reconstructing the pose or resetting the platter.
export class RecordCue {
  id = 0;
  phase: Phase = 'idle';
  album: AlbumId | null = null;
  target: AlbumId | null = null;
  travel = 0; // slot 0 .. spindle 1
  speed = 0;
  angle = 0;
  arm = 0; // rest 0 .. lead-in 1
  lift = 0;
  lever = 0;
  private last = 0;
  private fadeEnd = 0;
  private rackReady = 0;

  get settled() {
    return this.phase === 'idle' || this.phase === 'contact';
  }

  request(target: AlbumId | null, now: number, fade = false, fromRack = false) {
    this.id++;
    this.target = target;
    this.last = now;
    if (fromRack) this.rackReady = now + 410;
    if (fade) {
      this.phase = 'fade';
      this.fadeEnd = now + 250;
    } else if (!target && this.phase === 'fade') this.phase = 'lift';
    else if (this.phase === 'contact' || this.phase === 'lower') this.phase = 'lift';
    else if (this.phase === 'swing') this.phase = 'park';
    else if (this.phase === 'fetch' || this.phase === 'return') {
      this.phase = target === this.album ? 'fetch' : 'return';
    } else if (this.phase === 'idle' || this.phase === 'spin' || this.phase === 'brake') this.atRest();
    return this.id;
  }

  private atRest() {
    if (this.target && this.target === this.album) this.phase = 'spin';
    else if (this.speed > 0) this.phase = 'brake';
    else if (!this.target) this.phase = 'idle';
    else this.phase = this.album ? 'return' : 'shelved';
  }

  advance(now: number, reduced: boolean, tailSilent = true) {
    // Never skip a mechanical boundary, even on return from a background tab.
    const dt = Math.min(90, Math.max(0, now - this.last));
    this.last = now;
    const before = this.speed;
    if (reduced && this.phase !== 'fade') {
      if (this.target || this.travel < 1) this.album = this.target;
      this.travel = this.album ? 1 : 0;
      this.lever = this.lift = this.speed = 0;
      this.arm = this.target ? 1 : 0;
      this.phase = this.target ? 'contact' : 'idle';
      return;
    }
    switch (this.phase) {
      case 'idle': return;
      case 'fade':
        if (tailSilent && now >= this.fadeEnd) this.phase = 'lift';
        break;
      case 'lift':
        this.lift = clamp(this.lift + dt / 145);
        if (this.lift === 1) this.phase = 'park';
        break;
      case 'park':
        this.arm = clamp(this.arm - dt / 200);
        if (!this.arm) this.lift = clamp(this.lift - dt / 80);
        if (!this.arm && !this.lift) this.atRest();
        break;
      case 'brake':
        this.speed = clamp(this.speed - dt / 905);
        if (!this.speed) this.atRest();
        break;
      case 'return':
        this.travel = clamp(this.travel - dt / 690);
        if (!this.travel) {
          this.album = null;
          this.phase = 'shelved';
        }
        break;
      case 'shelved':
        if (!this.target) this.phase = 'idle';
        else if (now >= this.rackReady) {
          this.album = this.target;
          this.phase = 'fetch';
        }
        break;
      case 'fetch':
        this.travel = clamp(this.travel + dt / 690);
        if (this.travel === 1) this.phase = 'spin';
        break;
      case 'spin':
        this.speed = clamp(this.speed + dt / 300);
        if (this.speed === 1) this.phase = 'swing';
        break;
      case 'swing':
        this.lift = clamp(this.lift + dt / 90);
        if (this.lift === 1) this.arm = clamp(this.arm + dt / 255);
        if (this.arm === 1) this.phase = 'lower';
        break;
      case 'lower':
        this.lift = clamp(this.lift - dt / 155);
        if (!this.lift) this.phase = 'contact';
        break;
      case 'contact': this.speed = 1; break;
    }
    const raised = this.phase === 'fade' || this.phase === 'lift' || this.phase === 'swing';
    this.lever = clamp(this.lever + (raised ? 1 : -1) * dt / 120);
    this.angle = (this.angle - rpm * (ease(before) + ease(this.speed)) * dt / 2000) % (2 * Math.PI);
  }
}

// Extract through the front of the sleeve before turning the face towards
// the listener. Cross the console lip above the deck and seat vertically.
export function recordPose(id: AlbumId, travel: number, angle: number) {
  const ramp = (a: number, b: number) => ease(clamp((travel - a) / (b - a)));
  const across = ramp(.36, .84);
  const up = ramp(.31, .69);
  const down = ramp(.71, 1);
  return {
    x: slotX(id) + (-49 - slotX(id)) * across,
    y: travel === 1 ? seatY : slotY + (340 - slotY) * up - (340 - seatY) * down,
    z: 485 * ramp(0, .44) * (1 - ramp(.53, .91)),
    pitch: -Math.PI / 2 * ramp(.47, .82),
    yaw: Math.PI / 2 * (1 - ramp(.305, .58)),
    roll: angle,
  };
}
