import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardFromTeamCode, boardPieces, countTraits, decodePieces, emptyBoard, encodePieces, firstFreeSlot, indexCatalog, makePiece, placePieces, teamCode } from '../builder-core.js';
import { buildCatalog, itemGroup, summarizePlaces, traitBreakpoints } from '../lib/catalog.js';
import { createLookup } from '../lib/tft.js';

const unit = (id, code, traits, range = 1) => ({ id, name: id, cost: 1, code, range, traits, aliases: [`alias_${id}`], items: [] });
const index = indexCatalog({ set: 'TFTSet19', units: [unit('A', '001', ['T']), unit('B', '002', ['T', 'U'], 4), unit('C', '003', ['U'])],
  items: [{ id: 'sword', trait: null }, { id: 'emblemT', trait: 'T' }],
  traits: [{ id: 'T', name: '티', unique: false, breakpoints: [{ min: 2, style: 1 }, { min: 3, style: 4 }] }, { id: 'U', name: '유', unique: false, breakpoints: [{ min: 3, style: 1 }] }] });
const boardOf = (...pieces) => placePieces(pieces, index).board;

test('traits count each unit once, add emblems, and report the reached tier', () => {
  const traits = countTraits(boardOf({ id: 'A' }, { id: 'A' }, { id: 'B' }, { id: 'C', items: ['emblemT'] }), index);
  const t = traits.find(x => x.id === 'T');
  assert.deepEqual([t.count, t.reached, t.style, t.next], [3, 2, 4, null]);
  const u = traits.find(x => x.id === 'U');
  assert.deepEqual([u.count, u.reached, u.next], [2, 0, 3]);
  assert.equal(traits[0].id, 'T');
});
test('items: at most three, unknown ones dropped, no redundant emblems', () => {
  assert.deepEqual(makePiece('C', index, 1, ['sword', 'sword', 'nope', 'sword', 'sword']).items, ['sword', 'sword', 'sword']);
  assert.deepEqual(makePiece('A', index, 1, ['emblemT', 'sword']).items, ['sword']);
  assert.deepEqual(makePiece('C', index, 1, ['emblemT', 'emblemT']).items, ['emblemT']);
  assert.equal(makePiece('A', index, 9).star, 1);
});
test('melee starts in front, ranged in back, and a full board is reported', () => {
  assert.equal(firstFreeSlot(emptyBoard(), 1), 3);
  assert.equal(firstFreeSlot(emptyBoard(), 4), 24);
  assert.equal(firstFreeSlot(Array(28).fill({}), 1), -1);
  assert.equal(placePieces(Array(30).fill({ id: 'A' }), index).skipped.length, 2);
});
test('links round trip placement, stars and items; aliases and broken parts are handled', () => {
  const board = boardOf({ id: 'A', slot: 5, star: 3, items: ['sword'] }, { id: 'B', slot: 27 });
  assert.deepEqual(placePieces(decodePieces(encodePieces(boardPieces(board))), index).board, board);
  const loaded = placePieces(decodePieces('alias_A::2:sword;Unknown::1:;%E0%A4%A;B:99:1:;A:3:1:;C:3:1:'), index);
  assert.deepEqual(loaded.skipped, ['Unknown']);
  assert.equal(loaded.board.filter(Boolean).length, 4);
  assert.equal(loaded.board.find(p => p?.star === 2).id, 'A');
});
test('team codes round trip and reject other sets, lengths and units', () => {
  const { code } = teamCode(boardOf({ id: 'A', slot: 0 }, { id: 'B', slot: 1 }), index);
  assert.equal(code, '02001002' + '000'.repeat(8) + 'TFTSet19');
  assert.deepEqual(boardFromTeamCode(` ${code} `, index).filter(Boolean).map(p => p.id).sort(), ['A', 'B']);
  for (const bad of ['', 'hello', code.replace('19', '18'), code.replace('02001', '02fff'), '02001TFTSet19', '02' + '000'.repeat(10) + 'TFTSet19']) assert.throws(() => boardFromTeamCode(bad, index));
  assert.equal(teamCode(emptyBoard(), index).code, null);
  assert.equal(teamCode(boardOf(...Array(11).fill({ id: 'A' })), index).code, null);
});
test('placement statistics and trait tiers', () => {
  const s = summarizePlaces([4, 0, 0, 0, 0, 0, 0, 4], 16);
  assert.deepEqual([s.avg, s.top4, s.win, s.pick, s.total], [4.5, 0.5, 0.5, 0.5, 8]);
  assert.equal(summarizePlaces([1, 2], 5), null);
  assert.equal(summarizePlaces(Array(8).fill(0), 5), null);
  assert.deepEqual(traitBreakpoints({ effects: [{ minUnits: 3, style: 1 }, { minUnits: 3, style: 4 }, { minUnits: 5, style: 4 }] }), [{ min: 3, style: 1 }, { min: 5, style: 4 }]);
  assert.deepEqual(traitBreakpoints({ effects: [{ minUnits: 0, style: 1 }] }), [{ min: 1, style: 1 }]);
  assert.equal(itemGroup(['Emblem', 'Item.Equippable.Item.Craftable']), 'emblem');
  assert.equal(itemGroup(['Component']), null);
});
test('catalog works without statistics and hides summons', () => {
  const lookup = createLookup({ _metadata: { set: 'TFTSet19' }, traits: [{ apiName: 'T', name: '티', effects: [{ minUnits: 2 }] }], items: [],
    units: [{ apiName: 'A', name: '가', cost: 1, code: '001', traitApiNames: ['T'] }, { apiName: 'S', name: '소환', shopUnit: false, code: '002' }] }, 'TFTSet19');
  const empty = buildCatalog(lookup, null, null);
  assert.deepEqual(empty.units.map(u => u.id), ['A']);
  assert.equal(empty.units[0].stats, null);
  const full = buildCatalog(lookup, { results: [{ unit: 'A', places: [1, 1, 1, 1, 1, 1, 1, 1] }], games: [{ count: 16 }] }, { units: { A: { unit: 'A', items: [{ itemName: 'x' }] } } });
  assert.equal(full.units[0].stats.pick, 0.5);
  assert.deepEqual(full.units[0].items, ['x']);
});
