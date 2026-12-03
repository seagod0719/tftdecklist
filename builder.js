import { announce, copyText, element, loadCatalog, pageHero, portrait } from './ui.js';
import { COLS, MAX_ITEMS, ROWS, boardFromTeamCode, boardPieces, cleanItems, countTraits, decodePieces, emptyBoard, encodePieces, firstFreeSlot, indexCatalog, makePiece, placePieces, teamCode } from './builder-core.js';

const hero = () => pageHero('팀 빌더', '유닛과 아이템을 누르거나 끌어서 넣으세요. 맨 윗줄이 앞줄입니다. 배치는 이 브라우저에 자동 저장됩니다.');
const view = document.getElementById('builder-view');
const STORE = 'tft-builder-v1';
const GROUPS = [['recommend', '추천'], ['craft', '일반'], ['emblem', '상징'], ['artifact', '유물'], ['radiant', '찬란한']];
let data, index, board = emptyBoard(), selected = null, held = null, history = [], drag = null;
const filter = { search: '', cost: '', trait: '', group: 'craft', item: '' };
const parts = {};

function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ set: index.set, pieces: encodePieces(boardPieces(board)) })); } catch { /* storage may be blocked */ }
}
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved?.set === index.set) return placePieces(decodePieces(saved.pieces), index).board;
  } catch { /* ignore broken or blocked storage */ }
  return emptyBoard();
}
function change(next, select = selected) {
  history = [...history, board].slice(-50);
  board = next; selected = select !== null && board[select] ? select : null;
  save(); draw();
}
function patchPiece(slot, values) { change(board.map((p, i) => i === slot ? { ...p, ...values } : p), slot); }
function addUnit(id, slot = firstFreeSlot(board, index.units.get(id).range)) {
  if (slot < 0) return announce('배치판이 가득 찼습니다.');
  change(board.map((p, i) => i === slot ? makePiece(id, index) : p), slot);
}
function move(from, to) {
  if (from === to) return;
  const next = [...board];
  [next[from], next[to]] = [next[to], next[from]];
  change(next, to);
}
function remove(slot) { change(board.map((p, i) => i === slot ? null : p), null); }
function equip(slot, id) {
  const piece = board[slot], item = index.items.get(id);
  if (!piece) return announce('아이템은 유닛이 있는 칸에 놓으세요.');
  const unit = index.units.get(piece.id);
  const items = cleanItems([...piece.items, id], unit, index);
  if (items.length === piece.items.length) {
    return announce(piece.items.length >= MAX_ITEMS ? `${unit.name}의 아이템 칸이 가득 찼습니다.` : `${unit.name}: 이미 그 특성이 있어 넣을 수 없습니다. (${item.name})`);
  }
  held = null;
  // Keep the current selection: dropping on another unit must not redirect the next click.
  change(board.map((p, i) => i === slot ? { ...p, items } : p));
  announce(`${unit.name} 아이템 추가: ${item.name}`);
}
// With a unit selected the item goes straight in; otherwise it waits for a unit.
function pickItem(id) {
  if (selected !== null) return equip(selected, id);
  held = held === id ? null : id;
  if (held) announce(`${index.items.get(id).name}: 넣을 유닛을 누르세요.`);
  draw();
}

function drawBoard() {
  const focused = parts.board.contains(document.activeElement) ? document.activeElement.dataset.slot : null;
  parts.board.replaceChildren(...Array.from({ length: ROWS }, (_, row) => {
    const line = element('div', '', 'board-row');
    line.append(...Array.from({ length: COLS }, (_, col) => hex(row * COLS + col)));
    return line;
  }));
  if (focused) parts.board.querySelector(`[data-slot="${focused}"]`)?.focus();
}
function hex(slot) {
  const piece = board[slot], unit = piece && index.units.get(piece.id);
  const node = element('button', '', `hex${piece ? ` filled cost-${unit.cost}` : ''}${slot === selected ? ' selected' : ''}`);
  node.dataset.slot = slot;
  const place = `${Math.floor(slot / COLS) + 1}줄 ${slot % COLS + 1}칸`;
  node.setAttribute('aria-label', piece ? `${place} ${unit.name} ${piece.star}성` : `${place} 빈 칸`);
  node.setAttribute('aria-pressed', String(slot === selected));
  const face = element('span', '', 'hex-face');
  node.append(face);
  if (piece) {
    face.append(portrait(unit.icon, '', 80));
    const items = element('span', '', 'hex-items');
    piece.items.forEach(id => { const item = index.items.get(id); const icon = portrait(item.icon, item.name, 22); icon.title = item.name; items.append(icon); });
    node.append(element('span', '★'.repeat(piece.star), 'hex-stars'), element('span', unit.name, 'hex-name'), items);
    node.querySelectorAll('img').forEach(img => { img.draggable = false; });
    node.draggable = true;
    node.addEventListener('dragstart', event => { drag = { from: slot }; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', unit.name); });
    node.addEventListener('contextmenu', event => { event.preventDefault(); remove(slot); });
  }
  node.addEventListener('click', () => {
    if (held && piece) return equip(slot, held);
    if (!piece && selected !== null) return move(selected, slot);
    selected = piece && slot !== selected ? slot : null; draw();
  });
  node.addEventListener('keydown', event => {
    if (['Delete', 'Backspace'].includes(event.key) && piece) { event.preventDefault(); remove(slot); }
  });
  node.addEventListener('dragover', event => { if (drag && (!drag.item || piece)) { event.preventDefault(); node.classList.add('drop'); } });
  node.addEventListener('dragleave', () => node.classList.remove('drop'));
  node.addEventListener('drop', event => {
    event.preventDefault();
    if (!drag) return;
    const source = drag; drag = null;
    if (source.item) { node.classList.remove('drop'); equip(slot, source.item); }
    else if (source.unit) addUnit(source.unit, slot); else move(source.from, slot);
  });
  node.addEventListener('dragend', () => { drag = null; });
  return node;
}

function drawTraits() {
  const traits = countTraits(board, index);
  const list = element('ul', '', 'trait-list');
  list.append(...traits.map(trait => {
    const li = element('li', '', `trait${trait.reached ? ` on style-${trait.style}` : ''}`);
    li.append(element('b', String(trait.count)), element('span', trait.name));
    if (!trait.unique) li.append(element('small', trait.breakpoints.map(b => b.min).join(' / ')));
    return li;
  }));
  parts.traits.replaceChildren(element('h3', '시너지'), traits.length ? list : element('p', '유닛을 배치하면 시너지가 표시됩니다.', 'source-status'));
}

function drawSummary() {
  const pieces = board.filter(Boolean), result = teamCode(board, index);
  parts.summary.textContent = `유닛 ${pieces.length}개${result.reason && pieces.length ? ` · ${result.reason}` : ''}`;
  parts.copy.disabled = !result.code; parts.copy.title = result.reason || '';
  parts.share.disabled = parts.clear.disabled = !pieces.length;
  parts.undo.disabled = !history.length;
}

function drawPanel() {
  const panel = parts.panel;
  if (selected === null) {
    panel.replaceChildren(element('h3', '유닛 설정'), element('p', '배치판의 유닛을 누르면 별 등급과 아이템을 바꿀 수 있습니다. 그 상태로 빈 칸을 누르면 옮겨집니다. 오른쪽 클릭이나 Delete 키로 뺄 수 있습니다.', 'source-status'));
    return;
  }
  const slot = selected, piece = board[slot], unit = index.units.get(piece.id);
  const stars = element('div', '', 'toolbar');
  stars.append(...[1, 2, 3].map(star => {
    const node = button('★'.repeat(star), () => patchPiece(slot, { star }));
    node.setAttribute('aria-label', `${star}성`);
    node.setAttribute('aria-pressed', String(piece.star === star));
    return node;
  }), button('빼기', () => remove(slot)));
  const slots = element('div', '', 'slots');
  for (let i = 0; i < MAX_ITEMS; i++) {
    const item = index.items.get(piece.items[i]);
    const node = element('button', '', 'slot');
    if (item) {
      node.append(itemIcon(item, node)); node.title = `${item.name} 빼기`; node.setAttribute('aria-label', node.title);
      node.addEventListener('click', () => patchPiece(slot, { items: piece.items.filter((_, n) => n !== i) }));
    } else { node.disabled = true; node.setAttribute('aria-label', '빈 아이템 칸'); }
    slots.append(node);
  }
  const fill = button('추천 아이템 채우기', () => patchPiece(slot, { items: cleanItems([...piece.items, ...unit.items.filter(id => !piece.items.includes(id))], unit, index) }));
  fill.disabled = piece.items.length >= MAX_ITEMS || !unit.items.length;
  const clear = button('아이템 모두 빼기', () => patchPiece(slot, { items: [] }));
  clear.disabled = !piece.items.length;
  const itemTools = element('div', '', 'toolbar'); itemTools.append(fill, clear);
  panel.replaceChildren(element('h3', unit.name),
    element('p', `${unit.cost}코스트 · ${unit.traits.map(t => index.traits.get(t)?.name).filter(Boolean).join(' · ')}`, 'source-status'),
    stars, element('h4', '아이템 (누르면 빠집니다)'), slots, itemTools);
}

function drawItems() {
  const piece = selected === null ? null : board[selected], unit = piece && index.units.get(piece.id);
  const focused = parts.items.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const scroll = parts.picks.scrollTop, shown = parts.picks.dataset.list;
  // Recommendations belong to a unit, so that tab needs one selected.
  const group = filter.group === 'recommend' && !unit ? 'craft' : filter.group;
  parts.tabs.replaceChildren(...GROUPS.map(([id, label]) => {
    const node = button(label, () => { filter.group = id; filter.item = parts.itemSearch.value = ''; drawItems(); });
    node.dataset.key = `tab-${id}`;
    node.setAttribute('aria-pressed', String(!filter.item.trim() && group === id));
    if (id === 'recommend') { node.disabled = !unit; node.title = unit ? `${unit.name} 추천 아이템` : '유닛을 선택하면 볼 수 있습니다.'; }
    return node;
  }));
  const text = filter.item.trim().toLowerCase();
  const list = text ? data.items.filter(i => i.group !== 'other' && i.name.toLowerCase().includes(text))
    : group === 'recommend' ? unit.items.map(id => index.items.get(id)).filter(Boolean) : data.items.filter(i => i.group === group);
  parts.picks.dataset.list = text || (group === 'recommend' ? unit.id : group);
  parts.picks.replaceChildren(...list.map(item => {
    const node = element('button', '', 'item-pick');
    const icon = itemIcon(item, node); icon.draggable = false;
    node.append(icon); node.title = item.name; node.setAttribute('aria-label', item.name);
    node.dataset.key = item.id;
    node.setAttribute('aria-pressed', String(held === item.id));
    node.draggable = true;
    node.addEventListener('dragstart', event => { drag = { item: item.id }; event.dataTransfer.setData('text/plain', item.name); });
    node.addEventListener('dragend', () => { drag = null; });
    node.addEventListener('click', () => pickItem(item.id));
    return node;
  }));
  if (!list.length) parts.picks.append(element('p', text ? '찾는 아이템이 없습니다.' : '추천 아이템 자료가 없습니다.', 'source-status'));
  parts.picks.scrollTop = shown === parts.picks.dataset.list ? scroll : 0;
  parts.itemHint.textContent = held ? `${index.items.get(held).name}: 넣을 유닛을 누르세요. 다시 누르면 취소됩니다.`
    : unit ? `아이템을 누르면 선택한 유닛(${unit.name})에 들어갑니다.` : '아이템을 유닛 위로 끌어다 놓거나, 아이템을 누른 뒤 유닛을 누르세요.';
  if (focused) [...parts.items.querySelectorAll('[data-key]')].find(n => n.dataset.key === focused)?.focus({ preventScroll: true });
}
function itemIcon(item, holder) {
  const icon = portrait(item.icon, item.name, 40);
  // A few items have no picture; show the name instead.
  icon.addEventListener('error', () => { holder.textContent = item.name; });
  return icon;
}

function drawPool() {
  const text = filter.search.trim().toLowerCase();
  const names = unit => unit.traits.map(t => index.traits.get(t)?.name).filter(Boolean);
  const list = data.units.filter(u => (!filter.cost || u.cost === Number(filter.cost)) && (!filter.trait || u.traits.includes(filter.trait))
    && (!text || [u.name, ...names(u)].some(n => n.toLowerCase().includes(text))))
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'ko'));
  parts.pool.replaceChildren(...list.map(unit => {
    const node = element('button', '', `pool-unit cost-${unit.cost}`);
    const icon = portrait(unit.icon, '', 50); icon.draggable = false;
    node.append(icon, element('span', unit.name));
    node.title = `${unit.cost}코스트 · ${names(unit).join(' · ')}`;
    node.draggable = true;
    node.addEventListener('dragstart', event => { drag = { unit: unit.id }; event.dataTransfer.setData('text/plain', unit.name); });
    node.addEventListener('dragend', () => { drag = null; });
    node.addEventListener('click', () => addUnit(unit.id));
    return node;
  }));
  if (!list.length) parts.pool.append(element('p', '조건에 맞는 유닛이 없습니다.', 'source-status'));
}
function draw() { drawBoard(); drawTraits(); drawSummary(); drawPanel(); drawItems(); }

function button(label, action) { const node = element('button', label, 'btn'); node.addEventListener('click', action); return node; }
function dropdown(label, options, key) {
  const node = element('select'); node.setAttribute('aria-label', label);
  node.append(...options.map(([value, text]) => { const o = element('option', text); o.value = value; return o; }));
  node.addEventListener('change', () => { filter[key] = node.value; drawPool(); });
  return node;
}
function build() {
  Object.assign(filter, { search: '', cost: '', trait: '', item: '' });
  held = null;
  parts.traits = element('section'); parts.board = element('div', '', 'board'); parts.panel = element('section', '', 'panel');
  parts.items = element('section', '', 'panel'); parts.tabs = element('div', '', 'toolbar'); parts.picks = element('div', '', 'item-picks');
  parts.itemHint = element('p', '', 'source-status'); parts.itemHint.setAttribute('aria-live', 'polite');
  parts.itemSearch = element('input'); parts.itemSearch.type = 'search'; parts.itemSearch.placeholder = '아이템 이름 검색'; parts.itemSearch.setAttribute('aria-label', '아이템 이름 검색');
  parts.itemSearch.addEventListener('input', () => { filter.item = parts.itemSearch.value; drawItems(); });
  const itemTools = element('div', '', 'toolbar'); itemTools.append(parts.itemSearch);
  parts.items.append(element('h3', '아이템'), parts.itemHint, itemTools, parts.tabs, parts.picks);
  parts.items.addEventListener('keydown', event => { if (event.key === 'Escape' && held) { held = null; draw(); } });
  const side = element('div', '', 'side'); side.append(parts.panel, parts.items);
  parts.pool = element('div', '', 'pool'); parts.summary = element('p', '', 'source-status'); parts.summary.setAttribute('aria-live', 'polite');
  parts.copy = button('팀코드 복사', () => { const { code } = teamCode(board, index); if (code) copyText(code, '팀코드를 복사했습니다. 게임의 팀 플래너에 붙여넣으세요.'); });
  parts.share = button('공유 링크 복사', () => copyText(`${location.origin}${location.pathname}#builder/${encodePieces(boardPieces(board))}`, '배치·별·아이템이 담긴 공유 링크를 복사했습니다.'));
  parts.undo = button('되돌리기', () => { if (!history.length) return; board = history.at(-1); history = history.slice(0, -1); selected = null; save(); draw(); });
  parts.clear = button('모두 지우기', () => change(emptyBoard(), null));
  const code = element('input'); code.placeholder = '팀코드 붙여넣기'; code.setAttribute('aria-label', '팀코드');
  const load = () => {
    try { change(boardFromTeamCode(code.value, index), null); code.value = ''; announce('팀코드를 불러왔습니다.'); }
    catch (error) { announce(error.message); }
  };
  code.addEventListener('keydown', event => { if (event.key === 'Enter') load(); });
  const actions = element('div', '', 'toolbar');
  actions.append(parts.copy, parts.share, parts.undo, parts.clear, code, button('불러오기', load));
  const search = element('input'); search.type = 'search'; search.placeholder = '유닛·특성 검색'; search.setAttribute('aria-label', '유닛 또는 특성 검색');
  search.addEventListener('input', () => { filter.search = search.value; drawPool(); });
  const costs = [...new Set(data.units.map(u => u.cost))].sort((a, b) => a - b);
  const tools = element('div', '', 'toolbar');
  tools.append(search, dropdown('코스트', [['', '모든 코스트'], ...costs.map(c => [String(c), `${c}코스트`])], 'cost'),
    dropdown('특성', [['', '모든 특성'], ...data.traits.filter(t => !t.unique).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(t => [t.id, t.name])], 'trait'));
  const center = element('section', '', 'center'); center.append(parts.board, parts.summary, tools, parts.pool);
  const grid = element('div', '', 'builder'); grid.append(parts.traits, center, side);
  view.replaceChildren(hero(), element('p', data.set, 'source-status'), actions, grid);
  drawPool(); draw();
}

export async function showBuilder(payload) {
  view.replaceChildren(hero(), element('p', '유닛 정보를 불러오는 중…', 'source-status'));
  try {
    const fresh = await loadCatalog();
    if (fresh !== data) {
      const newSet = data?.set !== fresh.set;
      data = fresh; index = indexCatalog(data);
      if (newSet) { board = restore(); history = []; selected = null; }
    }
  } catch (error) {
    const retry = element('button', '다시 시도', 'retry-btn');
    retry.addEventListener('click', () => showBuilder(payload));
    view.replaceChildren(hero(), element('p', `불러오기 실패: ${error.message}`, 'source-status'), retry);
    return;
  }
  if (payload) {
    const { board: loaded, skipped } = placePieces(decodePieces(payload), index);
    if (loaded.some(Boolean)) {
      if (board.some(Boolean)) history = [...history, board].slice(-50);
      board = loaded; selected = null; save();
      if (skipped.length) announce(`배치할 수 없는 유닛 ${skipped.length}개(소환물 등)는 제외했습니다.`);
    } else announce('이 링크에는 불러올 수 있는 유닛이 없습니다.');
    // Reloading must keep later edits instead of replaying the link.
    if (location.hash.startsWith('#builder/')) window.history.replaceState(null, '', '#builder');
  }
  build();
}
