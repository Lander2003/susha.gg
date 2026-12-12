# susha.gg

![CI Status](https://github.com/Lander2003/susha.gg/actions/workflows/ci.yml/badge.svg)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=flat&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.x-000000?style=flat&logo=express&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?style=flat&logo=zod&logoColor=white)
![License](https://img.shields.io/badge/License-ISC-blue.svg)

A full-stack League of Legends statistics platform built with React, TypeScript, Node.js, Express, Zod, and the Riot Games API.

[![Live Site](https://img.shields.io/badge/Live_Site-susha--gg.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://susha-gg.vercel.app)
[![Backend API](https://img.shields.io/badge/Backend_API-susha--gg.onrender.com-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://susha-gg.onrender.com)

## Overview

susha.gg lets users search for a League of Legends player by Riot ID and region, view ranked Solo/Duo information, inspect recent match history, expand individual matches to see both teams, navigate to another participant's profile, and browse regional Challenger leaderboards.

The frontend and backend are deployed separately. The browser communicates only with the Express API, while the backend owns the Riot API key, calls Riot services, validates upstream data, simplifies match payloads, and returns stable application-specific response shapes.

The application is public and read-only. It does not currently have user accounts, authentication, or a database.

## Features

- Search players by Riot ID and region
- Display ranked Solo/Duo tier, division, LP, wins, losses, games, and win rate
- Show the player's profile icon and summoner level, a compact Ranked Flex summary, and recent Solo/Duo results among loaded matches
- View paginated recent match history with champion, queue, role, KDA, CS, and duration
- Explore Daily Sessions grouped by local date, with results, playtime, queue breakdown and champion counts for loaded matches; filters and expanded match details reuse match history
- Write daily notes stored locally in the current browser for each player, region and date; notes do not sync across devices and can be lost when site data is cleared
- Save games for review with optional notes and reviewed status; snapshots are stored locally per player and region, with full details available when the match is loaded
- See each player's end-of-game items, summoner spells and runes, plus damage and CS/min in expanded match details
- Distinguish victories and defeats with restrained result styling
- Expand a match to inspect both teams and participant statistics
- Search for another player directly from an expanded match
- Browse paginated regional Challenger leaderboards with resolved Riot IDs
- Open a player's full profile directly from the leaderboard
- Cache leaderboard, player-identity, and match-detail responses in memory
- Validate client input, API queries, Riot payloads, and frontend API responses
- Handle Riot not-found, authentication, rate-limit, network, and malformed-payload failures separately
- Protect the backend with CORS, Helmet, request limits, and route-specific rate limiting
- Responsive layouts for desktop, tablet, and mobile
- On-demand Personal Meta: champion-by-role statistics, comparisons, and games to review
- Check whether a searched player is currently in a game, with the mode, estimated game time, teams and champions when available

## Personal Meta

After a player search, open **Personal Meta** and select **Analyze my ranked games**. Choose a role and champion from the analyzed sample. The three views are:

- **Overview:** the selected champion's results and sample size, with a warning for small samples.
- **Statistics:** champion-by-role results, win rate, KDA, CS/min and kill participation.
- **Improvement plan:** recent-versus-earlier comparisons and up to three games to review, with expandable team results.

The backend examines up to 50 Solo/Duo (queue 420) matches from the last 90 days. Results arrive in batches of 10; exclusions may leave fewer than 50 eligible games. Non-Solo/Duo matches, games shorter than five minutes, early-surrender flags, and matches missing the requested participant are excluded. The latest 20 eligible matches and the preceding matches are separate comparison windows. Reports display sample sizes, patch coverage, exclusions and generation time.

There is no generative AI, model key or new paid service. The UI compares the selected champion and role across separate windows, with at least five observations in each. It flags a rise of at least one death per game or a decline of at least 0.7 CS/min as a prompt to investigate; supports do not receive farming prompts. When a pattern is flagged, review games are selected from the recent comparison group by deaths or CS/min; otherwise the most recent games on that champion and role are shown. Match summaries and teams come from the already fetched analysis data, so selecting a champion or opening a review game does not request more Riot data. Missing optional metrics remain unavailable rather than becoming zero.

These observations cannot prove causes, assess laning phases from final totals, or guarantee wins. This version uses recent ranked history, not lifetime mastery or season-wide champion totals. Match timelines, mastery context and new-champion recommendations remain future extensions.

### `GET /personal-meta`

```text
/personal-meta?puuid=PLAYER_PUUID&region=EUW&count=10
```

`count` accepts 10, 20, 30, 40 or 50. Follow the returned `nextCount` until it is null. Cold requests are limited to the first batch even when a larger count is requested. The response includes `overall`, `recent`, `previous`, `roles`, `champions`, ordered `games` with team summaries, and coverage metadata. Legacy `pool` and `insights` fields are empty while older clients transition to the new view.

Match details reuse the existing cache. Analysis reports and ranked match-ID lists are cached for 15 minutes. Only one uncached analysis runs at a time per backend process; identical requests share work, while other analysis requests receive 429 with Retry-After. Analysis upstream calls are spaced by at least 1.4 seconds and pause after a Riot 429. The frontend preserves completed batches on error and lets the user continue manually. No automatic retry loop runs after errors. The endpoint allows 30 requests per 15 minutes per IP.

The first uncached report can take over a minute. Caches are bounded and process-local: restarts or eviction can require rebuilding. Other Riot endpoints share the API key, so pacing reduces load but cannot guarantee spare rate-limit capacity. Deploy the updated backend before the frontend; no new environment variables are required.

Backend tests cover statistical edge cases, sample gating, queue filtering, caching and query validation. The mocked Personal Meta browser test can run against the frontend alone with `META_TEST_URL=http://localhost:5173` and `npx playwright test tests/personal-meta.spec.ts --project=chromium`.

## Frontend Design

The interface preserves the original susha.gg identity: black navigation and footer surfaces, electric-blue accents, serif display headings, sans-serif data typography, and subtle green/red match-result indicators.

The current UI includes:

- An intentional, centered pre-search state
- A compact search experience that becomes less prominent after results load
- A dedicated player and ranked profile card
- Information-dense match rows with larger champion imagery
- Structured two-team match details
- Responsive navigation, search controls, result cards, tables, and About page
- Accessible labels, visible keyboard focus states, and semantic controls

## Tech Stack

### Frontend

- React 19
- TypeScript 6
- Vite 8
- React Router 7
- Zod 4
- CSS
- Vercel

### Backend

- Node.js 22
- Express 5
- TypeScript 6
- Zod 4
- Riot Games API
- Helmet
- CORS
- Express Rate Limit
- In-memory caching
- Render

### Testing and CI

- Node.js test runner for backend schema tests
- Playwright configuration for end-to-end browser tests
- ESLint for frontend static analysis
- GitHub Actions with parallel frontend and backend jobs on non-draft pull requests to `main`

## Architecture

```text
React + Vite frontend (Vercel)
              |
              | HTTPS / JSON
              v
Express API (Render)
  |           |            |
  |           |            +-- In-memory stats and identity cache
  |           +--------------- Zod query and payload validation
  +--------------------------- Riot Account, League, and Match APIs
```

The frontend uses `VITE_API_URL` as the backend base URL. API clients parse JSON, preserve API error messages, and validate successful responses with route-specific Zod schemas before the data enters React state. Personal Meta uses an abortable client so changing profiles can cancel browser-side analysis work.

Player lookups use the existing League API response for Solo/Duo and Flex. An additional Summoner API request retrieves the profile icon and level; successful results are cached for 15 minutes, concurrent lookups are shared, and failures are cached for at least 30 seconds (longer for a Riot rate-limit cooldown). Profile lookup failures do not prevent rank and match data from loading. Recent form uses up to five Solo/Duo results from the currently loaded match history and does not fetch additional matches.

Match builds show the inventory at the end of the game, not purchase order. The browser resolves champion, item, spell and rune assets using Data Dragon's most recent version for the match's patch, falling back to the latest available version when necessary. Static metadata is shared by patch in the browser; missing data is shown as unavailable. Expanding a match uses the participant data already included in the response and makes no additional Riot Match API request.

The backend treats Riot responses as unknown data and validates them before transforming them. The Riot API key is stored only in the backend environment and is never sent to the browser.

## Riot APIs Used

- Riot Account API for Riot ID lookup
- League API for ranked Solo/Duo entries and Challenger leaderboards
- Match API for match IDs and match details
- Spectator API for on-demand active-game status
- Data Dragon and CommunityDragon assets for champion and ranked-emblem imagery

## API Routes

### `GET /live-game`

Checks an existing player's current game using `puuid` and `region`. The response contains an `active` or `not_found` status, game mode, approximate elapsed time, team and champion IDs, Riot IDs supplied by Riot, and check/refresh timestamps. Anonymous players remain anonymous, and observer credentials are never sent to the browser. The browser only requests this when the user presses the check or refresh button; it does not poll automatically. The displayed clock advances locally from the last check and does not guarantee that the game is still active. Champion names and portraits use Data Dragon.

Successful checks and no-game results are cached in backend memory for 30 seconds; concurrent checks for the same player share a request. The route limits requests per IP, and Riot 429 responses are passed on with `Retry-After`. Cache entries are process-local and may disappear on restart or eviction. Deploy the backend before the frontend; no new environment variables are required.

### `GET /getPlayer`

Fetches the Riot account, ranked Solo/Duo entry, five recent simplified matches, and pagination metadata.

```text
/getPlayer?gameid=Name%23Tag&region=EUW
```

The response contains:

- `puuid`, `gameName`, `gameTag`, and `region`
- Nullable `rankedSolo` data
- `simplifiedMatches`
- `pagination`

### `GET /getMatches`

Fetches the next page of simplified match history. This route intentionally returns a partial match-history response rather than a full player profile.

```text
/getMatches?puuid=PLAYER_PUUID&region=EUW&start=5&count=5
```

The response contains only:

- `simplifiedMatches`
- `pagination`

`count` defaults to `5` and is limited to `10`.

### `GET /leaderboard`

Fetches a paginated regional Challenger Solo/Duo leaderboard.

```text
/leaderboard?region=EUW&start=0&count=25
```

`count` defaults to `25` and is limited to `50`.

The backend resolves Riot IDs only for the requested page, caches successful
PUUID-to-Riot-ID lookups for seven days, and returns nullable `gameName` and
`gameTag` fields. A failed identity lookup does not discard the player's
leaderboard statistics.

### Supported regions

The API supports `NA`, `BR`, `OCE`, `EUNE`, `EUW`, and `KR`. Region values are normalized to uppercase and mapped to the appropriate Riot platform and routing clusters by the backend.

## Validation and Error Handling

Zod provides runtime validation at both application boundaries:

- Backend query schemas validate Riot IDs, regions, identifiers, and pagination values.
- Backend Riot schemas validate account, ranked, match-list, match-detail, and leaderboard payloads.
- Frontend response schemas validate player, match-pagination, leaderboard, and error responses.
- Frontend TypeScript types are inferred from the response schemas so runtime and compile-time contracts stay aligned.

The backend maps failures into meaningful HTTP responses:

| Status | Meaning |
| --- | --- |
| `400` | Invalid query parameters |
| `404` | Requested Riot resource was not found |
| `429` | Local or Riot rate limit was reached |
| `502` | Riot credentials, network, upstream response, or payload failed |
| `500` | Unexpected internal server error |

Riot requests use a 10-second timeout. When Riot supplies a `Retry-After` value for an upstream `429`, the backend forwards it to the client.

## Performance and Security

- Riot API key stored only in `RIOT_API_KEY` on the backend
- Backend refuses to start when the Riot API key is missing
- Riot ID path segments are URL-encoded before upstream requests
- CORS restricted to the local frontend and deployed Vercel origin
- Helmet security headers
- Global rate limit of 100 requests per minute
- Player lookup limit of 20 requests per 15 minutes
- Match-history limit of 40 requests per 15 minutes
- Leaderboard limit of 60 requests per 5 minutes
- JSON request bodies limited to 10 KB
- Generic internal error responses that avoid exposing stack traces or credentials
- Match details cached for 24 hours
- Leaderboard data cached for 5 minutes
- Successful leaderboard identity lookups cached for 7 days
- Cache limited to 500 entries with oldest-entry eviction

The cache is process-local and resets when the backend restarts. Multiple backend instances do not share cached data.

## Local Development

### Prerequisites

- Node.js 22 or a compatible recent Node.js version
- npm
- A Riot Games API key

### Backend setup

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
RIOT_API_KEY=your_riot_api_key
PORT=3000
```

`PORT` is optional and defaults to `3000`.

Start the backend:

```bash
npm run dev
```

### Frontend setup

From the repository root:

```bash
cd susha-gg
npm install
```

Create `susha-gg/.env`:

```env
VITE_API_URL=http://localhost:3000
```

Start the frontend:

```bash
npm run dev
```

Vite normally serves the frontend at `http://localhost:5173`.

## Available Scripts

### Frontend (`susha-gg/`)

```bash
npm run dev      # Start the Vite development server
npm run lint     # Run ESLint
npm run build    # Type-check and create a production build
npm run preview  # Preview the production build locally
```

### Backend (`backend/`)

```bash
npm run dev      # Start the API with TypeScript watch mode
npm run build    # Compile TypeScript to dist/
npm test         # Build and run backend schema tests
npm start        # Run the compiled production server
```

The root Playwright configuration contains browser tests for the primary search and leaderboard flows. These tests require the frontend and backend to be available and a working Riot API configuration.

## Production Configuration

### Backend

```env
RIOT_API_KEY=your_production_riot_api_key
PORT=provided_by_the_host
```

### Frontend

```env
VITE_API_URL=https://susha-gg.onrender.com
```

The frontend is deployed to Vercel with an SPA rewrite so React Router routes resolve to `index.html`. The compiled Express backend is deployed separately to Render.

## Project Structure

```text
susha.gg/
├── .github/workflows/ci.yml
├── backend/
│   ├── apiTypes.ts
│   ├── cache.ts
│   ├── errors.ts
│   ├── getLeaderboard.ts
│   ├── getSimplifiedMatches.ts
│   ├── schemas.ts
│   ├── schemas.test.ts
│   └── server.ts
├── susha-gg/
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.ts
│   │   │   ├── contracts.ts
│   │   │   ├── getLeaderboard.ts
│   │   │   ├── getMatches.ts
│   │   │   └── searchPlayer.ts
│   │   ├── assets/
│   │   ├── components/
│   │   ├── App.css
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── vercel.json
├── tests/
├── playwright.config.ts
└── README.md
```

## What I Learned

- Full-stack TypeScript development
- REST API and response-contract design
- Runtime validation with Zod
- Safely handling and transforming untrusted upstream data
- Riot API routing, platform mapping, rate limits, and error behavior
- Caching strategies for external API data
- React state management and client-side routing
- Responsive, information-dense UI design
- Accessible forms, navigation, and keyboard focus states
- Separate frontend/backend deployment workflows
- GitHub Actions with parallel jobs, npm caching, linting, and production builds

## Future Improvements

- Move shared response schemas into a package consumed by both frontend and backend
- Replace process-local caching with Redis or another shared persistent cache
- Add automated route-level tests for Riot error mapping and pagination
- Run backend tests and browser tests in CI
- Add structured logging, request IDs, and production monitoring
- Improve loading states with profile and match-row skeletons
- Add compact recent-form and aggregate match-summary statistics
- Add lightweight match-history filters
- Keep Data Dragon versions configurable or resolve them dynamically
- Add OpenAPI documentation for the public backend contract

## Author

Built by Luka Susha Mochevikj.

- [GitHub](https://github.com/Lander2003)
- [LinkedIn](https://www.linkedin.com/in/luka-susha)
