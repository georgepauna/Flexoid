// What lies over the picture: the bar, the list of actions, the strips to flick through, and the menu.
// The menu is data (a list of rows) so that it can be walked with a pad, tapped, and drawn again on a second screen.
import type { Button, Input } from './input';

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};

// ---- menu ------------------------------------------------------------------------

export interface Option {
  label: string;
  current?: boolean;
  swatch?: string;
  /** A heading between options. */
  head?: boolean;
  pick?: () => void;
}
export type Item =
  | { kind: 'head'; label: string }
  | { kind: 'sub'; label: string; value?: string; menu: () => Menu }
  | { kind: 'pick'; label: string; value: string; swatch?: string; step: (d: 1 | -1) => void; list?: () => Option[] }
  | { kind: 'toggle'; label: string; on: boolean; flip: () => void }
  | { kind: 'range'; label: string; value: number; min: number; max: number; step: number; set: (v: number) => void; show?: (v: number) => string }
  | { kind: 'do'; label: string; value?: string; swatch?: string; run: () => void };
export interface Menu {
  title: string;
  items: Item[];
}

/** A menu as it is drawn: nothing in it but words and numbers. */
export interface Row {
  kind: Item['kind'];
  label: string;
  value?: string;
  swatch?: string;
  on?: boolean;
  min?: number;
  max?: number;
  step?: number;
  v?: number;
}
export interface Snap {
  title: string;
  depth: number;
  cursor: number;
  focused: boolean;
  rows: Row[];
}
export type Act = { act: 'go' | 'left' | 'right' | 'set' | 'back' | 'close'; i?: number; v?: number };

const precision = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);

export class MenuHost {
  private stack: { make: () => Menu; cursor: number }[] = [];
  private root: (() => Menu) | null = null;
  /** The pad walks the menu; on one screen this is also when it is shown. */
  focused = false;
  /** Shown somewhere all the time (a second screen): it is never without a menu. */
  pinned = false;
  onChange: (() => void) | null = null;
  /** A list is up to pick one thing from (`choose`): this puts the menu back as it was. */
  choosing: (() => void) | null = null;

  /** Shows a list to pick one thing from, at once and whatever the menu was doing; picking or going back puts the menu back as it was. */
  choose(title: string, list: () => Option[]): void {
    this.choosing?.();
    const depth = this.stack.length, was = this.focused;
    const done = () => {
      this.stack.length = depth;
      this.focused = was;
      this.choosing = null;
      this.onChange?.();
    };
    this.choosing = done;
    const make = (): Menu => ({ title, items: list().map((o): Item => (o.head ? { kind: 'head', label: o.label } : { kind: 'do', label: o.label, value: o.current ? '●' : '', swatch: o.swatch, run: () => (done(), o.pick?.()) })) });
    this.push(make, Math.max(0, list().findIndex((o) => o.current)));
    this.focused = true;
    this.onChange?.();
  }

  setRoot(make: () => Menu): void {
    this.root = make;
    this.stack = [{ make, cursor: 0 }];
    this.settle();
    this.onChange?.();
  }
  get open(): boolean {
    return this.focused;
  }
  toggle(on = !this.focused): void {
    if (this.choosing) return this.choosing();
    this.focused = on;
    if (!on && this.root) this.stack = [{ make: this.root, cursor: this.stack[0]?.cursor ?? 0 }];
    this.onChange?.();
  }
  refresh(): void {
    this.onChange?.();
  }

  private top(): { menu: Menu; at: { make: () => Menu; cursor: number } } | null {
    const at = this.stack[this.stack.length - 1];
    return at ? { menu: at.make(), at } : null;
  }
  /** The cursor is never left on a heading or past the end. */
  private settle(): void {
    const t = this.top();
    if (!t) return;
    const n = t.menu.items.length;
    t.at.cursor = Math.min(Math.max(t.at.cursor, 0), n - 1);
    for (let k = 0; k < n && t.menu.items[t.at.cursor]?.kind === 'head'; k++) t.at.cursor = (t.at.cursor + 1) % n;
  }
  private move(d: 1 | -1): void {
    const t = this.top();
    if (!t) return;
    const n = t.menu.items.length;
    for (let k = 0; k < n; k++) {
      t.at.cursor = (t.at.cursor + d + n) % n;
      if (t.menu.items[t.at.cursor].kind !== 'head') break;
    }
  }
  private back(): void {
    if (this.choosing) return this.choosing();
    if (this.stack.length > 1) this.stack.pop();
    else this.focused = false;
  }
  private push(make: () => Menu, cursor = 0): void {
    this.stack.push({ make, cursor });
    this.settle();
  }

  handle(a: Act): void {
    const t = this.top();
    if (!t) return;
    if (a.act === 'back') this.back();
    else if (a.act === 'close') return this.toggle(false);
    else {
      if (a.i !== undefined) t.at.cursor = a.i;
      const item = t.menu.items[t.at.cursor];
      if (!item || item.kind === 'head') return;
      const go = a.act === 'go', d = a.act === 'left' ? -1 : 1;
      if (item.kind === 'sub') go || d > 0 ? this.push(item.menu) : this.back();
      else if (item.kind === 'do') go ? item.run() : d < 0 && this.back();
      else if (item.kind === 'toggle') item.flip();
      else if (item.kind === 'range') {
        if (a.act === 'set') item.set(Math.min(item.max, Math.max(item.min, a.v!)));
        else if (!go) item.set(Math.min(item.max, Math.max(item.min, +(item.value + d * item.step).toFixed(4))));
      } else if (item.kind === 'pick') {
        if (go && item.list) {
          const list = item.list, title = item.label;
          const make = (): Menu => ({
            title,
            items: list().map((o): Item => (o.head ? { kind: 'head', label: o.label } : { kind: 'do', label: o.label, value: o.current ? '●' : '', swatch: o.swatch, run: () => (o.pick?.(), this.back()) })),
          });
          this.push(make, Math.max(0, list().findIndex((o) => o.current)));
        } else item.step(go ? 1 : (d as 1 | -1));
      }
    }
    this.settle();
    this.onChange?.();
  }

  /** The pad, while the menu has it. */
  navigate(input: Input): void {
    if (input.stepped('up')) this.move(-1), this.onChange?.();
    if (input.stepped('down')) this.move(1), this.onChange?.();
    if (input.stepped('left')) this.handle({ act: 'left' });
    if (input.stepped('right')) this.handle({ act: 'right' });
    if (input.pressed('a')) this.handle({ act: 'go' });
    if (input.pressed('b')) this.handle({ act: 'back' });
    for (const b of ['up', 'down', 'left', 'right', 'a', 'b'] as Button[]) input.eat(b);
  }

  snapshot(): Snap | null {
    const t = this.top();
    if (!t) return null;
    return {
      title: t.menu.title,
      depth: this.stack.length,
      cursor: t.at.cursor,
      focused: this.focused,
      rows: t.menu.items.map((it): Row => {
        const row: Row = { kind: it.kind, label: it.label };
        if (it.kind === 'sub' || it.kind === 'do') row.value = it.value;
        if (it.kind === 'do' || it.kind === 'pick') row.swatch = it.swatch;
        if (it.kind === 'pick') row.value = it.value;
        if (it.kind === 'toggle') row.on = it.on;
        if (it.kind === 'range') Object.assign(row, { min: it.min, max: it.max, step: it.step, v: it.value, value: it.show ? it.show(it.value) : it.value.toFixed(precision(it.step)) });
        return row;
      }),
    };
  }
}

/** Draws a menu into `root` and reports what is done to it. Drawn again over itself it keeps its scroll and a slider being dragged. */
export function renderMenu(root: HTMLElement, snap: Snap | null, send: (a: Act) => void): void {
  // (and its key with it: the same menu opened again is built again, not taken for still being there)
  if (!snap) return void (root.replaceChildren(), delete root.dataset.key, delete root.dataset.at);
  const key = `${snap.depth}|${snap.title}|${snap.rows.map((r) => r.kind[0]).join('')}`;
  if (root.dataset.key !== key) {
    root.dataset.key = key;
    const back = el('button', 'back', snap.depth > 1 ? '‹' : '×');
    back.onclick = () => send({ act: snap.depth > 1 ? 'back' : 'close' });
    const list = el('div', 'rows');
    snap.rows.forEach((r, i) => {
      const row = el('div', `row ${r.kind}`);
      const lab = el('span', 'lab');
      if (r.kind === 'head') return void list.append(Object.assign(row, { textContent: r.label }));
      const val = el('span', 'val');
      if (r.kind === 'pick' || r.kind === 'range') {
        const l = el('button', 'arr', '‹'), rt = el('button', 'arr', '›');
        l.onclick = (e) => (e.stopPropagation(), send({ act: 'left', i }));
        rt.onclick = (e) => (e.stopPropagation(), send({ act: 'right', i }));
        const mid = el('span', 'txt');
        if (r.kind === 'range') {
          const s = el('input');
          Object.assign(s, { type: 'range', min: String(r.min), max: String(r.max), step: String(r.step) });
          s.oninput = () => send({ act: 'set', i, v: +s.value });
          s.onclick = (e) => e.stopPropagation();
          mid.append(s, el('b'));
        }
        val.append(l, mid, rt);
      }
      row.append(lab, val);
      row.onclick = () => send({ act: 'go', i });
      list.append(row);
    });
    root.replaceChildren(el('div', 'title', back, el('span', '', snap.title)), list);
  }
  const list = root.querySelector('.rows') as HTMLElement;
  snap.rows.forEach((r, i) => {
    const row = list.children[i] as HTMLElement;
    if (r.kind === 'head') return void (row.textContent = r.label);
    row.classList.toggle('cur', i === snap.cursor && snap.focused);
    (row.querySelector('.lab') as HTMLElement).textContent = r.label;
    const val = row.querySelector('.val') as HTMLElement;
    const sw = r.swatch ? `<i class="sw" style="background:${r.swatch}"></i>` : '';
    if (r.kind === 'range') {
      const s = val.querySelector('input')!;
      if (document.activeElement !== s || +s.value !== r.v) s.value = String(r.v);
      val.querySelector('b')!.textContent = r.value ?? '';
    } else if (r.kind === 'pick') val.querySelector('.txt')!.innerHTML = sw + escape(r.value ?? '');
    else if (r.kind === 'toggle') val.innerHTML = `<i class="tog${r.on ? ' on' : ''}"></i>`;
    else val.innerHTML = sw + escape(r.value ?? '') + (r.kind === 'sub' ? '<i class="go">›</i>' : '');
  });
  const cur = snap.focused ? (list.children[snap.cursor] as HTMLElement | undefined) : undefined;
  if (cur && root.dataset.at !== `${key}#${snap.cursor}`) cur.scrollIntoView({ block: 'nearest' });
  root.dataset.at = `${key}#${snap.cursor}`;
}
const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

// ---- strips ----------------------------------------------------------------------

export interface Chip {
  label: string;
  /** A heading between chips. */
  head?: boolean;
  img?: string;
}

/** A row of chips to flick through with a finger; the pad moves the chosen one and the row follows. */
export class Strip {
  readonly el = el('div', 'strip');
  private chips: HTMLElement[] = [];
  private chosen = -1;
  /** `cls`: its own name, and `tall` for a column down the side instead of a row. */
  constructor(cls: string, private onPick: (i: number) => void) {
    this.el.classList.add(...cls.split(' '));
  }
  set(items: Chip[]): void {
    this.chips = items.map((it, i) => {
      if (it.head) return el('span', 'head', it.label);
      const c = el('button', 'chip');
      if (it.img !== undefined) c.append(Object.assign(el('img'), { src: it.img || BLANK, alt: '' }));
      c.append(el('span', '', it.label));
      c.onclick = () => this.onPick(i);
      return c;
    });
    this.el.replaceChildren(...this.chips);
    this.chosen = -1;
  }
  image(i: number, src: string): void {
    const img = this.chips[i]?.querySelector('img');
    if (img) img.src = src;
  }
  select(i: number, smooth = true): void {
    if (i === this.chosen) return;
    this.chips[this.chosen]?.classList.remove('on');
    this.chosen = i;
    const c = this.chips[i];
    if (!c) return;
    c.classList.add('on');
    // by hand: scrollIntoView would also scroll the page under a strip that is half off it
    if (this.el.classList.contains('tall')) this.el.scrollTo({ top: c.offsetTop - (this.el.clientHeight - c.offsetHeight) / 2, behavior: smooth ? 'smooth' : 'auto' });
    else this.el.scrollTo({ left: c.offsetLeft - (this.el.clientWidth - c.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  }
}
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

// ---- the rest ---------------------------------------------------------------------

/**
 * One thing a view does: on a button of the pad, and as a button under a finger. Two buttons are one thing done
 * backwards and forwards (`run(-1)`, `run(1)`). Without `run` it only says what a stick is for.
 */
export interface Action {
  keys?: Button[];
  /** What to show for it where it is no button: 'L stick'. */
  pad?: string;
  label: string;
  run?: (d: 1 | -1) => void;
  /** Counts again while held. */
  repeat?: boolean;
  /** Lit: the thing is on. */
  on?: boolean;
  /** Held down, the button shows this list to pick from (let go on the one wanted); a tap is `run`. One key only. */
  hold?: () => { title: string; list: () => Option[] };
}
const GLYPH: Record<Button, string> = { a: 'A', b: 'B', x: 'X', y: 'Y', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', l3: 'L3', r3: 'R3', start: 'Start', select: 'Select', up: '▲', down: '▼', left: '◀', right: '▶' };

export class Hud {
  readonly root = document.getElementById('ui')!;
  readonly tabs = el('div', 'tabs');
  readonly who = el('div', 'who');
  readonly ver = el('span', 'ver');
  readonly stats = el('pre', 'stats');
  readonly ticker = el('div', 'ticker');
  readonly actions = el('div', 'actions');
  readonly dock = el('div', 'dock');
  /** Lists down the right-hand side, out of the way of a figure that is taller than it is wide. */
  readonly side = el('div', 'side');
  readonly drawer = el('aside', 'drawer');
  readonly overlay = el('div', 'overlay');
  private toastEl = el('div', 'toast');
  private menuBtn = el('button', 'menu-btn', '☰');
  private toastTimer = 0;
  private actionsKey = '';

  constructor(onMenu: () => void) {
    this.menuBtn.onclick = onMenu;
    this.root.append(this.overlay, el('div', 'bar', this.tabs, this.who, el('div', 'right', this.ver, this.menuBtn)), this.stats, this.ticker, this.actions, this.dock, this.side, this.drawer, this.toastEl);
  }

  setTabs(views: { name: string; label: string }[], current: string, pick: (name: string) => void): void {
    this.tabs.replaceChildren(
      ...views.map((v) => {
        const b = el('button', v.name === current ? 'tab on' : 'tab', v.label);
        b.onclick = () => pick(v.name);
        return b;
      }),
    );
  }

  /** The list of what the pad does, each line a button for a finger as well. */
  /** Asked to show the list of an action that has one (a finger on its button). */
  choose: ((a: Action) => void) | null = null;

  setActions(list: Action[], mode: 'pad' | 'touch'): void {
    const key = mode + list.map((a) => `${a.keys}:${a.label}:${a.on ? 1 : 0}`).join('|');
    if (key === this.actionsKey) return;
    this.actionsKey = key;
    this.actions.replaceChildren(
      ...list
        .filter((a) => a.run || mode === 'pad')
        .map((a) => {
          const pair = a.run && (a.keys?.length === 2 || !!a.hold);
          const b = el(a.run && !pair ? 'button' : 'div', `act${a.on ? ' on' : ''}${a.run ? '' : ' info'}${pair ? ' pair' : ''}`);
          if (mode === 'pad') b.append(el('kbd', '', a.pad ?? (a.keys ?? []).map((k) => GLYPH[k]).join(' ')));
          const run = a.run;
          if (pair && run) {
            const l = el('button', '', a.hold ? '☰' : '‹'), r = el('button', '', '›');
            l.onclick = () => (a.hold ? this.choose?.(a) : run(-1));
            r.onclick = () => run(1);
            b.append(l, el('span', '', a.label), r);
          } else {
            b.append(el('span', '', a.label));
            if (run) b.onclick = () => run(1);
          }
          return b;
        }),
    );
  }

  /** A moment of a clip, as a game would hear it: it stays a second and scrolls away. */
  tick(text: string, cls = ''): void {
    const line = el('div', `mark ${cls}`, text);
    this.ticker.prepend(line);
    while (this.ticker.children.length > 7) this.ticker.lastChild!.remove();
    setTimeout(() => line.classList.add('old'), 1200);
    setTimeout(() => line.remove(), 6000);
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), 1600);
  }
}
