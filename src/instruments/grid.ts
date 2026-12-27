import { $, choices, fit, still, whileVisible } from './util';

/** Real searches over a 40 by 40 weighted grid. */
const N = 40;
type Algo = 'astar' | 'dijkstra' | 'bfs';

export function grid() {
  const canvas = $<HTMLCanvasElement>('[data-grid]');
  const visitedOut = $('[data-out="visited"]');
  const pathOut = $('[data-out="path"]');
  let seed = 1600;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // 0 is a wall, 1 open ground, 4 slow ground.
  const cost = new Uint8Array(N * N).fill(1);
  for (let k = 0; k < 7; k++) {
    const cx = rnd() * N; const cy = rnd() * N; const r = 2.5 + rnd() * 4.5;
    for (let i = 0; i < N * N; i++) if (Math.hypot((i % N) - cx, ((i / N) | 0) - cy) < r) cost[i] = 4;
  }
  for (let k = 0; k < 54; k++) {
    let x = (rnd() * N) | 0; let y = (rnd() * N) | 0;
    const across = rnd() > 0.5;
    const len = 3 + ((rnd() * 10) | 0);
    for (let j = 0; j < len && x < N && y < N; j++) { cost[y * N + x] = 0; if (across) x++; else y++; }
  }
  const start = 36 * N + 3;
  let goal = 5 * N + 34;
  for (const c of [start, goal]) for (const d of [0, 1, -1, N, -N]) cost[c + d] = 1;

  let algo: Algo = 'astar';
  let order: number[] = [];
  let path: number[] = [];
  let total = 0;
  let at = 0;
  let hold = 0;
  let hover = -1;
  const step = new Int16Array(N * N);

  const solve = () => {
    const dist = new Float64Array(N * N).fill(Infinity);
    const from = new Int32Array(N * N).fill(-1);
    const done = new Uint8Array(N * N);
    const h = (i: number) => (algo === 'astar' ? Math.abs((i % N) - (goal % N)) + Math.abs(((i / N) | 0) - ((goal / N) | 0)) : 0);
    let n = 0;
    const heap: [number, number, number][] = [[h(start), 0, start]];
    const less = (a: [number, number, number], b: [number, number, number]) => a[0] - b[0] || a[1] - b[1];
    const push = (e: [number, number, number]) => {
      heap.push(e);
      for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (less(heap[i]!, heap[p]!) >= 0) break; [heap[i], heap[p]] = [heap[p]!, heap[i]!]; i = p; }
    };
    const pop = () => {
      const top = heap[0]!; const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) { const l = i * 2 + 1; const r = l + 1; let m = i; if (l < heap.length && less(heap[l]!, heap[m]!) < 0) m = l; if (r < heap.length && less(heap[r]!, heap[m]!) < 0) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m]!, heap[i]!]; i = m; }
      }
      return top;
    };
    dist[start] = 0;
    order = [];
    step.fill(-1);
    while (heap.length) {
      const [, , c] = pop();
      if (done[c]) continue;
      done[c] = 1;
      step[c] = order.length;
      order.push(c);
      if (c === goal) break;
      const x = c % N; const y = (c / N) | 0;
      for (const [dx, dy] of [[1, 0], [0, -1], [-1, 0], [0, 1]] as const) {
        const a = x + dx; const b = y + dy; const q = b * N + a;
        if (a < 0 || b < 0 || a >= N || b >= N || !cost[q] || done[q]) continue;
        const d = dist[c]! + (algo === 'bfs' ? 1 : cost[q]!);
        if (d < dist[q]!) { dist[q] = d; from[q] = c; push([d + h(q), ++n, q]); }
      }
    }
    path = [];
    if (done[goal]) for (let c = goal; c !== -1; c = from[c]!) path.unshift(c);
    total = path.slice(1).reduce((s, c) => s + cost[c]!, 0);
    at = still ? order.length + path.length : 0;
    hold = 0;
    if (still) draw();
  };

  const blank = [-1, -1];
  function draw() {
    const { g, w } = fit(canvas);
    if (!w) return;
    g.clearRect(0, 0, w, w);
    const s = w / N;
    const gap = Math.max(1, s * 0.11);
    const front = Math.min(at, order.length);
    for (let i = 0; i < N * N; i++) {
      const x = (i % N) * s; const y = ((i / N) | 0) * s;
      const k = step[i]!;
      if (!cost[i]) {
        g.fillStyle = '#5b6a80'; g.fillRect(x + gap / 2, y + gap / 2, s - gap, s - gap);
        g.fillStyle = '#8290a6'; g.fillRect(x + gap / 2, y + gap / 2, s - gap, Math.max(1, s * 0.16));
        continue;
      }
      g.fillStyle = cost[i] === 4 ? '#1e2028' : '#10161f';
      if (k >= 0 && k < front) {
        const age = Math.min(1, (front - k) / 90);
        const far = k / Math.max(1, order.length);
        g.fillStyle = age < 0.09 ? '#e4f0ff' : `hsl(${214 + far * 8} ${62 - age * 14}% ${54 - age * 24 - (cost[i] === 4 ? 6 : 0)}%)`;
      }
      if (i === hover) g.fillStyle = '#ffe3a0';
      g.fillRect(x + gap / 2, y + gap / 2, s - gap, s - gap);
      if (cost[i] === 4) { g.fillStyle = 'rgba(235,190,110,.5)'; g.fillRect(x + s * 0.42, y + s * 0.42, s * 0.16, s * 0.16); }
    }
    const pn = Math.min(path.length, Math.max(0, at - order.length));
    if (pn > 1) {
      g.strokeStyle = '#ffc83d'; g.lineWidth = s * 0.42; g.lineJoin = 'round'; g.lineCap = 'round';
      g.shadowColor = 'rgba(255,200,61,.6)'; g.shadowBlur = 14;
      g.beginPath();
      for (let k = 0; k < pn; k++) { const c = path[k]!; g.lineTo(((c % N) + 0.5) * s, (((c / N) | 0) + 0.5) * s); }
      g.stroke(); g.shadowBlur = 0;
    }
    for (const [c, col] of [[start, '#5fd99a'], [goal, '#ffc83d']] as const) {
      const x = ((c % N) + 0.5) * s; const y = (((c / N) | 0) + 0.5) * s;
      g.fillStyle = '#05070a'; g.beginPath(); g.arc(x, y, s * 0.95, 0, 7); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(x, y, s * 0.68, 0, 7); g.fill();
    }
    if (blank[0] !== front) visitedOut.textContent = String((blank[0] = front));
    const cost_ = at > order.length ? total : 0;
    if (blank[1] !== cost_) pathOut.textContent = String((blank[1] = cost_));
  }

  const cell = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * N);
    const y = Math.floor(((e.clientY - r.top) / r.height) * N);
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
  };
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') hover = cell(e); });
  canvas.addEventListener('pointerleave', () => { hover = -1; });
  canvas.addEventListener('click', (e) => {
    const c = cell(e);
    if (c < 0 || !cost[c] || c === start) return;
    goal = c;
    solve();
  });
  choices<Algo>($('[data-algo]'), [['astar', 'A*'], ['dijkstra', 'Dijkstra'], ['bfs', 'Breadth first']], (a) => { algo = a; solve(); });
  solve();
  if (still) { new IntersectionObserver(draw).observe(canvas); addEventListener('resize', draw); return; }
  whileVisible(canvas, (dt) => {
    const end = order.length + path.length;
    if (at < end) at = Math.min(end, at + (at < order.length ? Math.max(3, order.length / 210) : 1));
    else if ((hold += dt) > 6) solve();
    draw();
  });
}
