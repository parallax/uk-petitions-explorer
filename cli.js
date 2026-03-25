#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';
import { initSchema } from './src/schema.js';
import { downloadGeoJSON, downloadElectorateData } from './src/setup.js';
import { fetchAllPetitions, fetchArchivedPetitions } from './src/fetcher.js';
import { categorizeUncategorized } from './src/categorizer.js';
import { getDb } from './src/db.js';

const program = new Command();

program
  .name('petitions')
  .description('UK Parliamentary Petitions data tool')
  .version('1.0.0');

program
  .command('setup')
  .description('Initialise database, download constituency boundaries and electorate data')
  .action(async () => {
    try {
      initSchema();
      await downloadGeoJSON();
      await downloadElectorateData();
      console.log('\nSetup complete. Run `node cli.js fetch` to import petitions.');
    } catch (err) {
      console.error('Setup failed:', err.message);
      process.exit(1);
    }
  });

program
  .command('fetch')
  .description('Fetch all petitions from petition.parliament.uk')
  .option('--state <state>', 'Filter by state: open, closed, rejected, all', 'all')
  .action(async (opts) => {
    try {
      initSchema();
      await fetchAllPetitions({ state: opts.state });
    } catch (err) {
      console.error('Fetch failed:', err.message);
      process.exit(1);
    }
  });

program
  .command('fetch-archived')
  .description('Fetch archived petitions (previous parliaments) that have constituency data')
  .option('--parliament <ids>', 'Comma-separated parliament IDs to fetch (default: 1,2,3)', '1,2,3')
  .action(async (opts) => {
    try {
      initSchema();
      const parliaments = opts.parliament.split(',').map(n => parseInt(n.trim(), 10));
      await fetchArchivedPetitions({ parliaments });
    } catch (err) {
      console.error('Fetch failed:', err.message);
      process.exit(1);
    }
  });

program
  .command('remove-archived')
  .description('Remove all petitions fetched from archived parliaments (pre-2024 ONS codes)')
  .action(() => {
    initSchema();
    const db = getDb();
    const { n } = db.prepare('SELECT COUNT(*) as n FROM petitions WHERE parliament_id IS NOT NULL').get();
    if (n === 0) {
      console.log('No archived petitions found.');
      return;
    }
    db.transaction(() => {
      db.prepare('DELETE FROM petition_themes WHERE petition_id IN (SELECT id FROM petitions WHERE parliament_id IS NOT NULL)').run();
      db.prepare('DELETE FROM petition_constituencies WHERE petition_id IN (SELECT id FROM petitions WHERE parliament_id IS NOT NULL)').run();
      db.prepare('DELETE FROM petitions WHERE parliament_id IS NOT NULL').run();
    })();
    console.log(`Removed ${n} archived petitions.`);
  });

program
  .command('categorize')
  .description('Run AI categorization on uncategorized petitions')
  .option('--batch-size <n>', 'Petitions per Claude API call', '20')
  .action(async (opts) => {
    if (!process.env.ANTHROPIC_API_KEY) {
      console.error('ANTHROPIC_API_KEY not set in .env');
      process.exit(1);
    }
    try {
      initSchema();
      await categorizeUncategorized({ batchSize: parseInt(opts.batchSize, 10) });
    } catch (err) {
      console.error('Categorization failed:', err.message);
      process.exit(1);
    }
  });

program
  .command('status')
  .description('Show database statistics')
  .action(() => {
    initSchema();
    const db = getDb();
    const petitions = db.prepare('SELECT COUNT(*) as n FROM petitions').get();
    const open = db.prepare("SELECT COUNT(*) as n FROM petitions WHERE state = 'open'").get();
    const categorized = db.prepare('SELECT COUNT(DISTINCT petition_id) as n FROM petition_themes').get();
    const constituencies = db.prepare('SELECT COUNT(*) as n FROM constituencies').get();
    const withElectorate = db.prepare('SELECT COUNT(*) as n FROM constituencies WHERE electorate IS NOT NULL').get();
    const themes = db.prepare('SELECT COUNT(*) as n FROM themes').get();
    const links = db.prepare('SELECT COUNT(*) as n FROM petition_constituencies').get();

    console.log('\nDatabase status:');
    console.log(`  Petitions:       ${petitions.n} total, ${open.n} open`);
    console.log(`  Categorized:     ${categorized.n}`);
    console.log(`  Themes:          ${themes.n}`);
    console.log(`  Constituencies:  ${constituencies.n} (${withElectorate.n} with electorate)`);
    console.log(`  Signature rows:  ${links.n}`);
  });

program.parse();
