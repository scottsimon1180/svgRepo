/* Standalone review. All edits live in this page's sample objects. */
(async () => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const field = $('input[type=text]');
  const slider = $('input[type=range]');
  const hint = $('#hint');
  const [minus, plus] = document.querySelectorAll('#stepper button');
  const keys = ['O:fingerprint','L:heart','T:bell','H:bedug.02','I:card.outline','L:brain.circuit','I:alert.circle.outline','R:heart.line'];
  const dense = new Set(['O:fingerprint','H:bedug.02','I:card.outline']);
  const names = ['Thin','Light','Regular','Medium','Bold'];
  let active;

  function art(weight, size) {
    const svg = active.icon.draw(weight, active.transform);
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    return svg;
  }

  function update(value, typing = false) {
    const weight = active.weight = Math.min(2.5, Math.max(.5, Math.round(value * 100) / 100));
    if (!typing) field.value = weight;
    field.removeAttribute('aria-invalid');
    hint.className = '';
    hint.textContent = weight > 1.5 && dense.has(active.icon.key)
      ? 'Check the small gaps at your intended size. Heavier strokes can close them.'
      : weight < 1 ? 'Check fine lines at 16 px. Thin strokes can fade at small sizes.'
      : 'Enter 0.5 to 2.5 with up to two decimal places. The − and + buttons adjust by 0.1.';
    slider.value = weight;
    minus.disabled = weight === .5;
    plus.disabled = weight === 2.5;
    $('#reset').disabled = weight === 1.5;
    [...$('#presets').children].forEach((button, i) => button.setAttribute('aria-pressed', weight === (i+1)/2));
    document.querySelectorAll('figure div').forEach(box => box.replaceChildren(art(weight, box.dataset.size)));
  }

  function select(item) {
    active = item;
    const { icon } = item;
    for (const button of $('nav').children) button.setAttribute('aria-pressed', button === item.button);
    $('h2').textContent = icon.name;
    $('#source').textContent = icon.collection + ' · ' + icon.kind;
    $('#controls').hidden = $('#reset').hidden = !icon.main;
    $('#fixed').hidden = !!icon.main;
    $('#presets').replaceChildren();
    if (icon.main) names.forEach((name, i) => {
      const weight = (i+1)/2;
      const button = document.createElement('button');
      const label = document.createElement('small');
      label.textContent = weight;
      button.append(art(weight, 32), name, label);
      button.onclick = () => update(weight);
      $('#presets').append(button);
    });
    update(item.weight);
  }

  function read() {
    const text = field.value.trim().replace(',', '.');
    if (/^\d*\.?\d{0,2}$/.test(text) && Number(text) >= .5 && Number(text) <= 2.5) {
      update(Number(text), true);
      return true;
    }
    field.setAttribute('aria-invalid', 'true');
    hint.className = 'error';
    hint.textContent = 'Use 0.5 to 2.5 with up to two decimal places. Preview stays at ' + active.weight + '.';
    return false;
  }
  field.oninput = read;
  field.onblur = () => update(active.weight);
  field.onkeydown = event => {
    if (event.key === 'Escape') field.blur();
    if (event.key === 'Enter' && read()) field.blur();
    if (['ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      update(active.weight + (event.key === 'ArrowUp' ? .1 : -.1));
    }
  };
  slider.oninput = () => update(Number(slider.value));
  minus.onclick = () => update(active.weight - .1);
  plus.onclick = () => update(active.weight + .1);
  $('#reset').onclick = () => update(1.5);

  for (const size of [96,16,20,24,32]) {
    const figure = document.createElement('figure');
    const box = document.createElement('div');
    box.dataset.size = size;
    const caption = document.createElement('figcaption');
    caption.textContent = size === 96 ? 'Detail' : size + ' px';
    figure.append(box, caption);
    $('#preview').append(figure);
  }
  const items = await Promise.all(keys.map(async key => {
    const icon = sampleIcons.get(key);
    const { transform } = await sampleIcons.fit(icon, 1.5);
    const button = document.createElement('button');
    const item = { icon, transform, button, weight: 1.5 };
    button.title = icon.collection + ' · ' + icon.name;
    button.setAttribute('aria-label', button.title);
    button.append(icon.draw(1.5, transform));
    button.onclick = () => select(item);
    return item;
  }));
  $('nav').append(...items.map(item => item.button));
  select(items[0]);
  $('#loading').hidden = true;
  $('section').hidden = false;
})().catch(error => {
  document.querySelector('#loading').textContent = 'Could not prepare the sample artwork.';
  console.error(error);
});
