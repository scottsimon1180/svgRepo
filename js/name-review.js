/* Standalone planning review. There is no connection to live app state. */
(() => {
  const $ = id => document.getElementById(id);
  const queue = $('queue'), collection = $('collection'), search = document.querySelector('input');
  const root = '../SVG%20Collections%20%5BOFFICIAL%5D/';
  const nameOf = k => reviewFolders[k].replace(/\s+\[OFFICIAL\]$/, '');
  const labels = {
    focus:'Batch 1 · Proposals', shared:'Shared drawings', style:'Style changes',
    number:'Numbered names', approved:'Approved names', weight:'Approved weights',
    keep:'Other names', blank:'Blank placeholder', shadow:'Alias conflicts', all:'All tiles'
  };
  const guides = {
    focus:'Review these names together. Flag any exceptions, then save the list to share your choices. Select a drawing to open its SVG.',
    shared:'Grouping is approved. These display names still need review. Open Sources to compare the drawings sharing each tile.',
    style:'These suggestions apply the base and .fill rule to master names. Verify that the artwork supports the style.',
    number:'Keep distinct series numbers. Check whether the digits describe a quantity, a technical term or a visual alternative.',
    approved:'These names come from earlier decisions. Original spellings and filenames remain available.',
    weight:'Each tile has either supplied weight choices or an adjustable stroke. Expand Sources to see the individual drawings.',
    keep:'These entries retain their current names for now. Flag any mismatches you notice.',
    blank:'This is the only master with no visible artwork. Its source is also blank.',
    shadow:'The proposed name is also a master name for a different tile. An exact display name takes priority in search.',
    all:'Search by display name, master or upstream filename. Open Sources to compare every version of a drawing.'
  };
  const reasons = {
    shared:'One tile is approved. Keep the other names searchable.',
    style:'Use the base name for the regular style and place .fill last for a filled style.',
    keep:'Retain the current name pending visual review.',
    number:'Preserve numbering for design alternatives and meaningful sequences.'
  };
  const format = n => n.toLocaleString('en-US');
  const path = (k,n) => root + encodeURIComponent(reviewFolders[k]) + '/' + encodeURIComponent(n) + '.svg';
  const original = p => root + '_GitHub%20-%20RAW%20Originals/' + p.split('/').map(encodeURIComponent).join('/');
  const order = ['H',...Object.keys(reviewFolders).filter(k=>k!=='H').sort((a,b)=>nameOf(a).localeCompare(nameOf(b)))];
  const normalize = s => s.trim().toLowerCase().replace(/\.svg$/,'').replace(/[- _]+/g,'.');
  const index = new Map();
  const rows = reviewRows.map(([k,title,batch,drawings,reason,extra]) => {
    const id = k+'/'+drawings[0][0];
    const words = [title,...drawings.flatMap(([n,p])=>[n,normalize(p.split('/').pop())])];
    const r = {k,title,batch,drawings,reason,extra,id,words,serial:extra.serial};
    for(const [n] of drawings) index.set(k+'/'+n,r);
    return r;
  });
  rows.sort((a,b) => order.indexOf(a.k)-order.indexOf(b.k) || (a.serial||Infinity)-(b.serial||Infinity));
  $('summary').textContent = format(index.size)+' masters · '+format(rows.length)+' projected tiles · '+order.length+' collections';
  const matches = (r,key) => key==='all' || (key==='shadow' ? r.extra.shadow : r.batch===key);
  for(const [key,label] of Object.entries(labels)) {
    queue.add(new Option(label+' ('+format(rows.filter(r=>matches(r,key)).length)+')',key));
  }
  collection.add(new Option('All collections',''));
  for(const k of order) collection.add(new Option(nameOf(k),k));
  const storage = 'svg-repo.name-review.flags.v1';
  let flags = new Set();
  try { flags = new Set(JSON.parse(localStorage.getItem(storage)||'[]').filter(id=>index.has(id))); } catch {}
  let flaggedOnly=false, page=0, current=[];
  const limit=24;
  function el(tag,text,cls) {
    const node = document.createElement(tag);
    if(text) node.textContent=text;
    if(cls) node.className=cls;
    return node;
  }
  function imageLink(url,alt,caption,cls) {
    const link=el('a',null,cls), img=el('img');
    link.href=url;
    link.target='_blank';
    link.rel='noopener';
    img.alt=alt;
    img.src=url;
    link.append(img);
    if(caption) link.append(el('span',caption));
    return link;
  }
  function weight(r) {
    const modes = new Set(r.drawings.map(d=>d[2]));
    if(r.batch==='blank') return 'Empty';
    if(modes.has('Regular')) return 'Regular / Heavier';
    if(r.batch==='weight') return 'Adjustable';
    if(modes.size>1) return 'Stroke and fixed';
    return modes.has('Stroke')?'Stroke':'Fixed';
  }
  function style(r) {
    if(r.title.endsWith('.fill')) return 'Fill';
    if(r.title.endsWith('.sharp')) return 'Sharp';
    return 'Base';
  }
  function sources(r) {
    const {drawings,k,extra}=r;
    const section=el('details',null,'sources');
    section.append(el('summary','Sources ('+drawings.length+')'));
    section.addEventListener('toggle',()=>{
      if(!section.open || section.children.length>1) return;
      for(const [n,p,paint,w,h] of drawings) {
        const box=el('div',null,'source'), text=el('div');
        const role = extra.fileOnly?.includes(n)?'Filename lookup only':
          extra.proposedFilenameOnly?.includes(n)?'Proposed filename lookup only':
          n===r.title?'Display name matches master':'Search alias';
        text.append(el('b',n+'.svg'),el('p',role+' · '+(w?paint+' · '+w+' × '+h+' ink units':'Empty')),
          el('p',reviewFolders[k]+'/'+n+'.svg'),el('p',p));
        box.append(imageLink(path(k,n),n,'Master'),imageLink(original(p),p,'Original'),text);
        section.append(box);
      }
    });
    return section;
  }
  function card(r) {
    const {k,title,batch,drawings,extra}=r, first=drawings[0][0];
    const card=el('article'), names=el('div'), explanation=el('div',null,'why');
    const label=r.serial?'Batch 1 · #'+String(r.serial).padStart(2,'0'):labels[batch];
    names.append(el('div',label,'meta'),el('h3',title,'title'),
      el('div','Master · '+first,'before'),el('div',style(r)+' · '+weight(r),'caption'));
    explanation.append(el('p',r.reason||reasons[batch]));
    if(drawings.length>1) explanation.append(el('p','Also grouped · '+drawings.slice(1).map(d=>d[0]).join(', '),'caption'));
    const refs=new Set(extra.compare||[]);
    if(extra.shadow) {
      const other=index.get(k+'/'+extra.shadow);
      explanation.append(el('p','The master named '+extra.shadow+' appears under '+other.title+'.','notice'));
      refs.add(extra.shadow);
    }
    if(refs.size) {
      const strip=el('div',null,'reference');
      for(const n of refs) strip.append(imageLink(path(k,n),'Compare '+n,n));
      explanation.append(strip);
    }
    const flag=el('button',null,'flag');
    const update=()=>{
      const on=flags.has(r.id);
      flag.setAttribute('aria-pressed',String(on));
      flag.textContent=on?'Flagged':'Flag';
      flag.setAttribute('aria-label',flag.textContent+' · '+nameOf(k)+' '+title);
    };
    update();
    flag.onclick=()=>{
      if(flags.has(r.id)) flags.delete(r.id); else flags.add(r.id);
      try { localStorage.setItem(storage,JSON.stringify([...flags])); } catch {}
      update();
      if(flaggedOnly) filter(page); else flagCount();
    };
    card.append(imageLink(path(k,first),'Open '+first,null,'thumb'),names,explanation,flag,sources(r));
    return card;
  }
  function flagCount() {
    $('flagged').textContent=flaggedOnly?'Show batch':'Flagged ('+flags.size+')';
    $('flagged').setAttribute('aria-pressed',String(flaggedOnly));
    $('flagged').disabled=!flaggedOnly && !flags.size;
    $('save').hidden=!flags.size;
  }
  function filter(requested=0) {
    const q=normalize(search.value), batch=queue.value;
    current=rows.filter(r=>flaggedOnly?flags.has(r.id):
      matches(r,batch) && (!collection.value || collection.value===r.k) &&
      (!q || r.words.some(w=>w.includes(q))));
    if(q && !flaggedOnly) current.sort((a,b)=>Number(b.title===q)-Number(a.title===q));
    page=Math.min(requested,Math.max(0,Math.ceil(current.length/limit)-1));
    const start=page*limit, end=Math.min(current.length,start+limit);
    $('guide').textContent=flaggedOnly?'Flagged exceptions across all collections and batches. Save a text copy before clearing browser storage.':guides[batch];
    $('count').textContent=(current.length>limit?(start+1)+'–'+end+' of ':'')+format(current.length)+(current.length===1?' tile':' tiles');
    $('prev').disabled=page===0;
    $('next').disabled=end>=current.length;
    $('more').hidden=$('next').disabled;
    flagCount();
    const frag=document.createDocumentFragment();
    let group,last;
    for(const row of current.slice(start,end)) {
      if(last!==row.k) {
        last=row.k;
        group=el('div',null,'group');
        frag.append(el('h2',nameOf(last)),group);
      }
      group.append(card(row));
    }
    $('list').replaceChildren(frag);
  }
  function go(page) {
    filter(page);
    document.querySelector('.toolbar').scrollIntoView();
  }
  $('save').onclick=()=>{
    const lines=rows.filter(r=>flags.has(r.id)).map(r=>[r.serial||'',nameOf(r.k),r.drawings.map(d=>d[0]).join(', '),r.title].join('\t'));
    const link=el('a');
    link.href=URL.createObjectURL(new Blob(['Batch 1 number\tCollection\tMaster names\tReview name\n'+lines.join('\n')],{type:'text/plain'}));
    link.download='name-review-exceptions.txt';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
  $('prev').onclick=()=>go(page-1);
  $('next').onclick=$('more').onclick=()=>go(page+1);
  $('top').onclick=()=>window.scrollTo(0,0);
  $('flagged').onclick=()=>{ flaggedOnly=!flaggedOnly; filter(); };
  $('size').onchange=()=>document.documentElement.style.setProperty('--size',parseInt($('size').value,10)+'px');
  search.oninput=()=>{ flaggedOnly=false; queue.value='all'; filter(); };
  queue.onchange=()=>{ flaggedOnly=false; search.value=''; filter(); };
  collection.onchange=()=>{ flaggedOnly=false; filter(); };
  function start() {
    const batch=location.hash.slice(1);
    queue.value=Object.hasOwn(labels,batch)?batch:'focus';
    collection.value=search.value='';
    flaggedOnly=false;
    filter();
  }
  window.addEventListener('hashchange',start);
  start();
})();
