/* Local, read-only review. Artwork stays in isolated <img> elements. */
(() => {
  const batches = [
    ['C', 'Misleading names', 'Use the visible design for the tile. Keep the misleading filename for lookup only and exclude it from Related matches.'],
    ['A', 'Same meaning', 'Use one clear name. Keep other spellings, descriptions and numbers searchable.'],
    ['B', 'Multiple uses', 'Name the drawing once and preserve the different uses as search terms. Shared artwork alone does not make the concepts interchangeable.']
  ];
  const root = '../SVG%20Collections%20%5BOFFICIAL%5D/';
  const raw = root + '_GitHub%20-%20RAW%20Originals/';
  const search = document.querySelector('input');
  const select = document.querySelector('select');
  const buttons = document.querySelectorAll('[data-batch]');
  const shortName = name => name.replace(' [OFFICIAL]', '');
  const path = (row, name) => root + encodeURIComponent(row.collection) + '/' + encodeURIComponent(name) + '.svg';
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function image(row, name) {
    const img = el('img');
    img.src = path(row, name);
    img.alt = name;
    return img;
  }
  function link(url, caption) {
    const anchor = el('a', caption);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    return anchor;
  }
  function clips(row, names, originals) {
    const wrapper = el('div', '', 'clips');
    names.forEach((name, i) => {
      const item = el('div');
      item.append(image(row, name), link(path(row, name), name + '.svg'));
      if (originals) {
        const file = originals[i].split('/');
        const origin = link(raw + file.map(encodeURIComponent).join('/'), 'Original · ' + file.at(-1));
        origin.title = originals[i];
        item.append(origin);
      }
      wrapper.append(item);
    });
    return wrapper;
  }
  function card(row) {
    const article = el('article');
    const label = el('div');
    label.append(el('small', '#' + row.id + ' · ' + shortName(row.collection)),
      el('h3', row.title), el('div', row.names.join(' · '), 'names'));
    const details = el('details');
    details.append(el('summary', row.nearby.length ? 'Compare files and nearby designs' : 'Compare files'));
    details.addEventListener('toggle', () => {
      if (!details.open || details.childElementCount > 1) return;
      details.append(el('small', 'Identical masters'), clips(row, row.names, row.originals));
      if (row.nearby.length) details.append(el('small', 'Other designs for comparison only'), clips(row, row.nearby));
    });
    article.append(image(row, row.names[0]), label, el('div', row.note, 'note'), details);
    return article;
  }
  const groups = batches.map(([id, title, intro]) => {
    const section = el('section');
    const list = el('div', '', 'list');
    const rows = duplicateReview.filter(r => r.batch === id).map(row => {
      const article = card(row);
      list.append(article);
      const terms = [row.title, ...row.names, ...row.originals.map(p => p.split('/').at(-1)), row.note]
        .join(' ').toLowerCase().replace(/[_-]/g, '.');
      return {row, article, terms};
    });
    section.append(el('h2', id + ' · ' + title), el('p', intro), list);
    document.querySelector('#results').append(section);
    return {id, section, rows};
  });
  for (const name of [...new Set(duplicateReview.map(r => r.collection))].sort()) {
    select.add(new Option(shortName(name), name));
  }
  function filter() {
    const batch = location.hash.slice(1);
    const active = groups.some(g => g.id === batch) ? batch : '';
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.batch === active);
    const input = search.value.trim().toLowerCase();
    const query = input.replace(/[_-]/g, '.');
    let count = 0, files = 0;
    for (const group of groups) {
      const before = count;
      for (const {row, article, terms} of group.rows) {
        const match = input.endsWith('.svg') ?
          row.names.some(n => n + '.svg' === input) || row.originals.some(p => p.toLowerCase().endsWith('/' + input)) || row.title + '.svg' === input :
          query.startsWith('#') ? query === '#' + row.id :
          terms.includes(query) || terms.includes(query.replace(/ +/g, '.'));
        const visible = (!active || group.id === active) && (!select.value || row.collection === select.value) && match;
        article.hidden = !visible;
        if (visible) { count++; files += row.names.length; }
      }
      group.section.hidden = count === before;
    }
    document.querySelector('#empty').hidden = count > 0;
    document.querySelector('#summary').textContent = files + ' files → ' + count +
      (count === 1 ? ' approved tile' : ' approved tiles') + ' · ' + (files - count) +
      (files - count === 1 ? ' fewer tile' : ' fewer tiles');
  }
  function refresh() {
    filter();
    window.scrollTo(0, 0);
  }
  for (const b of buttons) b.onclick = () => {
    location.hash = b.dataset.batch;
    refresh();
  };
  search.oninput = select.onchange = refresh;
  window.addEventListener('hashchange', refresh);
  const initial = new URLSearchParams(location.search).get('case');
  const target = duplicateReview.find(row => row.names[0] === initial);
  if (target) search.value = '#' + target.id;
  filter();
})();
