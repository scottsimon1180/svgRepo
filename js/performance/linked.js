/* Isolated Phase 2 decoder. No DOM or network needed to restore artwork. */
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

async function hash(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}

export async function linkedIndex() {
  const [response, catalog, settings] = await Promise.all(
    ["manifest.json","index.json","collections.json"].map(file => fetch(file)));
  if (![response,catalog,settings].every(r => r.ok)) throw Error("Incomplete linked release");
  const manifest = await response.json();
  const { release, ...content } = manifest;
  if (manifest.schema !== 1 || await hash(new TextEncoder().encode(JSON.stringify(content))) !== release)
    throw Error("Invalid linked manifest");
  async function parse(response, name) {
    const bytes = await response.arrayBuffer();
    const [expected, size] = manifest.files[name];
    if (bytes.byteLength !== size || await hash(bytes) !== expected) throw Error("Invalid " + name);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const [index, meta] = await Promise.all([parse(catalog,"catalog.json"),parse(settings,"collections.json")]);
  return { ...index, collections: meta.collections, local: /^(local|collections)/.test(manifest.layout),
    folders: typeof useFolders !== "undefined" ? manifest.sheets.map(s => meta.collections[s[3]].key + "/") : null,
    sheets: manifest.sheets.map(s => s[0]), lengths: manifest.sheets.map(s => s[2]), linked: true };
}
