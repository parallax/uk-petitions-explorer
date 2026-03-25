import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');

async function fetchEsriPage(baseUrl, offset, count) {
  const url = `${baseUrl}&resultOffset=${offset}&resultRecordCount=${count}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`ESRI API returned ${res.status}`);
  const data = await res.json();
  return data.features || [];
}

async function fetchAllEsri(baseUrl, pageSize = 100) {
  const features = [];
  let offset = 0;
  while (true) {
    const page = await fetchEsriPage(baseUrl, offset, pageSize);
    features.push(...page);
    if (page.length < pageSize) break;
    offset += page.length;
  }
  return features;
}

export async function downloadGeoJSON() {
  console.log('Processing UK constituency boundaries...');

  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }

  const outputPath = join(DATA_DIR, 'constituencies.geojson');

  // Already generated — skip
  if (existsSync(outputPath)) {
    console.log('  data/constituencies.geojson already exists, skipping.');
    return 0;
  }

  // Prefer local BFC source file — simplify with mapshaper
  const localBfc = join(__dirname, '..', 'Westminster_Parliamentary_Constituencies_July_2024_Boundaries_UK_BFC_4397668680939121965.geojson');
  if (existsSync(localBfc)) {
    console.log('  Simplifying local BFC source with mapshaper...');
    const { execSync } = await import('child_process');
    execSync(
      `npx mapshaper "${localBfc}" -simplify dp 2% keep-shapes -filter-fields PCON24CD,PCON24NM -rename-fields ons_code=PCON24CD,name=PCON24NM -o format=geojson "${outputPath}"`,
      { stdio: 'inherit', cwd: join(__dirname, '..') }
    );
    console.log('  Done.');
    return 650;
  }

  // England + Wales: 2024 boundaries with geometry (BUC = ultra-generalised, web-friendly)
  const ewBase =
    'https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/PCON_JULY_2024_EW_BUCwithRUC21data/FeatureServer/0/query' +
    '?where=1%3D1&outFields=PCON24CD,PCON24NM&returnGeometry=true&f=geojson';

  // Scotland + NI: 2022 boundaries with geometry (BFE, filtered to S/N codes only)
  // Note: 2022 codes are used as no UK-wide 2024 geometry service exists on ONS portal
  const snBase =
    'https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/PCON_DEC_2022_UK_BFE_V2/FeatureServer/0/query' +
    "?where=PCON22CD+LIKE+'S%25'+OR+PCON22CD+LIKE+'N%25'&outFields=PCON22CD,PCON22NM&returnGeometry=true&f=geojson";

  process.stdout.write('  Fetching England + Wales (2024 boundaries)...');
  const ewFeatures = await fetchAllEsri(ewBase);
  console.log(` ${ewFeatures.length} constituencies`);

  process.stdout.write('  Fetching Scotland + NI (2022 boundaries)...');
  const snFeatures = await fetchAllEsri(snBase, 50);
  console.log(` ${snFeatures.length} constituencies`);

  const normalise = (f, codeField, nameField) => ({
    ...f,
    properties: {
      ons_code: f.properties[codeField],
      name: f.properties[nameField],
    },
  });

  const geojson = {
    type: 'FeatureCollection',
    features: [
      ...ewFeatures.map(f => normalise(f, 'PCON24CD', 'PCON24NM')),
      ...snFeatures.map(f => normalise(f, 'PCON22CD', 'PCON22NM')),
    ],
  };

  writeFileSync(outputPath, JSON.stringify(geojson));
  console.log(`  Saved ${geojson.features.length} total constituencies to data/constituencies.geojson`);
  return geojson.features.length;
}

export async function downloadElectorateData() {
  console.log('Downloading electorate data...');
  const db = getDb();

  // UK Parliament 2024 General Election candidacies CSV (one row per candidate, deduplicated by constituency)
  // Columns: "Constituency geographic code", "Constituency name", "Electorate"
  const sources = [
    'https://electionresults.parliament.uk/general-elections/6/candidacies.csv',
  ];

  for (const url of sources) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) continue;

      const csv = await res.text();
      const count = parseAndStoreElectorate(db, csv);
      if (count > 0) {
        console.log(`  Loaded electorate data for ${count} constituencies.`);
        return count;
      }
    } catch {
      // try next source
    }
  }

  console.warn('  Could not download electorate data automatically.');
  console.warn('  The map will show signature counts rather than % of electorate.');
  console.warn('  You can manually add a CSV at data/electorates.csv with columns: ons_code,electorate');
  return 0;
}

function parseAndStoreElectorate(db, csv) {
  const lines = csv.split('\n').filter(l => l.trim());
  if (lines.length < 2) return 0;

  const header = splitCSVLine(lines[0]).map(h => h.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim().toLowerCase());

  const onsIdx = header.findIndex(h =>
    (h.includes('constituency') && h.includes('geographic code')) ||
    h === 'ons code' || h === 'gss code' || h === 'constituency id'
  );
  // Exact match first to avoid picking up "Total electorate in general election"
  const electIdx = (() => {
    const exact = header.findIndex(h => h === 'electorate');
    return exact !== -1 ? exact : header.findIndex(h => h.includes('electorate'));
  })();
  const nameIdx = header.findIndex(h => h === 'constituency name' || h.includes('constituency name'));

  if (onsIdx === -1 || electIdx === -1) return 0;

  const upsert = db.prepare(`
    INSERT INTO constituencies (ons_code, name, electorate)
    VALUES (?, ?, ?)
    ON CONFLICT(ons_code) DO UPDATE SET electorate = excluded.electorate
  `);

  let count = 0;
  const seen = new Set();
  const run = db.transaction(() => {
    for (const line of lines.slice(1)) {
      const cols = splitCSVLine(line);
      const ons = cols[onsIdx]?.replace(/^"|"$/g, '').trim();
      const elec = parseInt(cols[electIdx]?.replace(/^"|"$/g, '').replace(/,/g, '').trim(), 10);
      const name = nameIdx >= 0 ? cols[nameIdx]?.replace(/^"|"$/g, '').trim() : '';
      if (ons && !isNaN(elec) && elec > 0 && !seen.has(ons)) {
        seen.add(ons);
        upsert.run(ons, name || ons, elec);
        count++;
      }
    }
  });
  run();
  return count;
}

function splitCSVLine(line) {
  const result = [];
  let cur = '';
  let inQ = false;
  for (const ch of line) {
    if (ch === '"') { inQ = !inQ; }
    else if (ch === ',' && !inQ) { result.push(cur); cur = ''; }
    else { cur += ch; }
  }
  result.push(cur);
  return result;
}
