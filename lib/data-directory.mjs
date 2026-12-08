import { existsSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const demoFile = fileURLToPath(new URL('../examples/demo-library.json', import.meta.url));
export const legacyDataDirectory = fileURLToPath(new URL('../data/', import.meta.url));

export function defaultDataDirectory() {
  const base = platform() === 'darwin' ? path.join(homedir(), 'Library', 'Application Support')
    : platform() === 'win32' ? process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local')
    : process.env.XDG_DATA_HOME || path.join(homedir(), '.local', 'share');
  return path.join(base, 'StudyNotes', 'data');
}

export function resolveDataDirectory() {
  if (process.env.ZHIXU_DATA_DIR) return path.resolve(process.env.ZHIXU_DATA_DIR);
  const destination = defaultDataDirectory();
  if (existsSync(destination)) return destination;
  if (['storage-v1.json', 'subjects', 'questions.json'].some(file =>
    existsSync(path.join(legacyDataDirectory, file)))) return legacyDataDirectory;
  return destination;
}
