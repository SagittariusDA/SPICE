# v1.2 side levels of the adder tier (group "add")

Four side levels (支线练习关, CONTRACT §13): two under add-1 for the HA, two under add-2 for the FA. No add-2s3: see
the end. Files: `src/levels/add-1s1.js`, `add-1s2.js`, `add-2s1.js`, `add-2s2.js`, `text/side-add.json`,
`tests/steps/add.js`, `tests/side-add.test.js`.

| id | title | client | goal (short) | palette | reference | par (parts / cost / delay) |
|---|---|---|---|---|---|---|
| add-1s1 | 数到二 | 小伏 | how many of A, B are 1, as N1 N0 | HA, OR | one HA: C → N1, S → N0 | 1 / 5 / 3 |
| add-1s2 | 不够减 | 街口电池铺 | A − B: difference D, borrow BO | HA, AND, OR | HA; S → D; AND(S, B) → BO | 2 / 7 / 5 |
| add-2s1 | 数到三 | LEG 仓库 | how many of A, B, C are 1, as N1 N0 | FA, HA | one FA (C on CIN): COUT → N1, S → N0 | 1 / 9 / 6 |
| add-2s2 | 全票 | 接地会 | three votes: Q all three, T at least two | FA, AND, HA | FA; COUT → T; AND(S, COUT) → Q | 2 / 11 / 8 |

Metrics are what `SPICE.runLevel` reports for the references (checked in `tests/side-add.test.js`, which also
brute-forces every circuit of up to 3 parts within the par cost: none is cheaper, none at that cost is faster).
Palettes hold only the parts owned by then (the home's palette plus its unlock), what the practice needs, and at
most one distractor (OR in add-1s1 and add-1s2, HA in add-2s1 and add-2s2). Truth tables have 4 or 8 rows.

## add-1s1 数到二 (meet the HA)

- **Practises:** the HA as one part: two switches on its inputs, and its two outputs read as a two-digit binary
  number, the carry C being the high digit (N1) and S the low one (N0). Short tutorial (place an HA; what S and C
  are; which output goes to which lamp, then 「运行测试」). It asks for no wire, so the level is not a "guided"
  level in the sense of `tests/hints-steps.test.js` (that test lists exactly mos-1, mos-2, gate-1, add-1).
- **Eases add-2:** add-2 is built from HAs; here the player places one, sees that it is add-1's XOR + AND in a box
  (cost 5 instead of 6), and reads C as the "10" of 1 + 1.
- **No spoiler:** one HA, no chain, no OR in the reference, three inputs nowhere (counting three things is add-2's
  function). Checked against add-2 and add-3.
- **Hints:** an exception in `tests/steps/add.js` (allowed for an s1, §13): one part, the switches on its two
  inputs, and the one choice (which output is the high digit) is read off the home's pass card (小伏: S=0，C=1，就是
  “10”). Hint 3 still only asks the player to check the 1+1 row against S and C.
- **Sloppy but correct:** two HAs, one per digit: ★ (cost 10).

## add-1s2 不够减 (the HA in a new combination)

- **Practises:** the HA's S used twice, for a lamp and as a signal into another gate; reading a truth table row by
  row to pick a gate input. A half subtractor: D = A 异或 B is the HA's S; the borrow BO (only at 0 − 1) is S 且 B.
- **Eases add-2:** add-2 sends the first HA's S on to a second part together with another input; this is the same
  move (S on to an AND with switch B), without building anything of a full adder.
- **No spoiler:** add-2's step is the OR that merges the two carries; here nothing merges carries, the reference has
  one HA and no OR (OR is only a distractor, and the wrong "S 和 B 进了或门" fails), and no text says 或/任一/至少一个.
  add-3: no carry is passed on to another adder, no column talk. The palette has no NOT and no XOR (with them the
  HA would not be needed: XOR + AND costs 6).
- **Hint-3 step:** which switch goes with S, and into which gate: of the two rows where S=1 (0 − 1 and 1 − 0), only
  0 − 1 has B=1, so S and switch B go into the AND (S and A pick 1 − 0; an OR also lights 1 − 1). Proven in the
  simulator: the four switch/gate choices, only AND with B passes, 2 parts, ★★★.
- **Sloppy but correct:** a second HA in place of the AND (its C is S 且 B): ★ (cost 10).

## add-2s1 数到三 (meet the FA)

- **Practises:** the FA as one part; its three inputs add alike, so CIN can take a plain third switch; its outputs
  read as COUT S. Short tutorial (place an FA; switch C to CIN; wire the rest and run). One tutorial wire of five,
  so not a guided level.
- **Eases add-3:** add-3 uses an FA whose CIN takes a signal from elsewhere; here the player wires CIN for the first
  time and sees COUT as the high digit (add-3's S2 is a carry).
- **No spoiler:** one FA, no HA in the reference, no second adder, nothing about columns, idle CINs or "two
  numbers". The switch named C goes to CIN: it is a switch, not an HA's carry (the add-3 pattern `C 接 FA 的 CIN`
  does not match the tutorial bubble, and the brief calls them 货架).
- **Hints:** an exception (an s1): one part, switches in any order pass (all 6 orders ★★★ in the test), the high
  digit is read off add-2's pass card (小伏: S=1，COUT=1).
- **Sloppy but correct:** three HAs (the third HA's S merges the two carries): ★ (cost 15).

## add-2s2 全票 (read the FA's count)

- **Practises:** the FA as a counter whose two outputs are a number: T (at least two votes) is COUT, Q (all three,
  the count 11) is S 且 COUT, one AND. An output pin feeding a lamp and a gate at once.
- **Eases add-3:** add-3's lamps S2 S1 S0 are a number made of FA outputs, S2 being COUT; this level makes the
  player read COUT S as the digits of a count.
- **No spoiler:** one FA and one AND; no HA in the reference (the HA is a distractor and costs too much here), no
  carry into another adder, no columns. No MAJ and no OR in the palette (with them the FA would not be needed).
- **Hint-3 step:** read Q off the count: 3 votes = 11 means both outputs are 1, so S and COUT go into the AND.
  Hint 3 says only that the FA has the count and one more gate gives ★★★. Proven: Q from the three switches (two
  ANDs) passes with ★; S and COUT into the AND: 2 parts, ★★★; an HA there passes with ★.

## Why no add-2s3

Every practice that bridges add-2 → add-3 more closely than add-2s2 (an incrementer, A1A0 + B0, counting four
switches with an FA and HAs, or FAs with an idle CIN) passes a carry into the next column's adder or teaches that a
column of two numbers takes an HA, which is add-3's 3-star circuit or its hint-3 step. add-3's own hints already
carry the player to the column idea; its step is the one thing left. The same reasoning ruled out a 2-bit HA
incrementer under add-1 (it is add-3's reference with B = 01) and a 3-input parity under add-1 (half of add-2's
reference).

## Tests and what the runtime merge must change

`node --test tests/side-add.test.js`: 17 tests, all pass. `node --test tests/` in this worktree: 307 pass, 11 fail;
every failure is a 16-level assumption the runtime/test merge (§13) replaces: the ORDER/num checks, "gate-mode
palettes only grow" (side palettes are small on purpose), story-text checks for ids that have no entry in
`text/story.zh-CN.json` yet (client/brief come from `text/side-add.json` after the merge), level counts of 16 in
artpack/textpack/levels tests, and the hints-steps rule that every level is in its STEPS or EXCEPTIONS (it must read
`tests/steps/*.js`). `tests/hints-steps.test.js` builds a level's "previous pass card" from `SPICE.LEVELS`; with
side levels sorted in, add-2's and add-3's previous level becomes add-1s2 and add-2s2, whose facts carry none of
their steps (checked here), but the merge should use `MAIN_LEVELS` for main levels.

Browser look (dist build, `?unlockall=1&nostory=1`, `SPICE.UI.debug.gotoLevel`): all four boards load with their
references, no page errors; the tutorials' first two bubbles of add-1s1 and add-2s1 show and advance (the CIN ring
lands on the placed FA). The "last row" check of `tests/e2e-hints-gate.js` was not run (no e2e on the shared
machine).
