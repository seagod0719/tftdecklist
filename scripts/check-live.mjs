import assert from 'node:assert/strict';
import { loadSource } from '../lib/sources.js';
import { loadItems } from '../lib/items.js';
import { loadCatalog } from '../lib/catalog.js';
await Promise.all(['metatft', 'academy', 'dakgg'].map(async source => {
  const data = await loadSource(source);
  assert.ok(data.comps.length, `${source}: empty response`);
  for (const comp of data.comps) {
    assert.ok((source === 'dakgg' ? ['S', 'A', 'B'] : ['SS', 'S', 'A']).includes(comp.tier));
    assert.ok(comp.units.length);
    if (comp.teamCode) assert.match(comp.teamCode, new RegExp(`^02[0-9a-f]{30}${data.set}$`));
    else assert.ok(comp.codeReason);
  }
  console.log(`${source}: ${data.comps.length} decks, ${data.comps.filter(c => c.teamCode).length} team codes`);
}));
const items = await loadItems();
for (const type of ['artifacts', 'emblems']) {
  const rows = Object.values(items.tabs[type]).flat();
  assert.ok(rows.length > 0);
  assert.ok(rows.every(row => row.name && row.icon && Array.isArray(row.comps)));
  console.log(`${type}: ${new Set(rows.map(row => row.id)).size} items`);
}
const catalog = await loadCatalog();
assert.equal(catalog.statsError, null);
assert.ok(catalog.units.length > 40 && catalog.traits.length > 10 && catalog.items.length > 40);
assert.ok(catalog.units.every(u => u.name && u.traits.length && /^[0-9a-f]{2,3}$/.test(u.code)));
console.log(`catalog: ${catalog.units.length} units (${catalog.units.filter(u => u.stats).length} with stats), ${catalog.traits.length} traits, ${catalog.items.length} items`);
