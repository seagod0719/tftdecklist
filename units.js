import { element, loadCatalog, pageHero, portrait } from './ui.js';

const hero = () => pageHero('유닛 통계', '순방률은 4등 안에 든 비율입니다. 유닛 이름을 누르면 등수별 비율과 추천 아이템이 열립니다.');
const view = document.getElementById('units-view');
const percent = value => `${(value * 100).toFixed(1)}%`;
const columns = [
  { key: 'avg', label: '평균 등수', ascending: true, text: s => s.avg.toFixed(2) },
  { key: 'top4', label: '순방률', text: s => percent(s.top4) },
  { key: 'win', label: '1등 비율', text: s => percent(s.win) },
  { key: 'pick', label: '사용률', text: s => s.pick === null ? '-' : percent(s.pick) },
  { key: 'total', label: '표본', text: s => s.total.toLocaleString('ko-KR') },
];
const state = { search: '', cost: '', trait: '', sort: 'avg', ascending: true, open: null };

function filterUnits(units, names) {
  const { search, cost, trait, sort, ascending } = state;
  const text = search.trim().toLowerCase();
  return units.filter(u => (!cost || u.cost === Number(cost)) && (!trait || u.traits.includes(trait))
    && (!text || u.name.toLowerCase().includes(text) || u.traits.some(t => names.get(t)?.toLowerCase().includes(text))))
    .sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name, 'ko') * (ascending ? 1 : -1);
      const x = a.stats?.[sort], y = b.stats?.[sort];
      // Units without statistics always stay at the bottom.
      if (!Number.isFinite(x) || !Number.isFinite(y)) return Number.isFinite(y) - Number.isFinite(x);
      return (x - y) * (ascending ? 1 : -1);
    });
}

function select(label, options, key, redraw) {
  const node = element('select');
  node.setAttribute('aria-label', label);
  node.append(...options.map(([value, text]) => { const o = element('option', text); o.value = value; return o; }));
  node.value = state[key];
  node.addEventListener('change', () => { state[key] = node.value; redraw(); });
  return node;
}

function itemIcons(ids, items, size) {
  const box = element('div', '', 'mini-items');
  ids.forEach(id => {
    const item = items.get(id);
    if (!item) return;
    const icon = portrait(item.icon, item.name, size);
    icon.title = item.name; box.append(icon);
  });
  return box;
}

function detailRow(unit, items) {
  const row = element('tr', '', 'detail');
  const cell = element('td'); cell.colSpan = columns.length + 2;
  const grid = element('div', '', 'detail-grid');
  const distribution = element('div');
  distribution.append(element('h4', '등수별 비율'));
  const bars = element('div', '', 'bars');
  const most = Math.max(...unit.stats.places);
  unit.stats.places.forEach((count, i) => {
    const bar = element('div', '', i < 4 ? '' : 'low');
    const fill = element('i'); fill.style.height = `${Math.round(count / most * 70)}px`;
    bar.append(element('span', percent(count / unit.stats.total)), fill, element('span', `${i + 1}등`));
    bars.append(bar);
  });
  distribution.append(bars); grid.append(distribution);
  if (unit.items.length) {
    const box = element('div');
    box.append(element('h4', '추천 아이템 (앞쪽일수록 우선)'), itemIcons(unit.items, items, 34));
    grid.append(box);
  }
  cell.append(grid); row.append(cell);
  return row;
}

export async function showUnits() {
  view.replaceChildren(hero(), element('p', '통계를 불러오는 중…', 'source-status'));
  let data;
  try {
    data = await loadCatalog();
  } catch (error) {
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', showUnits);
    view.replaceChildren(hero(), element('p', `불러오기 실패: ${error.message}`, 'source-status'), retry);
    return;
  }
  const items = new Map(data.items.map(i => [i.id, i]));
  const traitNames = new Map(data.traits.map(t => [t.id, t.name]));
  const head = element('tr'), body = element('tbody');
  const count = element('span', '', 'source-status'); count.setAttribute('aria-live', 'polite');

  function drawHead() {
    head.replaceChildren(...[{ key: 'name', label: '유닛', ascending: true, left: true }, ...columns].map(column => {
      const th = element('th', '', column.left ? 'left' : '');
      const active = state.sort === column.key;
      th.setAttribute('aria-sort', active ? (state.ascending ? 'ascending' : 'descending') : 'none');
      const button = element('button', `${column.label}${active ? (state.ascending ? ' ▲' : ' ▼') : ''}`, 'sort-btn');
      button.addEventListener('click', () => {
        state.ascending = active ? !state.ascending : Boolean(column.ascending);
        state.sort = column.key; drawHead(); drawBody();
        [...head.querySelectorAll('button')].find(b => b.textContent.startsWith(column.label))?.focus();
      });
      th.append(button); return th;
    }), element('th', '추천 아이템', 'left'));
  }
  function drawBody() {
    const rows = filterUnits(data.units, traitNames);
    count.textContent = `${rows.length}개 유닛`;
    body.replaceChildren(...rows.flatMap(unit => {
      const row = element('tr', '', `cost-${unit.cost}`);
      const name = element('td');
      const button = element('button', '', 'row-btn');
      const label = element('span', unit.name);
      label.append(element('small', `${unit.cost}코스트 · ${unit.traits.map(t => traitNames.get(t)).filter(Boolean).join(' · ')}`));
      button.append(portrait(unit.icon, '', 40), label);
      const open = state.open === unit.id && Boolean(unit.stats);
      button.disabled = !unit.stats;
      button.dataset.id = unit.id;
      button.setAttribute('aria-expanded', String(open));
      button.addEventListener('click', () => {
        state.open = open ? null : unit.id; drawBody();
        [...body.querySelectorAll('.row-btn')].find(b => b.dataset.id === unit.id)?.focus();
      });
      name.append(button); row.append(name);
      columns.forEach(c => row.append(element('td', unit.stats ? c.text(unit.stats) : '-')));
      const picks = element('td', '', 'left'); picks.append(itemIcons(unit.items.slice(0, 3), items, 26)); row.append(picks);
      return open ? [row, detailRow(unit, items)] : [row];
    }));
    if (!rows.length) {
      const row = element('tr'), cell = element('td', '조건에 맞는 유닛이 없습니다.');
      cell.colSpan = columns.length + 2; row.append(cell); body.append(row);
    }
  }
  const search = element('input');
  search.type = 'search'; search.placeholder = '유닛·특성 검색'; search.value = state.search;
  search.setAttribute('aria-label', '유닛 또는 특성 검색');
  search.addEventListener('input', () => { state.search = search.value; drawBody(); });
  const costs = [...new Set(data.units.map(u => u.cost))].sort((a, b) => a - b);
  const traitOptions = data.traits.filter(t => !t.unique).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(t => [t.id, t.name]);
  if (!traitOptions.some(([id]) => id === state.trait)) state.trait = '';
  if (!costs.includes(Number(state.cost))) state.cost = '';
  const toolbar = element('div', '', 'toolbar');
  toolbar.append(search, select('코스트', [['', '모든 코스트'], ...costs.map(c => [String(c), `${c}코스트`])], 'cost', drawBody),
    select('특성', [['', '모든 특성'], ...traitOptions], 'trait', drawBody), count);
  const table = element('table', '', 'stats-table'), thead = element('thead'), wrap = element('div', '', 'table-wrap');
  thead.append(head); table.append(thead, body); wrap.append(table);
  drawHead(); drawBody();
  const link = element('a', 'MetaTFT 원본 ↗', 'source-link');
  link.href = 'https://www.metatft.com/units'; link.target = '_blank'; link.rel = 'noopener noreferrer';
  const meta = data.statsError ? [data.set, data.statsError] : [data.set, data.patch && `패치 ${data.patch}`, '최근 3일', '플래티넘 이상 랭크',
    `플레이 기록 ${data.boards.toLocaleString('ko-KR')}개`, data.updatedAt && `원본 갱신 ${new Date(data.updatedAt).toLocaleString('ko-KR')}`];
  view.replaceChildren(hero(), element('p', meta.filter(Boolean).join(' · '), 'source-status'),
    element('p', '추천 아이템은 전체 랭크 기록 기준입니다.', 'source-status'),
    link, toolbar, wrap);
}
