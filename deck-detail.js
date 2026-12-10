(() => {
  let dialog;
  let opener;
  let pointerDownOnBackdrop = false;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  }
  function safeUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value, location.href);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }
  function photo(value, name, cls, fallback) {
    const holder = el('span', cls);
    const symbol = el('span', 'deck-detail-symbol', fallback);
    symbol.setAttribute('aria-hidden', 'true');
    holder.append(symbol);
    const url = safeUrl(value);
    if (url) {
      const image = el('img');
      image.alt = '';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => image.remove(), { once: true });
      image.src = url;
      holder.append(image);
    }
    if (name) holder.title = name;
    return holder;
  }
  function makeDialog() {
    const root = el('dialog', 'deck-detail');
    root.id = 'deck-detail-dialog';
    root.setAttribute('aria-labelledby', 'deck-detail-heading');
    root.addEventListener('pointerdown', e => { pointerDownOnBackdrop = e.target === root; });
    root.addEventListener('pointercancel', () => { pointerDownOnBackdrop = false; });
    root.addEventListener('click', e => {
      if (e.target === root && pointerDownOnBackdrop) root.close();
      pointerDownOnBackdrop = false;
    });
    root.addEventListener('close', () => {
      if (root.open) return;
      document.documentElement.classList.remove('deck-detail-open');
      const previous = opener;
      opener = null;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    });
    document.body.append(root);
    return root;
  }
  function section(heading, count) {
    const box = el('section', 'deck-detail-section');
    const top = el('div', 'deck-detail-section-head');
    top.append(el('h3', '', heading));
    if (count) top.append(el('span', 'deck-detail-count', count));
    box.append(top);
    return box;
  }
  function unitTile(unit) {
    const name = unit?.name || unit?.id || '알 수 없는 기물';
    const tile = el('li', 'deck-detail-unit');
    tile.append(photo(unit?.icon, name, 'deck-detail-unit-photo', name[0] || '?'),
      el('b', 'deck-detail-unit-name', name));
    const items = Array.isArray(unit?.items) ? unit.items.filter(Boolean) : [];
    if (items.length) {
      const strip = el('ul', 'deck-detail-item-strip');
      strip.setAttribute('aria-label', name + ' 아이템');
      for (const item of items) {
        const itemName = item.name || item.id || '아이템';
        const li = el('li');
        li.append(photo(item.icon, itemName, 'deck-detail-item-photo', '◆'),
          el('span', 'deck-detail-item-name', itemName));
        strip.append(li);
      }
      tile.append(strip);
    }
    return tile;
  }
  function tagSection(title, source) {
    const rows = Array.isArray(source) ? source.filter(Boolean) : [];
    if (!rows.length) return null;
    const box = section(title);
    const tags = el('ul', 'deck-detail-tags');
    for (const tag of rows) {
      const data = typeof tag === 'string' ? { name: tag } : tag;
      const name = data.name || data.label || data.id;
      if (!name) continue;
      const row = el('li');
      if (data.icon) row.append(photo(data.icon, name, 'deck-detail-tag-photo', '◆'));
      row.append(el('span', '', name));
      if (Number.isFinite(data.count)) row.append(el('b', '', data.count));
      tags.append(row);
    }
    if (!tags.children.length) return null;
    box.append(tags);
    return box;
  }
  function open(comp, sourceLabel, trigger = document.activeElement) {
    if (!comp || typeof comp !== 'object') return;
    dialog ||= makeDialog();
    opener = trigger;
    pointerDownOnBackdrop = false;
    const card = el('article', 'deck-detail-panel');
    const head = el('header', 'deck-detail-header');
    const kicker = el('div', 'deck-detail-kicker');
    kicker.append(el('span', 'deck-detail-source', sourceLabel || comp.source || '덱 상세'));
    const detail = comp.detail && typeof comp.detail === 'object' ? comp.detail : {};
    if (comp.tier) kicker.append(el('span', 'deck-detail-tier', comp.tier + ' 티어'));
    if (typeof detail.playstyle === 'string' && detail.playstyle) kicker.append(el('span', 'deck-detail-source', detail.playstyle));
    if (typeof detail.difficulty === 'string' && detail.difficulty) kicker.append(el('span', 'deck-detail-source', '난이도 · ' + detail.difficulty));
    const title = el('h2', '', comp.name || '덱 상세');
    title.id = 'deck-detail-heading';
    title.tabIndex = -1;
    const close = el('button', 'deck-detail-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '덱 상세 닫기');
    close.addEventListener('click', () => dialog.close());
    head.append(kicker, title, close);
    card.append(head);

    const stats = [
      ['평균 등수', comp.avgPlacement, value => value.toFixed(2) + '등'],
      ['1위 비율', comp.winRate, value => value.toFixed(1) + '%'],
      ['TOP 4 비율', comp.topRate, value => value.toFixed(1) + '%'],
      ['표본', detail.sampleSize, value => value.toLocaleString('ko-KR') + '판'],
      ['우승 기록', comp.wins, value => value.toLocaleString('ko-KR') + '회'],
    ].filter(([, value]) => Number.isFinite(value));
    if (stats.length) {
      const dl = el('dl', 'deck-detail-stats');
      for (const [label, value, format] of stats) {
        const stat = el('div', 'deck-detail-stat');
        stat.append(el('dt', '', label), el('dd', '', format(value)));
        dl.append(stat);
      }
      card.append(dl);
    }

    const body = el('div', 'deck-detail-body');
    const units = Array.isArray(comp.units) ? comp.units : [];
    const lineup = section('덱 구성', units.length ? units.length + '기물' : null);
    if (units.length) {
      const grid = el('ul', 'deck-detail-units');
      for (const unit of units) grid.append(unitTile(unit));
      lineup.append(grid);
    } else {
      lineup.append(el('p', 'deck-detail-note', '원본에서 불러온 기물 정보가 없어요.'));
    }
    body.append(lineup);
    for (const [label, tags] of [
      ['시너지', detail.traits || comp.traits], ['추천 증강', comp.augments],
    ]) {
      const box = tagSection(label, tags);
      if (box) body.append(box);
    }
    const description = typeof comp.description === 'string' ? comp.description.trim() : '';
    const notes = (Array.isArray(comp.notes) ? comp.notes : [comp.notes]).filter(note => typeof note === 'string' && note.trim());
    if (description || notes.length) {
      const summary = section('운영 가이드');
      for (const line of [...new Set([description, ...notes].map(note => note.trim()).filter(Boolean))]) {
        summary.append(el('p', 'deck-detail-note', line));
      }
      body.append(summary);
    }
    const tips = Array.isArray(detail.tips) ? detail.tips.filter(tip => typeof tip?.text === 'string' && tip.text.trim()) : [];
    if (tips.length) {
      const guide = section('운영 팁 · 원문 발췌');
      const steps = el('ol', 'deck-detail-steps');
      for (const tip of tips) {
        const step = el('li', 'deck-detail-step');
        if (tip.stage) step.append(el('b', '', tip.stage));
        step.append(el('p', 'deck-detail-note', tip.text));
        steps.append(step);
      }
      guide.append(steps);
      body.append(guide);
    }
    if (comp.omitted?.length) {
      body.append(el('p', 'deck-detail-note', '팀코드에는 일부 소환물이 제외돼요.'));
    }
    card.append(body);
    const url = safeUrl(comp.sourceUrl);
    if (url) {
      const foot = el('footer', 'deck-detail-footer');
      foot.append(el('span', 'deck-detail-note', '덱 정보 출처 · ' + (sourceLabel || comp.source || '원본 사이트')));
      const link = el('a', 'deck-detail-source-link', '원본 사이트 보기 ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      foot.append(link);
      card.append(foot);
    }
    dialog.replaceChildren(card);
    if (!dialog.open) dialog.showModal();
    document.documentElement.classList.add('deck-detail-open');
    card.scrollTop = 0;
    title.focus({ preventScroll: true });
  }
  window.TftDeckDetail = { open };
})();
