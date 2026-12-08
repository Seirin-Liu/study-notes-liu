import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const tests = readdirSync(new URL('tests/', root))
  .filter(name => /\.test\.[cm]js$/.test(name))
  .sort()
  .map(name => 'tests/' + name);
const result = spawnSync(process.execPath, ['--test', ...tests], {
  cwd: fileURLToPath(root),
  stdio: 'inherit'
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
