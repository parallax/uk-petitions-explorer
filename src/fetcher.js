import pLimit from 'p-limit';
import { getDb } from './db.js';

const BASE = 'https://petition.parliament.uk';
const CONCURRENCY = 3;
const DELAY_MS = 300;

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function fetchJSON(url) {
  const res = await fetch(url, {
    headers: { 'Accept': 'application/json', 'User-Agent': 'petitions-explorer/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function getTotalPages(state) {
  const stateParam = state !== 'all' ? `&state=${state}` : '';
  const data = await fetchJSON(`${BASE}/petitions.json?page=1${stateParam}`);
  const lastUrl = data.links?.last || '';
  const match = lastUrl.match(/page=(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
}

async function fetchPage(page, state) {
  const stateParam = state !== 'all' ? `&state=${state}` : '';
  const data = await fetchJSON(`${BASE}/petitions.json?page=${page}${stateParam}`);
  return data.data || [];
}

async function fetchPetitionDetail(id) {
  const data = await fetchJSON(`${BASE}/petitions/${id}.json`);
  return data.data?.attributes || null;
}

function storePetition(db, id, attrs, parliamentId = null) {
  const stmt = db.prepare(`
    INSERT INTO petitions (id, action, background, additional_details, state, signature_count,
      opened_at, closed_at, created_at, updated_at, last_fetched_at,
      government_response_summary, debate_overview, departments, parliament_id)
    VALUES (@id, @action, @background, @additional_details, @state, @signature_count,
      @opened_at, @closed_at, @created_at, @updated_at, @last_fetched_at,
      @government_response_summary, @debate_overview, @departments, @parliament_id)
    ON CONFLICT(id) DO UPDATE SET
      state = excluded.state,
      signature_count = excluded.signature_count,
      updated_at = excluded.updated_at,
      last_fetched_at = excluded.last_fetched_at,
      government_response_summary = excluded.government_response_summary,
      debate_overview = excluded.debate_overview,
      departments = excluded.departments,
      closed_at = excluded.closed_at,
      parliament_id = COALESCE(excluded.parliament_id, petitions.parliament_id)
  `);

  stmt.run({
    id,
    action: attrs.action || '',
    background: attrs.background || '',
    additional_details: attrs.additional_details || '',
    state: attrs.state || '',
    signature_count: attrs.signature_count || 0,
    opened_at: attrs.opened_at || null,
    closed_at: attrs.closed_at || null,
    created_at: attrs.created_at || null,
    updated_at: attrs.updated_at || null,
    last_fetched_at: new Date().toISOString(),
    government_response_summary: attrs.government_response?.summary || null,
    debate_overview: attrs.debate?.overview || null,
    departments: attrs.departments ? JSON.stringify(attrs.departments.map(d => d.name)) : null,
    parliament_id: parliamentId,
  });
}

function storeConstituencies(db, petitionId, constituencyData) {
  const upsertConstituency = db.prepare(`
    INSERT INTO constituencies (ons_code, name)
    VALUES (?, ?)
    ON CONFLICT(ons_code) DO UPDATE SET mp = COALESCE(excluded.mp, constituencies.mp)
  `);

  const upsertLink = db.prepare(`
    INSERT INTO petition_constituencies (petition_id, ons_code, signature_count, mp)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(petition_id, ons_code) DO UPDATE SET
      signature_count = excluded.signature_count,
      mp = excluded.mp
  `);

  const run = db.transaction(() => {
    for (const c of constituencyData) {
      if (!c.ons_code) continue;
      upsertConstituency.run(c.ons_code, c.name);
      upsertLink.run(petitionId, c.ons_code, c.signature_count || 0, c.mp || null);
    }
  });
  run();
}

export async function fetchAllPetitions({ state = 'all' } = {}) {
  const db = getDb();
  const limit = pLimit(CONCURRENCY);

  console.log(`\nFetching petition list (state: ${state})...`);
  const totalPages = await getTotalPages(state);
  console.log(`  Found ${totalPages} pages of petitions.`);

  // Step 1: Collect all petition IDs from list pages
  let allIds = [];
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  let completed = 0;

  const pageResults = await Promise.all(
    pageNumbers.map(page =>
      limit(async () => {
        const items = await fetchPage(page, state);
        await sleep(DELAY_MS);
        completed++;
        process.stdout.write(`\r  Pages: ${completed}/${totalPages}`);
        return items.map(p => p.id);
      })
    )
  );

  allIds = pageResults.flat();
  console.log(`\n  Total petitions: ${allIds.length}`);

  // Step 2: Fetch each petition individually for constituency data
  console.log('\nFetching individual petition details...');
  let done = 0;
  let errors = 0;

  await Promise.all(
    allIds.map(id =>
      limit(async () => {
        try {
          const attrs = await fetchPetitionDetail(id);
          if (attrs) {
            const tx = db.transaction(() => {
              storePetition(db, id, attrs);
              if (attrs.signatures_by_constituency?.length) {
                storeConstituencies(db, id, attrs.signatures_by_constituency);
              }
            });
            tx();
          }
          await sleep(DELAY_MS);
        } catch (err) {
          errors++;
        }
        done++;
        const pct = Math.round((done / allIds.length) * 100);
        process.stdout.write(`\r  Petitions: ${done}/${allIds.length} (${pct}%) — errors: ${errors}`);
      })
    )
  );

  console.log(`\n\nDone. Fetched ${done - errors} petitions successfully, ${errors} errors.`);
  console.log('Run `node cli.js categorize` to apply AI theme categorization.');
}

export async function fetchArchivedPetitions({ parliaments = [1, 2, 3] } = {}) {
  const db = getDb();
  const limit = pLimit(CONCURRENCY);

  for (const parliamentId of parliaments) {
    console.log(`\nFetching archived petitions (parliament ${parliamentId})...`);

    let totalPages;
    try {
      const data = await fetchJSON(`${BASE}/archived/petitions.json?parliament=${parliamentId}&page=1`);
      const lastUrl = data.links?.last || '';
      const match = lastUrl.match(/page=(\d+)/);
      totalPages = match ? parseInt(match[1], 10) : 1;
      console.log(`  Found ${totalPages} pages.`);
    } catch {
      console.log(`  Parliament ${parliamentId} not available, skipping.`);
      continue;
    }

    // Collect all IDs from list pages
    const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
    let completed = 0;

    const pageResults = await Promise.all(
      pageNumbers.map(page =>
        limit(async () => {
          const data = await fetchJSON(`${BASE}/archived/petitions.json?parliament=${parliamentId}&page=${page}`);
          await sleep(DELAY_MS);
          completed++;
          process.stdout.write(`\r  Pages: ${completed}/${totalPages}`);
          return (data.data || []).map(p => p.id);
        })
      )
    );

    const allIds = pageResults.flat();
    console.log(`\n  Total petitions: ${allIds.length}`);

    // Fetch each detail — only store if it has constituency data
    console.log('  Fetching details (constituency data only)...');
    let done = 0;
    let stored = 0;
    let errors = 0;

    await Promise.all(
      allIds.map(id =>
        limit(async () => {
          try {
            const data = await fetchJSON(`${BASE}/archived/petitions/${id}.json`);
            const attrs = data.data?.attributes;
            if (attrs?.signatures_by_constituency?.length) {
              const tx = db.transaction(() => {
                storePetition(db, id, attrs, parliamentId);
                storeConstituencies(db, id, attrs.signatures_by_constituency);
              });
              tx();
              stored++;
            }
            await sleep(DELAY_MS);
          } catch {
            errors++;
          }
          done++;
          process.stdout.write(
            `\r  Petitions: ${done}/${allIds.length} (${Math.round(done / allIds.length * 100)}%) — stored: ${stored} — errors: ${errors}`
          );
        })
      )
    );

    console.log(`\n  Done. Stored ${stored} petitions with constituency data (${errors} errors).`);
  }

  console.log('\nArchived fetch complete. Run `node cli.js categorize` to categorize new petitions.');
}
