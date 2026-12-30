/* Local review only. Load artwork as isolated images from the original files. */
(() => {
  const decisions = duplicateSamples.map(group => duplicateReview.find(row =>
    row.collection === group.collection && row.names.length === group.names.length &&
    row.names.every(name => group.names.includes(name))));
  const search = document.querySelector('input');
  const [collection, reason] = document.querySelectorAll('select');
  const groups = document.querySelector('#groups');
  for (const [select, key] of [[collection, 'collection'], [reason, 'reason']]) {
    for (const value of [...new Set(duplicateSamples.map(row => row[key]))].sort()) {
      select.add(new Option(value === 'Check meaning' ? 'Batches A, B and C' : value, value));
    }
  }
  function element(tag, text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  }
  function card(row, index) {
    const decision = decisions[index];
    const path = name => '../SVG%20Collections%20%5BOFFICIAL%5D/' +
      encodeURIComponent(row.collection) + '/' + encodeURIComponent(name) + '.svg';
    const article = element('article');
    const img = element('img');
    img.alt = row.names[0];
    img.src = path(row.names[0]);
    const origin = element('div');
    origin.append(element('small', row.collection), decision ? 'Batch ' + decision.batch : row.reason);
    const files = element('div');
    files.append(element('small', 'Current files'));
    for (const name of row.names) {
      const link = element('a', name + '.svg');
      if (decision?.filenameOnly === name) link.append(' · Filename only');
      link.href = path(name);
      link.target = '_blank';
      link.rel = 'noopener';
      files.append(link);
    }
    const proposed = element('div');
    if (decision) {
      proposed.append(element('small', 'Approved name'), element('strong', decision.title));
      const link = element('a', 'View decision ›');
      link.href = 'duplicate-review.html?case=' + encodeURIComponent(row.names[0]);
      proposed.append(link);
    } else if (row.proposal) {
      proposed.append(element('small', 'One tile approved · Suggested name'), element('strong', row.proposal));
    } else proposed.append('Needs review');
    article.append(img, origin, files, proposed);
    return article;
  }
  const cards = duplicateSamples.map(card);
  function filter() {
    const input = search.value.trim().toLowerCase();
    const query = input.replace(/\.svg$/, '').replace(/[ _-]+/g, '.');
    let count = 0, files = 0, merged = 0;
    duplicateSamples.forEach((row, i) => {
      const show = (!collection.value || row.collection === collection.value) &&
        (!reason.value || row.reason === reason.value) &&
        [...row.names, decisions[i]?.title || row.proposal || ''].some(name =>
          input.endsWith('.svg') ? name === query : name.includes(query));
      cards[i].hidden = !show;
      if (show) {
        count++;
        files += row.names.length;
        if (decisions[i] || row.proposal) merged++;
      }
    });
    document.querySelector('#summary').textContent =
      [count + (count === 1 ? ' group' : ' groups'), files + ' files', merged + ' approved', (count - merged) + ' unresolved'].join(' · ');
  }
  groups.append(...cards);
  search.oninput = collection.onchange = reason.onchange = filter;
  filter();
})();
