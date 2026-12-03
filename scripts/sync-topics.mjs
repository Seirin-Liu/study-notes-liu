import { readFile, writeFile } from 'node:fs/promises';

const catalog = JSON.parse(await readFile(new URL('../data/topics.json', import.meta.url), 'utf8'));
const schema = new URL('../dist/data-schema.js', import.meta.url);
const previous = await readFile(schema, 'utf8');
const updated = previous.replace(/^  const topicCatalog=.*;$/m, () =>
  '  const topicCatalog=' + JSON.stringify(catalog) + ';'
);
if (updated !== previous) await writeFile(schema, updated);
