import { parseAcademyGuide, decorateAcademyGuide } from './academy-guide.js';

export const TOP_TIERS = ['SS', 'S', 'A'];

export function createLookup(data, set) {
  if (!Array.isArray(data?.units) || data?._metadata?.set !== set) throw new Error('유닛 데이터의 세트가 일치하지 않습니다.');
  const units = new Map(), names = new Map();
  for (const group of ['units', 'traits']) for (const entry of data[group] || []) {
    for (const key of [entry.apiName, entry.characterName, ...(entry.assetNames || [])].filter(Boolean)) {
      names.set(key, entry.name);
      if (group === 'units') units.set(key, entry);
    }
  }
  // Decks built on a hero augment are titled by that augment's id.
  for (const augment of data.augments || []) {
    if (!augment.apiName || !augment.name || names.has(augment.apiName)) continue;
    const hero = names.get(augment.apiName.match(/^(.+)_HeroAugment$/)?.[1])
      || (data.units || []).find(u => u.assetNames?.some(id => id.startsWith(augment.apiName) && /HeroAugment/.test(id)))?.name;
    names.set(augment.apiName, hero ? `${augment.name} (${hero})` : augment.name);
  }
  const items = new Map();
  for (const item of data.items || []) {
    items.set(item.apiName, item);
    // Some emblems ship under a placeholder id; also key them by their trait.
    const emblem = item.tags?.includes('Emblem') && item.associatedTraits?.length === 1 ? `${item.associatedTraits[0]}_Emblem` : null;
    if (emblem && !items.has(emblem)) items.set(emblem, { ...item, apiName: emblem });
    if (emblem && item.apiName.endsWith('_CHANGEME')) items.set(item.apiName, { ...item, apiName: emblem });
  }
  return { units, names, items, set, metadata: data._metadata, unitList: data.units, traitList: data.traits || [], itemList: data.items || [] };
}

export function unitIcon(id, lookup) {
  return `https://tftable.cc/${lookup.set.replace('TFTSet', 'set')}/avatar-webp/${encodeURIComponent(lookup.units.get(id)?.assetNames?.[0] || id)}.webp?v=5`;
}

export function decorateItem(id, lookup) {
  const item = lookup.items?.get(id);
  return { id, name: item?.name || id,
    icon: `https://tftable.cc/${lookup.set.replace('TFTSet', 'set')}/item-webp/${encodeURIComponent(item?.apiName || id)}.webp` };
}

// MetaTFT planner: version + ten hexadecimal unit slots + set key.
export function createTeamCode(ids, lookup) {
  const width = ['TFTSet13', 'TFTSet4_Act2'].includes(lookup.set) ? 2 : 3;
  const codes = [], omitted = [], missing = [];
  for (const id of ids) {
    const unit = lookup.units.get(id);
    if (!unit) { missing.push(id); continue; }
    if (!unit.code && unit.shopUnit === false) { omitted.push(id); continue; }
    if (typeof unit.code !== 'string' || !new RegExp(`^[0-9a-f]{${width}}$`, 'i').test(unit.code) || /^0+$/.test(unit.code)) {
      missing.push(id); continue;
    }
    codes.push(unit.code.toLowerCase());
  }
  if (missing.length) return { teamCode: null, codeReason: `유닛 코드 확인 필요: ${missing.join(', ')}`, omitted };
  if (!codes.length || codes.length > 10) return { teamCode: null, codeReason: '팀코드는 유닛 1~10개만 지원합니다.', omitted };
  return { teamCode: (width === 3 ? '02' : '01') + codes.join('') + '0'.repeat((10 - codes.length) * width) + lookup.set, codeReason: null, omitted };
}

// comp.unitItems is optional and parallel to comp.unitIds.
export function decorateComp({ unitItems, academyGuide, ...comp }, lookup) {
  const units = comp.unitIds.map((id, index) => ({ id, items: (unitItems?.[index] || []).slice(0, 3).map(item => decorateItem(item, lookup)), name: lookup.units.get(id)?.name || id, cost: lookup.units.get(id)?.cost ?? null,
    icon: unitIcon(id, lookup) }));
  const detail = academyGuide
    ? { ...comp.detail, ...decorateAcademyGuide(academyGuide, units, lookup, id => decorateItem(id, lookup), id => unitIcon(id, lookup)) }
    : comp.detail;
  return { ...comp, ...(detail && { detail }), units, ...createTeamCode(comp.unitIds, lookup) };
}

export function deckDetailText(value, limit = 72) {
  if (typeof value !== 'string') return '';
  const plain = value.replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, ' ').trim();
  return plain.length > limit ? plain.slice(0, limit - 1).trimEnd() + '…' : plain;
}

export function deckDetailTraits(rows) {
  return [...new Set(rows.map(value => deckDetailText(value, 40)).filter(Boolean))].slice(0, 10);
}

export function deckDetailSample(size) {
  return Number.isSafeInteger(size) && size > 0 ? size : null;
}

export function metaDeckDetail(cluster, lookup) {
  const playstyle = deckDetailText(cluster.levelling);
  const sampleSize = deckDetailSample(cluster.overall?.count);
  const traits = deckDetailTraits(typeof cluster.traits_string === 'string'
    ? cluster.traits_string.split(',').map(id => lookup.names.get(id.trim().replace(/_\d+$/, ''))) : []);
  return { ...(playstyle && { playstyle }), ...(sampleSize !== null && { sampleSize }), ...(traits.length && { traits }) };
}

function academyDeckDetail(guide) {
  const playstyle = deckDetailText(guide.style);
  const difficulty = ['EASY', 'MEDIUM', 'HARD'].includes(guide.difficulty) ? guide.difficulty : '';
  const tips = [];
  if (Array.isArray(guide.tips)) {
    for (const row of guide.tips.slice(0, 12)) {
      const stage = deckDetailText(row?.stage, 32);
      const tip = deckDetailText(row?.tip, 200);
      if (!stage || !tip || tips.some(item => item.stage === stage)) continue;
      const words = tip.split(' ');
      const excerpt = words.slice(0, 8).join(' ');
      const text = deckDetailText(excerpt + (words.length > 8 ? '…' : ''), 92);
      tips.push({ stage, text });
      if (tips.length === 3) break;
    }
  }
  return { ...(playstyle && { playstyle }), ...(difficulty && { difficulty }), ...(tips.length && { tips }) };
}

export function parseAcademy(payload) {
  const guides = payload?.guides;
  if (!Array.isArray(guides) || !guides.length) throw new Error('Academy 덱 데이터 구조가 변경되었습니다.');
  const publicGuides = guides.filter(g => g.isPublic === true);
  const sets = [...new Set(publicGuides.map(g => g.set))];
  if (!sets.length || !sets.every(Number.isInteger)) throw new Error('Academy 세트를 확인할 수 없습니다.');
  // Old and new guides can overlap around a season change; show the newest set only.
  const set = Math.max(...sets);
  const current = publicGuides.filter(g => g.set === set);
  return { set: `TFTSet${set}`, updatedAt: current.map(g => g.updated).filter(Boolean).sort().at(-1),
    comps: current.filter(g => TOP_TIERS.includes(g.tier)).sort((a,b) => a.displayIndex - b.displayIndex).map(g => ({
      id: g.id, name: g.title, tier: g.tier, unitIds: g.finalComp.map(u => u.apiName),
      unitItems: g.finalComp.map(u => u.items || []), detail: academyDeckDetail(g),
      academyGuide: parseAcademyGuide(g),
      sourceUrl: `https://tftacademy.com/tierlist/comps/${encodeURIComponent(g.compSlug)}`,
    })),
  };
}

// MetaTFT lists its best build per unit; attach each build to the first slot of that unit.
export function buildItems(unitIds, builds, lookup) {
  const canonical = id => lookup.units.get(id)?.apiName || id;
  const result = unitIds.map(() => []);
  for (const build of [...(builds || [])].sort((a, b) => (b.score || 0) - (a.score || 0))) {
    const index = unitIds.findIndex(id => canonical(id) === canonical(build.unit));
    if (index >= 0 && !result[index].length && Array.isArray(build.buildName)) result[index] = build.buildName;
  }
  return result;
}

// Candidate QQ seasons, newest first, from the unit data and the mode registry.
export function qqSeasons(chess, registry) {
  const numbers = [/^(?:\d+\.)?S(\d+)$/i.exec(chess?.season || '')?.[1], /window\.CurrentSet\s*=\s*'s(\d+)'/.exec(registry || '')?.[1]];
  return [...new Set(numbers.filter(Boolean).map(Number))].sort((a, b) => b - a).map(n => `s${n}`);
}

export function parseQQ(payload, set) {
  if (!Array.isArray(payload?.lineup_list) || !payload.lineup_list.length) throw new Error('QQ 덱 데이터 구조가 변경되었습니다.');
  return payload.lineup_list.filter(r => String(r.status) === '5' && TOP_TIERS.includes(r.quality))
    .sort((a,b) => Number(a.sortID) - Number(b.sortID)).map(row => {
      // QQ embeds literal control characters inside nested JSON strings.
      const detail = typeof row.detail === 'string' ? JSON.parse(row.detail.replace(/[\u0000-\u001f]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)) : row.detail;
      if (detail.mode_season !== set || !Array.isArray(detail.hero_location)) throw new Error('QQ 세트 또는 유닛 데이터가 일치하지 않습니다.');
      const heroes = detail.hero_location.filter(u => u.chess_type === 'hero');
      return { id: row.id, name: detail.line_name, tier: row.quality, unitIds: heroes.map(u => u.hero_id),
        unitItems: heroes.map(u => String(u.equipment_id || '').split(',').map(id => id.trim()).filter(Boolean)), sourceUrl: 'https://lol.qq.com/tft/#/index' };
    });
}
