import { $, el, still, whileVisible } from './util';

/** A model of the phone rack: heartbeats, readiness probes and self-recovery. */
const PROBES = ['boot', 'socket', 'radio', 'eUICC'];

interface Phone { node: HTMLButtonElement; lights: HTMLElement[]; up: number; since: number }

export function farm() {
  const rack = $('[data-rack]');
  const beatOut = $('[data-out="farm-beat"]');
  const msg = $('[data-out="farm-msg"]');
  const pad = (n: number) => String(n).padStart(2, '0');

  const phones: Phone[] = Array.from({ length: 20 }, (_, i) => {
    const node = el('button', 'phone');
    node.type = 'button';
    node.dataset.s = 'on';
    node.setAttribute('aria-label', `Bay ${i + 1}, online. Pull the cable`);
    const seed = (i * 37) % 11;
    const wave = Array.from({ length: 13 }, (_, x) => `${x * 5},${10 - Math.sin(x * 1.1 + seed) * 3 - (x === 4 + (seed % 5) ? 6 : 0)}`).join(' ');
    node.innerHTML = `<span class="slab"><span class="screen"><span class="no">${pad(i + 1)}</span>
      <svg class="wave" viewBox="0 0 60 20" preserveAspectRatio="none" aria-hidden="true"><polyline points="${wave}" vector-effect="non-scaling-stroke"/></svg>
      <span class="probes">${PROBES.map(() => '<i data-p="2"></i>').join('')}</span></span></span><span class="cable"></span><span class="bay"></span>`;
    rack.append(node);
    const p: Phone = { node, lights: [...node.querySelectorAll<HTMLElement>('.probes i')], up: 4, since: 0 };
    node.addEventListener('click', () => {
      if (p.up < 4) return;
      p.up = -1;
      p.since = 0;
      node.dataset.s = 'off';
      node.setAttribute('aria-label', `Bay ${i + 1}, recovering`);
      p.lights.forEach((l) => (l.dataset.p = '0'));
      say(`Bay ${pad(i + 1)} lost its cable. The daemon has marked it offline.`);
    });
    return p;
  });

  const say = (t: string) => { msg.textContent = t; };
  let cycle = 0;
  let clock = 0;

  whileVisible(rack, (dt) => {
    clock += dt;
    if (clock > 1) {
      clock = 0;
      cycle = cycle >= 60 ? 1 : cycle + 1;
      const live = phones.filter((p) => p.up === 4).length;
      beatOut.textContent = `Cycle ${cycle} of 60, ${live} of 20 online`;
      if (!still) phones.forEach((p, i) => {
        if (p.up < 4) return;
        setTimeout(() => p.node.classList.add('beat'), i * 22);
        setTimeout(() => p.node.classList.remove('beat'), i * 22 + 130);
      });
    }
    phones.forEach((p, i) => {
      if (p.up === 4) return;
      p.since += dt;
      if (p.since < (p.up === -1 ? 1.5 : 0.85)) return;
      p.since = 0;
      p.up++;
      const bay = `Bay ${pad(i + 1)}`;
      if (p.up === 0) {
        p.node.dataset.s = 'boot';
        say(`${bay} is seated again. NSSM restarted the service, waiting for ${PROBES[0]}.`);
      } else {
        p.lights[p.up - 1]!.dataset.p = '2';
      }
      if (p.up > 0 && p.up < 4) say(`${bay}: ${PROBES[p.up - 1]} is ready, waiting for ${PROBES[p.up]}.`);
      if (p.up < 4) p.lights[p.up]!.dataset.p = '1';
      else {
        p.node.dataset.s = 'on';
        p.node.setAttribute('aria-label', `Bay ${i + 1}, online. Pull the cable`);
        say(`${bay} passed all four probes and is back in the rack.`);
      }
    });
  });
}
