import { decorateItem, unitIcon } from './tft.js';

export function parseDakBoard(detail, lookup) {
  // LoLCHESS shows a published board before its statistical fallback when one exists.
  const preset = (Array.isArray(detail?.extra?.boards) ? detail.extra.boards : [])
    .find(row => row?.is_draft === false && Array.isArray(row.cells) && row.cells.some(slot =>
      Number.isInteger(slot?.cell) && slot.cell>=1 && slot.cell<=28 && typeof slot.championKey==='string' && /^[a-z0-9_]{1,128}$/i.test(slot.championKey)));
  const slots = preset?.cells || detail?.deckPlacement?.units;
  const board = [], used = new Set();
  for (const slot of Array.isArray(slots) ? slots.slice(0,28) : []) {
    const cell = slot?.cell, id = slot?.championKey;
    if (!Number.isInteger(cell) || cell<1 || cell>28 || used.has(cell)
        || typeof id!=='string' || !/^[a-z0-9_]{1,128}$/i.test(id)) continue;
    used.add(cell);
    const unit=lookup.units.get(id);
    const stars=Number.isInteger(slot.star) && slot.star>=1 && slot.star<=4 ? slot.star : null;
    const items=(Array.isArray(slot.items)?slot.items:[]).filter(key=>typeof key==='string'&&lookup.items.has(key)).slice(0,3).map(key=>decorateItem(key,lookup));
    // The public DAK board renders cell 22 first, with cell 1 bottom left.
    board.push({id,row:3-Math.floor((cell-1)/7),col:(cell-1)%7,name:unit?.name||id,
      icon:unitIcon(id,lookup),cost:unit?.cost??null,stars,items});
  }
  return board.length ? {board, boardNote:preset ? '롤체지지 원본의 추천 배치·성급·장착 아이템입니다.' : '롤체지지 실전 통계의 대표 배치·성급·장착 아이템입니다.'} : {};
}
