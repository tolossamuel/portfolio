import { $, el, still } from './util';

/** The bot's conversation as an explicit state machine. */
type State = 'new' | 'otp' | 'national_id' | 'video' | 'review' | 'verified' | 'trading';
interface Move { label: string; say: string; reply: string[]; to: State }

const TITLES: [State, string][] = [
  ['new', 'Start'], ['otp', 'One-time code'], ['national_id', 'National ID'], ['video', 'Video'], ['review', 'Review'], ['verified', 'Verified'],
];
const FLOW: Record<State, Move[]> = {
  new: [{ label: 'Send /start', say: '/start', reply: ['Welcome. I need to check who you are before you can trade.', 'I sent a 6-digit code to your phone. Type it here.'], to: 'otp' }],
  otp: [
    { label: 'Type the right code', say: '482 913', reply: ['Code accepted. Your session is saved.', 'Now send a photo of your national ID.'], to: 'national_id' },
    { label: 'Type a wrong code', say: '111 111', reply: ['That code does not match. Check the message and try again.'], to: 'otp' },
  ],
  national_id: [
    { label: 'Send ID photo', say: '#id', reply: ['Got it. Last step: record a short video of your face.'], to: 'video' },
    { label: 'Close the app', say: 'You leave and come back a day later', reply: ['Welcome back. You still need to send your national ID. Everything before that is done.'], to: 'national_id' },
  ],
  video: [{ label: 'Send video', say: '#video', reply: ['Thank you. A reviewer will look at it, with a target of 48 hours.'], to: 'review' }],
  review: [
    { label: 'Try to trade now', say: '/sell', reply: ['Trading opens once your review is finished.'], to: 'review' },
    { label: 'Skip ahead 48 hours', say: 'Two days pass', reply: ['You are verified. Trading is open.'], to: 'verified' },
  ],
  verified: [{ label: 'Post an offer', say: '/sell', reply: ['Your offer is live. I will message you when someone accepts it.'], to: 'trading' }],
  trading: [{ label: 'Start over', say: '', reply: [], to: 'new' }],
};
const DOC = {
  '#id': '<svg class="card" viewBox="0 0 200 122" role="img" aria-label="Drawing of an ID card"><rect width="200" height="122" rx="9" fill="#e6ecf3"/><rect width="200" height="24" rx="9" fill="#2f7d55"/><rect y="14" width="200" height="10" fill="#2f7d55"/><rect x="14" y="38" width="50" height="62" rx="4" fill="#b8c5d6"/><circle cx="39" cy="60" r="11" fill="#76879d"/><path d="M19 100a20 18 0 0 1 40 0z" fill="#76879d"/><g fill="#93a3b7"><rect x="78" y="42" width="94" height="8" rx="2"/><rect x="78" y="58" width="70" height="8" rx="2"/><rect x="78" y="74" width="84" height="8" rx="2"/><rect x="78" y="90" width="48" height="8" rx="2"/></g></svg>',
  '#video': '<svg class="card" viewBox="0 0 200 122" role="img" aria-label="Drawing of a video message"><rect width="200" height="122" rx="9" fill="#16202e"/><circle cx="100" cy="54" r="21" fill="#4b617d"/><path d="M58 122a42 38 0 0 1 84 0z" fill="#4b617d"/><circle cx="100" cy="61" r="21" fill="#fff" opacity=".92"/><path d="M94 50v22l18-11z" fill="#16202e"/></svg>',
} as Record<string, string>;

export function kyc() {
  const log = $('[data-chat]');
  const keys = $('[data-keys]');
  const states = $('[data-states]');
  const out = $('[data-out="kyc-state"]');
  let state: State = 'new';
  const steps = TITLES.map(([, name]) => { const li = el('li', '', name); states.append(li); return li; });

  const bubble = (text: string, me = false) => {
    const p = el('p', me ? 'me' : '');
    if (DOC[text]) p.innerHTML = DOC[text]!;
    else p.textContent = text;
    log.append(p);
    log.scrollTo({ top: log.scrollHeight, behavior: still ? 'auto' : 'smooth' });
  };
  const render = () => {
    out.textContent = `state: ${state}`;
    const at = state === 'trading' ? TITLES.length : TITLES.findIndex(([s]) => s === state);
    steps.forEach((li, i) => {
      li.className = i < at ? 'done' : i === at ? 'at' : '';
      if (i === at) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    keys.replaceChildren(...FLOW[state].map((m, i) => {
      const b = el('button', `btn btn-small${i === 0 ? ' btn-main' : ''}`, m.label);
      b.type = 'button';
      b.addEventListener('click', () => play(m));
      return b;
    }));
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, still ? 0 : ms));
  const play = async (m: Move) => {
    const focus = keys.contains(document.activeElement);
    if (!m.say) log.replaceChildren();
    else {
      keys.querySelectorAll('button').forEach((b) => (b.disabled = true));
      bubble(m.say, true);
      for (const r of m.reply) { await wait(520); bubble(r); }
    }
    state = m.to;
    render();
    if (!m.say) bubble('Press start when you are ready.');
    if (focus) keys.querySelector('button')?.focus({ preventScroll: true });
  };
  // Open one step in, so the conversation is already under way.
  const first = FLOW.new[0]!;
  bubble(first.say, true);
  first.reply.forEach((r) => bubble(r));
  state = first.to;
  render();
}
