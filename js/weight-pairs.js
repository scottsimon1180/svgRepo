/* Read-only review. Earlier duplicate decisions take precedence over the visual queues. */
(() => {
  const $ = s => document.querySelector(s);
  const category = $('#category'), collection = $('#collection'), search = $('input'), size = $('#size');
  const groups = {
    fixed: ['Proposed weights', 'Try one tile with Regular and Heavier. Both versions are fixed drawings. The original names would remain searchable.'],
    width: ['Stroke widths only', 'The paths and positions match. Keep custom weights available and preserve each source version.'],
    ion: ['Ionicons close matches', 'Each Outline has live strokes. Compare how the default version handles the same design before grouping them.'],
    loose: ['Other Ionicons', 'These drawings also resemble weight changes. Look for shifts in spacing, endpoints and corners.'],
    brand: ['Brand examples', 'Keep the source labels. Several Remix Fill logos have less ink than Line.'],
    detail: ['Detail checks', 'Check openings, proportions and individual parts before treating either drawing as a weight.'],
    named: ['Named weights', 'Material already names these Bold or Thick. Use the supplied labels wherever the design matches.'],
    label: ['Other label checks', 'A label may refer to a state, an object or a redesign. For example, battery.medium describes charge.'],
    sharp: ['Sharp styles', 'Keep the corners and endpoints of the Sharp design available as a style.'],
    grouped: ['Already grouped', 'These pairs share a tile under earlier duplicate decisions.'],
    wide: ['Wider scan', 'The earlier wider review kept these pairs separate.'],
    other: ['Other comparisons', 'The remaining pairs include interior fills, different silhouettes and redraws.'],
    all: ['All comparisons', 'Search either filename or choose a collection to narrow the list.']
  };
  const notes = {
    'B/pause': 'The two bars widen from 1 to 3 units on a 16-unit canvas.',
    'R/bar.chart.line': 'The bars widen from 2 to 4 units. Their heights stay the same.',
    'R/bar.chart.horizontal.line': 'Each bar doubles in thickness while keeping its length.',
    'R/line.chart.line': 'Only the trend line thickens. The axes stay the same.',
    'R/more.line': 'The dot diameter grows from 3 to 4 units.',
    'R/more.2.line': 'The dot diameter grows from 3 to 4 units.',
    'R/rss.line': 'The two arcs widen from 2 to 3 units.',
    'R/wifi.line': 'The bands get thicker and the gaps narrow.',
    'R/wifi.off.line': 'The bands thicken. The bottom wedge stays the same size.',
    'T/biohazard': 'The center opening closes.',
    'T/list': 'The bullets grow while the lines get thinner.',
    'I/list.outline': 'The lines grow from 32 to 48 source units. The bullets stay the same.',
    'I/chevron.expand.outline': 'Both chevrons use the same paths at widths 32 and 48.',
    'I/code.download.outline': 'The same centerlines use widths 32 and 42.',
    'I/code.working.outline': 'The heavier version adds strokes around the dots.',
    'I/bluetooth.outline': 'Both triangles stay open. The default version is fixed.'
  };
  const root = '../SVG%20Collections%20%5BOFFICIAL%5D/';
  const raw = root + '_GitHub%20-%20RAW%20Originals/';
  const label = k => weightFolders[k].split(' [OFFICIAL]')[0].trim();
  const pairs = weightComparisons.map(([key,a,b,group,ink,left,right]) =>
    ({key,a,b,group,ink,left,right}));
  const collectionPairs = () => pairs.filter(r => !collection.value || r.key === collection.value);
  collection.add(new Option('All collections',''));
  for(const k of Object.keys(weightFolders)) collection.add(new Option(label(k),k));
  function menu(value) {
    const list = collectionPairs();
    category.replaceChildren();
    for (const [id,[title]] of Object.entries(groups)) {
      const count = id==='all' ? list.length : list.filter(r=>r.group===id).length;
      if(count) category.add(new Option(title+' · '+count.toLocaleString('en-US'),id));
    }
    category.value = value;
    if(!category.value) category.value = 'all';
  }
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if(text) node.textContent = text;
    if(cls) node.className = cls;
    return node;
  }
  function art(r,original) {
    const box = el('div',null,'art'), icons = el('div');
    const heading = original ? 'Originals' : 'Masters';
    for(const [name,path] of [[r.a,r.left],[r.b,r.right]]) {
      const link = el('a'), img = el('img');
      link.href = original ? raw + path.split('/').map(encodeURIComponent).join('/') :
        root + encodeURIComponent(weightFolders[r.key]) + '/' + encodeURIComponent(name) + '.svg';
      link.target = '_blank';
      link.rel = 'noopener';
      link.title = original ? path : name+'.svg';
      img.alt = '';
      img.src = link.href;
      link.append(img);
      name.split('.').forEach((part,i) => {
        if(i) link.append('.',el('wbr'));
        link.append(part);
      });
      icons.append(link);
    }
    box.append(el('b',heading),icons);
    return box;
  }
  function card(r) {
    const row = el('article',null,'row'), info = el('div',null,'label');
    const title = r.key==='R' ? r.a.replace(/\.line$/,'') : r.a.replace(/\.outline$/,'');
    info.append(el('b',label(r.key)),el('h2',title),el('span',groups[r.group][0]),
      el('small','Ink at 24 px '+(r.ink>0?'+':'')+r.ink+'%'));
    const note = notes[r.key+'/'+r.a];
    if(note) info.append(el('small',note));
    row.append(info,art(r,true),art(r,false));
    return row;
  }
  let page = 0;
  const limit = 20;
  function show(index=0) {
    page = index;
    const group = category.value;
    $('#guide').textContent = groups[group][1];
    const query = search.value.trim().toLowerCase().replace(/\.svg$/,'').replace(/[- _]+/g,'.');
    const match = collectionPairs().filter(r => (group==='all'||r.group===group) &&
      (r.a.includes(query)||r.b.includes(query)));
    if(query) {
      const exact = r => r.a===query || r.b===query;
      match.sort((a,b) => Number(exact(b))-Number(exact(a)));
    }
    const start = page*limit;
    $('#pairs').replaceChildren(...match.slice(start,start+limit).map(card));
    $('#prev').disabled = page===0;
    $('#next').disabled = start+limit>=match.length;
    $('#count').textContent = (match.length>limit ? (start+1)+'–'+Math.min(start+limit,match.length)+' of ' : '') +
      match.length.toLocaleString('en-US') + (match.length===1?' pair':' pairs');
  }
  function openGroup() {
    collection.value = search.value = '';
    const id = location.hash.slice(1);
    menu(Object.hasOwn(groups,id) ? id : 'fixed');
    show();
  }
  window.addEventListener('hashchange',openGroup);
  collection.onchange = () => { menu('all'); show(); };
  category.onchange = () => { search.value=''; show(); };
  search.oninput = () => { category.value='all'; show(); };
  size.onchange = () => document.documentElement.style.setProperty('--side',size.value+'px');
  $('#prev').onclick = () => { show(page-1); $('#tools').scrollIntoView(); };
  $('#next').onclick = () => { show(page+1); $('#tools').scrollIntoView(); };
  size.onchange();
  openGroup();
})();
