import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAKGG_API_URL, DAKGG_URL, parseDakgg, decorateDakggComp } from '../lib/dakgg.js';
import { createLookup } from '../lib/tft.js';

const payload = {
  season: 'set18',
  patchRevisions: [{ patch: 1804, revision: 1, patchVersion: '18.4b' }],
  metaDeckList: {
    queueId: 1100, patch: 1804, revision: 1, updatedAt: 1792087377000,
    metaDecks: [
      { key: 'one', deckNameKo: '덱 1', avgPlacement: 4.1, winRate: 15.4, topRate: 57.3,
        deck: { champions: [{ key: 'DA_18_Ahri' }, { key: 'DA_18_Kennen' }] } },
      { key: 'two', deckNameKo: '덱 2', avgPlacement: 4.3,
        deck: { champions: [{ key: 'DA_18_Ahri' }] } },
      { key: 'three', deckNameEn: 'Comp Three', avgPlacement: 4.7,
        deck: { champions: [{ key: 'DA_18_Kennen' }] } },
    ],
  },
  refs: { champions: [
    { key: 'DA_18_Ahri', name: '아리', cost: 4, imageUrl: 'https://cdn.lolchess.gg/upload/images/champions/ahri.jpg' },
    { key: 'DA_18_Kennen', name: '케넨', cost: 2, imageUrl: 'javascript:alert(1)' },
  ] },
};

test('DAK.GG public API and source page remain distinct', () => {
  assert.match(DAKGG_API_URL, /tft\.dakgg\.io\/api\/v1\/meta-decks/);
  assert.equal(DAKGG_URL, 'https://lolchess.gg/decks');
});

test('parse Korean meta decks and show S/A/B tiers transparently', () => {
  const data = parseDakgg(payload);
  assert.equal(data.set, 'TFTSet18');
  assert.equal(data.patch, '18.4b');
  assert.deepEqual(data.comps.map(c => c.tier), ['S', 'A', 'B']);
  assert.deepEqual(data.comps[0].unitIds, ['DA_18_Ahri', 'DA_18_Kennen']);
  assert.equal(data.comps[0].units[0].name, '아리');
  assert.equal(data.comps[0].units[0].cost, 4);
  assert.equal(data.comps[0].units[1].icon, null);
  assert.equal(data.comps[0].winRate, 15.4);
  assert.equal(data.comps[2].name, 'Comp Three');
  assert.deepEqual(data.comps[0].units[0].items, []);
  const withItems = parseDakgg({ ...payload, refs: { ...payload.refs, items: [{ key: 'DA_Blue', name: '푸른 파수꾼', imageUrl: 'https://cdn.lolchess.gg/blue.png' }, { key: 'DA_Bad', name: 'x', imageUrl: 'javascript:1' }] },
    metaDeckList: { ...payload.metaDeckList, metaDecks: [{ ...payload.metaDeckList.metaDecks[1], deck: { champions: [{ key: 'DA_18_Ahri', items: ['DA_Blue', 'DA_Bad', 'DA_None'] }] } }] } });
  assert.deepEqual(withItems.comps[0].units[0].items, [{ id: 'DA_Blue', name: '푸른 파수꾼', icon: 'https://cdn.lolchess.gg/blue.png' }]);
});

test('complete team codes use validated lookup; failed lookup keeps cards', () => {
  const data = parseDakgg(payload);
  const lookup = createLookup({ _metadata: { set: 'TFTSet18' }, units: [
    { apiName: 'DA_18_Ahri', name: '아리', code: '001' },
    { apiName: 'DA_18_Kennen', name: '케넨', code: '002' },
  ] }, 'TFTSet18');
  const valid = decorateDakggComp(data.comps[0], lookup);
  assert.equal(valid.teamCode, '02001002' + '000'.repeat(8) + 'TFTSet18');
  assert.equal(decorateDakggComp(data.comps[0], null).teamCode, null);
  assert.match(decorateDakggComp(data.comps[0], null).codeReason, /복사/);
});

test('reject malformed source payloads instead of inventing decks', () => {
  assert.throws(() => parseDakgg({}));
  assert.throws(() => parseDakgg({ ...payload, season: 'set17', metaDeckList: { ...payload.metaDeckList, metaDecks: [] } }));
  assert.throws(() => parseDakgg({ ...payload, metaDeckList: {
    ...payload.metaDeckList, metaDecks: [{ ...payload.metaDeckList.metaDecks[0], avgPlacement: null }],
  } }));
  assert.throws(() => parseDakgg({ ...payload, metaDeckList: { ...payload.metaDeckList, queueId: 999 } }));
});


test('DAK.GG shows ranked sample and localized traits with its verified details link', () => {
  const original = payload.metaDeckList.metaDecks[0];
  const hex = '1234abcd'.repeat(8);
  const testDeck = { ...original, deckKey: 'cluster|strategy:' + hex, plays: 120,
    deck: { ...original.deck, traits: [{ key: 'Trait1' }, { key: 'Unknown' }, { key: 'Trait1' }] } };
  const sample = { ...payload, refs: { ...payload.refs, traits: [{ key: 'Trait1', name: '시너지' }] },
    metaDeckList: { ...payload.metaDeckList, metaDecks: [testDeck] } };
  const [result] = parseDakgg(sample).comps;
  assert.deepEqual(result.detail, { sampleSize: 120, traits: ['시너지'] });
  assert.equal(result.sourceUrl, DAKGG_URL + '?detailDeck=' + hex);
  testDeck.deckKey = 'cluster|strategy:javascript:alert(1)';
  assert.equal(parseDakgg(sample).comps[0].sourceUrl, DAKGG_URL);
});

test('DAK lists authentic build sets by core unit rank without invented positions or augment picks', () => {
  const a = payload.metaDeckList.metaDecks[0];
  const sample = { ...payload, refs: { ...payload.refs, items: [
    { key: 'one', name: '아이템 1', imageUrl: 'https://cdn.lolchess.gg/one.png' },
    { key: 'two', name: '아이템 2', imageUrl: 'https://cdn.lolchess.gg/two.png' },
  ] }, metaDeckList: { ...payload.metaDeckList, metaDecks: [{ ...a, augments: [null, null, null], deck: {
    augments: [null, null, null], champions: [
      { key: 'DA_18_Ahri', coreRank: 2, items: ['two'] },
      { key: 'DA_18_Kennen', coreRank: 1, items: ['one'] },
    ] } }] } };
  const { detail } = parseDakgg(sample).comps[0];
  assert.deepEqual(detail.itemBuilds.map(x => [x.coreRank,x.id,x.sets[0].items[0].id]),
    [[1,'DA_18_Kennen','one'],[2,'DA_18_Ahri','two']]);
  assert.equal(detail.board, undefined);
  assert.equal(detail.itemPriority, undefined);
  assert.equal(detail.augments, undefined);
});
