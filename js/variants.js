/* Standalone comparison. Every link between files in this sample is explicit.
   A word in a filename is never enough to infer a variant. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const sections = [...document.querySelectorAll("#catalog section")];
  const files = [];
  const presets = [.5, 1, 1.5, 2, 2.5];
  const explanations = {
    files: "Each source file gets its own tile, including every supplied weight.",
    style: "Each style gets its own tile. Choose a weight in the preview.",
    design: "Styles and weights share one tile per design within a collection."
  };
  let selected;
  let width = 1.5;

  function family(section, code, choices, reason) {
    const siblings = Object.entries(choices).map(([label, name]) => {
      const icon = sampleIcons.get(code + ":" + name);
      const words = [name, icon.collection, label].join(" ").toLowerCase().replaceAll(".", " ");
      return { label, icon, reason, section, words };
    });
    for (const file of siblings) file.family = siblings;
    files.push(...siblings);
  }

  for (const name of ["camera", "home"]) {
    family(0, "I", { Outline: name + ".outline", Default: name, Sharp: name + ".sharp" },
      "Only the outline has an adjustable stroke. Default and Sharp use different corner shapes.");
  }
  function pair(code, name, a, b, suffix, note) {
    const first = code === "R" ? name + ".line" : name;
    family(0, code, { [a]: first, [b]: name + suffix }, note);
  }
  const lineNote = "Both Remix versions use filled paths. The Line style has a fixed width.";
  const twinNote = "These two styles depict the same subject. Choose either version to inspect its artwork.";
  pair("R", "heart", "Line", "Fill", ".fill", lineNote);
  pair("T", "bell", "Outline", "Fill", ".fill", twinNote);
  pair("B", "folder", "Outline", "Fill", ".fill", twinNote);
  pair("C", "star", "Line", "Fill", ".fill", twinNote);
  family(0, "M", { Outline: "shield.outline", Fill: "shield" }, twinNote);
  pair("X", "bookmark", "Outline", "Filled", ".filled", twinNote);
  pair("V", "heart", "Outline", "Filled", ".filled", twinNote);
  pair("O", "mail", "Regular", "Solid", ".fill", twinNote);
  pair("R", "rocket", "Line", "Fill", ".fill", lineNote);

  for (const name of ["plus", "minus", "close", "check", "swap.horizontal", "swap.vertical", "arrow.up", "arrow.down"]) {
    const bold = name === "check" || name.startsWith("swap.");
    const label = bold ? "Bold" : "Thick";
    family(1, "M", { Standard: name, [label]: name + "." + label.toLowerCase() },
      "Each weight is a separate SVG supplied by the collection. Choose a version to see its filename.");
  }

  function separate(code, names, reason) {
    for (const name of names.split(" ")) family(2, code, { Default: name }, reason);
  }
  separate("L", "battery battery.low battery.medium battery.full", "The battery level changes the meaning of the icon. Each state keeps its own tile.");
  separate("H", "home.01 home.02", "The numbers distinguish two drawings of a house. Each design keeps its own tile.");
  separate("M", "alarm alarm.light", "An alarm clock and a warning light represent different objects.");
  separate("I", "volume.low.outline volume.medium.outline volume.high.outline", "The sound waves indicate volume. The volume level and the stroke weight can change independently.");
  separate("M", "arrow.down.thin arrow.down.bold", "This arrow has a solid triangular head. Compare it with the open arrow under Supplied weights.");
  separate("L", "sun sun.medium", "The sun and its rays have different proportions. Both icons can adjust their stroke independently.");
  separate("M", "music.accidental.sharp", "Sharp names the musical symbol. It does not describe a drawing style.");

  function drawing(file, weight = 1.5) {
    return file.icon.draw(weight, file.fit);
  }

  function matches(file) {
    const query = $("search").value.trim().toLowerCase().replace(/\.svg$/, "");
    return query.split(/[.\s_-]+/).every(word => file.words.includes(word));
  }

  function tileKey(file, mode) {
    const grouped = mode === "design" || (mode === "style" && file.section === 1);
    return grouped ? file.family : file;
  }

  function tiles(mode, matches) {
    const kept = new Map();
    for (const file of matches) {
      // Keep the default drawing stable. A search can surface a specific file.
      const key = tileKey(file, mode);
      if (!kept.has(key)) kept.set(key, file);
    }
    return [...kept.values()];
  }

  function choose(file) {
    selected = file;
    width = 1.5;
    if (!matches(file)) $("search").value = "";
    render();
  }

  function options(id, items, current, onSelect) {
    const group = $(id);
    group.hidden = !items.length;
    group.querySelector(".options").replaceChildren(...items.map(({ label, value, svg }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(value === current));
      button.append(svg, label);
      button.onclick = () => {
        const keyboard = button.matches(":focus-visible");
        onSelect(value);
        if (keyboard) group.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      };
      return button;
    }));
  }

  function inspect() {
    const { icon, section, family, reason } = selected;
    $("preview").replaceChildren(drawing(selected, width));
    $("filename").textContent = icon.name;
    $("origin").textContent = icon.collection;
    $("reason").textContent = reason;
    const versions = family.map(file => ({ label: file.label, value: file, svg: drawing(file) }));
    options("styles", section === 0 ? versions : [], selected, choose);
    const adjustable = icon.main && section !== 1;
    $("weights").querySelector("h3").textContent = adjustable ? "Stroke" : "Weight";
    const weights = adjustable ? presets.map(n => ({ label: String(n), value: n, svg: drawing(selected, n) }))
      : section === 1 ? versions : [];
    options("weights", weights, adjustable ? width : selected, adjustable ? n => { width = n; inspect(); } : choose);
  }

  function tile(file, mode) {
    const button = document.createElement("button");
    button.className = "tile";
    button.type = "button";
    button.title = file.icon.name + " · " + file.icon.collection;
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(tileKey(selected, mode) === tileKey(file, mode)));
    button.append(drawing(file));
    button.onclick = () => {
      const keyboard = button.matches(":focus-visible");
      choose(file);
      if (keyboard) document.querySelector('.tile[aria-pressed="true"]').focus();
    };
    return button;
  }

  function render() {
    const mode = document.querySelector('[name="mode"]:checked').value;
    const results = files.filter(matches);
    if (!results.includes(selected)) {
      selected = results[0];
      width = 1.5;
    }
    for (const input of document.querySelectorAll("#modes input")) {
      input.nextElementSibling.textContent = tiles(input.value, results).length;
    }
    const visible = tiles(mode, results);
    const count = new Set(results.map(file => file.icon.collection)).size;
    $("summary").textContent = results.length + (results.length === 1 ? " file" : " files") +
      " · " + count + (count === 1 ? " collection" : " collections");
    $("explain").textContent = explanations[mode];
    sections.forEach((section, n) => {
      const items = visible.filter(file => file.section === n);
      section.hidden = !items.length;
      section.querySelector("span").textContent = items.length;
      section.querySelector(".samples").replaceChildren(...items.map(file => tile(file, mode)));
    });
    $("empty").hidden = Boolean(selected);
    document.querySelector("aside").hidden = !selected;
    if (selected) inspect();
  }

  async function start() {
    for (const file of files) {
      if (file.icon.main) file.fit = (await sampleIcons.fit(file.icon, 1.5)).transform;
    }
    $("modes").onchange = render;
    $("search").oninput = render;
    $("empty").querySelector("button").onclick = () => {
      $("search").value = "";
      render();
      $("search").focus();
    };
    render();
  }

  start().catch(error => {
    $("summary").textContent = "Unable to render the local samples.";
    console.error(error);
  });
})();
