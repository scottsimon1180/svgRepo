/* Read-only comparison of the vetted local samples in weight-samples.js. */
(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const grids = [...document.querySelectorAll(".grid")];
  const weight = byId("weight");
  const guides = byId("guides");
  const modes = ["Original", "Nearest", "Uniform"];
  let icons, selected, columns;

  function target(icon, mode) {
    if (!mode) return undefined;
    return mode === 1 ? icon.nearest : Number(weight.value);
  }

  async function showInkSize(source, label) {
    const { width, height } = await sampleIcons.inkBounds(source);
    label.textContent = "Ink " + width.toFixed(1) + " × " + height.toFixed(1);
  }

  function select(index) {
    selected = index;
    const icon = icons[index];
    byId("name").textContent = icon.name;
    byId("collection").textContent = icon.collection;
    byId("kind").textContent = icon.kind;
    byId("previews").replaceChildren(...grids.map((grid, mode) => {
      [...grid.children].forEach((button, i) => {
        button.setAttribute("aria-pressed", String(index === i));
        button.tabIndex = index === i ? 0 : -1;
      });
      const figure = document.createElement("figure");
      const art = document.createElement("div");
      art.className = "art";
      art.append(icon.draw(target(icon, mode)));
      const label = document.createElement("figcaption");
      const value = document.createElement("strong");
      value.textContent = icon.widths(target(icon, mode));
      label.append(modes[mode], value);
      if (guides.checked) {
        const size = document.createElement("span");
        label.append(size);
        showInkSize(art.firstChild, size).catch(() => { size.textContent = "Ink size unavailable"; });
      }
      figure.append(art, label);
      return figure;
    }));
  }

  function drawGrid(grid, mode) {
    grid.replaceChildren(...icons.map((icon, index) => {
      const tile = document.createElement("button");
      tile.className = "tile";
      tile.type = "button";
      tile.title = [icon.name, icon.collection, icon.widths(target(icon, mode))].join(" · ");
      tile.setAttribute("aria-label", tile.title);
      tile.append(icon.draw(target(icon, mode)));
      tile.onclick = () => select(index);
      tile.onpointerenter = event => {
        if (event.pointerType === "mouse") link(index);
      };
      tile.onpointerleave = () => link(index, false);
      tile.onkeydown = event => {
        const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
        if (!Object.hasOwn(delta, event.key)) return;
        event.preventDefault();
        const next = index + delta[event.key];
        if (next < 0 || next >= icons.length) return;
        select(next);
        grid.children[next].focus({ preventScroll: true });
        grid.children[next].scrollIntoView({ block: "nearest" });
      };
      return tile;
    }));
  }

  function link(index, active = true) {
    for (const grid of grids) grid.children[index]?.classList.toggle("linked", active);
  }

  function setSamples() {
    const set = document.querySelector('[name="set"]:checked').value;
    icons = weightSamples.sets[set].map(sampleIcons.get);
    const count = new Set(icons.map(icon => icon.collection)).size;
    byId("count").textContent = icons.length + " icons · " + count + " collections";
    grids.forEach(drawGrid);
    select(0);
  }

  // Keep subject groups together by using divisors of six.
  function resize() {
    const size = Number(document.querySelector('[name="size"]:checked').value);
    const width = grids[0].getBoundingClientRect().width;
    const gap = parseFloat(getComputedStyle(grids[0]).gap);
    const minimum = Math.max(38, size + 5);
    columns = [6, 3, 2, 1].find(n => n * minimum + (n - 1) * gap <= width) || 1;
    const board = byId("comparison");
    board.style.setProperty("--size", size + "px");
    board.style.setProperty("--cols", columns);
  }

  byId("sets").onchange = setSamples;
  byId("sizes").onchange = resize;
  guides.onchange = () => select(selected);
  weight.onchange = () => {
    drawGrid(grids[2], 2);
    select(selected);
  };
  if (matchMedia("(max-width: 720px)").matches) {
    document.querySelector('[name="size"][value="24"]').checked = true;
  }
  setSamples();
  resize();
  new ResizeObserver(resize).observe(grids[0]);
  // Arrow-key navigation must keep the focused tile clear of both sticky bars.
  const margins = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const side = target.classList.contains("headings") ? "Top" : "Bottom";
      const height = getComputedStyle(target).position === "sticky" ? target.offsetHeight : 0;
      document.documentElement.style["scrollPadding" + side] = (height + 10) + "px";
    }
  });
  document.querySelectorAll(".headings, .inspector").forEach(el => margins.observe(el));
})();
