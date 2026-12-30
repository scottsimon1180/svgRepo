/* Review only. IDs stay fixed when rows are sorted or filtered. */
(() => {
  const $ = id => document.getElementById(id);
  const search = document.querySelector('input');
  const label = k => reviewFolders[k].replace(/\s+\[OFFICIAL\]$/, '');
  const changed = row => row.previous !== row.name;
  const folders = [...new Set(sharedNames.map(r => r.collection))];
  folders.sort((a,b) => label(a).localeCompare(label(b)));
  for (const k of folders) $('collection').add(new Option(label(k), k));
  const key = 'svg-repo.shared-names.batch2';
  const root = '../SVG%20Collections%20%5BOFFICIAL%5D/';
  const limit = 24;
  let flags = new Set(), onlyFlags = false, page = 0;
  try { flags = new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch {}
  const make = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function card(row) {
    const item = make('article'), info = make('div'), strip = make('div', '', 'reference');
    info.append(make('div','Batch 2 · #'+row.id,'meta'),make('h3',row.name,'title'),
      make('div', changed(row) ? 'Earlier suggestion · '+row.previous : 'Keep suggestion','before'));
    if (row.reason) info.append(make('p',row.reason,'caption'));
    for (const name of row.masters) {
      const a = make('a'), img = make('img');
      a.href = root + encodeURIComponent(reviewFolders[row.collection]) + '/' + encodeURIComponent(name) + '.svg';
      a.target = '_blank';
      a.rel = 'noopener';
      img.src = a.href;
      img.alt = '';
      a.append(img,make('span',name));
      strip.append(a);
    }
    const button = make('button','','flag');
    const update = () => {
      const active = flags.has(row.id);
      button.textContent = active ? 'Flagged' : 'Flag';
      button.setAttribute('aria-label',button.textContent+' #'+row.id+' '+row.name);
      button.setAttribute('aria-pressed',String(active));
    };
    button.onclick = () => {
      if (flags.has(row.id)) flags.delete(row.id); else flags.add(row.id);
      try { localStorage.setItem(key, JSON.stringify([...flags])); } catch {}
      update();
      if (onlyFlags) show(page); else controls();
    };
    update();
    item.append(info,strip,button);
    return item;
  }
  function controls() {
    $('flagged').textContent = onlyFlags ? 'Show batch' : 'Flagged ('+flags.size+')';
    $('flagged').disabled = !onlyFlags && !flags.size;
    $('flagged').setAttribute('aria-pressed',String(onlyFlags));
    $('save').hidden = !flags.size;
  }
  function show(requested = 0) {
    const q = search.value.trim().toLowerCase().replace(/\.svg$/,'').replace(/[- _]+/g,'.');
    const collection = $('collection').value, group = $('queue').value;
    const rows = sharedNames.filter(r => {
      if (onlyFlags) return flags.has(r.id);
      if (collection && r.collection!==collection) return false;
      if (group!=='all' && (group==='change')!==changed(r)) return false;
      if (q.startsWith('#')) return r.id===Number(q.slice(1));
      return [r.name, r.previous, ...r.masters].some(n => n.includes(q));
    }).sort((a,b) => Number(changed(b))-Number(changed(a)) ||
      label(a.collection).localeCompare(label(b.collection)) || a.id-b.id);
    page = Math.min(requested, Math.max(0, Math.ceil(rows.length/limit)-1));
    const start = page*limit, end = Math.min(rows.length,start+limit);
    $('count').textContent = (rows.length>limit ? (start+1)+'–'+end+' of ' : '') +
      rows.length+(rows.length===1?' tile':' tiles');
    $('prev').disabled = page===0;
    $('next').disabled = end===rows.length;
    $('more').hidden = $('next').disabled;
    controls();
    const frag = document.createDocumentFragment();
    let section, previous;
    for (const row of rows.slice(start,end)) {
      const heading = label(row.collection)+(changed(row)?' · Revised':' · Retained');
      if (previous!==heading) {
        section=make('div','','group');
        frag.append(make('h2',heading),section);
        previous=heading;
      }
      section.append(card(row));
    }
    $('list').replaceChildren(frag);
  }
  function move(delta) {
    show(page+delta);
    document.querySelector('.toolbar').scrollIntoView();
  }
  $('next').onclick = $('more').onclick = () => move(1);
  $('prev').onclick = () => move(-1);
  $('top').onclick = () => window.scrollTo(0,0);
  $('flagged').onclick = () => { onlyFlags=!onlyFlags; show(); };
  $('queue').onchange = $('collection').onchange = () => { onlyFlags=false; show(); };
  search.oninput = () => {
    onlyFlags=false;
    if (search.value.startsWith('#')) { $('collection').value=''; $('queue').value='all'; }
    show();
  };
  $('save').onclick = () => {
    const text=sharedNames.filter(r=>flags.has(r.id)).map(r=>
      '#'+r.id+' · '+label(r.collection)+' · '+r.name+' ('+r.masters.join(', ')+')').join('\n');
    const a=make('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
    a.download='batch-2-exceptions.txt';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  show();
})();
