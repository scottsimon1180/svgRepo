/* Shared geometry for the local review pages. Only load vetted snapshots. */
const sampleIcons = (() => {
  "use strict";
  const cache = new Map();

  // Sample at the original 24-unit canvas. Remove the outer SVG's screen
  // transform so page size and zoom cannot change the measured stroke.
  function readSample(key) {
    const box = document.getElementById("measure");
    box.innerHTML = weightSamples.svg[key];
    const svg = box.querySelector("svg");
    const rootInverse = svg.getScreenCTM().inverse();
    const strokes = [];
    let filled = false;
    const selector = "path, line, polyline, polygon, rect, circle, ellipse";
    [...svg.querySelectorAll(selector)].forEach((shape, index) => {
      const paint = getComputedStyle(shape);
      if (shape.localName !== "line" && paint.fill !== "none") filled = true;
      if (paint.stroke === "none") return;
      const local = parseFloat(paint.strokeWidth);
      const matrix = rootInverse.multiply(shape.getScreenCTM());
      const effective = local * Math.hypot(matrix.a, matrix.b);
      if (effective > 0) strokes.push({ index, local, effective });
    });
    svg.remove();
    // The samples have no references. Avoid duplicated IDs and inherited classes.
    svg.querySelectorAll("[id], [class]").forEach(el => {
      el.removeAttribute("id");
      el.removeAttribute("class");
    });
    svg.setAttribute("aria-hidden", "true");
    const [code, name] = key.split(":");
    const collection = weightSamples.collections[code];
    // For the multi-width samples the first stroke is the primary outline,
    // including the 32-unit frame on Ionicons card.outline.
    const main = strokes[0]?.effective;
    const nearest = main && Math.max(.5, Math.min(2.5, Math.round(main * 2 + 1e-6) / 2));
    const kind = !main ? "Fixed fill" : filled ? "Stroke and fill" :
      strokes.some(s => Math.abs(s.effective - main) > .00001) ? "Multiple strokes" : "Stroke";

    // Apply the fit to the geometry, compensating local widths so the effective
    // stroke stays in 24-unit canvas coordinates. Never mutate the snapshot.
    function draw(width, fit) {
      const copy = svg.cloneNode(true);
      if (!main || width == null) return copy;
      const shapes = copy.querySelectorAll(selector);
      const factor = width / (main * (fit?.scale ?? 1));
      for (const { index, local } of strokes) {
        shapes[index].style.strokeWidth = (local * factor) + "px";
      }
      if (fit) {
        const group = document.createElementNS(svg.namespaceURI, "g");
        group.setAttribute("transform", `translate(${fit.x} ${fit.y}) scale(${fit.scale})`);
        group.append(...copy.childNodes);
        copy.append(group);
      }
      return copy;
    }

    function widths(width = main) {
      if (!main) return "Fixed";
      return [...new Set(strokes.map(s => Number((s.effective * width / main).toFixed(3))))].join(" / ");
    }
    return { key, name, collection, kind, main, nearest, draw, widths };
  }

  // Measure the actual ink, including caps, joins and transforms. The extra
  // two units on all sides let us detect a mark that crosses the artboard.
  async function inkBounds(source) {
    const scale = 32;
    const side = scale * 28;
    const copy = source.cloneNode(true);
    copy.setAttribute("width", side);
    copy.setAttribute("height", side);
    copy.setAttribute("viewBox", "-2 -2 28 28");
    const img = new Image();
    const xml = new XMLSerializer().serializeToString(copy);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, side, side).data;
    let left = side, top = side, right = -1, bottom = -1;
    for (let a = 3; a < pixels.length; a += 4) {
      if (pixels[a] < 128) continue;
      const pixel = a >> 2;
      const x = pixel % side;
      const y = Math.floor(pixel / side);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    canvas.width = 0;
    if (right < 0) throw new Error("Sample has no visible pixels.");
    return {
      width: (right - left + 1) / scale, height: (bottom - top + 1) / scale,
      cx: (left + right + 1) / (2 * scale) - 2, cy: (top + bottom + 1) / (2 * scale) - 2
    };
  }
  function get(key) {
    if (!cache.has(key)) cache.set(key, readSample(key));
    return cache.get(key);
  }
  // Fit the longest painted axis to 20. Scale the centerlines proportionally,
  // then draw() compensates the stroke widths. A second measurement captures
  // the effects of caps, joins, nested transforms and any filled details.
  async function fit(sample, weight) {
    const source = await inkBounds(sample.draw(weight));
    let box = source;
    let transform = { scale: 1, x: 0, y: 0 };
    for (let pass = 0; pass < 4 && sample.main; pass++) {
      const length = Math.max(box.width, box.height);
      if (Math.abs(length - 20) <= 1 / 32 &&
          Math.abs(box.cx - 12) <= 1 / 64 && Math.abs(box.cy - 12) <= 1 / 64) break;
      const ratio = (20 - weight) / (length - weight);
      transform = {
        scale: transform.scale * ratio,
        x: 12 - (box.cx - transform.x) * ratio,
        y: 12 - (box.cy - transform.y) * ratio
      };
      box = await inkBounds(sample.draw(weight, transform));
    }
    return { source, transform, box };
  }

  return { get, inkBounds, fit };
})();
