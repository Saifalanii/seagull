/** The game is always landscape. On a phone held upright (or with rotation locked) the whole page is drawn turned a quarter, so the player just turns the phone. */
export const view = {
  w: 844, h: 390, turned: false,
  update(root: HTMLElement) {
    const W = innerWidth, H = innerHeight; this.turned = H > W && matchMedia('(pointer: coarse)').matches; this.w = this.turned ? H : W; this.h = this.turned ? W : H;
    document.documentElement.classList.toggle('turned', this.turned); root.style.width = this.w + 'px'; root.style.height = this.h + 'px'; root.style.transform = this.turned ? `translateX(${W}px) rotate(90deg)` : '';
  },
  /** page coordinates to game coordinates */
  at(x: number, y: number): [number, number] { return this.turned ? [y, innerWidth - x] : [x, y]; },
};
