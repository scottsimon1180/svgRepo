/* Fitted Linked Sheets decoder. No DOM or network needed to restore artwork. */
const start = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"';
const number = x => String(Number(x.toFixed(4)));
let instance = 0;

export function restore(record, collections) {
  if (typeof record[0] === "string") return record;
  const [c, paint, credit, defs, paths, roles] = record;
  const header = [start, paint, credit || collections[c].creditXML].join("\n");
  let svg = header + ">\n" + defs;
  for (const path of paths) {
    const [attrs, d] = Array.isArray(path) ? path : ["", path];
    svg += '    <path' + attrs + ' d="' + d + '"/>\n';
  }
  return [svg + "</svg>\n", roles];
}

function circle([x, y], r) {
  const arc = " A" + number(r) + " " + number(r) + " 0 1 1 ";
  const right = number(x+r) + " " + number(y);
  return "M" + right + arc + number(x-r) + " " + number(y) + arc + right + " Z";
}

export function weighted(svg, roles, weight) {
  if (weight == null || weight === 1.5) return svg;
  if (!Number.isFinite(weight) || weight < 0.5 || weight > 2.5 ||
      Number(weight.toFixed(2)) !== weight) throw RangeError("Invalid weight");
  const paths = roles.paths || roles;
  if (!paths.some(([kind]) => kind === "stroke")) return svg;
  let i = 0, dot = 0;
  // Only the direct paths have exactly four leading spaces.
  return svg.replace(/^    fill=.*$/m, line => line.replace('stroke-width="1.5"', 'stroke-width="' + weight + '"'))
    .replace(/^    <path .*$/gm, line => {
      const [kind, ratio] = paths[i++];
      if (kind === "dot") {
        const radius = roles.units * Math.max(26, Math.min(31, 26 + (weight / roles.units - 32)/2));
        return line.replace(/ d="[^"]+"/, ' d="' + circle(roles.centers[dot++], radius) + '"');
      }
      if (kind !== "stroke") return line;
      const width = number(weight * ratio);
      const attr = ' stroke-width="' + width + '"';
      if (line.includes(" stroke-width=")) return line.replace(/ stroke-width="[^"]+"/, attr);
      if (width === String(weight)) return line;
      return line.replace(/ (?:stroke-(?:line|miter|dash|opacity)|opacity=|mask=|clip-path=|d=)/, s => attr + s);
    });
}

export function screen(svg, className) {
  const prefix = "linked" + (++instance) + "-";
  const cls = className ? ' class="' + className.replace(/[^\w -]/g, "") + '"' : "";
  return svg.trimEnd().replace(start, '<svg viewBox="0 0 24 24" aria-hidden="true"' + cls)
    .replace(/( id="|url\(#)([\w.-]+)/g, "$1" + prefix + "$2");
}
