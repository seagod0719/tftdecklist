import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildItems, createLookup, createTeamCode, decorateComp, metaDeckDetail, parseQQ, parseAcademy, qqSeasons } from '../lib/tft.js';
const lookup = createLookup({ _metadata: { set: 'TFTSet18' }, units: [
  { apiName: 'TFT18_Aphelios', assetNames: ['DA_18_Aphelios'], name: '아펠리오스', code: '3ef' },
  { apiName: 'tree', shopUnit: false },
] }, 'TFTSet18');
test('asset aliases encode using exact unit code with ten padded slots', () => {
  assert.equal(createTeamCode(['DA_18_Aphelios'], lookup).teamCode, '023ef' + '000'.repeat(9) + 'TFTSet18');
});
test('summons excluded, unknown units block incomplete codes', () => {
  assert.deepEqual(createTeamCode(['DA_18_Aphelios', 'tree'], lookup).omitted, ['tree']);
  assert.equal(createTeamCode(['DA_18_Aphelios', 'unknown'], lookup).teamCode, null);
  assert.equal(createTeamCode([], lookup).teamCode, null);
});
test('do not silently truncate teams above ten units', () => {
  assert.equal(createTeamCode(Array(11).fill('DA_18_Aphelios'), lookup).teamCode, null);
});
test('duplicate unit slots are preserved', () => {
  assert.equal(createTeamCode(['DA_18_Aphelios', 'DA_18_Aphelios'], lookup).teamCode, '023ef3ef' + '000'.repeat(8) + 'TFTSet18');
});
test('reject mismatched set and malformed unit code', () => {
  assert.throws(() => createLookup({ units: [], _metadata: { set: 'TFTSet17' } }, 'TFTSet18'));
  assert.equal(createTeamCode(['a'], { set: 'TFTSet18', units: new Map([['a', { code: 'zz1' }]]) }).teamCode, null);
});
test('Academy keeps public guides of the newest set and rejects changed structures', () => {
  const guide = { id: 'a', title: 'New', tier: 'S', set: 19, isPublic: true, displayIndex: 2, compSlug: 'new', finalComp: [{ apiName: 'x' }], updated: '2026-12-03' };
  const result = parseAcademy({ guides: [guide, { ...guide, id: 'b', displayIndex: 1 }, { ...guide, set: 18 }, { ...guide, isPublic: false }, { ...guide, tier: 'B' }] });
  assert.equal(result.set, 'TFTSet19');
  assert.deepEqual(result.comps.map(c => c.id), ['b', 'a']);
  assert.throws(() => parseAcademy({ nodes: [] }));
  assert.throws(() => parseAcademy({ guides: [{ ...guide, set: null }] }));
});
test('QQ season prefers the newest source when the registry is stale', () => {
  assert.deepEqual(qqSeasons({ season: '2026.S19' }, "window.CurrentSet = 's18';"), ['s19', 's18']);
  assert.deepEqual(qqSeasons(null, "window.CurrentSet = 's18';"), ['s18']);
  assert.deepEqual(qqSeasons({ season: '2026.S19' }, ''), ['s19']);
  assert.deepEqual(qqSeasons(null, ''), []);
});
test('QQ nested JSON supports literal newlines and filters unpublished/lower tiers', () => {
  const row = { id: '1', status: '5', quality: 'SS', sortID: '1', detail: '{"mode_season":"s18","line_name":"a\nb","hero_location":[{"chess_type":"hero","hero_id":"DA_18_Aphelios"}]}' };
  const result = parseQQ({ lineup_list: [row, { ...row, quality: 'B' }, { ...row, status: '0' }] }, 's18');
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].unitIds, ['DA_18_Aphelios']);
  assert.throws(() => parseQQ({ lineup_list: [row] }, 's17'));
});
const itemLookup = createLookup({ _metadata: { set: 'TFTSet19' }, units: [{ apiName: 'DA_A19', assetNames: ['DA_19_A'], name: '가', code: '001' }, { apiName: 'DA_B19', name: '나', code: '002' }], items: [
  { apiName: 'DA_Blue', name: '푸른 파수꾼' },
  { apiName: 'TFT_Emblem_CHANGEME', name: '신동 상징', tags: ['Emblem'], associatedTraits: ['DA_Prodigy19'] },
] }, 'TFTSet19');
test('unit items are named in Korean, including placeholder emblem ids', () => {
  const comp = decorateComp({ unitIds: ['DA_A19', 'DA_B19'], unitItems: [['DA_Blue', 'TFT_Emblem_CHANGEME', 'DA_Unknown', 'DA_Blue'], []] }, itemLookup);
  assert.deepEqual(comp.units[0].items.map(i => i.name), ['푸른 파수꾼', '신동 상징', 'DA_Unknown']);
  assert.match(comp.units[0].items[1].icon, /set19\/item-webp\/DA_Prodigy19_Emblem\.webp$/);
  assert.equal(itemLookup.items.get('DA_Prodigy19_Emblem').name, '신동 상징');
  assert.deepEqual(comp.units[1].items, []);
  assert.equal('unitItems' in comp, false);
  assert.deepEqual(decorateComp({ unitIds: ['DA_A19'] }, itemLookup).units[0].items, []);
});
test('MetaTFT builds attach once per unit, best score first, across aliases', () => {
  assert.deepEqual(buildItems(['DA_19_A', 'DA_B19', 'DA_19_A'], [
    { unit: 'DA_A19', score: 0.1, buildName: ['low'] }, { unit: 'DA_A19', score: 0.9, buildName: ['best'] }, { unit: 'other', score: 1, buildName: ['x'] },
  ], itemLookup), [['best'], [], []]);
});
test('Academy and QQ keep items aligned with their units', () => {
  const academy = parseAcademy({ guides: [{ id: 'a', title: 'T', tier: 'S', set: 19, isPublic: true, displayIndex: 1, compSlug: 't', finalComp: [{ apiName: 'x', items: ['i'] }, { apiName: 'y' }] }] });
  assert.deepEqual(academy.comps[0].unitItems, [['i'], []]);
  const qq = parseQQ({ lineup_list: [{ id: '1', status: '5', quality: 'S', sortID: '1', detail: { mode_season: 's19', line_name: 'n', hero_location: [
    { chess_type: 'other', hero_id: 'z', equipment_id: 'skip' }, { chess_type: 'hero', hero_id: 'x', equipment_id: 'a,b' }, { chess_type: 'hero', hero_id: 'y', equipment_id: '' }] } }] }, 's19');
  assert.deepEqual(qq[0].unitItems, [['a', 'b'], []]);
});
test('hero augment deck titles use the Korean augment and unit names', () => {
  const { names } = createLookup({ _metadata: { set: 'TFTSet19' }, units: [
    { apiName: 'DA_R19', name: '레넥톤' }, { apiName: 'TFT19_E', assetNames: ['DA_E19_HeroAugment_Override'], name: '엘리스' },
  ], augments: [{ apiName: 'DA_R19_HeroAugment', name: '안전 요원' }, { apiName: 'DA_E19_HeroAugment', name: '물린 자국' }, { apiName: 'DA_Other', name: '기타' }] }, 'TFTSet19');
  assert.equal(names.get('DA_R19_HeroAugment'), '안전 요원 (레넥톤)');
  assert.equal(names.get('DA_E19_HeroAugment'), '물린 자국 (엘리스)');
  assert.equal(names.get('DA_Other'), '기타');
});


test('Academy details preserve public stage excerpts, omit missing details, and bound text', () => {
  const guide = { title: '가이드', tier: 'A', set: 19, isPublic: true, displayIndex: 1,
    compSlug: 'test-deck', finalComp: [{ apiName: 'x' }], style: '  4-Cost   Fast 8  ', difficulty: 'MEDIUM', tips: [
      { stage: 'Stage 2', tip: 'Build a strong board early with flexible items if possible.' },
      { stage: 'Stage 3', tip: 'Push level six.' }, { stage: 'Stage 3', tip: 'Duplicate' },
      { stage: 'Stage 4', tip: 'Roll for your carries.' }, { stage: 'Stage 5', tip: 'Additional tip' },
    ] };
  const [deck] = parseAcademy({ guides: [guide] }).comps;
  assert.deepEqual(deck.detail, { playstyle: '4-Cost Fast 8', difficulty: 'MEDIUM', tips: [
    { stage: 'Stage 2', text: 'Build a strong board early with flexible items…' },
    { stage: 'Stage 3', text: 'Push level six.' },
    { stage: 'Stage 4', text: 'Roll for your carries.' },
  ] });
  assert.equal(deck.sourceUrl, 'https://tftacademy.com/tierlist/comps/test-deck');
  assert.deepEqual(parseAcademy({ guides: [{ ...guide, style: null, tips: [{ stage: 'Stage 4', tip: null }], difficulty: 4 }] }).comps[0].detail, {});
});

test('MetaTFT includes source count, levelling, and localized verified trait names', () => {
  const lookup = { names: new Map([['TFT_A', '특성 가'], ['TFT_B', '특성 나']]) };
  assert.deepEqual(metaDeckDetail({ levelling: 'Fast 8', overall: { count: 1250 },
    traits_string: 'TFT_A_2, TFT_Unknown_1, TFT_B_1, TFT_A_1' }, lookup), {
    playstyle: 'Fast 8', sampleSize: 1250, traits: ['특성 가', '특성 나'],
  });
  assert.deepEqual(metaDeckDetail({ overall: { count: '1250' } }, lookup), {});
});
