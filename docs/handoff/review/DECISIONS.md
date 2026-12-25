# Decisions made for the v2.1 fixes

The ten decisions were made by the previous lead, not by the owner. Keep them unless the owner says otherwise.

## The ten decisions
1. Chosen = cyan ring, everywhere (tier 12 changes, mc-3 too). Amber stays for 目标, 提示, warnings and "only the kernel". Red = wrong, green = right.
2. Tables of values say 「期望」 and 「实际」 (tiers 1–10, also the tapes of cpu-5…7 and vhdl). Tables of requirements (tiers 11, 12) say 「要求」 and 「实际」, and both stay visible after the run. Every table has a heading.
3. The red sentence: 「应为 …，实际是 …」.
4. Star lines: 「X ≤ n 单位」 everywhere.
5. The live text of a machine: tiers 10 and 11 both 「配置文件」, tab 「配置」. VHDL, 汇编 and 实时清单 keep their names.
6. Stepping through a run: ‹ number › as in tier 5 and fpga-3. Removing: an outlined red 「删掉」.
7. The red card on phones (max-width 700px): folded, it lies over the 目标 line (as src/styles/stage-fabric.css does), never over controls. On the desktop a press on a control of the stage closes it. unity builds this once for all stages; the tiers drop their own rules only where they conflict.
8. On low upright phones the 目标 line is shortened to one line by one shared rule (unity), only when the window is upright and lower than 700px; a tap opens it.
9. 清空 on a stage level is called 「重来」 in tooltip and speech ("back to the start"), and 「现在就是开头的样子。」 is said when nothing has changed. The button's icon and place stay.
10. Every new level or new part has guide bubbles; every card or part that does something says what it does on the stage itself when it is chosen (not only in a mouse tooltip).

## Owner's rules
- Never reword the owner's story (dialogue, history, clients). A brief may change only where it says something false; report such a change word for word.
- 「零件」 never 「元件」; 「节点」 never 「网络」; no words for screen positions in hints and bubbles; hints of at most 100 characters: three on normal levels, six on the 42 harder ones (since 0ad29fc; the first three nudge, the sixth opens the answer); mouse or finger is enough; the check takes at most 2 s.

