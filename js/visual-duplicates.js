/* Read-only review. Render isolated local images only for the current page. */
(() => {
  const $ = s => document.querySelector(s);
  const input = $('input');
  const collection = $('#collection');
  const size = $('#size');
  const queues = {
    join: ['Combine', '144 suggested groups would remove 149 extra tiles. Each group would share one tile and retain all source files and search aliases.'],
    context: ['Meaning', 'Very similar drawings with different uses. Check whether a shared tile makes sense before combining them.'],
    inspect: ['Details', 'Check small differences in proportions, corners and line endings. Keep these separate until reviewed.'],
    weight: ['Weights', 'The appearance diverges at different weights or sizes. Keep each version available.'],
    meaning: ['Conflicts', 'Keep distinct letters, numbers and directions separate. A close match may hide a meaningful difference or a mislabeled file.'],
    wide: ['Wider scan', 'Additional screening results outside the close-match set. These have resvg measurements only. Most are design variations.']
  };
  const names = visualCollections.map(c => c.name.replace(/\s*\[OFFICIAL\]$/, ''));
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const pct = n => n === 0 ? '0%' : n < .00001 ? '<0.001%' : +(n * 100).toFixed(3) + '%';
  const src = (r,n) => '../SVG%20Collections%20%5BOFFICIAL%5D/' +
    encodeURIComponent(visualCollections[r.c].name) + '/' + encodeURIComponent(n) + '.svg';
  function img(r, n) {
    const item = el('img');
    item.alt = n;
    item.src = src(r,n);
    return item;
  }
  function table(headings, rows) {
    const t = el('table');
    for (const [i, cells] of [headings, ...rows].entries()) {
      const tr = el('tr');
      for (const value of cells) tr.append(el(i ? 'td' : 'th', value));
      t.append(tr);
    }
    return t;
  }
  function expand(box, r) {
    const links = el('div',null,'compare');
    for (const files of [r.a,r.b]) {
      const part = el('div');
      for (const name of files) {
        const link = el('a',name + '.svg');
        link.href = src(r,name);
        link.target = '_blank';
        link.rel = 'noopener';
        part.append(link);
      }
      links.append(part);
    }
    const masks = el('div',null,'masks');
    const delta = el('div',null,'delta');
    delta.append(img(r,r.a[0]),img(r,r.b[0]));
    masks.append(delta,el('small','Differences at 128 px appear dark.'));
    box.append(links,masks);
    const headings = ['Canvas','resvg'];
    if (r.chrome) headings.push('Chrome');
    box.append(table(headings,[16,20,24,32,96,256].map((n,i) => {
      const cells = [n + ' px', pct(r.scan[i])];
      if (r.chrome) cells.push(pct(r.chrome[i]));
      return cells;
    })));
    if (r.weights?.length) {
      box.append(el('p','Fitted preset comparison · Chrome at 96 px'),
        table(['Thin','Light','Regular','Medium','Bold'],[r.weights.map(pct)]));
    }
    if (r.status === 'meaning' && r.a.includes('rotate.ccw')) {
      box.append(el('p','The names imply opposite turns. Check the actual arrow direction before assigning aliases.'));
    }
  }
  function card(r) {
    const a = el('article');
    const meta = el('div',null,'metaLine');
    meta.append(el('strong',r.group ? 'Group #' + r.group : 'Pair ' + r.number),el('small',names[r.c]));
    const pair = el('div',null,'pair');
    [r.a,r.b].forEach((files,i) => {
      const side = el('figure');
      const art = el('div',null,'artbox');
      art.append(img(r,files[0]));
      side.append(art,el('figcaption',r.titles[i]));
      if (r.kinds) side.append(el('small',r.kinds[i] + (r.widths[i] === 'Fixed' ? '' : ' · ' + r.widths[i])));
      pair.append(side);
    });
    const details = el('details');
    details.append(el('summary','Compare artwork and source files'));
    details.ontoggle = () => { if (details.open && details.childElementCount === 1) expand(details,r); };
    const diff = r.chrome || r.scan;
    const result = diff.every(n=>n===0) ? 'Identical at all six sizes' :
      '96 px · ' + pct(diff[4]) + ' difference';
    a.append(meta,pair,el('small',(r.chrome ? 'Chrome' : 'resvg') + ' · ' + result),details);
    return a;
  }
  const limit = 24;
  let page = 0;
  let active = 'join';
  visualPairs.forEach((p,i)=>p.number=i+1);
  for (const option of size.options) {
    option.value = option.text;
    option.text += ' px';
  }
  names.forEach((name,i)=>collection.add(new Option(name,String(i))));
  const buttons = Object.entries(queues).map(([id,[title]]) => {
    const b = el('button',title);
    b.append(el('span',visualPairs.filter(r=>r.status===id).length.toLocaleString('en-US')));
    b.onclick = () => {
      active = id;
      history.replaceState(null,'','#'+id);
      render(0);
    };
    $('nav').append(b);
    return [id,b];
  });
  function render(index, scroll=true) {
    page = index;
    for (const [id,btn] of buttons) btn.setAttribute('aria-pressed', id === active);
    const query = input.value.toLowerCase().trim().replace(/\.svg$/,'').replace(/[- _]+/g,'.');
    const matches = visualPairs.filter(r=>r.status === active &&
      (!collection.value || +collection.value === r.c) &&
      (query.startsWith('#') ? r.group && '#' + r.group === query :
      [...r.a,...r.b,...r.titles].some(n=>n.includes(query))));
    const start = page * limit;
    const slice = matches.slice(start,start+limit);
    $('#explain').textContent = queues[active][1];
    const groupCount = new Set(matches.map(m=>m.group)).size;
    $('#count').textContent = (matches.length > 1 ? (start+1) + '–' + (start+slice.length) + ' of ' : '') +
      matches.length + (matches.length === 1 ? ' pair' : ' pairs') +
      (active === 'join' ? ' · ' + groupCount + (groupCount === 1 ? ' group' : ' groups') : '');
    for (const container of [$('#topPages'), $('#bottomPages')]) {
      const back = el('button','Previous'), next = el('button','Next');
      back.disabled = !page;
      next.disabled = start+limit>=matches.length;
      back.onclick=()=>render(page-1);
      next.onclick=()=>render(page+1);
      container.replaceChildren(back,next);
    }
    $('#list').replaceChildren(...slice.map(card));
    if(scroll) $('#controls').scrollIntoView();
  }
  function resize() { document.documentElement.style.setProperty('--preview',size.value+'px'); }
  size.onchange=resize;
  resize();
  input.oninput=collection.onchange=()=>render(0);
  if (Object.hasOwn(queues,location.hash.slice(1))) active=location.hash.slice(1);
  input.value = new URLSearchParams(location.search).get('q') || '';
  render(0,false);
})();
