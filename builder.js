import { announce, copyText, element, loadCatalog, portrait } from './ui.js';
import { COLS, MAX_ITEMS, ROWS, boardFromTeamCode, boardPieces, cleanItems, countTraits, decodePieces, emptyBoard, encodePieces, firstFreeSlot, indexCatalog, makePiece, placePieces, teamCode } from './builder-core.js';

const view = document.getElementById('builder-view');
const STORE = 'tft-builder-v1';
const GROUPS = [['recommend', '추천'], ['craft', '일반'], ['emblem', '상징'], ['artifact', '유물'], ['radiant', '찬란한']];
let data, index, board = emptyBoard(), selected = null, history = [], drag = null;
const filter = { search: '', cost: '', trait: '', group: 'recommend' };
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
function addItem(id) {
  const piece = board[selected];
  const items = cleanItems([...piece.items, id], index.units.get(piece.id), index);
  if (items.length === piece.items.length) return announce('같은 특성의 상징은 다시 넣을 수 없습니다.');
  patchPiece(selected, { items });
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
    if (!piece && selected !== null) return move(selected, slot);
    selected = piece && slot !== selected ? slot : null; draw();
  });
  node.addEventListener('keydown', event => {
    if (['Delete', 'Backspace'].includes(event.key) && piece) { event.preventDefault(); remove(slot); }
  });
  node.addEventListener('dragover', event => { if (drag) { event.preventDefault(); node.classList.add('drop'); } });
  node.addEventListener('dragleave', () => node.classList.remove('drop'));
  node.addEventListener('drop', event => {
    event.preventDefault();
    if (!drag) return;
    const source = drag; drag = null;
    if (source.unit) addUnit(source.unit, slot); else move(source.from, slot);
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
    panel.replaceChildren(element('h3', '유닛 설정'), element('p', '배치판의 유닛을 누르면 별 등급과 아이템을 바꿀 수 있습니다. 그 상태로 빈 칸을 누르면 옮겨집니다. 끌어서 옮기거나, 오른쪽 클릭 또는 Delete 키로 뺄 수도 있습니다.', 'source-status'));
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
  const tabs = element('div', '', 'toolbar');
  tabs.append(...GROUPS.map(([group, label]) => {
    const node = button(label, () => { filter.group = group; drawPanel(); });
    node.setAttribute('aria-pressed', String(filter.group === group));
    return node;
  }));
  const picks = element('div', '', 'item-picks');
  const list = filter.group === 'recommend' ? unit.items.map(id => index.items.get(id)).filter(Boolean) : data.items.filter(i => i.group === filter.group);
  picks.append(...list.map(item => {
    const node = element('button', '', 'item-pick');
    node.append(itemIcon(item, node)); node.title = item.name; node.setAttribute('aria-label', item.name);
    node.disabled = piece.items.length >= MAX_ITEMS || Boolean(item.trait && unit.traits.includes(item.trait));
    node.addEventListener('click', () => addItem(item.id));
    return node;
  }));
  panel.replaceChildren(element('h3', unit.name),
    element('p', `${unit.cost}코스트 · ${unit.traits.map(t => index.traits.get(t)?.name).filter(Boolean).join(' · ')}`, 'source-status'),
    stars, element('h4', '아이템 (누르면 빠집니다)'), slots, tabs, list.length ? picks : element('p', '추천 아이템 자료가 없습니다.', 'source-status'));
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
function draw() { drawBoard(); drawTraits(); drawSummary(); drawPanel(); }

function button(label, action) { const node = element('button', label, 'btn'); node.addEventListener('click', action); return node; }
function dropdown(label, options, key) {
  const node = element('select'); node.setAttribute('aria-label', label);
  node.append(...options.map(([value, text]) => { const o = element('option', text); o.value = value; return o; }));
  node.addEventListener('change', () => { filter[key] = node.value; drawPool(); });
  return node;
}
function build() {
  Object.assign(filter, { search: '', cost: '', trait: '' });
  parts.traits = element('section'); parts.board = element('div', '', 'board'); parts.panel = element('section', '', 'panel side');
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
  const grid = element('div', '', 'builder'); grid.append(parts.traits, center, parts.panel);
  view.replaceChildren(element('h2', '팀 빌더'), element('p', `${data.set} · 유닛을 누르거나 끌어서 배치하세요. 맨 윗줄이 앞줄입니다. 배치는 이 브라우저에 자동 저장됩니다.`, 'source-status'), actions, grid);
  drawPool(); draw();
}

export async function showBuilder(payload) {
  view.replaceChildren(element('h2', '팀 빌더'), element('p', '유닛 정보를 불러오는 중…', 'source-status'));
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
    view.replaceChildren(element('h2', '팀 빌더'), element('p', `불러오기 실패: ${error.message}`, 'source-status'), retry);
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
