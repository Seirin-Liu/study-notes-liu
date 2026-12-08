import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const lockPath = directory => path.join(directory, '.library-write');
const lockBusy = () => Object.assign(Error('本地题库正在保存，请稍后重试。'), {status: 423});
const missing = error => error.code === 'ENOENT';

async function removeEmptyLock(lock) {
  await fs.rmdir(lock).catch(error => {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
  });
}

async function lockOwnerIsGone(lock) {
  const entries = await fs.readdir(lock).catch(error => {
    if (missing(error)) return null;
    throw error;
  });
  if (!entries) return true;
  if (!entries.length) {
    await removeEmptyLock(lock);
    return true;
  }
  const [owner] = entries;
  const pid = Number(owner.match(/^(\d+)-[a-f0-9-]+$/)?.[1]);
  if (!Number.isInteger(pid) || pid < 1) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    if (error.code !== 'ESRCH') return false;
  }
  // Removal targets this exact owner. A successor always publishes a nonempty directory.
  await fs.unlink(path.join(lock, owner)).catch(error => {
    if (!missing(error)) throw error;
  });
  await removeEmptyLock(lock);
  return true;
}

export function libraryIsIdle(directory) {
  return lockOwnerIsGone(lockPath(directory));
}

export async function waitForLibraryWriter(directory, deadline=Date.now()+8000) {
  while (!await libraryIsIdle(directory)) {
    if (Date.now() >= deadline) throw lockBusy();
    await delay(35);
  }
}

export async function withLibraryWriter(directory, operation) {
  await fs.mkdir(directory, {recursive: true});
  const lock = lockPath(directory);
  const owner = process.pid + '-' + randomUUID();
  const candidate = await fs.mkdtemp(path.join(directory, '.library-writer-'));
  try {
    await fs.writeFile(path.join(candidate, owner), '', {flag:'wx'});
    const deadline = Date.now() + 8000;
    while (true) {
      await waitForLibraryWriter(directory, deadline);
      try {
        await fs.rename(candidate, lock);
        break;
      } catch (error) {
        const competingWriter = ['EEXIST', 'ENOTEMPTY'].includes(error.code);
        const possibleWindowsContention = process.platform === 'win32' && ['EPERM', 'EACCES'].includes(error.code);
        if (!competingWriter && !possibleWindowsContention) throw error;
        if (Date.now() >= deadline) throw lockBusy();
        await delay(35);
      }
    }
    try {
      return await operation();
    } finally {
      await fs.unlink(path.join(lock, owner));
      await removeEmptyLock(lock);
    }
  } finally {
    await fs.rm(candidate, {recursive:true, force:true});
  }
}
