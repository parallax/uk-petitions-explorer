# UK Petitions Explorer

An interactive map for exploring UK parliamentary petitions by constituency. See which issues matter most to people in each area, normalised by electorate size, with AI-powered thematic grouping.

![Tech stack: Node.js, React, SQLite, Leaflet](https://img.shields.io/badge/stack-Node.js%20%2B%20React%20%2B%20SQLite-blue)

## Features

- Choropleth map of all 650 UK constituencies coloured by signature density (% of electorate)
- Filter by petition state, theme, date range, and keyword search
- 20 AI-assigned themes via Claude (Healthcare, Environment, Housing, etc.)
- Click any constituency to see its top petitions
- Click any petition to see its geographic spread

## Requirements

- Node.js 18+
- An [Anthropic API key](https://console.anthropic.com/) (for categorisation only)

## Setup

```bash
# 1. Install dependencies
npm install
cd client && npm install && cd ..

# 2. Configure environment
cp .env.example .env
# Add your ANTHROPIC_API_KEY to .env

# 3. Initialise the database and download boundary/electorate data
node cli.js setup

# 4. Fetch all current petitions (~10,000+ — takes a few minutes)
node cli.js fetch

# 5. Categorise petitions with AI
node cli.js categorize

# 6. Start the app
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## CLI Reference

| Command | Description |
|---|---|
| `node cli.js setup` | Initialise DB, download GeoJSON boundaries and electorate data |
| `node cli.js fetch` | Fetch all current parliament petitions |
| `node cli.js fetch-archived` | Fetch older petitions that have constituency data |
| `node cli.js remove-archived` | Remove archived parliament petitions from the DB |
| `node cli.js categorize` | AI-categorise uncategorised petitions |
| `node cli.js status` | Show database statistics |

### Options

**`fetch`**
```
--state <state>   open | closed | rejected | all (default: all)
```

**`fetch-archived`**
```
--parliament <ids>  Comma-separated parliament IDs, e.g. 1,2,3 (default: 1,2,3)
```
Note: archived petitions use pre-2024 ONS constituency codes. Only petitions with constituency-level data are stored. Run `remove-archived` to undo.

**`categorize`**
```
--batch-size <n>  Petitions per Claude API call (default: 20)
```

## Production

```bash
npm run build   # Build the React frontend
npm start       # Serve everything from Express on PORT (default 3001)
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | Required for `categorize` |
| `PORT` | `3001` | Express server port |
| `DB_PATH` | `./petitions.db` | SQLite database path |

## Stack

- **Backend:** Node.js, Express, SQLite (`better-sqlite3`)
- **Frontend:** React 18, Vite, Leaflet (`react-leaflet`)
- **AI:** Anthropic Claude (Haiku) via `@anthropic-ai/sdk`
- **Data:** [petition.parliament.uk](https://petition.parliament.uk) API, ONS constituency boundaries, UK Parliament 2024 electorate data
- **Large files:** Git LFS (`.db`, `.geojson`)
