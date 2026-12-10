import { decorateItem, unitIcon } from './tft.js';

// The comp feed carries observed completed sets, not a crafting timeline.
export function metaCompBuilds(rows, unitIds, lookup) {
  const eligible = new Set(unitIds.map(id => lookup.units.get(id)?.apiName || id));
  const builds = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (typeof row?.unit !== 'string' || !Array.isArray(row.buildName)) continue;
    const unit = lookup.units.get(row.unit);
    const id = unit?.apiName || row.unit;
    if (!eligible.has(id)) continue;
    const itemIds = row.buildName.filter(item => typeof item === 'string' && lookup.items.has(item)).slice(0, 3);
    if (!itemIds.length || itemIds.length !== row.buildName.length) continue;
    if (!builds.has(id)) {
      if (builds.size >= 5) continue;
      builds.set(id, { name: unit?.name || id, icon: unitIcon(id, lookup), sets: [], note: 'MetaTFT 실전 조합 통계' });
    }
    const carrier = builds.get(id);
    if (carrier.sets.length >= 3) continue;
    const items = itemIds.map(item => decorateItem(item, lookup));
    const unique = items.map(item => item.id).sort().join(',');
    if (carrier.sets.some(set => set.items.map(item => item.id).sort().join(',') === unique)) continue;
    const label = [
      Number.isFinite(row.avg) ? '평균 ' + row.avg.toFixed(2) + '등' : null,
      Number.isSafeInteger(row.count) && row.count > 0 ? row.count.toLocaleString('ko-KR') + '판' : null,
    ].filter(Boolean).join(' · ');
    carrier.sets.push({ items, ...(label ? { label } : {}) });
  }
  return [...builds.values()];
}

export function parseMetaGuide(result, unitIds, lookup) {
  const board = [], used = new Set(), positions = result.positioning?.units;
  for (const id of unitIds) {
    const unit = lookup.units.get(id);
    const choices = positions?.[id]?.positions || positions?.[unit?.apiName]?.positions;
    if (!Array.isArray(choices)) continue;
    for (const choice of choices.slice(0, 28)) {
      const cell=choice?.cell;
      const match = /^cell_(\d{1,2})$/.exec(cell);
      if (!match) continue;
      const n = Number(match[1]);
      if (n < 1 || n > 28 || used.has(n)) continue;
      used.add(n);
      // MetaTFT numbers the bottom row 1–7 and the front row 22–28.
      board.push({ id, row: 3-Math.floor((n-1)/7), col: (n-1)%7,
        name: unit?.name || id, icon: unitIcon(id, lookup), cost: unit?.cost ?? null });
      break;
    }
  }
  const counts = new Map();
  for (const row of Array.isArray(result.itemNames) ? result.itemNames.slice(0, 400) : []) {
    if (!Number.isSafeInteger(row?.count) || row.count < 1) continue;
    const components = lookup.items.get(row.itemNames)?.composition;
    for (const id of Array.isArray(components) ? components : []) {
      if (lookup.items.has(id)) counts.set(id, (counts.get(id)||0)+row.count);
    }
  }
  const itemPriority = [...counts].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([id])=>decorateItem(id,lookup));
  const augments = [];
  const proComps = (Array.isArray(result.proComps)?result.proComps:[]).slice(0,10)
    .filter(p=>p?.content?.visibility==='public' && p.content.content?.setKey===lookup.set && Number.isFinite(p.distance))
    .sort((a,b)=>a.distance-b.distance);
  for (const pro of proComps) {
    const variations = pro.content.content.variations;
    const recommended = Array.isArray(variations) && variations.find(v=>v?.type==='tierlist' && typeof v.title==='string' && /augment/i.test(v.title) && Array.isArray(v.tiers));
    if (!recommended) continue;
    const added = new Set();
    for (const tier of recommended.tiers.filter(t=>['S','A'].includes(t?.label)).sort((a,b)=>(a.label==='S'?0:1)-(b.label==='S'?0:1))) {
      for (const entry of Array.isArray(tier.content)?tier.content.slice(0,20):[]) {
        const id=entry?.apiName;
        if (entry?.type!=='augment'||!lookup.names.has(id)||added.has(id)||augments.length>=12) continue;
        added.add(id);
        augments.push({id,name:lookup.names.get(id),label:tier.label+' · 유사 프로 가이드',
          icon:`https://tftable.cc/${lookup.set.replace('TFTSet','set')}/augment-webp/${encodeURIComponent(id)}.webp`});
      }
    }
    if (augments.length) break;
  }
  const itemBuilds = metaCompBuilds(result.builds, unitIds, lookup);
  return { ...(board.length && {board, boardNote:'MetaTFT 실전 통계에서 자주 쓰인 위치를 겹치지 않게 표시합니다.'}),
    ...(itemPriority.length && {itemPriority, priorityNote:'완성 아이템의 재료 사용 빈도 순입니다. 제작 순서가 아닙니다.'}),
    ...(itemBuilds.length && {itemBuilds}), ...(augments.length && {augments}) };
}
