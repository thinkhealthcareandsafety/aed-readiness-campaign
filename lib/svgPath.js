// SVG path data for an opentype.js Path. opentype's own toPathData(2)
// occasionally writes "NaN" for a perfectly finite coordinate, and the SVG
// renderer stops drawing at the first bad number, so a name or headline would
// lose its tail. Formatting the commands directly avoids that.
const n = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);

export function pathData(path) {
  let d = "";
  for (const c of path.commands) {
    if (c.type === "M" || c.type === "L") d += `${c.type}${n(c.x)} ${n(c.y)}`;
    else if (c.type === "Q") d += `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
    else if (c.type === "C") d += `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
    else if (c.type === "Z") d += "Z";
  }
  return d;
}
