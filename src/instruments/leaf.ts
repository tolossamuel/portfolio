import { $, choices, fit, still, whileVisible } from './util';

/** Draws a leaf, scans it, and prints the kind of JSON the service returns. */
type Kind = 'coffee' | 'maize' | 'healthy';
interface Spot { x: number; y: number; r: number; a: number }

const REPORT: Record<Kind, Record<string, unknown>> = {
  coffee: {
    crop: 'coffee',
    healthy: false,
    disease: 'coffee leaf rust',
    pathogen: 'Hemileia vastatrix',
    signs: ['orange powdery spots', 'pale yellow halos'],
    treatment: ['remove badly infected leaves', 'prune to open the canopy', 'replant with resistant varieties'],
  },
  maize: {
    crop: 'maize',
    healthy: false,
    disease: 'northern leaf blight',
    pathogen: 'Exserohilum turcicum',
    signs: ['long grey-tan lesions', 'cigar-shaped edges'],
    treatment: ['rotate away from maize', 'bury old crop residue', 'plant resistant hybrids'],
  },
  healthy: {
    crop: 'coffee',
    healthy: true,
    disease: null,
    signs: ['even green colour', 'clean margins'],
    treatment: [],
  },
};

function spots(kind: Kind): Spot[] {
  let s = kind === 'coffee' ? 91 : 407;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  if (kind === 'healthy') return [];
  const out: Spot[] = [];
  const n = kind === 'coffee' ? 19 : 7;
  for (let i = 0; i < n * 6 && out.length < n; i++) {
    const y = -0.72 + rnd() * 1.4;
    const lim = half(kind, y) * 0.74;
    const p = { x: (rnd() * 2 - 1) * lim, y, r: kind === 'coffee' ? 0.03 + rnd() * 0.045 : 0.08 + rnd() * 0.09, a: rnd() };
    if (out.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > (q.r + p.r) * 1.05)) out.push(p);
  }
  return out;
}

/** Half width of the leaf at height y, both in leaf units from -1 to 1. */
function half(kind: Kind, y: number) {
  const t = (y + 1) / 2;
  if (kind === 'maize') return 0.24 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)), 0.55) * (0.72 + 0.28 * t);
  const wave = 1 + Math.sin(t * 38) * 0.016;
  return 0.47 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.18)), 0.86) * wave;
}

export function leaf() {
  const canvas = $<HTMLCanvasElement>('[data-leaf]');
  const out = $('[data-json]');
  let kind: Kind = 'coffee';
  let marks = spots(kind);
  let t = 0;
  let shown = -1;

  const lines = () => JSON.stringify(REPORT[kind], null, 2).split('\n');
  const paint = (count: number) => {
    if (count === shown) return;
    shown = count;
    out.innerHTML = lines().slice(0, count).map((l) => l
      .replace(/"([^"]+)"(:?)/g, (_, word: string, colon: string) => (colon
        ? `<span class="k">"${word}"</span>:` : `<span class="s">"${word}"</span>`))).join('\n');
  };

  choices<Kind>($('[data-leaf-pick]'), [['coffee', 'Coffee, orange spots'], ['maize', 'Maize, grey streaks'], ['healthy', 'Healthy coffee']], (k) => {
    kind = k;
    marks = spots(k);
    t = 0;
    shown = -1;
    if (still) draw(9);
  });

  function draw(time: number) {
    const { g, w, h } = fit(canvas);
    if (!w) return;
    g.clearRect(0, 0, w, h);
    const S = Math.min(h * 0.43, w * (kind === 'maize' ? 0.9 : 0.8));
    const cx = w / 2;
    const cy = h / 2 - 4;
    const sweep = Math.min(1, time / 3.2);
    const scanY = -1.08 + sweep * 2.16;
    g.save();
    g.translate(cx, cy);
    g.rotate(kind === 'maize' ? 0.16 : -0.12);

    const outline = () => {
      g.beginPath();
      g.moveTo(0, -S);
      for (let i = 0; i <= 90; i++) { const y = -1 + (i / 90) * 2; g.lineTo(half(kind, y) * S, y * S); }
      for (let i = 90; i >= 0; i--) { const y = -1 + (i / 90) * 2; g.lineTo(-half(kind, y) * S, y * S); }
      g.closePath();
    };
    // stem
    g.strokeStyle = '#6f8a45';
    g.lineCap = 'round';
    g.lineWidth = S * 0.026;
    g.beginPath(); g.moveTo(0, S * 0.94); g.quadraticCurveTo(S * 0.02, S * 1.08, S * 0.07, S * 1.17); g.stroke();

    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 28; g.shadowOffsetY = 16;
    const body = g.createLinearGradient(-S * 0.5, -S * 0.4, S * 0.5, S * 0.5);
    body.addColorStop(0, '#5f9a45'); body.addColorStop(0.48, '#39752f'); body.addColorStop(0.52, '#2f6829'); body.addColorStop(1, '#1d4a20');
    outline(); g.fillStyle = body; g.fill();
    g.shadowColor = 'transparent';
    g.save(); outline(); g.clip();

    if (kind === 'maize') {
      for (let i = -9; i <= 9; i++) {
        g.strokeStyle = i % 3 ? 'rgba(190,220,140,.13)' : 'rgba(200,228,150,.26)';
        g.lineWidth = i % 3 ? 1 : 1.5;
        g.beginPath();
        for (let k = 0; k <= 40; k++) { const y = -1 + (k / 40) * 2; const x = half(kind, y) * (i / 9.5); k ? g.lineTo(x * S, y * S) : g.moveTo(x * S, y * S); }
        g.stroke();
      }
    } else {
      for (let i = 0; i < 10; i++) for (const d of [-1, 1]) {
        const y0 = -0.78 + i * 0.165;
        const reach = half(kind, y0 - 0.12) * 1.02;
        // light on the raised tissue between veins
        g.fillStyle = d < 0 ? 'rgba(170,215,120,.10)' : 'rgba(0,20,0,.13)';
        g.beginPath(); g.moveTo(0, y0 * S); g.quadraticCurveTo(d * reach * 0.6 * S, (y0 - 0.03) * S, d * reach * S, (y0 - 0.17) * S);
        g.lineTo(d * reach * S, (y0 - 0.09) * S); g.quadraticCurveTo(d * reach * 0.55 * S, (y0 + 0.04) * S, 0, (y0 + 0.07) * S); g.fill();
        g.strokeStyle = 'rgba(200,228,150,.5)'; g.lineWidth = S * 0.0075;
        g.beginPath(); g.moveTo(0, y0 * S); g.quadraticCurveTo(d * reach * 0.6 * S, (y0 - 0.03) * S, d * reach * S, (y0 - 0.17) * S); g.stroke();
        g.strokeStyle = 'rgba(200,228,150,.15)'; g.lineWidth = 0.8;
        for (let k = 1; k < 6; k++) { const x = d * reach * (k / 6) * S; g.beginPath(); g.moveTo(x, (y0 - 0.02 - k * 0.018) * S); g.lineTo(x * 1.05, (y0 + 0.1 - k * 0.012) * S); g.stroke(); }
      }
    }
    // lesions
    for (const m of marks) {
      g.save(); g.translate(m.x * S, m.y * S);
      if (kind === 'coffee') {
        const halo = g.createRadialGradient(0, 0, 0, 0, 0, m.r * S * 1.7);
        halo.addColorStop(0, 'rgba(226,190,60,.95)'); halo.addColorStop(0.55, 'rgba(206,190,70,.5)'); halo.addColorStop(1, 'rgba(190,200,70,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(0, 0, m.r * S * 1.7, 0, 7); g.fill();
        for (let k = 0; k < 26; k++) {
          const a = k * 2.4; const d = Math.sqrt(k / 26) * m.r * S * 0.86;
          g.fillStyle = ['#d9701c', '#c4560f', '#ee8f2c', '#a9450c'][k % 4]!;
          g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, m.r * S * 0.17, 0, 7); g.fill();
        }
      } else {
        g.rotate(m.x * 0.5);
        const l = m.r * S * 1.7; const b = m.r * S * 0.36;
        const gr = g.createLinearGradient(-b, 0, b, 0);
        gr.addColorStop(0, '#6d5a35'); gr.addColorStop(0.25, '#b9a983'); gr.addColorStop(0.7, '#a79a7c'); gr.addColorStop(1, '#5d4b2b');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, b, l, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(70,50,20,.55)'; g.lineWidth = 1.2; g.stroke();
      }
      g.restore();
    }
    g.restore();
    // midrib
    g.strokeStyle = 'rgba(214,236,165,.85)'; g.lineWidth = S * 0.017;
    g.beginPath(); g.moveTo(0, -S * 0.97); g.lineTo(0, S * 0.96); g.stroke();
    outline(); g.strokeStyle = 'rgba(190,222,140,.4)'; g.lineWidth = 1.2; g.stroke();

    // findings behind the scan line
    let found = 0;
    for (const m of marks) {
      if (m.y > scanY) continue;
      found++;
      if (m.r < (kind === 'coffee' ? 0.06 : 0.08)) continue;
      const bw = (kind === 'coffee' ? m.r * 1.5 : m.r * 0.72) * S + 5;
      const bh = (kind === 'coffee' ? m.r * 1.5 : m.r * 1.85) * S + 5;
      g.strokeStyle = '#ffc83d'; g.lineWidth = 1.4;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const x = m.x * S + sx * bw; const y = m.y * S + sy * bh; const c = Math.min(8, bw * 0.5);
        g.beginPath(); g.moveTo(x - sx * c, y); g.lineTo(x, y); g.lineTo(x, y - sy * c); g.stroke();
      }
    }
    if (sweep < 1) {
      const band = g.createLinearGradient(0, (scanY - 0.3) * S, 0, scanY * S);
      band.addColorStop(0, 'rgba(141,187,245,0)'); band.addColorStop(1, 'rgba(141,187,245,.34)');
      g.fillStyle = band; g.fillRect(-S * 0.62, (scanY - 0.3) * S, S * 1.24, 0.3 * S);
      g.fillStyle = '#cfe4ff'; g.fillRect(-S * 0.62, scanY * S, S * 1.24, 1.6);
    }
    g.restore();
    g.fillStyle = '#aab6c8'; g.font = '500 13px Mona, sans-serif';
    g.fillText(sweep < 1 ? 'Scanning' : marks.length ? `${found} affected areas` : 'No affected areas', 16, h - 16);
    paint(Math.floor(Math.max(0, time - 0.9) * 7.5));
  }

  if (still) {
    draw(9);
    addEventListener('resize', () => draw(9));
    // Fonts and layout may settle after the first paint.
    new IntersectionObserver(() => draw(9)).observe(canvas);
  } else whileVisible(canvas, (dt) => { t += dt; draw(t); });
}
