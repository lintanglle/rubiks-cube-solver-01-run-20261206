// My own 3x3x3 cubie model for the make.fun rubiks-cube-solver-01 entry. Every table is derived from the cube's
// geometry (54 facelet slots with positions and outward normals): a face turn is a -90 degree rotation about the
// face's outward normal, and parsing and rendering come from the same slot tables, so they are inverses.
// Conventions (the competition's cube.txt): 54 letters, faces U R F D L B nine each, read row by row as the face
// is seen from outside with U up (F at the bottom of U's picture, F at the top of D's). Corners URF UFL ULB UBR
// DFR DLF DBL DRB and edges UR UF UL UB DR DF DL DB FR FL BL BR, in those orders, as hand-over helpers.

export const FACES = 'URFDLB';
const NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

/** The grid position of facelet (face, row, col), rows top to bottom, cols left to right as seen from outside. */
function grid(face, r, c) {
  switch (face) {
    case 0: return [-1 + c, 1, r - 1];        // U, F at the bottom of the picture
    case 1: return [1, 1 - r, 1 - c];         // R, seen from the right: B at the picture's right
    case 2: return [-1 + c, 1 - r, 1];        // F
    case 3: return [-1 + c, -1, 1 - r];       // D, F at the top of the picture
    case 4: return [-1, 1 - r, -1 + c];       // L, F at the picture's right
    case 5: return [1 - c, 1 - r, -1];        // B, seen from behind: L at the picture's right
    default: throw new Error('no such face');
  }
}
const ROT = [
  ([x, y, z]) => [x, z, -y],   // -90 about x, a clockwise quarter turn of a face whose normal is +x
  ([x, y, z]) => [-z, y, x],   // -90 about y
  ([x, y, z]) => [y, -x, z],   // -90 about z
];
const ROT_BACK = [
  ([x, y, z]) => [x, -z, y],   // +90 about x, the same clockwise turn where the normal is -x
  ([x, y, z]) => [z, y, -x],   // +90 about y
  ([x, y, z]) => [-y, x, z],  // +90 about z
];

// The facelet slots, in facelet order 9*face + row*3 + col.
export const SLOT = [];
for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) SLOT.push({ f, r, c, p: grid(f, r, c), n: NORMAL[f] });
const kk = (p, n) => p.join(',') + '|' + n.join(',');
const SLOT_BY_KEY = new Map(SLOT.map((s, i) => [kk(s.p, s.n), i]));

/** The facelet permutation of a single face turn: perm[target] = source. */
function facePerm(f) {
  const axis = NORMAL[f].findIndex((v) => v !== 0);
  const side = NORMAL[f][axis];
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    // only the layer the face belongs to turns: facelets outside it stay where they are
    if (SLOT[i].p[axis] !== side) { perm[i] = i; continue; }
    const turn = side > 0 ? ROT[axis] : ROT_BACK[axis];
    const where = SLOT_BY_KEY.get(kk(turn(SLOT[i].p), turn(SLOT[i].n)));
    if (where === undefined) throw new Error('a face turn left the cube');
    perm[where] = i;
  }
  return perm;
}
const compose = (a, b) => a.map((_, i) => b[a[i]]);
const applyPerm = (perm, v) => v.map((_, i) => v[perm[i]]);

/** The facelet permutation of move number m: face m/3, power m%3 (quarter, half, counter-quarter). */
export function movePerm(m) {
  const base = facePerm((m / 3) | 0);
  let perm = base;
  for (let k = 0; k < m % 3; k++) perm = compose(perm, base);
  return perm;
}
export const SOLVED_FACELETS = FACES.split('').map((f) => f.repeat(9)).join('');

/** A corner's canonical face order starts with its U or D face; an edge's with its U/D face (U/D layers) or its
 *  F/B face (middle layer). The rest follow by face index, so a cubie's label is its colours read that way. */
const CLOCKWISE = [
  [5, 1, 2, 4], // U: B, R, F, L
  [0, 5, 3, 2], // R: U, B, D, F
  [0, 1, 3, 4], // F: U, R, D, L
  [2, 1, 5, 4], // D: F, R, B, L
  [0, 2, 3, 5], // L: U, F, D, B
  [0, 4, 3, 1], // B: U, L, D, R
];
/** A corner reads U/D face, then its two side faces in the clockwise sense of that face; an edge reads its U/D
 *  (or F/B) face first. A cubie's label is its colours read that way, so the same cubie reads the same label
 *  wherever it sits: that is what makes parse and render inverse. */
function orderFaces(faces, corner) {
  if (!corner) {
    const first = faces.find((f) => f === 0 || f === 3) ?? faces.find((f) => f === 2 || f === 5);
    return [first, faces.find((f) => f !== first)];
  }
  const ud = faces.find((f) => f === 0 || f === 3);
  const sides = faces.filter((f) => f !== ud);
  const ring = CLOCKWISE[ud];
  const follows = (a, b) => ring[(ring.indexOf(a) + 1) % 4] === b;
  const first = follows(sides[0], sides[1]) ? sides[0] : sides[1];
  return [ud, first, sides.find((f) => f !== first)];
}
const slotOf = (face, p) => SLOT.findIndex((s) => s.f === face && s.p.every((v, i) => v === p[i]));

export const CORNER_SLOT = [];
export const EDGE_SLOT = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
  const faces = [];
  if (x) faces.push(x > 0 ? 1 : 4);
  if (y) faces.push(y > 0 ? 0 : 3);
  if (z) faces.push(z > 0 ? 2 : 5);
  if (faces.length < 2) continue;
  const ordered = orderFaces(faces, faces.length === 3);
  const entry = { p: [x, y, z], faces: ordered, facelets: ordered.map((f) => slotOf(f, [x, y, z])), label: ordered.map((f) => FACES[f]).join('') };
  (faces.length === 3 ? CORNER_SLOT : EDGE_SLOT).push(entry);
}

/** The cube a facelet string names (cp, co, ep, eo), or null when it names no cube can be in. */
export function parse(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  const cp = new Array(8); const co = new Array(8); const usedC = new Set(); const cornerLabels = CORNER_SLOT.map((c) => c.label);
  for (let k = 0; k < 8; k++) {
    const colours = CORNER_SLOT[k].facelets.map((i) => s[i]);
    let ori = 0;
    while (ori < 3 && colours[ori] !== 'U' && colours[ori] !== 'D') ori++;
    if (ori === 3) return null;
    const label = colours[ori] + colours[(ori + 1) % 3] + colours[(ori + 2) % 3];
    const j = cornerLabels.indexOf(label);
    if (j < 0 || usedC.has(j)) return null;
    usedC.add(j); cp[k] = j; co[k] = ori;
  }
  const ep = new Array(12); const eo = new Array(12); const usedE = new Set(); const edgeLabels = EDGE_SLOT.map((e) => e.label);
  for (let k = 0; k < 12; k++) {
    const pair = EDGE_SLOT[k].facelets.map((i) => s[i]);
    const j = edgeLabels.findIndex((l) => l === pair[0] + pair[1] || l === pair[1] + pair[0]);
    if (j < 0 || usedE.has(j)) return null;
    usedE.add(j); ep[k] = j;
    // the cubie is oriented when its own reference colour (its label's first letter: the U/D colour of a U/D
    // edge, the F/B colour of a middle edge) sits on the slot's reference facelet, the slot's first one
    eo[k] = pair[0] === edgeLabels[j][0] ? 0 : 1;
  }
  return { cp, co, ep, eo };
}

/** The facelet string of a cubie state: the inverse of parse. */
export function render(st) {
  const out = new Array(54);
  for (let f = 0; f < 6; f++) out[9 * f + 4] = FACES[f];
  for (let k = 0; k < 8; k++) {
    const colours = CORNER_SLOT[st.cp[k]].label;
    for (let n = 0; n < 3; n++) out[CORNER_SLOT[k].facelets[(n + st.co[k]) % 3]] = colours[n];
  }
  for (let k = 0; k < 12; k++) {
    const colours = EDGE_SLOT[st.ep[k]].label;
    for (let n = 0; n < 2; n++) out[EDGE_SLOT[k].facelets[(n + st.eo[k]) % 2]] = colours[n];
  }
  return out.join('');
}

/** Each move's cubie effect: the cubie at from-slot[m][to] arrives at to, with the orientation deltas. */
export const MOVES = Array.from({ length: 18 }, (_, m) => parse(applyPerm(movePerm(m), SOLVED_FACELETS.split('')).join('')));
export const solvedState = () => parse(SOLVED_FACELETS);

/** The state after move m (the standard cubie product: new[to] = old[from] + delta). */
export function turn(st, m) {
  const M = MOVES[m];
  const cp = new Array(8); const co = new Array(8);
  for (let to = 0; to < 8; to++) { cp[to] = st.cp[M.cp[to]]; co[to] = (st.co[M.cp[to]] + M.co[to]) % 3; }
  const ep = new Array(12); const eo = new Array(12);
  for (let to = 0; to < 12; to++) { ep[to] = st.ep[M.ep[to]]; eo[to] = (st.eo[M.ep[to]] + M.eo[to]) % 2; }
  st.cp = cp; st.co = co; st.ep = ep; st.eo = eo;
  return st;
}
export function isSolved(st) {
  for (let i = 0; i < 8; i++) if (st.cp[i] !== i || st.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (st.ep[i] !== i || st.eo[i] !== 0) return false;
  return true;
}
export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
