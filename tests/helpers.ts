import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const FIX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
export function fixture(rel: string): string {
  return fs.readFileSync(path.join(FIX, rel), 'utf8');
}
