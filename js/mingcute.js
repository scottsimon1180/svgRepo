/* Local read-only inspection of the two MingCute style folders. */
(() => {
  const $ = s => document.querySelector(s);
  const category = $('#category'), size = $('#size'), search = $('input');
  const root = '../SVG%20Collections%20%5BOFFICIAL%5D/';
  const raw = root + '_GitHub%20-%20RAW%20Originals/mingcute-icons/assets/svg/core/';
  const master = root + 'MingCute%20%5BOFFICIAL%5D/';
  const groups = {weight:'Likely weights', check:'Check details', possible:'Possible weights',
    bluetooth:'Bluetooth', other:'Other pairs'};
  const notes = {
    bluetooth:'Both triangles close.',
    'a.arrow.down':'The arrow shaft widens from 2 to 3 units.',
    'currency.won.2':'Both bars thicken. The gap narrows.',
    'home.1':'The body of the house fills in.',
    dot:'Resizing makes these dots nearly identical.'
  };
  const examples = ['bluetooth','a.arrow.down','currency.won.2','home.1','add','dot'];
  category.add(new Option('Examples','examples'));
  category.add(new Option('All pairs · 2,263','all'));
  for (const [id,name] of Object.entries(groups)) {
    category.add(new Option(name + ' · ' + mingPairs.filter(r=>r.category===id).length,id));
  }
  const el = (tag,text,cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function artwork(pair, original) {
    const box = el('div',null,'art');
    const heading = original ? 'MingCute original' : 'Your master';
    const icons = el('div');
    for (const style of ['Regular','Filled']) {
      const a = el('a'), img = el('img');
      a.href = original ? raw + style.toLowerCase() + '/' + pair.path.split('/').map(encodeURIComponent).join('/') :
        master + encodeURIComponent(pair.n) + (style==='Filled' ? '.fill.svg' : '.svg');
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = heading + ' · ' + pair.n + ' · ' + style;
      img.alt = heading + ' ' + pair.n;
      img.src = a.href;
      a.append(img,style);
      icons.append(a);
    }
    box.append(el('b',heading),icons);
    return box;
  }
  function card(r) {
    const row = el('article',null,'row');
    const label = el('div',null,'label');
    label.append(el('h2',r.n), el('span',groups[r.category]),
      el('small','Ink at 24 px ' + (r.ink>0 ? '+' : '') + r.ink + '%'));
    if (notes[r.n]) label.append(el('small',notes[r.n]));
    row.append(label,artwork(r,true),artwork(r,false));
    return row;
  }
  let page = 0;
  const limit = 20;
  function show(index) {
    page = index;
    const group = category.value;
    const query = search.value.trim().toLowerCase().replace(/\.svg$/,'').replace(/[- _]+/g,'.').replace(/\.fill(ed)?$/,'');
    const match = group === 'examples' ? examples.map(n=>mingPairs.find(r=>r.n===n)) :
      mingPairs.filter(r=>(group==='all'||r.category===group) && r.n.includes(query));
    const start = page*limit;
    $('#pairs').replaceChildren(...match.slice(start,start+limit).map(card));
    $('#prev').disabled = page===0;
    $('#next').disabled = start+limit >= match.length;
    $('#count').textContent = (match.length>limit ? (start+1)+'–'+Math.min(match.length,start+limit)+' of ' : '') +
      match.length + (match.length===1?' pair':' pairs');
  }
  search.oninput = () => {
    if(category.value==='examples') category.value='all';
    show(0);
  };
  category.onchange = () => {search.value='';show(0);};
  size.onchange = () => document.documentElement.style.setProperty('--side',size.value+'px');
  $('#prev').onclick = () => {show(page-1); $('#tools').scrollIntoView();};
  $('#next').onclick = () => {show(page+1); $('#tools').scrollIntoView();};
  if(Object.hasOwn(groups,location.hash.slice(1))) category.value=location.hash.slice(1);
  size.onchange();
  show(0);
})();
