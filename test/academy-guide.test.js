import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAcademy, decorateComp, createLookup } from '../lib/tft.js';

test('Academy exposes exact front and back rows, source item order, builds and enabled augments', () => {
  const lookup = createLookup({ _metadata: { set: 'TFTSet19' }, units: [
    { apiName: 'DA_Zac19', name: '자크', code: '001' },
    { apiName: 'DA_Vayne19', name: '베인', code: '002' },
  ], items: [{ apiName: 'itemA', name: '구인수' }, { apiName: 'itemB', name: '크라켄' }],
  augments: [{ apiName: 'augA', name: '증강 가' }] }, 'TFTSet19');
  const [comp] = parseAcademy({ guides: [{
    title: 'Vayne', set: 19, tier: 'A', compSlug: 'test', displayIndex: 1, isPublic: true,
    finalComp: [{ apiName: 'DA_Zac19', boardIndex: 5 }, { apiName: 'DA_Vayne19', boardIndex: 27, stars: 3, items: ['itemA','itemB'] },
      { apiName: 'Duplicate', boardIndex: 27 }, { apiName: 'Outside', boardIndex: 28 }, { apiName: 'Invalid', boardIndex: '10' }],
    carousel: [{ apiName: 'itemB' }, { apiName: 'itemA' }, { apiName: '<i>' }],
    augments: [{ apiName: 'augA' }, { apiName: 'augA' }, { apiName: 'disabledAug', disabled: true }],
    altBuilds: [{ apiName: 'DA_Vayne19', items: ['itemB','itemB'] }, { apiName: 'DA_Vayne19', items: ['itemB','itemB'] }],
  }] }).comps;
  const { detail, academyGuide } = decorateComp(comp, lookup);
  assert.equal(academyGuide, undefined, 'intermediate data is not exposed');
  assert.deepEqual(detail.board.map(({ name, row, col }) => [name, row, col]), [['자크', 0, 5], ['베인', 3, 6]]);
  assert.equal(detail.board[1].stars, 3);
  assert.equal(detail.board[1].items[0].name, '구인수');
  assert.deepEqual(detail.itemPriority.map(x => x.id), ['itemB','itemA']);
  assert.deepEqual(detail.itemBuilds[0].sets.map(x => x.items.map(item => item.id)), [['itemA','itemB'],['itemB','itemB']]);
  assert.deepEqual(detail.augments.map(x => x.name), ['증강 가']);
  assert.match(detail.augments[0].icon, /\/set19\/augment-webp\/augA\.webp$/);
});
