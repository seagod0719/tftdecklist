export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function portrait(src, name, size = 40) {
  const img = element('img');
  img.src = src; img.alt = name; img.loading = 'lazy'; img.width = size; img.height = size;
  img.addEventListener('error', () => { img.hidden = true; });
  return img;
}
export function pageHero(title, description) {
  const hero = element('header', '', 'page-hero'), box = element('div');
  box.append(element('p', 'TFT TOOLS', 'eyebrow'), element('h2', title), element('p', description, 'page-description'));
  hero.append(box);
  return hero;
}
const status = document.getElementById('copy-status');
let statusTimer;
export function announce(message) {
  status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = ''; }, 4000);
}
export async function copyText(text, message) {
  try { await navigator.clipboard.writeText(text); announce(message); return true; }
  catch { announce('클립보드 접근이 제한되었습니다. 브라우저의 클립보드 권한을 확인해주세요.'); return false; }
}
let catalog, request;
export async function loadCatalog() {
  if (catalog && Date.now() - Date.parse(catalog.fetchedAt) < 900000) return catalog;
  request ||= fetch('/api/catalog', { signal: AbortSignal.timeout(40000) }).then(async response => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '불러오기 실패');
    if (!Array.isArray(data.units)) throw new Error('잘못된 데이터 응답입니다.');
    return data;
  }).finally(() => { request = null; });
  catalog = await request;
  return catalog;
}
