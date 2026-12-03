import { fetchData, getLookup } from './sources.js';
import { decorateItem, unitIcon } from './tft.js';

const STATS_URL = 'https://api-hc.metatft.com/tft-stat-api/units?queue=1100&patch=current&days=3&rank=CHALLENGER,DIAMOND,EMERALD,GRANDMASTER,MASTER,PLATINUM&permit_filter_adjustment=true';
const BUILDS_URL = 'https://api-hc.metatft.com/tft-comps-api/unit_items_processed?queue=1100';

// places[i] is how many boards finished (i + 1)th with the unit.
export function summarizePlaces(places, boards) {
  if (!Array.isArray(places) || places.length !== 8 || places.some(n => !Number.isFinite(n) || n < 0)) return null;
  const total = places.reduce((a, b) => a + b, 0);
  if (!total) return null;
  return { total, places,
    avg: places.reduce((sum, n, i) => sum + n * (i + 1), 0) / total,
    top4: places.slice(0, 4).reduce((a, b) => a + b, 0) / total,
    win: places[0] / total,
    pick: boards > 0 ? total / boards : null };
}

export function traitBreakpoints(trait) {
  const points = new Map();
  for (const effect of trait.effects || []) {
    // minUnits 0 means "on as soon as one unit is fielded".
    const min = Math.max(1, effect.minUnits || 0);
    if (!points.has(min)) points.set(min, effect.style || 1);
  }
  return [...points].map(([min, style]) => ({ min, style })).sort((a, b) => a.min - b.min);
}

export function itemGroup(tags = []) {
  if (tags.includes('Component')) return null;
  if (tags.includes('Emblem')) return 'emblem';
  if (tags.includes('Artifact')) return 'artifact';
  if (tags.includes('Radiant')) return 'radiant';
  return tags.some(t => t.endsWith('.Item.Craftable')) ? 'craft' : null;
}

export function buildCatalog(lookup, stats, builds) {
  const canonical = id => lookup.units.get(id)?.apiName || id;
  const boards = (stats?.games || []).reduce((sum, g) => sum + (g.count || 0), 0);
  const places = new Map();
  for (const row of stats?.results || []) {
    const old = places.get(canonical(row.unit));
    places.set(canonical(row.unit), old ? old.map((n, i) => n + row.places[i]) : row.places);
  }
  const recommended = new Map(Object.values(builds?.units || {}).map(u => [canonical(u.unit), (u.items || []).map(i => i.itemName).filter(Boolean)]));
  const units = lookup.unitList.filter(u => u.shopUnit !== false && u.name && u.code && !/^0+$/.test(u.code)).map(u => ({
    id: u.apiName, name: u.name, cost: u.cost, code: u.code.toLowerCase(), range: u.stats?.range || 1, icon: unitIcon(u.apiName, lookup),
    aliases: [...new Set([u.characterName, ...(u.assetNames || [])])].filter(id => id && id !== u.apiName),
    traits: u.traitApiNames || [], stats: summarizePlaces(places.get(u.apiName), boards),
    items: (recommended.get(u.apiName) || []).map(id => lookup.items.get(id)?.apiName || id),
  }));
  const used = new Set(units.flatMap(u => u.traits));
  const items = new Map();
  for (const raw of lookup.itemList) {
    const group = itemGroup(raw.tags);
    const item = lookup.items.get(raw.apiName);
    if (!group || !item.name || items.has(item.apiName)) continue;
    items.set(item.apiName, { ...decorateItem(item.apiName, lookup), group, trait: group === 'emblem' ? item.associatedTraits?.[0] || null : null });
  }
  // Recommended lists can mention items outside the pickable groups.
  for (const id of units.flatMap(u => u.items)) if (!items.has(id)) items.set(id, { ...decorateItem(id, lookup), group: 'other', trait: null });
  return { set: lookup.set, updatedAt: stats?.updated || null, boards,
    patch: stats?.resolved_patch ? `${stats.resolved_patch.patch}${stats.resolved_patch.b_patch_version || ''}` : null,
    units, items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    traits: lookup.traitList.filter(t => used.has(t.apiName) && t.name).map(t => ({ id: t.apiName, name: t.name, unique: t.type === 'unique', breakpoints: traitBreakpoints(t) })) };
}

export async function loadCatalog() {
  // The builder only needs the lookup, so either statistics feed may fail alone.
  const [stats, builds] = await Promise.all([STATS_URL, BUILDS_URL].map(url => fetchData(url).catch(() => null)));
  const set = stats?.tft_set || builds?.tft_set;
  if (!set) throw new Error('현재 세트를 확인할 수 없습니다.');
  const lookup = await getLookup(set);
  const hasStats = Array.isArray(stats?.results) && stats.results.length > 0;
  return { source: 'metatft', fetchedAt: new Date().toISOString(),
    statsError: hasStats ? null : '유닛 통계를 불러오지 못했습니다.',
    ...buildCatalog(lookup, hasStats ? stats : null, builds?.tft_set === set ? builds : null) };
}

export default async function catalogHandler(req, res) {
  if (req.method && req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'GET 요청만 지원합니다.' }); }
  try {
    const data = await loadCatalog();
    res.setHeader('Cache-Control', data.statsError ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(data);
  } catch (error) {
    console.error('catalog:', error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: error.message });
  }
}
