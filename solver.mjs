// My own two-phase solver (Kociemba's algorithm) for the make.fun rubiks-cube-solver-01 entry: coordinates,
// move tables and pruning tables are all built here at start-up from the model in model.mjs, so the repository
// ships the code and no tables. The search is bounded by nodes, never by the clock, so two runs agree byte for byte.
import { CORNER_SLOT, EDGE_SLOT, MOVES, parse, turn } from './model.mjs';

// ---- cubie coordinates ----
const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_PERM = 40320, N_SP = 24;
const MID_SLOTS = [4, 5, 10, 11];
const UD_SLOTS = [0, 1, 2, 3, 6, 7, 8, 9];
const GOAL_SLICE = (() => { for (let i = 0; i < 495; i++) if (sliceOf(epFromSlice(i)) === 0) return i; throw new Error('missing goal slice'); })();
const id = (n) => Array.from({ length: n }, (_, i) => i);
const factorial = (n) => n < 2 ? 1 : n * factorial(n - 1);
const choose = (n, k) => k < 0 || k > n ? 0 : factorial(n) / factorial(k) / factorial(n - k);
function rankOf(a) {
  const n = a.length; let r = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i + 1; j < n; j++) if (a[j] < a[i]) s++; r = r * (n - i) + s; }
  return r;
}
function permOf(rank, n) {
  const items = id(n); const p = new Array(n);
  for (let i = 0; i < n; i++) { const f = factorial(n - 1 - i); const k = Math.floor(rank / f); rank %= f; p[i] = items.splice(k, 1)[0]; }
  return p;
}
// corner orientation: the first seven trits; the eighth is determined by sum(co) = 0 (mod 3)
function twistOf(co) { let n = 0; for (let i = 0; i < 7; i++) n = 3 * n + co[i]; return n; }
function twistAt(n) { const co = new Array(8); let sum = 0; for (let i = 6; i >= 0; i--) { co[i] = n % 3; sum += co[i]; n = (n / 3) | 0; } co[7] = (3 - sum % 3) % 3; return co; }
function flipOf(eo) { let n = 0; for (let i = 0; i < 11; i++) n = 2 * n + eo[i]; return n; }
function flipAt(n) { const eo = new Array(12); let sum = 0; for (let i = 10; i >= 0; i--) { eo[i] = n & 1; sum += eo[i]; n >>= 1; } eo[11] = sum % 2; return eo; }
// Combinadic for the four middle-slice edge positions; the goal state's natural index need not be zero
function sliceOf(ep) {
  let idx = 0, seen = 0;
  const mid = new Set(MID_SLOTS);
  for (let p = 0; p < 12; p++) if (mid.has(ep[p])) { seen++; idx += choose(p, seen); }
  return (idx + 495 - GOAL_SLICE) % 495;
}
// C(n,k) for choosing edges, zero wherever k exceeds n so the combinadic decode can test every position
const binom = (() => {
  const t = [];
  for (let n = 0; n <= 12; n++) { t[n] = []; for (let k = 0; k <= 4; k++) t[n][k] = k > n ? 0 : k === 0 ? 1 : (t[n - 1][k - 1] ?? 0) + (t[n - 1][k] ?? 0); }
  return t;
})();
function epFromSlice(index) {
  let idx = (index + GOAL_SLICE) % N_SLICE;
  const pos = [];
  for (let p = 11; p >= 0; p--) if (idx >= binom[p][4 - pos.length]) { idx -= binom[p][4 - pos.length]; pos.unshift(p); }
  const ep = new Array(12); const mids = MID_SLOTS.slice(); const uds = UD_SLOTS.slice();
  let a = 0, b = 0;
  for (let p = 0; p < 12; p++) ep[p] = pos.includes(p) ? mids[a++] : uds[b++];
  return ep;
}
function stateFor({ co = new Array(8).fill(0), eo = new Array(12).fill(0), cp = id(8), ep = id(12) } = {}) { return { cp: cp.slice(), co: co.slice(), ep: ep.slice(), eo: eo.slice() }; }
function cpOf(cp) { return rankOf(cp); }
function spOf(ep) { return rankOf(MID_SLOTS.map((s) => MID_SLOTS.indexOf(ep[s]))); }
function ep8Of(ep) { return rankOf(UD_SLOTS.map((s) => UD_SLOTS.indexOf(ep[s]))); }

// ---- deterministic move tables ----
function movesForCoord(size, coordAt, coordOf, buildState, key) {
  const t = new Uint16Array(size * 18);
  for (let i = 0; i < size; i++) {
    const c = coordAt(i);
    for (let m = 0; m < 18; m++) {
      const st = buildState(c); turn(st, m); t[i * 18 + m] = coordOf(st[key]);
    }
  }
  return t;
}
const TABLES = {
  tw: movesForCoord(N_TWIST, twistAt, twistOf, (co) => stateFor({ co }), 'co'),
  fl: movesForCoord(N_FLIP, flipAt, flipOf, (eo) => stateFor({ eo }), 'eo'),
  sl: movesForCoord(N_SLICE, epFromSlice, sliceOf, (ep) => stateFor({ ep }), 'ep'),
};
function permMoveTable(size, coordAt, coordOf, buildState, key, moves) {
  const t = new Uint16Array(size * moves.length);
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < moves.length; k++) { const st = buildState(coordAt(i)); turn(st, moves[k]); t[i * moves.length + k] = coordOf(st[key]); }
  }
  return t;
}
const P2 = [0,1,2,9,10,11,4,7,13,16]; // U, D (all), R2, F2, L2, B2
const midId = (i) => permOf(i, 4);
function epFromMidPerm(p) { const ep = id(12); for (let i=0;i<4;i++) ep[MID_SLOTS[i]]=MID_SLOTS[p[i]]; return ep; }
function epFromUdPerm(p) { const ep = id(12); for (let i=0;i<8;i++) ep[UD_SLOTS[i]]=UD_SLOTS[p[i]]; return ep; }
const TABLES2 = {
  cp: permMoveTable(N_PERM, (i) => permOf(i,8), rankOf, (cp) => stateFor({ cp }), 'cp', P2),
  ep: permMoveTable(N_PERM, (i) => permOf(i,8), rankOf, (p) => stateFor({ ep: epFromUdPerm(p) }), 'ep', P2),
  sp: permMoveTable(N_SP, midId, rankOf, (p) => stateFor({ ep: epFromMidPerm(p) }), 'ep', P2),
};

// ---- reverse BFS pruning tables ----
function prune(size, start, moves, idxOf, decode, next) {
  const t = new Uint8Array(size).fill(255); t[start] = 0;
  let q = [start], depth = 0;
  while (q.length && depth < 254) {
    const nq = [];
    for (const i of q) {
      const s = decode(i);
      for (const m of moves) {
        const j = idxOf(next(s, m));
        if (t[j] === 255) { t[j] = depth + 1; nq.push(j); }
      }
    }
    q = nq; depth++;
  }
  return t;
}
const ALL = Array.from({ length: 18 }, (_, i) => i);
const p1aSize = N_TWIST * N_SLICE, p1bSize = N_FLIP * N_SLICE;
const p2aSize = N_PERM * N_SP, p2bSize = N_PERM * N_SP;
const PRUNE = {
  p1a: prune(p1aSize, 0, ALL, ([tw, sl]) => tw * N_SLICE + sl,
    (i) => [Math.floor(i / N_SLICE), i % N_SLICE],
    ([tw, sl], m) => [TABLES.tw[tw * 18 + m], TABLES.sl[sl * 18 + m]]),
  p1b: prune(p1bSize, 0, ALL, ([fl, sl]) => fl * N_SLICE + sl,
    (i) => [Math.floor(i / N_SLICE), i % N_SLICE],
    ([fl, sl], m) => [TABLES.fl[fl * 18 + m], TABLES.sl[sl * 18 + m]]),
  p2a: prune(p2aSize, 0, P2, ([cp, sp]) => cp * N_SP + sp,
    (i) => [Math.floor(i / N_SP), i % N_SP],
    ([cp, sp], m) => [TABLES2.cp[cp * 10 + P2.indexOf(m)], TABLES2.sp[sp * 10 + P2.indexOf(m)]]),
  p2b: prune(p2bSize, 0, P2, ([ep, sp]) => ep * N_SP + sp,
    (i) => [Math.floor(i / N_SP), i % N_SP],
    ([ep, sp], m) => [TABLES2.ep[ep * 10 + P2.indexOf(m)], TABLES2.sp[sp * 10 + P2.indexOf(m)]]),
};

// ---- search ----
const inv = (m) => ((m / 3) | 0) * 3 + [2, 1, 0][m % 3];
const copy = (st) => ({ cp: st.cp.slice(), co: st.co.slice(), ep: st.ep.slice(), eo: st.eo.slice() });
const h1 = (st) => Math.max(PRUNE.p1a[twistOf(st.co) * N_SLICE + sliceOf(st.ep)], PRUNE.p1b[flipOf(st.eo) * N_SLICE + sliceOf(st.ep)]);
const h2 = (st) => Math.max(PRUNE.p2a[cpOf(st.cp) * N_SP + spOf(st.ep)], PRUNE.p2b[ep8Of(st.ep) * N_SP + spOf(st.ep)]);
function phase2(st0, limit, ctl) {
  // one G1 state must not eat the whole budget: an attempt that costs too much is dropped and the walk moves on
  const until = ctl.nodes + (ctl.perAttempt ?? 60000);
  for (let room = h2(st0); room <= limit; room++) {
    const got = phase2At(st0, room, until, ctl);
    if (got) return got;
    if (ctl.nodes > ctl.cap || ctl.nodes > until) return null;
  }
  return null;
}
function phase2At(st0, room, until, ctl) {
  const st = copy(st0); const path = []; let found = null;
  const ida = (used, lastFace) => {
    if (++ctl.nodes > ctl.cap || ctl.nodes > until) return;
    if (cpOf(st.cp) === 0 && ep8Of(st.ep) === 0 && spOf(st.ep) === 0) { found = path.slice(); return; }
    const rest = room - used; if (rest === 0 || h2(st) > rest) return;
    for (const m of P2) {
      if (((m / 3) | 0) === lastFace) continue;
      turn(st, m); path.push(m); ida(used + 1, (m / 3) | 0);
      if (found) { path.pop(); turn(st, inv(m)); return; }
      path.pop(); turn(st, inv(m));
    }
  };
  ida(0, -1); return found;
}
export function solveState(state, opts = {}) {
  const cap = opts.budget ?? 1600000, d1max = opts.d1max ?? 12, d2max = opts.d2max ?? 18;
  const ctl = { nodes: 0, cap }; const st = copy(state); const path = []; const attempts = []; let best = null;
  const consider = (used) => {
    if (twistOf(st.co) !== 0 || flipOf(st.eo) !== 0 || sliceOf(st.ep) !== 0) return;
    const room = Math.min(d2max, best === null ? d2max : best.length - 1 - used);
    if (room < h2(st)) return;
    const tail = phase2(st, room, ctl);
    if (tail && (best === null || used + tail.length < best.length)) best = [...path, ...tail];
  };
  const walkAny = (used, lastFace) => {
    if (++ctl.nodes > ctl.cap) return;
    if (h1(st) > d1max - used) return;
    consider(used);
    if (best !== null && best.length <= used + h2(st)) return;
    if (used === d1max) return;
    for (let m=0;m<18;m++) { if (((m/3)|0)===lastFace) continue; turn(st,m);path.push(m);walkAny(used+1,(m/3)|0);path.pop();turn(st,inv(m));if(ctl.nodes>ctl.cap)return; }
  };
  const walk = (used, depth, lastFace) => {
    if (++ctl.nodes > cap) return;
    if (h1(st) > depth - used) return;
    if (used === depth) { consider(used); return; }
    for (let m=0;m<18;m++) { if (((m/3)|0)===lastFace) continue; turn(st,m);path.push(m);walk(used+1,depth,(m/3)|0);path.pop();turn(st,inv(m));if(ctl.nodes>cap)return; }
  };
  for (let depth=h1(st);depth<=d1max;depth++){const before=ctl.nodes;walk(0,depth,-1);attempts.push([depth,ctl.nodes-before,best===null?'-':best.length]);if(ctl.nodes>cap)break;}
  if (best===null){ctl.cap=ctl.nodes+(opts.fallback??1200000);const before=ctl.nodes;walkAny(0,-1);attempts.push(['fallback',ctl.nodes-before,best===null?'-':best.length]);}
  return {moves:best,length:best===null?null:best.length,spent:ctl.nodes,attempts};
}
export function solveFacelets(text,opts){const st=parse(text.trim());if(!st)throw new Error('cube.txt names no cube');return solveState(st,opts);}
