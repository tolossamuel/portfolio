import { $, el, fit, still, whileVisible } from './util';

/**
 * A small semantic search that really runs. Each food is a hand-set vector
 * over the ten traits below; a query becomes a vector from its words, and
 * cosine similarity ranks the foods. Positions come from a PCA of the vectors.
 */
//        grain legume meat dairy veg spicy sour sweet protein energy
const FOODS: [string, string, number[]][] = [
  ['Injera', 'Fermented teff flatbread', [10, 0, 0, 0, 0, 0, 8, 0, 3, 6]],
  ['Shiro', 'Spiced chickpea flour stew', [1, 10, 0, 0, 1, 5, 0, 0, 7, 5]],
  ['Misir wot', 'Red lentils in berbere', [0, 10, 0, 0, 2, 9, 0, 0, 8, 5]],
  ['Kik alicha', 'Mild yellow split peas', [0, 10, 0, 0, 2, 1, 0, 0, 7, 4]],
  ['Doro wot', 'Slow chicken stew with egg', [0, 0, 9, 0, 2, 9, 0, 0, 9, 7]],
  ['Siga wot', 'Beef stew in berbere', [0, 0, 10, 0, 2, 9, 0, 0, 9, 7]],
  ['Kitfo', 'Minced beef with spiced butter', [0, 0, 10, 4, 0, 6, 0, 0, 10, 8]],
  ['Tibs', 'Beef fried with onion', [0, 0, 10, 1, 3, 4, 0, 0, 9, 6]],
  ['Asa tibs', 'Fried lake fish', [0, 0, 8, 0, 1, 3, 1, 0, 9, 5]],
  ['Dulet', 'Minced tripe, liver and beef', [0, 0, 9, 3, 1, 7, 0, 0, 9, 6]],
  ['Gomen', 'Collard greens', [0, 0, 0, 0, 10, 1, 0, 0, 2, 1]],
  ['Gomen besiga', 'Collard greens with beef', [0, 0, 6, 0, 8, 2, 0, 0, 7, 4]],
  ['Tikil gomen', 'Cabbage, carrot and potato', [1, 0, 0, 0, 9, 1, 0, 2, 2, 3]],
  ['Fasolia', 'Green beans and carrots', [0, 2, 0, 0, 9, 1, 0, 2, 2, 2]],
  ['Azifa', 'Cold green lentil salad', [0, 9, 0, 0, 4, 5, 5, 0, 7, 3]],
  ['Timatim', 'Tomato and chilli salad', [0, 0, 0, 0, 9, 5, 5, 2, 1, 1]],
  ['Ayib', 'Fresh crumbled cheese', [0, 0, 0, 10, 0, 0, 3, 0, 7, 4]],
  ['Ergo', 'Traditional sour yoghurt', [0, 0, 0, 10, 0, 0, 8, 1, 5, 4]],
  ['Kocho', 'Fermented enset bread', [8, 0, 0, 0, 2, 0, 7, 0, 1, 7]],
  ['Genfo', 'Barley porridge with butter', [10, 0, 0, 3, 0, 4, 0, 0, 3, 8]],
  ['Chechebsa', 'Torn flatbread in spiced butter', [9, 0, 0, 3, 0, 5, 0, 3, 3, 9]],
  ['Firfir', 'Injera pieces in berbere sauce', [9, 0, 0, 1, 1, 8, 5, 0, 3, 6]],
  ['Kolo', 'Roasted barley and chickpeas', [8, 4, 0, 0, 0, 1, 0, 0, 5, 8]],
  ['Dabo', 'Thick wheat bread', [10, 0, 0, 0, 0, 0, 1, 2, 4, 7]],
  ['Besso', 'Roasted barley flour drink', [9, 0, 0, 0, 0, 0, 0, 4, 4, 8]],
  ['Tihlo', 'Barley balls with meat sauce', [8, 0, 5, 0, 0, 8, 0, 0, 6, 7]],
  ['Ful', 'Mashed fava beans', [0, 9, 0, 1, 2, 4, 2, 0, 8, 5]],
  ['Sambusa', 'Fried lentil pastry', [6, 7, 0, 0, 1, 5, 0, 0, 5, 8]],
  ['Spris', 'Layered avocado and mango juice', [0, 0, 0, 0, 5, 0, 2, 10, 1, 6]],
  ['Mango', 'Fresh fruit', [0, 0, 0, 0, 4, 0, 2, 10, 1, 3]],
];
const DIM = 10;
const T = { grain: 0, legume: 1, meat: 2, dairy: 3, veg: 4, spicy: 5, sour: 6, sweet: 7, protein: 8, energy: 9 };
const WORDS: [RegExp, Partial<Record<keyof typeof T, number>>][] = [
  [/^(grain|bread|teff|barley|wheat|cereal|porridge|carb|flatbread)/, { grain: 10 }],
  [/^(lentil|bean|legume|pea|chickpea|pulse)/, { legume: 10 }],
  [/^(meat|beef|chicken|fish|lamb)/, { meat: 10, protein: 4 }],
  [/^(dairy|cheese|yogh?urt|milk|butter|cream)/, { dairy: 10 }],
  [/^(veg|green|salad|leaf|leafy|cabbage|plant|fibre|fiber)/, { veg: 9 }],
  [/^(vegan|vegetarian|fasting|tsom)/, { veg: 5, legume: 5, meat: -8, dairy: -5 }],
  [/^(spic|hot|berbere|chilli|chili|pepper)/, { spicy: 9 }],
  [/^(mild|gentle|plain)/, { spicy: -7 }],
  [/^(sour|ferment|tangy|probiotic)/, { sour: 9 }],
  [/^(sweet|fruit|juice|dessert|sugar)/, { sweet: 9 }],
  [/^(protein|muscle|iron|gym)/, { protein: 10 }],
  [/^(energy|filling|breakfast|calorie|heavy|warm)/, { energy: 8, grain: 3 }],
  [/^(light|diet|lean|fresh|cold)/, { energy: -7, veg: 5 }],
];
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
const cosine = (a: number[], b: number[]) => dot(a, b) / (Math.sqrt(dot(a, a) * dot(b, b)) || 1);

/** Three principal axes by power iteration. */
function pca(rows: number[][]) {
  const mean = Array.from({ length: DIM }, (_, i) => rows.reduce((s, r) => s + r[i]!, 0) / rows.length);
  let data = rows.map((r) => r.map((x, i) => x - mean[i]!));
  const axes: number[][] = [];
  for (let k = 0; k < 3; k++) {
    let v = Array.from({ length: DIM }, (_, i) => Math.sin(i * 1.7 + k + 1));
    for (let it = 0; it < 80; it++) {
      const next = new Array<number>(DIM).fill(0);
      for (const r of data) { const p = dot(r, v); r.forEach((x, i) => { next[i]! += x * p; }); }
      const n = Math.sqrt(dot(next, next));
      v = next.map((x) => x / n);
    }
    axes.push(v);
    data = data.map((r) => { const p = dot(r, v); return r.map((x, i) => x - v[i]! * p); });
  }
  return (r: number[]) => axes.map((a) => dot(r.map((x, i) => x - mean[i]!), a) ) as [number, number, number];
}

function embed(q: string): number[] | null {
  const named = FOODS.find((f) => f[0].toLowerCase() === q.trim().toLowerCase());
  if (named) return named[2];
  const v = new Array<number>(DIM).fill(0);
  let hit = false;
  let negate = 1;
  for (const w of q.toLowerCase().split(/[^a-z]+/)) {
    if (/^(no|not|without|low|less)$/.test(w)) { negate = -0.8; continue; }
    const m = WORDS.find(([re]) => re.test(w));
    if (!m) continue;
    hit = true;
    for (const [k, x] of Object.entries(m[1])) v[T[k as keyof typeof T]]! += x! * negate;
    negate = 1;
  }
  return hit ? v : null;
}

export function food() {
  const canvas = $<HTMLCanvasElement>('[data-food]');
  const form = $<HTMLFormElement>('[data-food-form]');
  const input = $<HTMLInputElement>('input', form);
  const list = $('[data-food-out]');
  const project = pca(FOODS.map((f) => f[2]));
  // Stretch each axis to fill the view; ranking always uses the raw vectors.
  const raw = FOODS.map((f) => project(f[2]));
  const span = [0, 1, 2].map((k) => { const v = raw.map((p) => p[k]!); return [Math.min(...v), Math.max(...v)] as const; });
  const place = (p: number[]) => p.map((x, k) => ((x - span[k]![0]) / (span[k]![1] - span[k]![0]) - 0.5) * 1.72) as [number, number, number];
  const pts = raw.map(place);
  let query: [number, number, number] = [0, 0, 0];
  let near: number[] = [];
  let grow = 0;

  const run = (text: string) => {
    const v = embed(text);
    list.replaceChildren();
    if (!v) {
      near = [];
      list.append(el('li', '', 'No trait matched. Try words like spicy, lentils, sour, sweet, protein, vegan or a food name.'));
      if (still) draw(1);
      return;
    }
    // Diet rules are filters, not hints: a close match with beef in it is still wrong.
    const plants = /\b(vegan|fasting|tsom)\b/i.test(text);
    const noMeat = plants || /\bvegetarian\b/i.test(text);
    const ranked = FOODS.map((f, i) => ({ i, s: cosine(v, f[2]) }))
      .filter(({ i }) => !(noMeat && FOODS[i]![2][T.meat]!) && !(plants && FOODS[i]![2][T.dairy]!))
      .sort((a, b) => b.s - a.s).slice(0, 5);
    near = ranked.map((r) => r.i);
    query = place(project(v)).map((x) => Math.max(-1, Math.min(1, x))) as [number, number, number];
    grow = still ? 1 : 0;
    for (const { i, s } of ranked) {
      const li = el('li');
      const b = el('button');
      b.type = 'button';
      b.append(el('b', '', FOODS[i]![0]), el('span', '', s.toFixed(2)), el('small', '', FOODS[i]![1]));
      b.addEventListener('click', () => { input.value = FOODS[i]![0]; run(input.value); });
      li.append(b);
      list.append(li);
    }
    if (still) draw(1);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); });

  function draw(time: number) {
    const { g, w, h } = fit(canvas);
    if (!w) return;
    g.clearRect(0, 0, w, h);
    const narrow = w < 640;
    const cx = narrow ? w * 0.5 : w * 0.5 + 195;
    const cy = narrow ? h - 185 : h * 0.47;
    const S = narrow ? Math.min(w * 0.4, 145) : Math.min((w - 390) * 0.42, h * 0.355);
    const a = time * 0.09 + 0.5;
    const cam = ([x, y, z]: [number, number, number]) => {
      const X = x * Math.cos(a) - z * Math.sin(a);
      const Z = x * Math.sin(a) + z * Math.cos(a);
      const Y = y * 0.95 - Z * 0.24;
      const k = 3 / (3 + Z);
      return { x: cx + X * S * k, y: cy + Y * S * k, k };
    };
    // turntable
    g.lineWidth = 1;
    for (const r of [0.5, 0.85, 1.2]) {
      g.strokeStyle = 'rgba(141,187,245,.13)';
      g.beginPath();
      for (let i = 0; i <= 72; i++) { const q = cam([Math.cos(i / 72 * 6.2832) * r, 0.95, Math.sin(i / 72 * 6.2832) * r]); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }
      g.stroke();
    }
    const q = cam(query);
    const seen = pts.map((p, i) => ({ i, ...cam(p), foot: cam([p[0], 0.95, p[2]]) })).sort((m, n) => m.k - n.k);
    for (const p of seen) {
      const rank = near.indexOf(p.i);
      g.strokeStyle = rank >= 0 ? 'rgba(255,200,61,.22)' : 'rgba(141,187,245,.09)';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.foot.x, p.foot.y); g.stroke();
    }
    near.forEach((i, r) => {
      const p = cam(pts[i]!);
      const k = Math.min(1, Math.max(0, grow * 2.2 - r * 0.18));
      g.strokeStyle = `rgba(255,200,61,${0.85 - r * 0.12})`; g.lineWidth = 2.2 - r * 0.28;
      g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x + (p.x - q.x) * k, q.y + (p.y - q.y) * k); g.stroke();
    });
    g.lineWidth = 1;
    const taken: [number, number, number, number][] = [];
    for (const p of [...seen].sort((m, n) => Number(near.includes(n.i)) - Number(near.includes(m.i)) || n.k - m.k)) {
      const hot = near.includes(p.i);
      const r = (hot ? 5.4 : 3.8) * p.k;
      const ball = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, 0, p.x, p.y, r);
      ball.addColorStop(0, hot ? '#fff1c4' : '#dbeaff'); ball.addColorStop(1, hot ? '#e2a10f' : '#4f79b4');
      g.fillStyle = ball; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
      const size = hot ? 15 : 13;
      g.font = `${hot ? 650 : 480} ${size}px Mona, sans-serif`;
      const tw = g.measureText(FOODS[p.i]![0]).width;
      const box: [number, number, number, number] = [p.x + r + 5, p.y - size * 0.6, tw, size * 1.2];
      const clash = taken.some((b) => box[0] < b[0] + b[2] + 4 && box[0] + box[2] + 4 > b[0] && box[1] < b[1] + b[3] && box[1] + box[3] > b[1]);
      if (clash || box[0] + tw > w - 6) continue;
      taken.push(box);
      g.fillStyle = hot ? '#fff' : `rgba(190,205,226,${Math.min(0.95, 0.4 + p.k * 0.42)})`;
      g.fillText(FOODS[p.i]![0], box[0], p.y + size * 0.34);
    }
    if (near.length) {
      g.save(); g.translate(q.x, q.y); g.rotate(Math.PI / 4);
      g.fillStyle = '#fff'; g.shadowColor = '#ffc83d'; g.shadowBlur = 18; g.fillRect(-5, -5, 10, 10); g.restore();
    }
  }
  run(input.value);
  if (still) { new IntersectionObserver(() => draw(1)).observe(canvas); addEventListener('resize', () => draw(1)); }
  else whileVisible(canvas, (dt, time) => { grow = Math.min(1, grow + dt); draw(time); });
}
