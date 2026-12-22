// Coloca un diagrama de flujo en niveles de arriba hacia abajo y traza sus flechas. Funcion pura.
const FONT = 14;
const CHAR = 7.4; // ancho medio de una letra a 14 px
const GAP_X = 56;
const GAP_Y = 52;
const MARGIN = 40;

export function wrapLabel(text, max) {
  const lines = [''];
  for (let word of text.split(' ')) {
    while (word.length > max) { if (lines[lines.length - 1]) lines.push(''); lines[lines.length - 1] = word.slice(0, max); word = word.slice(max); lines.push(''); }
    const last = lines.length - 1;
    if (lines[last] && lines[last].length + 1 + word.length > max) lines.push(word);
    else lines[last] += (lines[last] ? ' ' : '') + word;
  }
  return lines.filter(Boolean);
}

function measure(node) {
  const decision = node.type === 'decision';
  const lines = wrapLabel(node.text, decision ? 18 : 24);
  const textW = Math.max(...lines.map((l) => l.length)) * CHAR;
  const textH = lines.length * (FONT + 5);
  // En un rombo el texto solo cabe en la mitad central: se agranda para que no toque los bordes.
  return decision
    ? { lines, w: Math.max(150, textW * 1.45 + 36), h: Math.max(84, textH * 1.75 + 24) }
    : { lines, w: Math.max(130, textW + (node.type === 'io' ? 60 : 36)), h: Math.max(48, textH + 26) };
}

// -> { width, height, nodes: [{...,x,y,w,h,lines}], edges: [{ points, label, at }] }  (x,y = centro)
export function layout(graph) {
  const nodes = graph.nodes.map((n) => ({ ...n, ...measure(n) }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map(nodes.map((n) => [n.id, []]));
  for (const e of graph.edges) out.get(e.from).push(e.to);

  // Flechas que vuelven atras (bucles): se detectan recorriendo en profundidad y no cuentan para los niveles.
  const back = new Set();
  const state = new Map();
  const visit = (id) => {
    state.set(id, 1);
    for (const to of out.get(id)) { if (state.get(to) === 1) back.add(id + '>' + to); else if (!state.has(to)) visit(to); }
    state.set(id, 2);
  };
  const start = nodes.find((n) => n.type === 'start') || nodes[0];
  visit(start.id);
  for (const n of nodes) if (!state.has(n.id)) visit(n.id);
  const isBack = (e) => back.has(e.from + '>' + e.to);

  // Nivel = camino mas largo desde el inicio.
  const level = new Map(nodes.map((n) => [n.id, 0]));
  for (let i = 0, moved = true; moved && i <= nodes.length; i++) {
    moved = false;
    for (const e of graph.edges) if (!isBack(e) && level.get(e.to) < level.get(e.from) + 1) { level.set(e.to, level.get(e.from) + 1); moved = true; }
  }
  const last = Math.max(...level.values());
  for (const n of nodes) if (n.type === 'end') level.set(n.id, last); // el final siempre abajo
  const rows = [];
  for (const n of nodes) (rows[level.get(n.id)] = rows[level.get(n.id)] || []).push(n);

  const parents = (n) => graph.edges.filter((e) => e.to === n.id && !isBack(e)).map((e) => byId.get(e.from));
  let y = MARGIN + 30;
  const levels = rows.filter(Boolean);
  levels.forEach((row, r) => {
    const h = Math.max(...row.map((n) => n.h));
    // Cada nodo quiere quedar bajo sus padres; se ordenan por esa posicion y se separan para que no se pisen.
    for (const n of row) {
      const ps = parents(n).filter((p) => p.x !== undefined);
      n.want = !r || !ps.length ? 0 : ps.reduce((t, p) => {
        const kids = graph.edges.filter((e) => e.from === p.id && !isBack(e)).map((e) => byId.get(e.to)).filter((k) => row.includes(k));
        const i = kids.indexOf(n);
        const span = kids.reduce((s, k) => s + k.w + GAP_X, -GAP_X);
        const before = kids.slice(0, i).reduce((s, k) => s + k.w + GAP_X, 0);
        return t + p.x - span / 2 + before + n.w / 2;
      }, 0) / ps.length;
    }
    row.sort((a, b) => a.want - b.want);
    let right = -Infinity;
    for (const n of row) { n.x = Math.max(n.want, right + GAP_X + n.w / 2); right = n.x + n.w / 2; }
    const shift = row.reduce((t, n) => t + n.want - n.x, 0) / row.length; // recentra la fila
    for (const n of row) { n.x += shift; n.y = y + h / 2; }
    y += h + GAP_Y;
  });

  const edges = [];
  let laneRight = Math.max(...nodes.map((n) => n.x + n.w / 2)) + 34;
  let laneLeft = Math.min(...nodes.map((n) => n.x - n.w / 2)) - 34;
  const rowOf = (n) => levels.findIndex((row) => row.includes(n));
  for (const e of graph.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    const sideOut = a.type === 'decision' && out.get(a.id).length > 1;
    let points; let at;
    const half = (e.label || '').length * CHAR / 2; // para que la etiqueta no pise al nodo
    const jumps = rowOf(b) - rowOf(a);
    const blocked = jumps > 1 && nodes.some((n) => n !== a && n !== b && rowOf(n) > rowOf(a) && rowOf(n) < rowOf(b) && Math.abs(n.x - b.x) < n.w / 2 + 12);
    if (isBack(e) || jumps <= 0 || blocked) {
      // Por un carril lateral: los bucles van por la derecha; los saltos largos, por el lado donde esta el nodo.
      const loop = isBack(e) || jumps <= 0;
      const s = loop || a.x > b.x + 1 ? 1 : -1;
      const lane = s > 0 ? laneRight : laneLeft;
      if (s > 0) laneRight += 22; else laneLeft -= 22;
      // Si otro nodo de la misma fila estorba la salida lateral, se sale por debajo de la fila.
      const wall = levels[rowOf(a)].some((n) => n !== a && (n.x - a.x) * s > 0);
      const wallB = levels[rowOf(b)].some((n) => n !== b && (n.x - b.x) * s > 0);
      const rowBottom = Math.max(...levels[rowOf(a)].map((n) => n.y + n.h / 2)) + 14;
      const rowTop = Math.min(...levels[rowOf(b)].map((n) => n.y - n.h / 2)) - 16;
      const exit = wall ? [[a.x + s * 10, a.y + a.h / 2 - (a.type === 'decision' ? 10 * a.h / a.w : 0)], [a.x + s * 10, rowBottom], [lane, rowBottom]] : [[a.x + s * a.w / 2, a.y], [lane, a.y]];
      const enter = wallB || !loop ? [[lane, rowTop], [b.x + s * 14, rowTop], [b.x + s * 14, b.y - b.h / 2 + (b.type === 'decision' ? 14 * b.h / b.w : 0)]] : [[lane, b.y], [b.x + s * (b.w / 2 - (b.type === 'io' ? 7 : 0)), b.y]];
      points = [...exit, ...enter];
      at = wall ? [a.x + s * (16 + half), rowBottom - 5] : [a.x + s * (a.w / 2 + 8 + half), a.y - 8];
    } else if (sideOut && Math.abs(b.x - a.x) > a.w / 2 - 4) {
      const s = b.x > a.x ? 1 : -1;
      points = [[a.x + s * a.w / 2, a.y], [b.x, a.y], [b.x, b.y - b.h / 2]];
      at = [a.x + s * (a.w / 2 + 8 + half), a.y - 8];
    } else {
      const from = a.y + a.h / 2;
      const to = b.y - b.h / 2;
      const mid = Math.max(...levels[rowOf(b) - 1].map((n) => n.y + n.h / 2)) + GAP_Y / 2; // siempre en el pasillo entre filas
      points = Math.abs(a.x - b.x) < 1 ? [[a.x, from], [b.x, to]] : [[a.x, from], [a.x, mid], [b.x, mid], [b.x, to]];
      at = [a.x + 8 + half, from + 18];
    }
    edges.push({ ...e, points, at });
  }

  // Todo a coordenadas positivas.
  const xs = [...nodes.flatMap((n) => [n.x - n.w / 2, n.x + n.w / 2]), ...edges.flatMap((e) => e.points.map((p) => p[0]))];
  const minX = Math.min(...xs) - MARGIN;
  for (const n of nodes) n.x -= minX;
  for (const e of edges) { e.points = e.points.map(([px, py]) => [px - minX, py]); e.at = [e.at[0] - minX, e.at[1]]; }
  return { title: graph.title, nodes, edges, width: Math.max(...xs) - minX + MARGIN, height: y - GAP_Y + MARGIN, fontSize: FONT };
}
