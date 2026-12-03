// Pure team builder rules: no DOM, shared by the page and the tests.
export const ROWS = 4, COLS = 7, SLOTS = ROWS * COLS, MAX_ITEMS = 3;
const COLUMN_ORDER = [3, 2, 4, 1, 5, 0, 6];

export const emptyBoard = () => Array(SLOTS).fill(null);

export function indexCatalog(catalog) {
  const units = new Map(), byCode = new Map();
  for (const unit of catalog.units) {
    for (const id of [unit.id, ...(unit.aliases || [])]) if (!units.has(id)) units.set(id, unit);
    byCode.set(unit.code, unit);
  }
  return { set: catalog.set, units, byCode, items: new Map(catalog.items.map(i => [i.id, i])), traits: new Map(catalog.traits.map(t => [t.id, t])) };
}

// Short range units fill from the front row (top), others from the back row.
export function firstFreeSlot(board, range = 1) {
  const rows = range <= 1 ? [0, 1, 2, 3] : [3, 2, 1, 0];
  for (const row of rows) for (const col of COLUMN_ORDER) if (!board[row * COLS + col]) return row * COLS + col;
  return -1;
}

export function cleanItems(ids, unit, index) {
  const result = [];
  for (const id of ids || []) {
    const item = index.items.get(id);
    if (!item || result.length >= MAX_ITEMS) continue;
    // A unit cannot hold an emblem of a trait it already has.
    if (item.trait && (unit.traits.includes(item.trait) || result.some(r => index.items.get(r).trait === item.trait))) continue;
    result.push(item.id);
  }
  return result;
}

export function makePiece(id, index, star = 1, items = []) {
  const unit = index.units.get(id);
  return unit ? { id: unit.id, star: [1, 2, 3].includes(star) ? star : 1, items: cleanItems(items, unit, index) } : null;
}

export function countTraits(board, index) {
  const members = new Map();
  for (const piece of board) {
    if (!piece) continue;
    const unit = index.units.get(piece.id);
    for (const trait of unit.traits) add(trait, unit.id);
    for (const id of piece.items) if (index.items.get(id)?.trait) add(index.items.get(id).trait, unit.id);
  }
  // Copies of one unit count once.
  function add(trait, unit) { if (!members.has(trait)) members.set(trait, new Set()); members.get(trait).add(unit); }
  return [...members].filter(([id]) => index.traits.has(id)).map(([id, set]) => {
    const trait = index.traits.get(id), count = set.size;
    const reached = trait.breakpoints.filter(b => count >= b.min);
    return { id, name: trait.name, unique: trait.unique, count, breakpoints: trait.breakpoints, style: reached.at(-1)?.style || 0, reached: reached.length,
      next: trait.breakpoints.find(b => count < b.min)?.min || null };
  }).sort((a, b) => (b.reached > 0) - (a.reached > 0) || a.unique - b.unique || b.style - a.style || b.count - a.count || a.name.localeCompare(b.name, 'ko'));
}

export function teamCode(board, index) {
  const codes = board.filter(Boolean).map(p => index.units.get(p.id).code);
  if (!codes.length) return { code: null, reason: '유닛을 먼저 배치하세요.' };
  if (codes.length > 10) return { code: null, reason: '팀코드는 유닛 10개까지만 지원합니다.' };
  if (codes.some(c => c.length !== codes[0].length)) return { code: null, reason: '유닛 코드를 확인할 수 없습니다.' };
  const width = codes[0].length;
  return { code: (width === 3 ? '02' : '01') + codes.join('') + '0'.repeat((10 - codes.length) * width) + index.set, reason: null };
}

export function boardFromTeamCode(text, index) {
  const match = /^(0[12])([0-9a-f]+)(TFTSet\w+)$/i.exec(String(text).trim());
  if (!match) throw new Error('팀코드 형식이 아닙니다.');
  if (match[3].toLowerCase() !== index.set.toLowerCase()) throw new Error(`다른 시즌의 팀코드입니다. 현재 시즌: ${index.set}`);
  const width = match[1] === '02' ? 3 : 2;
  if (match[2].length !== width * 10) throw new Error('팀코드 길이가 맞지 않습니다.');
  const codes = match[2].toLowerCase().match(new RegExp(`.{${width}}`, 'g')).filter(c => !/^0+$/.test(c));
  if (!codes.length) throw new Error('팀코드에 유닛이 없습니다.');
  const units = codes.map(c => index.byCode.get(c));
  if (units.some(u => !u)) throw new Error('알 수 없는 유닛이 있는 팀코드입니다.');
  return placePieces(units.map(u => ({ id: u.id })), index).board;
}

// Pieces without a valid slot are placed automatically; unknown units are reported.
export function placePieces(pieces, index) {
  const board = emptyBoard(), skipped = [], waiting = [];
  for (const entry of pieces) {
    const piece = makePiece(entry.id, index, entry.star, entry.items);
    if (!piece) { skipped.push(entry.id); continue; }
    if (Number.isInteger(entry.slot) && entry.slot >= 0 && entry.slot < SLOTS && !board[entry.slot]) board[entry.slot] = piece;
    else waiting.push(piece);
  }
  for (const piece of waiting) {
    const slot = firstFreeSlot(board, index.units.get(piece.id).range);
    if (slot < 0) skipped.push(piece.id); else board[slot] = piece;
  }
  return { board, skipped };
}

// unit:slot:star:item,item;... - slot is empty when the piece should be auto placed.
export function encodePieces(pieces) {
  return pieces.map(p => [p.id, p.slot ?? '', p.star || 1, (p.items || []).join(',')].map(v => encodeURIComponent(v)).join(':')).join(';');
}
export const boardPieces = board => board.flatMap((p, slot) => p ? [{ ...p, slot }] : []);

export function decodePieces(text) {
  return String(text).split(';').slice(0, SLOTS).flatMap(part => {
    try {
      const [id, slot, star, items] = part.split(':').map(decodeURIComponent);
      return id ? [{ id, slot: /^\d+$/.test(slot) ? Number(slot) : undefined, star: Number(star), items: (items || '').split(',').filter(Boolean) }] : [];
    } catch { return []; }
  });
}
