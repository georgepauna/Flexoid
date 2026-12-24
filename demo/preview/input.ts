// One state for every way in: the pad (through the Android shell, or the browser's Gamepad API), the keyboard
// standing in for it on a desk, and fingers or a mouse on the picture.

/** In the order of the web's standard gamepad, which is also the order of the bits the shell sends. */
export const BUTTONS = ['a', 'b', 'x', 'y', 'l1', 'r1', 'l2', 'r2', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'] as const;
export type Button = (typeof BUTTONS)[number];
const BIT = Object.fromEntries(BUTTONS.map((b, i) => [b, 1 << i])) as Record<Button, number>;

/** The keyboard as a pad: WASD the left stick, IJKL the right, the arrows the cross. */
const KEYS: Record<string, Button> = {
  Space: 'a', Escape: 'b', Backspace: 'b', KeyX: 'x', KeyY: 'y', KeyQ: 'l1', KeyE: 'r1', KeyF: 'l3', KeyR: 'r3',
  Enter: 'start', KeyM: 'select', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};
const DEAD = 0.16;
const dead = (v: number) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD)) / (1 - DEAD));
const HOLD = 0.38, AGAIN = 0.085;

export class Input {
  lx = 0;
  ly = 0;
  rx = 0;
  ry = 0;
  lt = 0;
  rt = 0;
  /** What was used last: the hints on screen follow it. `keys`: the keyboard, standing in for the pad. */
  mode: 'pad' | 'keys' | 'touch' = 'touch';
  /** Fingers on the picture since the last frame: a drag in pixels, a pinch as a factor, two fingers moved up or down. */
  dragX = 0;
  dragY = 0;
  pinch = 1;
  lift = 0;
  taps: { x: number; y: number }[] = [];
  /** A stick under the left thumb on the glass, for a view that walks: on while no pad has been seen. */
  thumb = false;

  private now = 0;
  private before = 0;
  private held = new Float32Array(BUTTONS.length);
  private again = 0;
  /** How long each button was down when it was last let go. */
  private was = new Float32Array(BUTTONS.length);
  private native: { axes: number[]; bits: number } | null = null;
  /** Buttons that went down and perhaps up again between two frames: each still counts as pressed for one. */
  private hits = 0;
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number; x0: number; y0: number; t: number; stick: boolean }>();
  private stick = { x: 0, y: 0 };
  private knob: HTMLElement;

  constructor(private surface: HTMLElement) {
    (window as any).__pad = (axes: number[], bits: number, hits = 0) => {
      this.native = { axes, bits };
      this.hits |= hits;
    };
    // a button that was clicked would keep the focus, and be pressed again by the keys that stand in for the pad; one that Tab has gone to keeps it
    document.addEventListener('pointerup', () => setTimeout(() => document.activeElement instanceof HTMLButtonElement && document.activeElement.blur()));
    addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.matches('textarea, input:not([type=range])')) return;
      if (t.matches('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (t.matches('input') && e.code.startsWith('Arrow')) return;
      if (KEYS[e.code] || /^Key[WASDIJKLZC]$/.test(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (KEYS[e.code] && !e.repeat) this.hits |= BIT[KEYS[e.code]];
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this.knob = document.createElement('div');
    this.knob.className = 'thumb';
    this.knob.hidden = true;
    document.body.append(this.knob);
    surface.addEventListener('pointerdown', (e) => {
      surface.setPointerCapture(e.pointerId);
      const box = surface.getBoundingClientRect(), stick = this.thumb && this.mode === 'touch' && e.pointerType === 'touch' && e.clientX - box.left < box.width * 0.5 && ![...this.pointers.values()].some((p) => p.stick);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), stick });
      this.mode = 'touch';
      if (stick) {
        this.knob.hidden = false;
        this.knob.style.left = `${e.clientX}px`;
        this.knob.style.top = `${e.clientY}px`;
      }
    });
    surface.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (p.stick) {
        const R = 56;
        const sx = (e.clientX - p.x0) / R, sy = (e.clientY - p.y0) / R, m = Math.max(1, Math.hypot(sx, sy));
        this.stick.x = sx / m;
        this.stick.y = sy / m;
        this.knob.style.setProperty('--x', `${(sx / m) * R}px`);
        this.knob.style.setProperty('--y', `${(sy / m) * R}px`);
      } else {
        const free = [...this.pointers.values()].filter((q) => !q.stick);
        if (free.length === 1) {
          this.dragX += dx;
          this.dragY += dy;
        } else if (free.length === 2) {
          const o = free.find((q) => q !== p)!;
          const was = Math.hypot(p.x - o.x, p.y - o.y), is = Math.hypot(e.clientX - o.x, e.clientY - o.y);
          if (was > 8 && is > 8) this.pinch *= is / was;
          this.lift += dy / 2;
        }
      }
      p.x = e.clientX;
      p.y = e.clientY;
    });
    const up = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (p.stick) {
        this.stick.x = this.stick.y = 0;
        this.knob.hidden = true;
        this.knob.style.setProperty('--x', '0px');
        this.knob.style.setProperty('--y', '0px');
      } else if (e.type === 'pointerup' && performance.now() - p.t < 300 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 10) {
        const box = surface.getBoundingClientRect();
        this.taps.push({ x: e.clientX - box.left, y: e.clientY - box.top });
      }
    };
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', up);
    surface.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.pinch *= Math.exp(-e.deltaY * 0.0012);
    }, { passive: false });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Once a frame, before anything reads the state. */
  poll(dt: number): void {
    let bits = this.hits & ~this.now;
    // (let go and pressed again within one long frame: up for this one, down in the next)
    const twice = (this.hits &= this.now);
    const ax = [0, 0, 0, 0, 0, 0];
    if (this.native) {
      bits |= this.native.bits;
      this.native.axes.forEach((v, i) => (ax[i] = v));
    } else if (navigator.getGamepads) {
      for (const pad of navigator.getGamepads()) {
        if (!pad || pad.mapping !== 'standard') continue;
        pad.buttons.forEach((b, i) => i < 16 && b.pressed && (bits |= 1 << i));
        pad.axes.forEach((v, i) => i < 4 && (ax[i] = v));
        ax[4] = pad.buttons[6]?.value ?? 0;
        ax[5] = pad.buttons[7]?.value ?? 0;
        break;
      }
    }
    const k = (code: string) => (this.keys.has(code) ? 1 : 0);
    for (const code of this.keys) if (KEYS[code]) bits |= BIT[KEYS[code]];
    const key = [k('KeyD') - k('KeyA'), k('KeyS') - k('KeyW'), k('KeyL') - k('KeyJ'), k('KeyK') - k('KeyI'), k('KeyZ'), k('KeyC')];
    const keyed = this.keys.size > 0 && (key.some((v) => v !== 0) || [...this.keys].some((c) => KEYS[c]));
    if (keyed) this.mode = 'keys';
    else if (bits !== 0 || ax.some((v) => Math.abs(v) > 0.5)) this.mode = 'pad';
    this.lx = dead(ax[0]) + key[0] + this.stick.x;
    this.ly = dead(ax[1]) + key[1] + this.stick.y;
    this.rx = dead(ax[2]) + key[2];
    this.ry = dead(ax[3]) + key[3];
    this.lt = Math.max(ax[4], key[4], bits & BIT.l2 ? 1 : 0);
    this.rt = Math.max(ax[5], key[5], bits & BIT.r2 ? 1 : 0);
    bits &= ~twice;
    this.before = this.now;
    this.now = bits;
    this.again = 0;
    BUTTONS.forEach((b, i) => {
      if (!(bits & (1 << i))) {
        if (this.held[i] > 0) this.was[i] = this.held[i];
        return void (this.held[i] = 0);
      }
      const was = this.held[i];
      this.held[i] = was + dt;
      // held down, a button counts again and again: for walking a list
      if (was >= HOLD && Math.floor((was - HOLD) / AGAIN) !== Math.floor((this.held[i] - HOLD) / AGAIN)) this.again |= BIT[b];
    });
  }

  /** After the frame: what the fingers did has been used. */
  done(): void {
    this.dragX = this.dragY = this.lift = 0;
    this.pinch = 1;
    this.taps.length = 0;
  }

  down(b: Button): boolean {
    return !!(this.now & BIT[b]);
  }
  /** Went down this frame. */
  pressed(b: Button): boolean {
    return !!(this.now & ~this.before & BIT[b]);
  }
  /** Went down this frame, or has been down long enough to count once more. */
  stepped(b: Button): boolean {
    return this.pressed(b) || !!(this.again & BIT[b]);
  }
  /** Seconds a button has been down. */
  heldFor(b: Button): number {
    return this.held[BUTTONS.indexOf(b)];
  }
  /** Let go this frame, after no longer than `within` seconds: a tap. */
  tapped(b: Button, within: number): boolean {
    return !!(this.before & ~this.now & BIT[b]) && this.was[BUTTONS.indexOf(b)] < within;
  }
  /** Takes a press away, so that what is asked next does not act on it as well. */
  eat(b: Button): void {
    this.before |= BIT[b];
    this.again &= ~BIT[b];
  }
}
