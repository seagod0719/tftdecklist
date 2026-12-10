const sources = { metatft: 'MetaTFT', academy: 'TFT Academy', dakgg: 'DAK.GG · 롤체지지' };
const tiers = ['SS', 'S', 'A'];
const status = document.getElementById('copy-status');
const compsRefreshButton = document.getElementById('comps-refresh-btn');
const compsRefreshTime = document.getElementById('comps-refresh-time');
const successfulSources = new Set();
let refreshingComps = false;
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
const deckGuideCache = new Map();
function requestDeckGuide(comp, source) {
  const target = source==='metatft' ? ['meta-guide',{...comp.metaGuide,comp:comp.id}] : ['dak-guide',comp.dakGuide];
  const query = '/api/'+target[0]+'?'+new URLSearchParams(target[1]).toString();
  const cached=deckGuideCache.get(query);
  if (cached && cached.expires>Date.now()) return cached.promise;
  if (deckGuideCache.size>=60) deckGuideCache.delete(deckGuideCache.keys().next().value);
  const promise=fetch(query,{signal:AbortSignal.timeout(20000)}).then(async res=>{
    if (!res.ok) throw new Error('상세 조회 실패');
    const data=await res.json();
    if (!data.detail || typeof data.detail!=='object') throw new Error('상세 데이터 없음');
    return data.detail;
  }).catch(error=>{
    if(deckGuideCache.get(query)?.promise===promise) deckGuideCache.delete(query);
    throw error;
  });
  deckGuideCache.set(query,{promise,expires:Date.now()+300000});
  return promise;
}
function card(comp, source) {
  const li = element('li', '', source ? 'tier-item has-deck-detail' : 'tier-item');
  const header = element('div', '', 'comp-header');
  if (source) {
    const title = element('span');
    const trigger = element('button', comp.name, 'deck-detail-trigger');
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    const openDetail = () => {
      const modal=window.TftDeckDetail;
      if (!modal) return;
      if (!modal.updateTactics || !(source==='metatft' && comp.metaGuide || source==='dakgg' && comp.dakGuide)) { modal.open(comp,sources[source],trigger); return; }
      const basic=comp.detail || {};
      const guideSource=sources[source];
      modal.open({...comp,detail:{...basic,loadingGuide:true,guideSource}},guideSource,trigger);
      requestDeckGuide(comp,source).then(detail=>modal.updateTactics({...basic,...detail},trigger))
        .catch(()=>modal.updateTactics({...basic,guideFailed:true,guideSource},trigger));
    };
    trigger.addEventListener('click', openDetail);
    li.addEventListener('click', event => {
      if (event.defaultPrevented || event.target.closest?.('a, button, input, select, textarea, label, [role="button"], [contenteditable]')) return;
      if (window.getSelection?.()?.toString()) return;
      openDetail();
    });
    title.append(trigger);
    header.append(title);
  } else header.append(element('span', comp.name));
  const meta = element('span', '', 'comp-meta');
  if (Number.isFinite(comp.avgPlacement)) meta.append(element('span', `평균 ${comp.avgPlacement.toFixed(2)}등`, 'comp-note'));
  if (Number.isFinite(comp.winRate)) meta.append(element('span', `1위 ${comp.winRate.toFixed(1)}%`, 'comp-note'));
  if (Number.isFinite(comp.topRate)) meta.append(element('span', `TOP4 ${comp.topRate.toFixed(1)}%`, 'comp-note'));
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
  const open = element('button', '빌더', 'copy-btn');
  open.title = '팀 빌더에서 열기';
  open.setAttribute('aria-label', `${comp.name} 팀 빌더에서 열기`);
  open.addEventListener('click', async () => {
    const { encodePieces } = await import('./builder-core.js');
    location.hash = `builder/${encodePieces(comp.units.map(u => ({ id: u.id, items: (u.items || []).map(i => i.id) })))}`;
  });
  meta.append(button, open); header.append(meta);
  li.append(header, units);
  if (comp.teamCode) {
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(comp.teamCode);
        status.textContent = `${comp.name} 팀코드를 복사했습니다. 게임의 팀 플래너에 붙여넣으세요.`;
        button.textContent = '완료';
        setTimeout(() => { button.textContent = '복사'; }, 2000);
        const message = status.textContent;
        setTimeout(() => { if (status.textContent === message) status.textContent = ''; }, 4000);
      } catch {
        status.textContent = '클립보드 접근이 제한되었습니다. 브라우저의 클립보드 권한을 확인해주세요.';
      }
    });
  } else li.append(element('p', comp.codeReason, 'comp-note'));
  if (comp.omitted?.length) li.append(element('p', '팀코드에서 소환물은 제외됩니다.', 'comp-note'));
  const link = element('a', '원본 보기 ↗', 'source-link');
  link.href = comp.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
  li.append(link);
  return li;
}

async function load(source) {
  const displayTiers = source === 'dakgg' ? ['S', 'A', 'B'] : tiers;
  const lists = Object.fromEntries(displayTiers.map(tier => [tier, document.getElementById(`${source}-${tier.toLowerCase()}-list`)]));
  const column = lists[displayTiers[0]].closest('.column');
  let note = column.querySelector('.source-status');
  if (!note) { note = element('div', '', 'source-status'); note.setAttribute('aria-live', 'polite'); column.querySelector('.site-title').after(note); }
  const hasPreviousData = successfulSources.has(source);
  note.textContent = `${sources[source]} ${hasPreviousData ? '다시 확인 중…' : '연결 중…'}`;
  // Preserve the previous list while waiting for a manual refresh.
  if (!hasPreviousData) Object.values(lists).forEach(list => list.replaceChildren(element('li', '로딩 중…', 'tier-item')));
  try {
    const response = await fetch(`/api/${source}`, { signal: AbortSignal.timeout(55000), cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '데이터를 불러오지 못했습니다.');
    if (!Array.isArray(data.comps)) throw new Error('잘못된 데이터 응답입니다.');
    note.textContent = `${data.set}${data.patch ? ` · 패치 ${data.patch}` : ''} · ${data.comps.length}개 덱 수집 · ${displayTiers.join('/')} 각각 최대 10개 표시 · ${new Date(data.fetchedAt).toLocaleString('ko-KR')}\n${data.tierNote}`;
    displayTiers.forEach(tier => {
      const comps = data.comps.filter(comp => comp.tier === tier).slice(0, 10);
      const list = lists[tier];
      const hideTier = (tier === 'SS' || tier === 'S') && comps.length === 0;
      list.replaceChildren(...(hideTier ? [] : comps.length ? comps.map(comp => card(comp, source)) : [element('li', '해당 티어의 덱이 없습니다.', 'tier-item')]));
      list.parentElement.hidden = hideTier;
    });
    successfulSources.add(source);
    return { source, ok: true };
  } catch (error) {
    note.textContent = `불러오기 실패: ${error.message}`;
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', refreshComps); note.append(retry);
    // If only one source fails, do not discard the previously visible decks.
    if (!hasPreviousData) Object.values(lists).forEach(list => list.replaceChildren(element('li', '원본 연결을 확인한 뒤 다시 시도하세요.', 'tier-item')));
    return { source, ok: false };
  }
}

async function refreshComps() {
  if (refreshingComps) return;
  refreshingComps = true;
  compsRefreshButton.disabled = true;
  compsRefreshButton.setAttribute('aria-busy', 'true');
  compsRefreshTime.textContent = '마지막 확인: 확인 중…';
  try {
    const results = await Promise.all(Object.keys(sources).map(load));
    const succeeded = results.filter(result => result.ok).length;
    const checkedAt = new Date().toLocaleString('ko-KR');
    compsRefreshTime.textContent = `마지막 확인: ${checkedAt} · ${succeeded}/${results.length}개 사이트 성공`;
  } catch (error) {
    // Unexpected UI errors are visible and do not leave the refresh button locked.
    compsRefreshTime.textContent = `새로고침 실패: ${error.message}`;
  } finally {
    refreshingComps = false;
    compsRefreshButton.disabled = false;
    compsRefreshButton.removeAttribute('aria-busy');
  }
}
compsRefreshButton.addEventListener('click', refreshComps);
refreshComps();

function portrait(src, name, size = 40) {
  const img = element('img');
  img.src = src; img.alt = name; img.loading = 'lazy'; img.width = size; img.height = size;
  img.addEventListener('error', () => { img.hidden = true; });
  return img;
}
// Rank within the tab, not the raw value, so one extreme item cannot flatten the colors.
// Hue runs blue (lowest) - green - yellow - red (highest).
// Values that read the same on screen must share a color.
function shownStrength(value) { return Number(value.toFixed(2)); }
function strengthHue(value, sorted) {
  const steps = [...new Set(sorted)];
  const rank = steps.length > 1 ? steps.indexOf(shownStrength(value)) / (steps.length - 1) : 1;
  return Math.round(215 - 210 * rank);
}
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
    const strengths = Object.values(itemData.tabs[type]).flat().flatMap(row => row.comps.map(comp => comp.strength)).filter(Number.isFinite).map(shownStrength).sort((a, b) => a - b);
    if (strengths.length) {
      const legend = element('div', '', 'strength-legend');
      const bar = element('i'); bar.setAttribute('aria-hidden', 'true');
      legend.append(element('span', `강도 낮음 ${strengths[0].toFixed(2)}`), bar, element('span', `높음 ${strengths.at(-1).toFixed(2)}`));
      itemPanel.append(legend);
    }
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
          recommendation.append(element('span', `${comp.name} · ${comp.carrier}`, 'recommendation-name'));
          if (Number.isFinite(comp.strength)) {
            const badge = element('span', `강도 ${comp.strength.toFixed(2)}`, 'strength');
            badge.style.setProperty('--hue', strengthHue(comp.strength, strengths));
            recommendation.append(badge);
          }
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
const winsContent = document.getElementById('recent-wins-content');
const winsRefreshButton = document.getElementById('wins-refresh-btn');
const winsRefreshTime = document.getElementById('wins-refresh-time');
let winsData, winsRequest, winsCheckedAt;
async function showRecentWins(refresh = false) {
  // Keep a single request in flight, including during quick tab switches.
  if (winsRequest) return;
  const previousData = winsData;
  if (refresh) winsData = null;
  if (!winsData) {
    winsRefreshButton.disabled = true;
    winsRefreshButton.setAttribute('aria-busy', 'true');
    winsRefreshTime.textContent = '마지막 확인: 확인 중…';
    if (!previousData) winsContent.replaceChildren(element('p', '전체 지역의 최근 우승 기록 200개를 분석하는 중…', 'source-status'));
  }
  try {
    if (!winsData) {
      winsRequest = fetch('/api/recent-wins', { signal: AbortSignal.timeout(55000), cache: 'no-store' }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '불러오기 실패');
        if (!Array.isArray(data.comps)) throw new Error('잘못된 우승 덱 응답입니다.');
        return data;
      });
      winsData = await winsRequest;
      winsCheckedAt = new Date().toLocaleString('ko-KR');
    }
    if (location.hash !== '#recent-wins') return;
    const link = element('a', '롤체지지 최근 1위 덱 ↗', 'source-link');
    link.href = 'https://lolchess.gg/recent-win-decks'; link.target = '_blank'; link.rel = 'noopener noreferrer';
    winsContent.replaceChildren(link,
      element('p', `전체 ${winsData.regionCount}개 지역 · 최근 우승 ${winsData.sampleSize}경기 분석 · ${new Date(winsData.oldestAt).toLocaleString('ko-KR')} ~ ${new Date(winsData.newestAt).toLocaleString('ko-KR')}`, 'source-status'),
      element('p', winsData.method, 'source-status'),
      element('p', '롤체지지가 공개한 상위 랭크 우승 기록 기준입니다. 비율은 우승 표본 내 점유율이며 전체 게임 승률이 아닙니다. 그룹별 최신 우승 덱을 대표 구성으로 표시합니다.', 'source-status'),
      element('p', `수집 ${new Date(winsData.fetchedAt).toLocaleString('ko-KR')} · 5분 캐시`, 'source-status'));
    if (winsData.warning) winsContent.append(element('p', winsData.warning, 'source-status'));
    const list = element('ol', '', 'tier-list');
    winsData.comps.forEach(comp => {
      const row = card(comp);
      row.prepend(element('p', `1등 ${comp.wins}회 · 표본의 ${(comp.sampleShare * 100).toFixed(1)}%`, 'win-count'));
      row.append(element('p', `공통 ${comp.coreUnits.length}종: ${comp.coreUnits.map(u => u.name).join(' · ')} · ${comp.set}`, 'comp-note'));
      list.append(row);
    });
    winsContent.append(list);
    if (winsData.comps.length < 5) winsContent.append(element('p', `6종 이상 겹치는 우승 기록이 2개 이상인 그룹은 ${winsData.comps.length}개입니다.`, 'source-status'));
    winsRefreshTime.textContent = `마지막 확인: ${winsCheckedAt} · 5분 캐시`;
  } catch (error) {
    if (previousData && refresh) winsData = previousData;
    winsRefreshTime.textContent = `마지막 확인: ${winsCheckedAt || '없음'} · 새로고침 실패`;
    if (location.hash !== '#recent-wins') return;
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', () => showRecentWins(true));
    const message = element('p', `불러오기 실패: ${error.message}${previousData ? ' · 이전 결과를 유지합니다.' : ''}`, 'source-status');
    if (previousData) winsContent.prepend(message, retry);
    else winsContent.replaceChildren(message, retry);
  } finally {
    winsRequest = null;
    winsRefreshButton.disabled = false;
    winsRefreshButton.removeAttribute('aria-busy');
  }
}
winsRefreshButton.addEventListener('click', () => showRecentWins(true));
function navigate() {
  const [name, payload] = location.hash.slice(1).split(/\/(.*)/s);
  const view = ['artifacts', 'emblems', 'recent-wins', 'units', 'builder'].includes(name) ? name : 'comps';
  document.getElementById('comps-view').hidden = view !== 'comps';
  itemPanel.hidden = !['artifacts', 'emblems'].includes(view);
  winsPanel.hidden = view !== 'recent-wins';
  for (const tool of ['units', 'builder']) document.getElementById(`${tool}-view`).hidden = view !== tool;
  document.querySelectorAll('[data-view]').forEach(link => {
    const active = link.dataset.view === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  if (view === 'recent-wins') showRecentWins();
  else if (view === 'units' || view === 'builder') showTool(view, payload);
  else if (view !== 'comps') showItems(view);
}
// Tool pages load on first use so the decklist stays light.
async function showTool(view, payload) {
  try {
    if (view === 'units') (await import('./units.js')).showUnits();
    else (await import('./builder.js')).showBuilder(payload);
  } catch (error) {
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', () => window.location.reload());
    document.getElementById(`${view}-view`).replaceChildren(element('p', `화면을 불러오지 못했습니다: ${error.message}`, 'source-status'), retry);
  }
}
window.addEventListener('hashchange', navigate);
navigate();
