import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from '../../framework/assurance.mjs';

const directory = fileURLToPath(new URL('./saved-tests/refund-positive-HUF-v2/', import.meta.url));

export function readSaved() {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).filter(name => name.endsWith('.json')).sort().map(name => {
    const test = JSON.parse(readFileSync(join(directory, name), 'utf8'));
    if (name !== digest(test) + '.json') throw Error('Saved test digest mismatch: ' + name);
    return test;
  });
}

export function saveTest(test) {
  mkdirSync(directory, { recursive: true });
  const temp = join(directory, randomUUID() + '.tmp');
  const dest = join(directory, digest(test) + '.json');
  const data = JSON.stringify(test) + '\n';
  writeFileSync(temp, data, { flag: 'wx' });
  try {
    linkSync(temp, dest);
  } catch (error) {
    if (error.code !== 'EEXIST' || readFileSync(dest, 'utf8') !== data) throw error;
  } finally {
    unlinkSync(temp);
  }
}
