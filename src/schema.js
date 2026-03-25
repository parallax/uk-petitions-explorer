import { getDb } from './db.js';

export function initSchema() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS petitions (
      id INTEGER PRIMARY KEY,
      action TEXT NOT NULL,
      background TEXT,
      additional_details TEXT,
      state TEXT,
      signature_count INTEGER DEFAULT 0,
      opened_at TEXT,
      closed_at TEXT,
      created_at TEXT,
      updated_at TEXT,
      last_fetched_at TEXT,
      government_response_summary TEXT,
      debate_overview TEXT,
      departments TEXT,
      categorized_at TEXT
    );

    CREATE TABLE IF NOT EXISTS themes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      description TEXT,
      color TEXT DEFAULT '#3b82f6'
    );

    CREATE TABLE IF NOT EXISTS petition_themes (
      petition_id INTEGER NOT NULL,
      theme_id INTEGER NOT NULL,
      PRIMARY KEY (petition_id, theme_id),
      FOREIGN KEY (petition_id) REFERENCES petitions(id),
      FOREIGN KEY (theme_id) REFERENCES themes(id)
    );

    CREATE TABLE IF NOT EXISTS constituencies (
      ons_code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      electorate INTEGER,
      mp TEXT,
      region TEXT
    );

    CREATE TABLE IF NOT EXISTS petition_constituencies (
      petition_id INTEGER NOT NULL,
      ons_code TEXT NOT NULL,
      signature_count INTEGER NOT NULL DEFAULT 0,
      mp TEXT,
      PRIMARY KEY (petition_id, ons_code),
      FOREIGN KEY (petition_id) REFERENCES petitions(id)
    );

    CREATE INDEX IF NOT EXISTS idx_petitions_state ON petitions(state);
    CREATE INDEX IF NOT EXISTS idx_petitions_sigs ON petitions(signature_count DESC);
    CREATE INDEX IF NOT EXISTS idx_pc_ons ON petition_constituencies(ons_code);
    CREATE INDEX IF NOT EXISTS idx_pc_petition_id ON petition_constituencies(petition_id);
    CREATE INDEX IF NOT EXISTS idx_pt_theme ON petition_themes(theme_id);
    CREATE INDEX IF NOT EXISTS idx_petitions_categorized ON petitions(categorized_at);
  `);

  // Migrations — safe to run repeatedly
  try { db.exec('ALTER TABLE petitions ADD COLUMN parliament_id INTEGER'); } catch {}

  const themes = [
    ['Healthcare & NHS', 'Health service, hospitals, mental health, NHS staffing', '#ef4444'],
    ['Education', 'Schools, universities, curriculum, student finance', '#f97316'],
    ['Environment & Climate', 'Climate change, pollution, wildlife, net zero', '#22c55e'],
    ['Immigration & Asylum', 'Visas, borders, refugees, citizenship', '#3b82f6'],
    ['Transport & Infrastructure', 'Roads, rail, airports, cycling, HS2', '#8b5cf6'],
    ['Housing', 'Social housing, rents, planning, homelessness', '#ec4899'],
    ['Economy & Taxation', 'Tax, benefits, cost of living, business', '#f59e0b'],
    ['Crime & Justice', 'Police, courts, sentencing, prisons', '#6366f1'],
    ['Animal Welfare', 'Pet laws, farming practices, hunting, wildlife', '#84cc16'],
    ['Foreign Policy', 'International relations, trade, aid, NATO', '#06b6d4'],
    ['Social Security & Welfare', 'Universal credit, disability benefits, pensions', '#d946ef'],
    ['Civil Liberties & Democracy', 'Voting rights, surveillance, protests, free speech', '#14b8a6'],
    ['Defence & Security', 'Military, national security, veterans', '#f43f5e'],
    ['Energy', 'Renewables, nuclear, gas, energy bills', '#eab308'],
    ['Agriculture & Food', 'Farming, food standards, fisheries, rural communities', '#a3e635'],
    ['Technology & Digital', 'AI, internet, data privacy, tech regulation', '#38bdf8'],
    ['Culture, Media & Sport', 'Arts, broadcasting, sport, heritage', '#c084fc'],
    ['Children & Families', 'Child protection, parenting, maternity, childcare', '#fb923c'],
    ['Equality & Discrimination', 'Gender, race, disability, LGBTQ+ rights', '#4ade80'],
    ['International Development', 'Foreign aid, global health, humanitarian assistance', '#2dd4bf'],
  ];

  const insert = db.prepare(
    'INSERT OR IGNORE INTO themes (name, description, color) VALUES (?, ?, ?)'
  );
  for (const [name, description, color] of themes) {
    insert.run(name, description, color);
  }
}
