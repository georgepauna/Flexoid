// The little pictures the lists are made of: drawn beforehand by `scripts/pictures.cjs`, many to a sheet.
import index from './pictures/index.json';

interface Set { w: number; h: number; sheets: { cols: number; rows: number; ids: string[] }[] }
// @ts-expect-error (vite's own)
const files: Record<string, string> = import.meta.glob('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
const at = new Map<string, { url: string; size: string; place: string; shape: string }>();
for (const [set, { w, h, sheets }] of Object.entries(index as Record<string, Set>))
  sheets.forEach(({ cols, rows, ids }, n) => {
    const url = files[`./pictures/${set}-${n}.webp`];
    if (url)
      ids.forEach((id, i) => {
        const x = cols > 1 ? ((i % cols) / (cols - 1)) * 100 : 0, y = rows > 1 ? (Math.floor(i / cols) / (rows - 1)) * 100 : 0;
        at.set(`${set}:${id}`, { url, size: `${cols * 100}% ${rows * 100}%`, place: `${x.toFixed(3)}% ${y.toFixed(3)}%`, shape: `${w} / ${h}` });
      });
  });

/** Whether there is a picture of it: `people:Knight`, `part-hat:tricorn`, `clip:Walk`. What was added since they were drawn has only its name. */
export const pictured = (id: string): boolean => at.has(id);
/** Puts a picture into an element, as its background. */
export function show(e: HTMLElement, id: string): void {
  const p = at.get(id);
  if (!p) return;
  Object.assign(e.style, { backgroundImage: `url("${p.url}")`, backgroundSize: p.size, backgroundPosition: p.place, aspectRatio: p.shape });
}
