export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

/** Runs a frame loop only while the element is on screen. */
export function whileVisible(target: Element, tick: (dt: number, time: number) => void) {
  let on = false;
  let last = 0;
  let id = 0;
  const frame = (t: number) => {
    if (!on) return;
    tick(Math.min(0.05, (t - last) / 1000), t / 1000);
    last = t;
    id = requestAnimationFrame(frame);
  };
  new IntersectionObserver(([e]) => {
    const now = !!e?.isIntersecting;
    if (now === on) return;
    on = now;
    cancelAnimationFrame(id);
    if (on) {
      last = performance.now();
      id = requestAnimationFrame(frame);
    }
  }, { rootMargin: '80px' }).observe(target);
}

/** Keeps a canvas sharp at any size. Returns its CSS size. */
export function fit(canvas: HTMLCanvasElement) {
  const r = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(r, 0, 0, r, 0, 0);
  return { g, w, h };
}

export function choices<T extends string>(host: HTMLElement, items: [T, string][], onPick: (v: T) => void) {
  const buttons = items.map(([v, label], i) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      onPick(v);
    });
    host.append(b);
    return b;
  });
}
