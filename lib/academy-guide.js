const apiName = value => typeof value === 'string' && /^[a-z0-9_]{1,128}$/i.test(value) ? value : null;
const ids = (value, limit) => Array.isArray(value) ? value.slice(0, 100).map(apiName).filter(Boolean).slice(0, limit) : [];

// Carry only explicit public-guide fields across the normalizer, in source order.
export function parseAcademyGuide(guide) {
  const board = [], occupied = new Set();
  for (const slot of guide.finalComp.slice(0, 28)) {
    const id = apiName(slot?.apiName), idx = slot?.boardIndex;
    if (!id || !Number.isInteger(idx) || idx < 0 || idx >= 28 || occupied.has(idx)) continue;
    occupied.add(idx);
    board.push({ id, idx, items: ids(slot.items, 3),
      ...(Number.isInteger(slot.stars) && slot.stars >= 1 && slot.stars <= 4 && { stars: slot.stars }) });
  }
  const carousel = Array.isArray(guide.carousel) ? ids(guide.carousel.slice(0, 36).map(item => item?.apiName), 12) : [];
  const augments = Array.isArray(guide.augments)
    ? [...new Set(ids(guide.augments.slice(0, 48).filter(a => a?.disabled !== true).map(a => a?.apiName), 30))].slice(0, 16) : [];
  const alts = Array.isArray(guide.altBuilds)
    ? guide.altBuilds.slice(0, 16).flatMap(slot => {
      const id = apiName(slot?.apiName), items = ids(slot?.items, 3);
      return id && items.length ? [{ id, items }] : [];
    }) : [];
  return { board, carousel, augments, alts };
}

export function decorateAcademyGuide(guide, units, lookup, item, unitIcon) {
  const board = guide.board.map(({ id, idx, items, stars }) => ({
    id, row: Math.floor(idx / 7), col: idx % 7, name: lookup.units.get(id)?.name || lookup.names.get(id) || id,
    icon: unitIcon(id), cost: lookup.units.get(id)?.cost ?? null, items: items.map(item), ...(stars && { stars }),
  }));
  const itemPriority = guide.carousel.map(item);
  const augments = guide.augments.map(id => ({
    id, name: lookup.names.get(id) || id,
    icon: `https://tftable.cc/${lookup.set.replace('TFTSet', 'set')}/augment-webp/${encodeURIComponent(id)}.webp`,
  }));
  const unitsForItems = new Map();
  // Do not deduplicate item copies within a set: guides can recommend two of the same item.
  for (const { id, name, icon, items } of units) {
    if (items.length && !unitsForItems.has(id)) unitsForItems.set(id, { id, name, icon, sets: [{ label: '최종 조합', items }] });
  }
  for (const { id, items } of guide.alts) {
    if (!unitsForItems.has(id)) unitsForItems.set(id, { id, name: lookup.units.get(id)?.name || id, icon: unitIcon(id), sets: [] });
    const builds = unitsForItems.get(id).sets;
    const key = items.join('|');
    if (builds.length < 4 && !builds.some(build => build.items.map(part => part.id).join('|') === key)) {
      builds.push({ label: '대체 조합', items: items.map(item) });
    }
  }
  return {
    ...(board.length && { board }), ...(itemPriority.length && { itemPriority }),
    ...(augments.length && { augments }), ...(unitsForItems.size && { itemBuilds: [...unitsForItems.values()] }),
  };
}
