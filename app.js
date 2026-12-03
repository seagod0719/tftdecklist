import { copyText, element, portrait } from './ui.js';
import { encodePieces } from './builder-core.js';
import { showUnits } from './units.js';
import { showBuilder } from './builder.js';

const sources = { metatft: 'MetaTFT', academy: 'TFT Academy', qq: 'LOL QQ' };
const tiers = ['SS', 'S', 'A'];
function card(comp) {
  const li = element('li', '', 'tier-item');
  const header = element('div', '', 'comp-header');
  header.append(element('span', comp.name));
  const meta = element('span', '', 'comp-meta');
  if (Number.isFinite(comp.avgPlacement)) meta.append(element('span', `평균 ${comp.avgPlacement.toFixed(2)}등`, 'comp-note'));
  const units = element('div', '', 'comp-units');
  comp.units.forEach(unit => {
    const tile = element('span', '', 'unit');
    if (unit.icon) tile.append(portrait(unit.icon, unit.name));
    const items = element('span', '', 'unit-items');
    (unit.items || []).forEach(item => {
      const icon = portrait(item.icon, item.name, 18);
      icon.title = item.name; items.append(icon);
    });
    tile.append(items, element('span', unit.name)); units.append(tile);
  });
  const button = element('button', '복사', 'copy-btn');
  button.setAttribute('aria-label', `${comp.name} 팀코드 복사`);
  button.title = comp.teamCode ? '팀코드 복사' : comp.codeReason;
  button.disabled = !comp.teamCode;
  const open = element('a', '빌더', 'copy-btn');
  open.href = `#builder/${encodePieces(comp.units.map(u => ({ id: u.id, items: (u.items || []).map(i => i.id) })))}`;
  open.title = '팀 빌더에서 열기';
  open.setAttribute('aria-label', `${comp.name} 팀 빌더에서 열기`);
  meta.append(button, open); header.append(meta);
  li.append(header, units);
  if (comp.teamCode) {
    button.addEventListener('click', async () => {
      if (!await copyText(comp.teamCode, `${comp.name} 팀코드를 복사했습니다. 게임의 팀 플래너에 붙여넣으세요.`)) return;
      button.textContent = '완료';
      setTimeout(() => { button.textContent = '복사'; }, 2000);
    });
  } else li.append(element('p', comp.codeReason, 'comp-note'));
  if (comp.omitted?.length) li.append(element('p', '팀코드에서 소환물은 제외됩니다.', 'comp-note'));
  const link = element('a', '원본 보기 ↗', 'source-link');
  link.href = comp.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
  li.append(link);
  return li;
}

async function load(source) {
  const lists = Object.fromEntries(tiers.map(tier => [tier, document.getElementById(`${source}-${tier.toLowerCase()}-list`)]));
  const column = lists.SS.closest('.column');
  let note = column.querySelector('.source-status');
  if (!note) { note = element('div', '', 'source-status'); note.setAttribute('aria-live', 'polite'); column.querySelector('.site-title').after(note); }
  note.textContent = `${sources[source]} 연결 중…`;
  Object.values(lists).forEach(list => list.replaceChildren(element('li', '로딩 중…', 'tier-item')));
  try {
    const response = await fetch(`/api/${source}`, { signal: AbortSignal.timeout(55000) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '데이터를 불러오지 못했습니다.');
    if (!Array.isArray(data.comps)) throw new Error('잘못된 데이터 응답입니다.');
    note.textContent = `${data.set} · ${data.comps.length}개 덱 수집 · SS/S/A 각각 최대 10개 표시 · ${new Date(data.fetchedAt).toLocaleString('ko-KR')}\n${data.tierNote}`;
    tiers.forEach(tier => {
      const comps = data.comps.filter(comp => comp.tier === tier).slice(0, 10);
      lists[tier].replaceChildren(...(comps.length ? comps.map(card) : [element('li', '해당 티어의 덱이 없습니다.', 'tier-item')]));
    });
  } catch (error) {
    note.textContent = `불러오기 실패: ${error.message}`;
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', () => load(source)); note.append(retry);
    Object.values(lists).forEach(list => list.replaceChildren(element('li', '원본 연결을 확인한 뒤 다시 시도하세요.', 'tier-item')));
  }
}
Promise.allSettled(Object.keys(sources).map(load));

const itemPanel = document.getElementById('items-view');
let itemData, itemRequest;
async function showItems(type) {
  itemPanel.replaceChildren(element('p', '티어 데이터를 불러오는 중…', 'source-status'));
  try {
    if (!itemData) {
      itemRequest ||= fetch('/api/items', { signal: AbortSignal.timeout(40000) }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '불러오기 실패');
        return data;
      }).finally(() => { itemRequest = null; });
      itemData = await itemRequest;
    }
    if (location.hash !== `#${type}`) return;
    const link = element('a', 'TFTable 원본 ↗', 'source-link');
    link.href = `https://tftable.cc/item-tierlist#${type}`; link.target = '_blank'; link.rel = 'noopener noreferrer';
    itemPanel.replaceChildren(element('h2', type === 'artifacts' ? '유물 티어' : '상징 티어'), link,
      element('p', `${itemData.set} · 원본 갱신 ${new Date(itemData.updatedAt).toLocaleString('ko-KR')}`, 'source-status'),
      element('p', '아이템과 덱의 조합 강도입니다. 원본 기본 보기처럼 전용 증강 덱은 제외합니다.', 'source-status'));
    const labels = { essential: 'Essential · 필수', op: 'OP · 최상', good: 'Good · 강력', normal: 'Normal · 보통', unplayable: 'Unplayable · 비추천' };
    for (const [tier, label] of Object.entries(labels)) {
      const rows = itemData.tabs[type][tier];
      if (!rows.length) continue;
      const section = element('section', '', `item-tier ${tier}`);
      section.append(element('h3', `${label} (${rows.length})`));
      const grid = element('div', '', 'item-grid');
      rows.forEach(row => {
        const card = element('article', '', 'tier-item');
        const head = element('div', '', 'item-heading');
        head.append(portrait(row.icon, row.name), element('strong', row.name)); card.append(head);
        row.comps.forEach(comp => {
          const recommendation = element('div', '', 'recommendation');
          if (comp.carrierIcon) recommendation.append(portrait(comp.carrierIcon, comp.carrier));
          recommendation.append(element('span', `${comp.name} · ${comp.carrier}${Number.isFinite(comp.strength) ? ` · 강도 ${comp.strength.toFixed(2)}` : ''}`));
          card.append(recommendation);
        });
        grid.append(card);
      });
      section.append(grid); itemPanel.append(section);
    }
  } catch (error) {
    if (location.hash !== `#${type}`) return;
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', () => showItems(type));
    itemPanel.replaceChildren(element('p', `불러오기 실패: ${error.message}`), retry);
  }
}
const winsPanel = document.getElementById('recent-wins-view');
let winsData, winsRequest;
async function showRecentWins(refresh = false) {
  winsPanel.replaceChildren(element('h2', '최근 우승 TOP 5'), element('p', '전체 지역의 최근 우승 기록 200개를 분석하는 중…', 'source-status'));
  try {
    if (refresh) winsData = null;
    if (!winsData) {
      winsRequest ||= fetch('/api/recent-wins', { signal: AbortSignal.timeout(55000) }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '불러오기 실패');
        if (!Array.isArray(data.comps)) throw new Error('잘못된 우승 덱 응답입니다.');
        return data;
      }).finally(() => { winsRequest = null; });
      winsData = await winsRequest;
    }
    if (location.hash !== '#recent-wins') return;
    const link = element('a', '롤체지지 최근 1위 덱 ↗', 'source-link');
    link.href = 'https://lolchess.gg/recent-win-decks'; link.target = '_blank'; link.rel = 'noopener noreferrer';
    const refreshButton = element('button', '새로고침', 'retry-btn');
    refreshButton.addEventListener('click', () => showRecentWins(true));
    const actions = element('div'); actions.append(link, refreshButton);
    winsPanel.replaceChildren(element('h2', '최근 우승 TOP 5'), actions,
      element('p', `전체 ${winsData.regionCount}개 지역 · 최근 우승 ${winsData.sampleSize}경기 분석 · ${new Date(winsData.oldestAt).toLocaleString('ko-KR')} ~ ${new Date(winsData.newestAt).toLocaleString('ko-KR')}`, 'source-status'),
      element('p', winsData.method, 'source-status'),
      element('p', '롤체지지가 공개한 상위 랭크 우승 기록 기준입니다. 비율은 우승 표본 내 점유율이며 전체 게임 승률이 아닙니다. 그룹별 최신 우승 덱을 대표 구성으로 표시합니다.', 'source-status'),
      element('p', `수집 ${new Date(winsData.fetchedAt).toLocaleString('ko-KR')} · 5분 캐시`, 'source-status'));
    if (winsData.warning) winsPanel.append(element('p', winsData.warning, 'source-status'));
    const list = element('ol', '', 'tier-list');
    winsData.comps.forEach(comp => {
      const row = card(comp);
      row.prepend(element('p', `1등 ${comp.wins}회 · 표본의 ${(comp.sampleShare * 100).toFixed(1)}%`, 'win-count'));
      row.append(element('p', `공통 ${comp.coreUnits.length}종: ${comp.coreUnits.map(u => u.name).join(' · ')} · ${comp.set}`, 'comp-note'));
      list.append(row);
    });
    winsPanel.append(list);
    if (winsData.comps.length < 5) winsPanel.append(element('p', `6종 이상 겹치는 우승 기록이 2개 이상인 그룹은 ${winsData.comps.length}개입니다.`, 'source-status'));
  } catch (error) {
    if (location.hash !== '#recent-wins') return;
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', () => showRecentWins(true));
    winsPanel.replaceChildren(element('h2', '최근 우승 TOP 5'), element('p', error.message, 'source-status'), retry);
  }
}
function navigate() {
  const [name, payload] = location.hash.slice(1).split(/\/(.*)/s);
  const view = ['artifacts', 'emblems', 'recent-wins', 'units', 'builder'].includes(name) ? name : 'comps';
  document.getElementById('comps-view').hidden = view !== 'comps';
  itemPanel.hidden = !['artifacts', 'emblems'].includes(view);
  winsPanel.hidden = view !== 'recent-wins';
  document.getElementById('units-view').hidden = view !== 'units';
  document.getElementById('builder-view').hidden = view !== 'builder';
  document.querySelectorAll('[data-view]').forEach(link => {
    const active = link.dataset.view === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  if (view === 'recent-wins') showRecentWins();
  else if (view === 'units') showUnits();
  else if (view === 'builder') showBuilder(payload);
  else if (view !== 'comps') showItems(view);
}
window.addEventListener('hashchange', navigate);
navigate();
