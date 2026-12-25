/* SPICE — tools/design-v18/search.c: every program of the tier-8 machine up to a given length (docs/DESIGN-v18-cpu.md §9).
 * Design-only; nothing builds or ships it.
 *
 *   cc -O3 -o /tmp/ps tools/design-v18/search.c
 *   /tmp/ps <level> <words> <seconds> <wrap> <registers> [numbers …]
 *     level      pool = cpu-5, mul = cpu-6, gcd = cpu-7
 *     words      programs of at most so many instructions
 *     wrap       1: a program may run over line 15 back into line 0 without a JMP; 0: it may not
 *     registers  how many of R0 … R3 may be used
 *     numbers    the numbers tried behind # in ADD, AND, OR and MOV; none given: all sixteen (SUB #n is ADD #(16 − n))
 *
 * The program is made up while it runs. It is a graph: a node is an instruction other than JMP, with one next edge and, for JZ,
 * one target edge; its length is the number of nodes and one JMP for every next edge that cannot be a fall-through. When the
 * run comes to an edge that leads nowhere yet, every instruction and every node there is are tried. A wrong report, a read of
 * something unknown or too many beats end the branch. Left out because a program of the same length does the same: an
 * instruction whose result is overwritten unread, two neighbours that may change places (only one order is tried), registers
 * under other names. "complete … 0 solutions" therefore means: there is none.
 *
 * Results (one core of the design machine):
 *   pool 6 words, wrap, 2 registers, numbers 1 2 4 5 6 9 10 15:  complete, 3 391 158 331 runs, none, 400 s   (all numbers: up to 5 words, none)
 *   mul  7 words, wrap, 3 registers, numbers 0 15:               complete, 2 276 928 011 runs, none, 352 s   (0 1: complete, 3 051 076 708 runs,
 *        none, 636 s; 0 1 8 15: up to 5 words, none). # 15 in ADD is SUB #1, the way the reference counts down
 *   gcd  too long to go through; the walk (walk.js) finds nothing below 12 words, 11 with the wrap */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
enum { MOV, IN, OUT, ADD, SUB, AND, OR, JZ };
static const char *NM[] = {"MOV","IN","OUT","ADD","SUB","AND","OR","JZ"};
#define MAXN 18
typedef struct { int op, d, im, x; } Ins;             // im = 1: x is a number, 0: a register
static Ins P[MAXN]; static int nx[MAXN], tg[MAXN], ind[MAXN], itg[MAXN], must[MAXN], n, W, wrapOK, maxr;
static int NC, tape[64][64], tl[64], ex[64][64], el[64], LIM[64];
static int imm[16], nk, allimm;
static unsigned long long runs, sols; static long bestBeats = 1L << 40; static int bestW = 99; static double tEnd; static int timed, quiet;
typedef struct { int r[4], z, ti, oi, beats, cas, cur, still; } St; static int STILL = 120;
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec * 1e-9; }
static int words(void) { int w = n; for (int v = 0; v < n; v++) { int d = ind[v] - (v == 0 ? 0 : 1); if (d > 0) w += d; } return w; }
static int pureCycles(void) {
  int c = 0, seen[MAXN]; memset(seen, 0, sizeof seen);
  for (int s = 0; s < n; s++) { if (seen[s]) continue; int v = s; while (v >= 0 && !seen[v]) { seen[v] = s + 1; v = nx[v]; }
    if (v >= 0 && seen[v] == s + 1) { int u = v, ok = 1; do { if (ind[u] != 1 || u == 0) ok = 0; u = nx[u]; } while (u != v); c += ok; } }
  return c;
}
static int ALU(int op, int a, int b) { switch (op) { case ADD: return (a + b) & 15; case SUB: return (a - b) & 15; case AND: return a & b; default: return a | b; } }
// beats of the whole test with the best choice of fall-throughs
static long cnt[MAXN][2], nodeBeats;
static void count(void) {
  memset(cnt, 0, sizeof cnt); nodeBeats = 0;
  for (int c = 0; c < NC; c++) { int r[4] = {0,0,0,0}, z = 0, ti = 0, oi = 0, v = 0;
    for (;;) { nodeBeats++; int e = 0; Ins i = P[v]; int x = i.im ? i.x : r[i.x];
      if (i.op == MOV) r[i.d] = x; else if (i.op == IN) r[i.d] = tape[c][ti++]; else if (i.op == OUT) { if (++oi == el[c]) break; }
      else if (i.op == JZ) e = z; else { r[i.d] = ALU(i.op, r[i.d], x); z = r[i.d] == 0; }
      cnt[v][e]++; v = e ? tg[v] : nx[v]; } }
}
static int ft[MAXN]; static long bestLay; static int layW, bestFt[MAXN], bestWrap;
static void lay(int v, int wleft, int wrapFrom, long jb) { // choose for every node v the one that falls into it (-1: none)
  if (jb >= bestLay) return;
  if (v == n) { // no cycles of fall-throughs
    int f[MAXN]; for (int i = 0; i < n; i++) f[i] = -1; for (int i = 0; i < n; i++) if (ft[i] >= 0) f[ft[i]] = i;
    for (int s = 0; s < n; s++) { int u = s, k = 0; while (u >= 0 && k++ <= n) u = f[u]; if (u >= 0) return; }
    if (wrapFrom >= 0) { // the chain that ends in wrapFrom must be able to stand last: line 0 (node 0) must not be in it, unless it is the only one
      int u = wrapFrom; while (ft[u] >= 0) u = ft[u]; int chains = 0; for (int i = 0; i < n; i++) if (ft[i] < 0) chains++; if (u == 0 && chains > 1) return; }
    bestLay = jb; memcpy(bestFt, ft, sizeof ft); bestWrap = wrapFrom; return; }
  int src[MAXN], m = 0; for (int s = 0; s < n; s++) if (nx[s] == v) src[m++] = s;
  long tot = 0; for (int i = 0; i < m; i++) tot += cnt[src[i]][0];
  if (v == 0) { ft[0] = -1; if (m <= wleft) lay(1, wleft - m, -1, jb + tot);
    if (wrapOK) for (int i = 0; i < m; i++) if (m - 1 <= wleft) lay(1, wleft - m + 1, src[i], jb + tot - cnt[src[i]][0]); return; }
  if (m <= wleft) { ft[v] = -1; lay(v + 1, wleft - m, wrapFrom, jb + tot); }
  for (int i = 0; i < m; i++) if (src[i] != wrapFrom && m - 1 <= wleft) { ft[v] = src[i]; lay(v + 1, wleft - (m - 1), wrapFrom, jb + tot - cnt[src[i]][0]); }
  ft[v] = -1;
}
static void ins(Ins i, char *b) { if (i.op == JZ) sprintf(b, "JZ"); else if (i.op == IN) sprintf(b, "IN R%d", i.d); else if (i.op == OUT) sprintf(b, i.im ? "OUT #%d" : "OUT R%d", i.x); else sprintf(b, i.im ? "%s R%d,#%d" : "%s R%d,R%d", NM[i.op], i.d, i.x); }
static void show(int w, long beats) { // as lines
  int f[MAXN], line[MAXN], at = 0, order[MAXN], m = 0, used[MAXN]; memset(used, 0, sizeof used); for (int i = 0; i < n; i++) f[i] = -1; for (int i = 0; i < n; i++) if (bestFt[i] >= 0) f[bestFt[i]] = i;
  int last = -1; if (bestWrap >= 0) { last = bestWrap; while (bestFt[last] >= 0) last = bestFt[last]; }
  for (int pass = 0; pass < 3; pass++) for (int s = 0; s < n; s++) { if (bestFt[s] >= 0 || used[s]) continue; if (pass == 0 && s != 0) continue; if (pass == 1 && s == last) continue;
    for (int u = s; u >= 0; u = f[u]) { used[u] = 1; order[m++] = u; line[u] = at++; if (f[u] < 0 && nx[u] >= 0 && u != bestWrap) at++; } }
  printf("-- %d words, %ld beats\n", w, beats); char b[40];
  for (int i = 0; i < m; i++) { int u = order[i]; ins(P[u], b); printf("%2d %s", line[u], b); if (P[u].op == JZ) { if (tg[u] >= 0) printf(" %d", line[tg[u]]); else printf(" ?"); } printf("\n"); if (f[u] < 0 && nx[u] >= 0 && u != bestWrap) printf("%2d JMP %d\n", line[u] + 1, line[nx[u]]); }
  fflush(stdout);
}
static void solution(void) {
  for (int v = 0; v < n; v++) if (must[v] && ind[v] + itg[v] < 2) return;
  int w = words() + pureCycles(); if (wrapOK && ind[0] > 0) w--;
  if (w > W) return;
  sols++;
  count(); bestLay = 1L << 40; lay(0, W - n, -1, 0); if (bestLay >= 1L << 40) return;
  long idle = 0; if (bestWrap >= 0) { int used = 0; used = n; for (int s = 0; s < n; s++) if (nx[s] >= 0) { int falls = 0; for (int v = 0; v < n; v++) if (bestFt[v] == s) falls = 1; if (!falls && s != bestWrap) used++; } idle = (16 - used) * cnt[bestWrap][0]; w = used; }
  else { int used = n; for (int s = 0; s < n; s++) if (nx[s] >= 0) { int falls = 0; for (int v = 0; v < n; v++) if (bestFt[v] == s) falls = 1; if (!falls) used++; } w = used; }
  long b = nodeBeats + bestLay + idle;
  if (w < bestW || (w == bestW && b < bestBeats)) { bestW = w; bestBeats = b; show(w, b); }
}
static void run(St s, int nr);
static int reads(Ins i, int r) { return (i.op != MOV && i.op != IN && i.op != JZ && i.op != OUT && i.d == r) || (!i.im && i.op != IN && i.op != JZ && i.x == r); }
static int writes(Ins i) { return i.op == OUT || i.op == JZ ? -1 : i.d; }
static int flags(Ins i) { return i.op >= ADD && i.op <= OR; }
static int code(Ins i) { return i.op * 100 + i.d * 20 + i.im * 50 + i.x; }
static int dead(Ins a, Ins b) { return a.op == MOV && writes(b) == a.d && !reads(b, a.d); }
static int commute(Ins a, Ins b) { // may a, b stand the other way round?
  if (a.op == JZ || b.op == JZ) return 0;
  if ((a.op == IN || a.op == OUT) && (b.op == IN || b.op == OUT)) return 0;
  if (flags(a) && flags(b)) return 0;
  int wa = writes(a), wb = writes(b); if (wa >= 0 && (wa == wb || reads(b, wa))) return 0; if (wb >= 0 && reads(a, wb)) return 0;
  return 1;
}
static void follow(St s, int src, int kind, int nr) {
  Ins a = P[src]; int fall = kind == 0 && a.op != JZ;
  for (int v = 0; v < n; v++) {
    if (fall && dead(a, P[v])) continue;
    if (a.op == JZ && P[v].op == JZ) continue;
    if (kind == 0) { if (tg[src] == v) continue; nx[src] = v; ind[v]++; if (words() - (wrapOK && ind[0] > 0) <= W) { St t = s; t.cur = v; run(t, nr); } ind[v]--; nx[src] = -1; }
    else { if (nx[src] == v) continue; tg[src] = v; itg[v]++; St t = s; t.cur = v; run(t, nr); itg[v]--; tg[src] = -1; }
    if (timed) return;
  }
  if (n >= MAXN - 1 || words() + 1 - (wrapOK && ind[0] > 0) > W) return;
  int v = n;
#define TRY(O, D, I, X, NR) do { Ins i = {O, D, I, X}; if (fall && dead(a, i)) break; int m = fall && commute(a, i) && code(a) > code(i); P[v] = i; must[v] = m; nx[v] = tg[v] = -1; ind[v] = kind == 0; itg[v] = kind == 1; n++; if (kind == 0) nx[src] = v; else tg[src] = v; St t = s; t.cur = v; run(t, NR); n--; if (kind == 0) nx[src] = -1; else tg[src] = -1; if (timed) return; } while (0)
  if (s.oi < el[s.cas] && (!tl[0] || s.ti == 2 * (s.oi + 1))) { int want = ex[s.cas][s.oi]; TRY(OUT, 0, 1, want, nr); for (int r = 0; r < nr; r++) if (s.r[r] == want) TRY(OUT, 0, 0, r, nr); }
  if (a.op != JZ && s.z >= 0) TRY(JZ, 0, 0, 0, nr);
  int top = nr < maxr ? nr + 1 : nr;
  if (s.ti < tl[s.cas] && s.ti < 2 * (s.oi + 1)) for (int d = 0; d < top; d++) TRY(IN, d, 0, 0, d == nr ? nr + 1 : nr);
  for (int d = 0; d < top; d++) { int nn = d == nr ? nr + 1 : nr;
    for (int r = 0; r < nr; r++) if (r != d && s.r[r] >= 0) TRY(MOV, d, 0, r, nn);
    for (int k = 0; k < nk; k++) TRY(MOV, d, 1, imm[k], nn); }
  for (int d = 0; d < nr; d++) { if (s.r[d] < 0) continue;
    for (int r = 0; r < nr; r++) { if (s.r[r] < 0) continue; TRY(ADD, d, 0, r, nr); if (r != d) { TRY(SUB, d, 0, r, nr); TRY(AND, d, 0, r, nr); TRY(OR, d, 0, r, nr); } }
    for (int k = 0; k < nk; k++) { int x = imm[k]; TRY(ADD, d, 1, x, nr); if (x != 15) TRY(AND, d, 1, x, nr); if (x) TRY(OR, d, 1, x, nr); } }
}
static void run(St s, int nr) {
  if ((++runs & 0xfffff) == 0 && now() > tEnd) timed = 1;
  if (timed) return;
  for (;;) {
    int v = s.cur, e = 0; Ins i = P[v];
    if (++s.beats > LIM[s.cas] || ++s.still > STILL) return;
    int x = 0; if (i.op != JZ && i.op != IN) { x = i.im ? i.x : s.r[i.x]; if (x < 0) return; }
    switch (i.op) {
      case MOV: s.r[i.d] = x; break;
      case IN: if (s.ti >= tl[s.cas] || s.ti >= 2 * (s.oi + 1)) return; s.r[i.d] = tape[s.cas][s.ti++]; s.still = 0; break;
      case OUT: if (ex[s.cas][s.oi] != x || (tl[0] && s.ti != 2 * (s.oi + 1))) return; s.still = 0;
        if (++s.oi == el[s.cas]) { if (++s.cas == NC) { solution(); return; } s.ti = s.oi = s.beats = 0; s.z = -1; for (int k = 0; k < 4; k++) s.r[k] = -1; s.cur = 0; continue; }
        break;
      case JZ: if (s.z < 0) return; e = s.z; break;
      default: if (s.r[i.d] < 0) return; s.r[i.d] = ALU(i.op, s.r[i.d], x); s.z = s.r[i.d] == 0;
    }
    int to = e ? tg[v] : nx[v];
    if (to < 0) { follow(s, v, e, nr); return; }
    s.cur = to;
  }
}
static int gcd(int a, int b) { while (b) { int r = a % b; a = b; b = r; } return a; }
static void add(const int *t, int l, int (*f)(int, int), int lim) { tl[NC] = l; el[NC] = l / 2; for (int j = 0; j < l; j++) tape[NC][j] = t[j]; for (int j = 0; j < l / 2; j++) ex[NC][j] = f(t[2 * j], t[2 * j + 1]); LIM[NC++] = lim * (l / 2) + 20; }
static int fmul(int a, int b) { return a * b & 15; }
int main(int c, char **v) {
  if (c < 6) { fprintf(stderr, "usage: ps pool|mul|gcd words seconds wrap registers [numbers]\n"); return 2; }
  char *p = v[1]; W = atoi(v[2]); double secs = atof(v[3]); wrapOK = atoi(v[4]); maxr = atoi(v[5]); for (int i = 6; i < c; i++) imm[nk++] = atoi(v[i]);
  if (!nk) { for (int i = 0; i < 16; i++) imm[i] = i; nk = 16; allimm = 1; }
  if (!strcmp(p, "pool")) { NC = 1; el[0] = 21; for (int i = 0; i < 20; i++) ex[0][i] = 5; ex[0][20] = 9; LIM[0] = 400; STILL = 24; }
  if (!strcmp(p, "mul")) { int a[] = {3,4}, b[] = {2,7}, d[] = {0,4}, e[] = {5,0}, f[] = {3,5,1,1}; add(a,2,fmul,200); add(b,2,fmul,200); add(d,2,fmul,300); add(e,2,fmul,300); add(f,4,fmul,300); }
  if (!strcmp(p, "gcd")) { int a[] = {6,4}, b[] = {3,6}, d[] = {8,4}, e[] = {5,3}, f[] = {7,7,4,8}; add(a,2,gcd,120); add(b,2,gcd,120); add(d,2,gcd,120); add(e,2,gcd,120); add(f,4,gcd,120); }
  tEnd = now() + secs; double t0 = now();
  // the first node writes a register, or reports
  St s; memset(&s, 0, sizeof s); s.z = -1; for (int i = 0; i < 4; i++) s.r[i] = -1;
#define FIRST(O, I, X, NR) do { n = 1; P[0] = (Ins){O, 0, I, X}; nx[0] = tg[0] = -1; ind[0] = itg[0] = must[0] = 0; run(s, NR); } while (0)
  if (tl[0]) FIRST(IN, 0, 0, 1); for (int k = 0; k < nk; k++) FIRST(MOV, 1, imm[k], 1); FIRST(OUT, 1, ex[0][0], 0);
  printf("%s W=%d wrap=%d regs=%d imm=%s: %s, %llu runs, %llu solutions, best %d words %ld beats, %.1f s\n", p, W, wrapOK, maxr, allimm ? "all" : "some", timed ? "TIME OUT" : "complete", runs, sols, bestW, bestBeats, now() - t0);
}
