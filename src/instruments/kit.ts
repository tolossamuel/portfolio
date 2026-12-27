import { $, el } from './util';

const NUTRITION = 'EthioNutrition';
const FARM = 'PhoneFarmBox';
const LEAF = 'SmartFarmer';
const P2P = 'Ethio P2P';

/** Tool, then where it was used, or what it is for when no single project shows it. */
const KIT: [string, [string, string][]][] = [
  ['Backend and architecture', [
    ['Python', `Main language: ${FARM}, ${LEAF}, ${NUTRITION} and ${P2P}`],
    ['FastAPI and Uvicorn', `Behind ${LEAF}, ${NUTRITION}, the HR assistant and the destination recommender`],
    ['Django', 'Web framework for Python backends'],
    ['PostgreSQL', `The Safaricom Ethiopia migration, and the store under ${NUTRITION}`],
    ['Redis, MySQL, MongoDB', 'Caching, relational and document storage. MySQL backs the HR assistant'],
    ['SQLAlchemy', 'Database models and queries in Python services'],
    ['JWT and OAuth 2.0', 'Sign-in for freelance client backends'],
    ['Clean Architecture and TDD', 'The team rule at Eskalate, where bugs after release fell by 40%'],
  ]],
  ['DevOps and cloud', [
    ['Docker', `Ships ${LEAF} and the HR assistant as containers`],
    ['Nginx and Caddy', 'Reverse proxies and TLS for web services'],
    ['CI/CD', 'Automated checks and deployments. Evidence Desk runs its tests on every push'],
    ['Linux and Git', 'Daily tools, and the reason I wrote a Unix shell in C'],
    ['NSSM', `Keeps the ${FARM} service alive on its Windows host`],
    ['Render', `Hosts ${P2P}`],
    ['AWS, GCP, Azure, DigitalOcean', `Cloud platforms. Google Cloud also runs the vector search prototype for ${LEAF}`],
  ]],
  ['AI and language models', [
    ['Gemini API', `Reads crop photos in ${LEAF}, and finds topics for the HR assistant`],
    ['Vertex AI', `Embeddings and vector search, prototyped for ${LEAF}`],
    ['RAG and multimodal pipelines', `${NUTRITION}, ${LEAF}, and question answering over several PDFs`],
    ['Chroma, Qdrant, Pinecone', `Benchmarked against each other for ${NUTRITION}`],
    ['Embeddings and vector search', `Low-latency dietary search in ${NUTRITION}`],
    ['Agents and MCP', 'Agent workflows at iCog Labs, and the MCP server in Evidence Desk'],
  ]],
  ['Data and languages', [
    ['SQL', `Migrations, and the normalisation pipelines in ${NUTRITION}`],
    ['C and C++', 'Algorithm work, and a Unix shell from scratch'],
    ['Java', 'General-purpose language alongside Python'],
    ['Dart and Flutter', 'The Flutter shop and the women\'s safety app'],
    ['TypeScript', 'Evidence Desk, and this page'],
    ['Pandas and NumPy', 'The Olist sales analysis and data preparation'],
    ['Matplotlib and Seaborn', 'Charts for data analysis'],
  ]],
];

export function kit() {
  const host = $('[data-kit]');
  const out = $('[data-out="kit"]');
  let current: HTMLElement | null = null;
  for (const [name, tools] of KIT) {
    const box = el('div');
    box.append(el('h3', '', name));
    const ul = el('ul');
    for (const [tool, where] of tools) {
      const li = el('li');
      const b = el('button', '', tool);
      b.type = 'button';
      const show = () => {
        current?.classList.remove('on');
        (current = b).classList.add('on');
        out.textContent = `${tool}. ${where}.`;
      };
      for (const e of ['pointerenter', 'focus', 'click']) b.addEventListener(e, show);
      li.append(b);
      ul.append(li);
    }
    box.append(ul);
    host.append(box);
  }
  (host.querySelector('button') as HTMLButtonElement).dispatchEvent(new Event('focus'));
}
