// What was, to go back to: each state as JSON, one for every change that has settled.
export class Past {
  private list: string[] = [];
  private at = -1;
  private timer = 0;
  /** `say`: what it is now. `take`: make it that again. */
  constructor(private say: () => string, private take: (json: string) => void, private changed: () => void, private most = 60) {}

  /** Something changed: taken down once it has stood still a moment, so that a slider that is dragged is one step. */
  note(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.settle(), 350);
  }
  private settle(): void {
    clearTimeout(this.timer);
    this.timer = 0;
    const now = this.say();
    // (told all the same: there is nothing to take back after all)
    if (now === this.list[this.at]) return this.changed();
    this.list.splice(this.at + 1, Infinity, now);
    if (this.list.length > this.most) this.list.shift();
    this.at = this.list.length - 1;
    this.changed();
  }
  can(d: -1 | 1): boolean {
    return d < 0 ? this.at > 0 || (this.timer !== 0 && this.at === 0) : this.at < this.list.length - 1;
  }
  go(d: -1 | 1): void {
    if (this.timer) this.settle();
    if (!this.can(d)) return;
    this.take(this.list[(this.at += d)]);
    clearTimeout(this.timer);
    this.timer = 0;
    this.changed();
  }
}
