// The panel: what can be chosen, beside the picture and never over it.
// A page of it is data (a list of blocks), so that it can be tapped, walked with a pad, and drawn again on a second screen.
import { Icon, icon } from './icons';
import { pictured, show } from './picture';

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};
/** A button that is only a sign: what it does is said to whoever cannot see it, and shown when a mouse rests on it. */
export function sign(name: Icon, label: string, run: () => void, cls = 'sign'): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  b.innerHTML = icon(name);
  b.title = label;
  b.setAttribute('aria-label', label);
  b.onclick = run;
  return b;
}

// ---- a page as data ----------------------------------------------------------------

export interface Option {
  label: string;
  /** More about it: under the pointer, and read out. */
  note?: string;
  /** A few words under its name: of what kind it is. */
  sub?: string;
  current?: boolean;
  /** Marked with a dot: something is worn here, someone was changed. */
  dot?: boolean;
  swatch?: string;
  /** Its picture (`picture.ts`): 'part-hat:tricorn'. */
  pic?: string;
  /** A heading between options. */
  head?: boolean;
  off?: boolean;
  pick?: () => void;
}
export type Shape = 'tall' | 'square' | 'wide';
export type Block =
  | { kind: 'head'; label: string; note?: string; act?: { label: string; run: () => void } }
  | { kind: 'note'; label: string }
  /** Words to choose from. `line`: on one line that is pushed along, where there may be many and the rest of the page matters more. */
  | { kind: 'chips'; label?: string; options: Option[]; line?: boolean }
  | { kind: 'tiles'; options: Option[]; shape: Shape }
  | { kind: 'swatches'; label: string; options: Option[] }
  /** Buttons beside each other; the first is the one that is wanted most. */
  | { kind: 'bar'; options: Option[] }
  | { kind: 'range'; label: string; note?: string; value: number; min: number; max: number; step: number; set: (v: number) => void; show?: (v: number) => string; track?: string }
  | { kind: 'toggle'; label: string; note?: string; on: boolean; flip: () => void }
  | { kind: 'pick'; label: string; value: string; swatch?: string; step: (d: 1 | -1) => void; list?: () => Option[] }
  | { kind: 'sub'; label: string; value?: string; menu: () => Page }
  | { kind: 'do'; label: string; value?: string; run: () => void }
  | { kind: 'find'; label: string; value: string; set: (v: string) => void }
  | { kind: 'text'; label: string; value: string; set: (v: string) => void }
  | { kind: 'file'; label: string; accept: string; open: (name: string, text: string) => void };
export interface Page {
  title: string;
  /** The parts of the page, along its top: they stay where they are while the rest scrolls. */
  strip?: Option[];
  blocks: Block[];
}
/** One of the steps along the edge of the panel. */
export interface Section { id: string; label: string; icon: Icon }

/** A page as it is drawn: nothing in it but words and numbers. */
type Words<T> = T extends (...a: any[]) => any ? never : T extends (infer U)[] ? Words<U>[] : T extends object ? { [K in keyof T as T[K] extends ((...a: any[]) => any) | undefined ? never : K]: Words<T[K]> } : T;
export type Drawn = Words<Block> & { value?: any; shown?: string };
export interface Snap {
  key: string;
  title: string;
  deep: boolean;
  strip: Words<Option>[];
  blocks: Drawn[];
  sections: Section[];
  section: string;
  modes: Section[];
  mode: string;
}
/** What was done to a page. `b`: which block (-1: the strip), `o`: which of its options. */
export type Act =
  | { act: 'go' | 'left' | 'right' | 'set' | 'extra'; key: string; b: number; o?: number; v?: number | string; name?: string }
  | { act: 'back' }
  | { act: 'section' | 'mode' | 'open'; id: string };

const words = (o: Option): Words<Option> => {
  const { pick: _, ...rest } = o;
  return rest as Words<Option>;
};
const digits = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);
function drawn(b: Block): Drawn {
  const out: any = {};
  for (const [k, v] of Object.entries(b)) if (typeof v !== 'function' && k !== 'options' && k !== 'act') out[k] = v;
  if ('options' in b) out.options = b.options.map(words);
  if (b.kind === 'head' && b.act) out.act = { label: b.act.label };
  if (b.kind === 'range') out.shown = b.show ? b.show(b.value) : b.value.toFixed(digits(b.step));
  if (b.kind === 'pick') out.listed = !!b.list;
  return out;
}

/** Which page is up: the page of the section, or one opened over it. */
export class Nav {
  private stack: (() => Page)[] = [];
  private root: () => Page = () => ({ title: '', blocks: [] });
  onChange: () => void = () => {};
  /** What else a page is part of: the steps and the places, for whoever draws it. */
  around: () => Pick<Snap, 'sections' | 'section' | 'modes' | 'mode'> = () => ({ sections: [], section: '', modes: [], mode: '' });

  setRoot(make: () => Page): void {
    this.root = make;
    this.stack = [];
    this.onChange();
  }
  /** A page over the one that is up. `anew`: over the section's own, whatever was open. */
  open(make: () => Page, anew = false): void {
    if (anew) this.stack = [];
    this.stack.push(make);
    this.onChange();
  }
  back(): boolean {
    if (!this.stack.length) return false;
    this.stack.pop();
    this.onChange();
    return true;
  }
  /** Down to the section's own page again. */
  home(): void {
    this.stack = [];
    this.onChange();
  }
  get deep(): number {
    return this.stack.length;
  }
  get page(): Page {
    return (this.stack[this.stack.length - 1] ?? this.root)();
  }
  private key(p: Page, a = this.around()): string {
    return `${a.mode}/${a.section}/${this.stack.length}/${p.title}/${p.strip?.find((o) => o.current)?.label ?? ''}`;
  }
  snapshot(): Snap {
    const p = this.page, a = this.around();
    return { key: this.key(p, a), title: p.title, deep: this.stack.length > 0, strip: (p.strip ?? []).map(words), blocks: p.blocks.map(drawn), ...a };
  }

  handle(a: Act): void {
    if (a.act === 'back') return void this.back();
    if (!('key' in a)) return;
    const p = this.page;
    // (a second screen may still show the page before)
    if (a.key !== this.key(p)) return;
    const b = a.b < 0 ? null : p.blocks[a.b], options = a.b < 0 ? p.strip : b && 'options' in b ? b.options : undefined;
    if (options) options[a.o ?? 0]?.pick?.();
    else if (b) this.act(b, a);
    this.onChange();
  }
  private act(b: Block, a: Extract<Act, { key: string }>): void {
    const d = a.act === 'left' ? -1 : 1, aside = a.act === 'left' || a.act === 'right';
    if (b.kind === 'head') b.act?.run();
    else if (b.kind === 'toggle') b.flip();
    else if (b.kind === 'do') aside || b.run();
    else if (b.kind === 'sub') aside || this.open(b.menu);
    else if (b.kind === 'find' || b.kind === 'text') b.set(String(a.v ?? ''));
    else if (b.kind === 'file') b.open(a.name ?? 'file.json', String(a.v ?? ''));
    else if (b.kind === 'range') {
      const v = a.act === 'set' ? Number(a.v) : aside ? +(b.value + d * b.step).toFixed(4) : NaN;
      if (Number.isFinite(v)) b.set(Math.min(b.max, Math.max(b.min, v)));
    } else if (b.kind === 'pick') {
      if (aside || !b.list) return b.step(d as 1 | -1);
      const list = b.list, title = b.label;
      this.open(() => {
        const options = list().map((o): Option => ({ ...o, pick: o.pick && (() => (o.pick!(), this.back())) }));
        return { title, blocks: [options.some((o) => o.pic) ? { kind: 'tiles', shape: 'square', options } : { kind: 'chips', options }] };
      });
    }
  }
}

// ---- the panel, drawn ---------------------------------------------------------------

type Dir = 'up' | 'down' | 'left' | 'right';
/** What of a block has to be built anew when it changes; the rest is changed where it stands, so that a slider that is dragged stays under its finger. */
const form = (b: Drawn): string => {
  const o = (b as any).options as Words<Option>[] | undefined;
  return `${b.kind}|${'label' in b ? b.label : ''}|${o ? o.map((x) => `${x.label}${x.sub ?? ''}${x.pic ?? ''}${x.head ? '#' : ''}${x.swatch ? '~' : ''}`).join('\n') : ''}|${(b as any).note ?? ''}|${(b as any).act?.label ?? ''}|${b.kind === 'range' ? `${b.min} ${b.max} ${b.step}` : ''}`;
};

export class Panel {
  readonly grip = el('button', 'grip');
  private modes = el('div', 'modes');
  private head = el('header');
  private title = el('h2');
  private strip = el('div', 'strip');
  private page = el('div', 'page');
  private nav = el('nav', 'steps');
  private snap: Snap | null = null;
  private forms: string[] = [];
  private stripForm = '';
  private scrolled = new Map<string, number>();
  /** Where the pad is, by page. */
  private at = new Map<string, { b: number; o: number }>();

  constructor(readonly root: HTMLElement, private send: (a: Act) => void) {
    this.grip.type = 'button';
    this.grip.setAttribute('aria-label', 'Make the panel larger or smaller');
    this.head.append(sign('back', 'Back', () => send({ act: 'back' })), this.title);
    this.strip.setAttribute('role', 'tablist');
    this.nav.setAttribute('aria-label', 'Steps');
    root.append(this.grip, this.modes, this.head, this.strip, this.page, this.nav);
    root.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
      if (!t || t.matches('input, textarea') || t.ariaDisabled === 'true') return;
      this.seat(t);
      this.tell(t, (t.dataset.act as 'go') ?? 'go');
    });
    root.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.b && t.type !== 'file') this.tell(t, 'set', t.type === 'range' ? +t.value : t.value);
    });
    root.addEventListener('change', async (e) => {
      const t = e.target as HTMLInputElement, f = t.type === 'file' ? t.files?.[0] : null;
      if (!f || !this.snap) return;
      const text = await f.text();
      t.value = '';
      this.send({ act: 'set', key: this.snap.key, b: +t.dataset.b!, v: text, name: f.name });
    });
  }
  private tell(t: HTMLElement, act: 'go' | 'left' | 'right' | 'set', v?: number | string): void {
    if (this.snap) this.send({ act, key: this.snap.key, b: +t.dataset.b!, o: t.dataset.o ? +t.dataset.o : undefined, v });
  }

  draw(s: Snap): void {
    const was = this.snap, fresh = was?.key !== s.key;
    if (was && fresh) this.scrolled.set(was.key, this.page.scrollTop);
    this.snap = s;
    if (this.nav.dataset.of !== s.mode) {
      this.nav.dataset.of = s.mode;
      this.nav.replaceChildren(...s.sections.map((x) => this.step(x, () => this.send({ act: 'section', id: x.id }))));
    }
    s.sections.forEach((x, i) => this.nav.children[i].setAttribute('aria-current', String(x.id === s.section)));
    if (this.modes.childElementCount !== s.modes.length) this.modes.replaceChildren(...s.modes.map((x) => this.step(x, () => this.send({ act: 'mode', id: x.id }))));
    s.modes.forEach((x, i) => this.modes.children[i].setAttribute('aria-current', String(x.id === s.mode)));
    this.head.hidden = !s.deep;
    this.title.textContent = s.title;

    const line = s.strip.map((o) => o.label).join('\n');
    if (line !== this.stripForm) {
      this.stripForm = line;
      this.strip.replaceChildren(...s.strip.map((o, i) => this.option(o, -1, i, 'tab')));
    }
    this.strip.hidden = !s.strip.length;
    this.mark(this.strip, s.strip);

    if (fresh) this.page.replaceChildren(), (this.forms = []);
    s.blocks.forEach((b, i) => {
      const f = form(b);
      if (this.forms[i] !== f) {
        const e = this.build(b, i), old = this.page.children[i];
        old ? old.replaceWith(e) : this.page.append(e);
        this.forms[i] = f;
      }
      this.fill(this.page.children[i] as HTMLElement, b);
    });
    while (this.page.childElementCount > s.blocks.length) this.page.lastChild!.remove();
    this.forms.length = s.blocks.length;

    if (fresh) {
      const kept = this.scrolled.get(s.key);
      if (kept !== undefined) this.page.scrollTop = kept;
      // a long list opens where the chosen one is; a page that begins with something to be changed, at its beginning
      else {
        const on = s.blocks.some((b) => b.kind === 'head' || b.kind === 'swatches' || (b.kind === 'chips' && !b.line)) ? null : this.page.querySelector<HTMLElement>('.tile[aria-pressed="true"]');
        this.page.scrollTop = on && on.offsetTop > this.page.clientHeight ? on.offsetTop - this.page.clientHeight * 0.35 : 0;
      }
      const tab = this.strip.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (tab) this.strip.scrollLeft = tab.offsetLeft - (this.strip.clientWidth - tab.offsetWidth) / 2;
    }
    this.cursor();
  }

  private step(x: Section, run: () => void): HTMLElement {
    const b = el('button', 'step');
    b.type = 'button';
    b.innerHTML = icon(x.icon);
    b.append(el('span', '', x.label));
    b.onclick = run;
    return b;
  }

  private option(o: Words<Option>, b: number, i: number, cls: string): HTMLElement {
    if (o.head) return el('h4', '', o.label);
    const e = el('button', cls);
    e.type = 'button';
    e.dataset.b = String(b);
    e.dataset.o = String(i);
    if (o.note) e.title = o.note;
    if (cls === 'tile') {
      const p = el('i', 'pic');
      if (o.pic) show(p, o.pic);
      if (!o.pic || !pictured(o.pic)) (e.classList.add('bare'), p.append(o.pic ? o.label.slice(0, 2) : ''));
      e.append(p);
    }
    if (o.swatch !== undefined) e.append(el('i', 'dye'));
    if (cls === 'swatch') e.setAttribute('aria-label', o.label), (e.title = o.label);
    else e.append(el('span', '', o.label));
    if (o.sub) e.append(el('small', '', o.sub));
    return e;
  }
  /** What is chosen, marked and coloured, on options that stand already. */
  private mark(root: HTMLElement, options: Words<Option>[]): void {
    options.forEach((o, i) => {
      const e = root.children[i] as HTMLElement;
      if (o.head) return;
      const on = String(!!o.current), off = String(!!o.off);
      if (e.ariaPressed !== on) e.ariaPressed = on;
      if (e.ariaDisabled !== off && (o.off || e.ariaDisabled)) e.ariaDisabled = off;
      e.classList.toggle('dot', !!o.dot);
      if (o.swatch !== undefined) (e.querySelector('.dye') as HTMLElement).style.background = o.swatch;
    });
  }

  private build(b: Drawn, i: number): HTMLElement {
    const at = (e: HTMLElement, act = 'go') => ((e.dataset.b = String(i)), (e.dataset.act = act), e);
    const label = 'label' in b ? (b.label ?? '') : '';
    if ('options' in b) {
      const list = el('div', b.kind === 'tiles' ? `tiles ${b.shape}` : b.kind === 'chips' && b.line ? 'chips line' : b.kind);
      list.append(...(b.options as Words<Option>[]).map((o, k) => this.option(o, i, k, b.kind === 'tiles' ? 'tile' : b.kind === 'swatches' ? 'swatch' : b.kind === 'bar' ? 'btn' : 'chip')));
      if (!label) return list;
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', label);
      return el('div', 'named', el('label', '', label), list);
    }
    if (b.kind === 'head') {
      const h = el('div', 'head', el('h3', '', label));
      if ((b as any).act) h.append(at(el('button', 'link', (b as any).act.label)));
      if (b.note) h.append(el('p', '', b.note));
      return h;
    }
    if (b.kind === 'note') return el('p', 'note', label);
    if (b.kind === 'range') {
      const s = el('input'), id = `r-${i}-${label.replace(/\W+/g, '')}`;
      Object.assign(s, { type: 'range', min: String(b.min), max: String(b.max), step: String(b.step), id });
      at(s);
      const l = el('label', '', label);
      l.htmlFor = id;
      const row = el('div', 'range', l, s, el('output'));
      if (b.note) row.title = b.note;
      return row;
    }
    if (b.kind === 'toggle') {
      const row = at(el('button', 'row toggle', el('span', 'lab', label, ...(b.note ? [el('small', '', b.note)] : [])), el('i', 'switch')));
      row.setAttribute('role', 'switch');
      return row;
    }
    if (b.kind === 'pick') return el('div', 'row pick', at(el('button', 'arr', '‹'), 'left'), at(el('button', 'mid', el('small', '', label), el('b'))), at(el('button', 'arr', '›'), 'right'));
    if (b.kind === 'find') {
      const f = el('input', 'find');
      Object.assign(f, { type: 'search', placeholder: label, autocomplete: 'off', id: `find-${i}`, enterKeyHint: 'search' });
      f.setAttribute('aria-label', label);
      at(f);
      // (not on a screen that would push up a keyboard unasked for)
      if (matchMedia('(pointer: fine)').matches) requestAnimationFrame(() => f.focus({ preventScroll: true }));
      return f;
    }
    if (b.kind === 'text') {
      const t = el('textarea');
      Object.assign(t, { spellcheck: false, id: `text-${i}` });
      t.setAttribute('aria-label', label);
      at(t);
      return t;
    }
    if (b.kind === 'file') {
      const f = el('input');
      Object.assign(f, { type: 'file', accept: (b as any).accept, id: `file-${i}` });
      at(f);
      return el('label', 'btn file', label, f);
    }
    return at(el('button', `row ${b.kind}`, el('span', 'lab', label), el('span', 'val')));
  }
  private fill(e: HTMLElement, b: Drawn): void {
    if ('options' in b) return this.mark(e.classList.contains('named') ? (e.lastElementChild as HTMLElement) : e, b.options as Words<Option>[]);
    if (b.kind === 'range') {
      const s = e.querySelector('input')!;
      if (document.activeElement !== s || +s.value !== b.value) s.value = String(b.value);
      s.style.setProperty('--at', `${((b.value - b.min) / (b.max - b.min)) * 100}%`);
      if (b.track) s.style.setProperty('--track', b.track);
      e.lastElementChild!.textContent = b.shown ?? '';
    } else if (b.kind === 'toggle') e.ariaChecked = String(b.on);
    else if (b.kind === 'pick') {
      const v = e.querySelector('b')!;
      v.textContent = b.value;
      v.classList.toggle('dyed', !!b.swatch);
      if (b.swatch) v.style.setProperty('--dye', b.swatch);
    } else if (b.kind === 'find' || b.kind === 'text') {
      const f = e as HTMLInputElement;
      if (f.value !== b.value && document.activeElement !== f) f.value = b.value;
    } else if (b.kind === 'sub' || b.kind === 'do') e.lastElementChild!.textContent = b.value ?? '';
  }

  // ---- the pad ------------------------------------------------------------------------

  /** Everything the pad can stand on, in the order it is read; the two arrows of a row that is stepped through are its left and right. */
  private stops(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('.strip:not([hidden]) [data-b], .page [data-b]:not(.arr)')].filter((e) => e.ariaDisabled !== 'true');
  }
  private seat(e: HTMLElement): void {
    if (this.snap) this.at.set(this.snap.key, { b: +e.dataset.b!, o: +(e.dataset.o ?? 0) });
  }
  private here(all = this.stops()): HTMLElement | undefined {
    const at = this.snap && this.at.get(this.snap.key);
    return (at && all.find((e) => +e.dataset.b! === at.b && +(e.dataset.o ?? 0) === at.o)) || all.find((e) => e.classList.contains('tile') && e.ariaPressed === 'true') || all.find((e) => !e.closest('.strip')) || all[0];
  }
  private cursor(scroll = false): void {
    const cur = this.root.querySelector('.cur'), next = scroll || document.body.dataset.mode !== 'touch' ? this.here() : undefined;
    if (cur !== next) cur?.classList.remove('cur'), next?.classList.add('cur');
    if (scroll) next?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  /** The pad's cross: to the nearest thing that way, along a list to its end, and a slider moved. */
  walk(d: Dir): void {
    const all = this.stops(), cur = this.here(all);
    if (!cur) return;
    const side = d === 'left' || d === 'right';
    if (side && (cur.matches('input[type=range]') || cur.parentElement!.classList.contains('pick'))) return this.tell(cur, d as 'left');
    if (!cur.classList.contains('cur')) return this.cursor(true);
    let to: HTMLElement | undefined;
    if (side) {
      const n = all[all.indexOf(cur) + (d === 'left' ? -1 : 1)];
      if (n?.dataset.b === cur.dataset.b) to = n;
    } else {
      const c = cur.getBoundingClientRect(), x = (c.left + c.right) / 2, s = d === 'up' ? -1 : 1;
      let row = Infinity, off = Infinity;
      for (const e of all) {
        if (e === cur || (cur.closest('.strip, .line') && e.parentElement === cur.parentElement)) continue;
        const r = e.getBoundingClientRect(), y = s > 0 ? r.top - c.bottom : c.top - r.bottom;
        if (y < -6 || y > row + 10) continue;
        // on a line that is pushed along, the one that is chosen; elsewhere the one straight above or below
        const lined = e.closest('.strip, .line'), away = lined ? (e.ariaPressed === 'true' ? 0 : 1000 + Math.abs(e.offsetLeft)) : Math.abs((r.left + r.right) / 2 - x);
        if (y < row - 10 || away < off) (row = Math.min(row, y)), (off = away), (to = e);
      }
    }
    if (!to) return void (d === 'up' && (this.page.scrollTop = 0));
    this.seat(to);
    this.cursor(true);
  }
  press(): void {
    const cur = this.here();
    if (!cur?.classList.contains('cur')) return this.cursor(true);
    if (cur.matches('input:not([type=range]), textarea')) cur.focus();
    else if (!cur.matches('input')) this.tell(cur, 'go');
  }
}

// ---- over the picture -----------------------------------------------------------------

/**
 * One thing a view does with a button of the pad. Two buttons are one thing done backwards and forwards (`run(-1)`,
 * `run(1)`). Without `run` it only says what a stick is for.
 */
export interface Action {
  keys?: ('a' | 'b' | 'x' | 'y' | 'l1' | 'r1' | 'l2' | 'r2' | 'l3' | 'r3' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right')[];
  /** What to show for it where it is no button: 'L stick'. */
  pad?: string;
  label: string;
  run?: (d: 1 | -1) => void;
  /** Counts again while held. */
  repeat?: boolean;
  /** Lit: the thing is on. */
  on?: boolean;
}
/** A sign over the picture. */
export interface Tool { icon: Icon; label: string; on?: boolean; off?: boolean; left?: boolean; run: () => void }
const PAD: Record<string, string> = { a: 'A', b: 'B', x: 'X', y: 'Y', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', l3: 'L3', r3: 'R3', start: 'Start', select: 'Select', up: '▲', down: '▼', left: '◀', right: '▶' };
/** The keys that stand in for the pad (`input.ts`). */
const KEYS: Record<string, string> = { ...PAD, a: 'Space', b: 'Esc', l1: 'Q', r1: 'E', l3: 'F', r3: 'R', start: 'Enter', select: 'M', Cross: 'Arrows', 'L stick': 'WASD', 'R stick': 'IJKL', 'L2 R2': 'Z C' };

export class Hud {
  readonly overlay = el('div', 'overlay');
  readonly ticker = el('div', 'ticker');
  readonly stats = el('pre', 'stats');
  readonly who = el('div', 'who');
  private modes = el('nav', 'places');
  private left = el('div', 'tools left');
  private right = el('div', 'tools right');
  private hints = el('div', 'hints');
  private glass = el('div', 'glass');
  private deck = el('div', 'deck');
  private playBtn = sign('pause', 'Pause', () => this.onPlay());
  private clip = el('span', 'clip');
  private scrub = Object.assign(el('input', 'scrub'), { type: 'range', min: '0', max: '1000', value: '0', id: 'scrub' });
  private rate = el('button', 'rate');
  private toastEl = el('div', 'toast');
  private toastTimer = 0;
  private forms: Record<string, string> = {};
  onPlay: () => void = () => {};
  onScrub: (u: number) => void = () => {};
  onRate: () => void = () => {};
  /** A finger is on the bar that goes through the clip. */
  scrubbing = false;

  constructor(readonly root: HTMLElement, buttons: Tool[]) {
    this.modes.setAttribute('aria-label', 'Places');
    this.toastEl.setAttribute('role', 'status');
    this.scrub.setAttribute('aria-label', 'Time in the clip');
    this.scrub.oninput = () => this.onScrub(+this.scrub.value / 1000);
    this.scrub.onpointerdown = () => (this.scrubbing = true);
    this.scrub.onpointerup = this.scrub.onpointercancel = () => (this.scrubbing = false);
    this.rate.type = 'button';
    this.rate.onclick = () => this.onRate();
    this.rate.setAttribute('aria-label', 'Speed');
    this.deck.append(this.playBtn, this.clip, this.scrub, this.rate);
    root.append(this.overlay, el('div', 'bar', this.modes, el('div', 'gap'), ...buttons.map((b) => sign(b.icon, b.label, b.run))), this.stats, this.ticker, this.left, this.right, this.hints, this.glass, this.who, this.deck, this.toastEl);
  }
  /** Drawn anew only when it says something else. */
  private once(what: string, key: string, draw: () => void): void {
    if (this.forms[what] !== key) (this.forms[what] = key), draw();
  }

  setModes(modes: Section[], current: string, pick: (id: string) => void): void {
    this.modes.replaceChildren(
      ...modes.map((m) => {
        const b = el('button', '', m.label);
        b.type = 'button';
        b.setAttribute('aria-current', String(m.id === current));
        b.onclick = () => pick(m.id);
        return b;
      }),
    );
  }
  setTools(list: Tool[]): void {
    this.once('tools', list.map((t) => `${t.icon}${t.label}${t.on}${t.off}`).join('|'), () => {
      for (const side of [this.left, this.right])
        side.replaceChildren(
          ...list.filter((t) => !!t.left === (side === this.left)).map((t) => {
            const b = sign(t.icon, t.label, t.run);
            if (t.on !== undefined) b.ariaPressed = String(t.on);
            b.disabled = !!t.off;
            return b;
          }),
        );
    });
  }
  /** What plays, how far it is, and how fast; null: nothing that is played. */
  setDeck(d: { label: string; at: number | null; paused: boolean; speed: number } | null): void {
    this.deck.hidden = !d;
    if (!d) return;
    this.once('deck', `${d.label}${d.paused}${d.speed}${d.at === null}`, () => {
      this.playBtn.innerHTML = icon(d.paused ? 'play' : 'pause');
      this.playBtn.setAttribute('aria-label', (this.playBtn.title = d.paused ? 'Play' : 'Pause'));
      this.clip.textContent = d.label;
      this.rate.textContent = `${d.speed}×`;
      this.rate.classList.toggle('on', d.speed !== 1);
      this.scrub.hidden = d.at === null;
    });
    if (d.at !== null) {
      if (!this.scrubbing) this.scrub.value = String(Math.round(d.at * 1000));
      this.scrub.style.setProperty('--at', `${+this.scrub.value / 10}%`);
    }
  }
  /** What the pad's buttons do, while a pad (or the keys that stand in for it) is used. */
  setHints(list: Action[], mode: string): void {
    this.once('hints', mode + list.map((a) => `${a.keys}${a.pad}${a.label}${a.on}`).join('|'), () => {
      const names = mode === 'keys' ? KEYS : PAD;
      this.hints.replaceChildren(...(mode === 'touch' ? [] : list).map((a) => el('span', a.on ? 'on' : '', el('kbd', '', a.pad ? (names[a.pad] ?? a.pad) : a.keys!.map((k) => names[k]).join(' ')), a.label)));
    });
  }
  /** Buttons for the thumbs, where a view is played with and there is no pad. */
  setGlass(list: Action[]): void {
    this.once('glass', list.map((a) => `${a.keys}${a.label}${a.on}`).join('|'), () => {
      this.glass.replaceChildren(
        ...list.map((a) => {
          const b = el('button', a.keys && 'abxy'.includes(a.keys[0]) ? `big ${a.keys[0]}` : '', a.label);
          b.type = 'button';
          if (a.on !== undefined) b.ariaPressed = String(!!a.on);
          b.onclick = () => a.run?.(1);
          return b;
        }),
      );
    });
  }

  /** A moment of a clip, as a game would hear it: it stays a second and scrolls away. */
  tick(text: string, cls = ''): void {
    this.ticker.prepend(el('div', `mark ${cls}`, text));
    const line = this.ticker.firstElementChild!;
    while (this.ticker.children.length > 5) this.ticker.lastChild!.remove();
    setTimeout(() => line.classList.add('old'), 1200);
    setTimeout(() => line.remove(), 5000);
  }
  toast(text: string, seconds = 2.4): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), seconds * 1000);
  }
}
