/* The toolbar is an experiment on six slots in the local sample sheet. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const strips = [...document.querySelectorAll(".strip")];
  const keys = ["V:folder", "H:search.01", "I:arrow.up", "O:cloud", "L:heart", "L:settings"];
  const regular = 1.5;
  const cache = new Map();
  let selected = 2;
  let revision = 0;

  function fitted(icon, width) {
    const id = icon.key + "/" + (icon.main ? width : "fixed");
    if (!cache.has(id)) cache.set(id, sampleIcons.fit(icon, width));
    return cache.get(id);
  }

  async function variants(icon, width) {
    const base = await fitted(icon, regular);
    const current = await fitted(icon, width);
    const once = icon.draw(width, base.transform);
    const onceBounds = width === regular || !icon.main ? base.box : await sampleIcons.inkBounds(once);
    return [
      { svg: icon.draw(width), box: current.source },
      { svg: once, box: onceBounds, reference: base.transform },
      { svg: icon.draw(width, current.transform), box: current.box, reference: base.transform }
    ];
  }

  function inspect(icon, versions, width) {
    $("sample").value = icon.key;
    $("collection").textContent = icon.collection;
    $("kind").textContent = icon.kind;
    $("overlay").disabled = !icon.main;
    versions.forEach(({ svg, box, reference }, i) => {
      const figure = $("inspect").children[i];
      const canvas = figure.querySelector(".canvas");
      canvas.replaceChildren(svg.cloneNode(true));
      if (icon.main && $("overlay").checked) {
        const line = icon.draw(.13, reference);
        line.classList.add("trace");
        canvas.append(line);
      }
      const dims = box.width.toFixed(1) + " × " + box.height.toFixed(1);
      figure.querySelector("strong").textContent = "Ink " + dims;
    });
    let note = "At Regular, both fitting methods produce the same artwork. Try Thin or Bold to compare them.";
    if (!icon.main) note = "This sample uses filled shapes. All three versions keep the supplied artwork.";
    else if (width !== regular) note = $("overlay").checked
      ? "Blue marks the path at Regular. Watch the ends and corners as you switch weights."
      : "Fit once keeps the paths in place. Fit each keeps the longest ink dimension near 20.";
    $("note").textContent = note;
  }

  const rows = new Map();
  async function update() {
    const next = ++revision;
    const width = Number(document.querySelector('[name="weight"]:checked').value);
    $("review").setAttribute("aria-busy", "true");
    $("error").textContent = "";
    try {
      const result = [];
      // Work sequentially so a phone only needs one measurement canvas at a time.
      for (const key of keys) {
        const icon = sampleIcons.get(key);
        const id = key + "/" + (icon.main ? width : "fixed");
        if (!rows.has(id)) rows.set(id, variants(icon, width));
        result.push(await rows.get(id));
        if (revision !== next) return;
      }
      result.forEach((versions, index) => {
        const icon = sampleIcons.get(keys[index]);
        versions.forEach(({ svg }, mode) => {
          const tile = strips[mode].children[index];
          if (tile.firstChild !== svg) tile.replaceChildren(svg);
          tile.title = icon.name + " · " + icon.collection;
          tile.setAttribute("aria-label", tile.title);
          tile.setAttribute("aria-pressed", String(selected === index));
        });
      });
      inspect(sampleIcons.get(keys[selected]), result[selected], width);
    } catch (error) {
      if (next === revision) {
        $("error").textContent = "Unable to measure the selected SVG. Reload the page to try again.";
        console.error(error);
      }
    } finally {
      if (next === revision) $("review").setAttribute("aria-busy", "false");
    }
  }

  for (const [code, collection] of Object.entries(weightSamples.collections)) {
    const group = document.createElement("optgroup");
    group.label = collection;
    for (const key of Object.keys(weightSamples.svg).sort()) {
      if (key.startsWith(code + ":")) group.append(new Option(key.slice(2), key));
    }
    $("sample").append(group);
  }
  for (const strip of strips) {
    keys.forEach((key, index) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.onclick = () => { selected = index; update(); };
      strip.append(tile);
    });
  }
  $("sample").onchange = event => {
    const key = event.target.value;
    const existing = keys.indexOf(key);
    if (existing < 0) keys[selected] = key;
    else selected = existing;
    update();
  };
  $("pixels").onchange = event => $("toolbars").style.setProperty("--size", event.target.value + "px");
  $("weights").onchange = $("overlay").onchange = update;
  update();
})();
