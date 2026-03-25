import Anthropic from '@anthropic-ai/sdk';
import { getDb } from './db.js';

const client = new Anthropic();

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

export async function categorizeUncategorized({ batchSize = 20 } = {}) {
  const db = getDb();

  const themes = db.prepare('SELECT id, name, description FROM themes ORDER BY id').all();
  const themeList = themes.map(t => `${t.name}: ${t.description}`).join('\n');

  const uncategorized = db
    .prepare(`
      SELECT id, action, background
      FROM petitions
      WHERE categorized_at IS NULL
      ORDER BY signature_count DESC
    `)
    .all();

  if (uncategorized.length === 0) {
    console.log('All petitions are already categorized.');
    return;
  }

  console.log(`Categorizing ${uncategorized.length} petitions in batches of ${batchSize}...`);

  const insertLink = db.prepare(
    'INSERT OR IGNORE INTO petition_themes (petition_id, theme_id) VALUES (?, ?)'
  );
  const markCategorized = db.prepare(
    "UPDATE petitions SET categorized_at = datetime('now') WHERE id = ?"
  );
  const themeByName = Object.fromEntries(themes.map(t => [t.name.toLowerCase(), t.id]));

  let totalDone = 0;
  const batches = [];
  for (let i = 0; i < uncategorized.length; i += batchSize) {
    batches.push(uncategorized.slice(i, i + batchSize));
  }

  for (const batch of batches) {
    const petitionList = batch
      .map(p => `ID ${p.id}: "${p.action}"${p.background ? ` — ${p.background.slice(0, 150)}` : ''}`)
      .join('\n');

    const prompt = `You are categorizing UK parliamentary petitions into themes.

Available themes:
${themeList}

Petitions to categorize:
${petitionList}

For each petition, assign 1–3 of the most relevant themes from the list above.
Reply with ONLY a JSON array like:
[{"id": 123, "themes": ["Theme Name", "Other Theme"]}, ...]
No explanation, just the JSON array.`;

    try {
      const message = await client.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      });

      const text = message.content[0]?.text || '';
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (!jsonMatch) throw new Error('No JSON array in response');

      const results = JSON.parse(jsonMatch[0]);

      const tx = db.transaction(() => {
        for (const { id, themes: assignedThemes } of results) {
          for (const themeName of assignedThemes) {
            const themeId = themeByName[themeName.toLowerCase()];
            if (themeId) insertLink.run(id, themeId);
          }
          markCategorized.run(id);
        }
      });
      tx();

      totalDone += batch.length;
      const pct = Math.round((totalDone / uncategorized.length) * 100);
      process.stdout.write(`\r  ${totalDone}/${uncategorized.length} (${pct}%)`);
    } catch (err) {
      console.error(`\n  Batch failed: ${err.message}. Skipping batch.`);
    }

    await sleep(500);
  }

  console.log(`\nCategorization complete. ${totalDone} petitions processed.`);
}
