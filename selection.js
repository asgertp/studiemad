// Husker, hvilke butikker der er slået til på telefonen, så kun deres aviser gennemgås.
import fs from 'node:fs';
import path from 'node:path';

const file = () => process.env.VALGTE_BUTIKKER ?? path.join(import.meta.dirname, 'valgte-butikker.json');
let ids = null;

/** De valgte butikker, eller null, hvis telefonen ikke har fortalt det endnu. */
export function selectedStores() {
  if (!ids) {
    try { ids = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return null; }
  }
  return ids;
}

export function selectStores(next) {
  if (JSON.stringify(next) === JSON.stringify(selectedStores())) return;
  ids = next;
  fs.writeFileSync(file(), JSON.stringify(next));
}
