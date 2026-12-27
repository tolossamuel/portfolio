# Portfolio, year 2280

The portfolio of [Samuel Tolossa](https://github.com/tolossamuel), Python backend, DevOps and AI engineer in Addis Ababa.

The page is a descent. It opens at a station in geostationary orbit, follows a space elevator down through real altitudes, and lands in Addis Ababa. The newest work is at the top and the contact details are on the ground.

![The opening view: a station above Earth, with the line running down to Addis Ababa](public/og.jpg)

## What is inside

| Part | What it does | File |
| --- | --- | --- |
| Orbit | Earth from NASA imagery with day, night, cloud, relief and air shaders, and a station built from code | `src/scene/orbit.ts`, `src/scene/station.ts` |
| City | Addis Ababa in 2280 at sunrise, about 2,700 generated towers under the Entoto ridge | `src/scene/city.ts` |
| Phone rack | 20 phones with heartbeats and four readiness probes. Pull a cable and it recovers | `src/instruments/farm.ts` |
| Leaf scan | A drawn leaf, scanned into structured JSON | `src/instruments/leaf.ts` |
| Food search | Real cosine search over 30 Ethiopian foods, placed with PCA | `src/instruments/food.ts` |
| Identity check | The bot's conversation as a state machine | `src/instruments/kyc.ts` |
| Pathfinding | A*, Dijkstra and breadth first search on a 40 by 40 grid | `src/instruments/grid.ts` |

The project demos are small models made for this page. They do not contain client code or data.

## Run it

Node.js 20.19 or later.

```bash
npm install
npm run dev
```

## Publish it

Import the repository in Vercel and press Deploy. `vercel.json` already sets the framework, so there is nothing to fill in.

## Change it

- Words, jobs, projects and links: `index.html`
- Tools and where they were used: `src/instruments/kit.ts`
- Colours and type: the variables at the top of `src/styles.css`
- Photo: `public/img/samuel-tolossa.webp`

## Access

The text loads before the 3D view and works without it. Every demo can be used from the keyboard except choosing a new goal on the pathfinding grid. With reduced motion turned on, the scenes hold still. On slow machines the 3D view lowers its own resolution.

## Credits

Earth imagery: NASA Visible Earth, by way of [three-globe](https://github.com/vasturiano/three-globe) (MIT). Night lights over Africa were extended for the story. Type: Mona Sans and Noto Sans Ethiopic (SIL Open Font License). 3D: [three.js](https://threejs.org) (MIT).
