# English held-out evaluation: historical replay

Run `npm run eval:sealed` from the repository root. It prints the unchanged Korean v3/v4 JSON record, then the English A/B/C record. For English only use `node evaluation/sealed/en/run.mjs`. This replays all three engine scores and **rescores the archived C browser capture**, comparing the full results. It does not launch a browser. It needs no credentials, services, external paths or Git history. The scorer writes only to a temporary copy. A's historical failure is expected; B and C use new sets, not A again.

- A: `fcc060f851af4d5b0b18be39787d0a99eb995ee6`; [result](RESULT_A_fcc060f.md).
- B: `5adff53a24d7e40cda3855b974ef76156dc7af92`; [result](RESULT_B_5adff53.md).
- C: `c9ccbeacd63418152b04af53c1522bba64ddbdf4`; [result](RESULT_C_c9ccbea.md).
- Each engine directory contains the three exact source modules from its revision. C's copies are checked against the current app engine. The runner verifies `PACKAGED.sha256`, the evaluator and input digests, and the full result objects.
- `SEALED.sha256` is the original A/B receipt: its old `score.mjs` digest belongs to `score_sealed_original.mjs`. The only scorer change was replacing `app+'/src/changed-sentences.js'` with `app+'/src/comparison.js'`. The scoring rules and ground truth were not changed.
- `SEALED_C.sha256` records the later C seal. The heading scorer (`score_heading.mjs`) was included at sealing. The browser reader (`screen.py`) was written **after** the seal, calibrated on B before C was opened, and hashed before the C run. Both are archived without modification.

## Rerender C locally

With Node dependencies, Python Playwright and Google Chrome available, build commit `c9ccbea` in a separate checkout (`npm ci`, then `npm run build`). In a scratch copy of this directory with an empty `score/` directory, run `python screen.py C <path-to-c9ccbea-dist> score/screen_C.json`, then `node score_heading.mjs C score/screen_C.json`. Compare the resulting `score/heading_C.json` with this directory's archived `heading_C.json`. To compare the result DOM of that built app to the Korean label repair, run `python compare_screens.py <path-to-c9ccbea-dist> <path-to-repaired-dist>` from this directory. It uses local servers, compares A/B/C across grades 1–6, classes 1–2, and both UI languages, and includes closed and expanded disclosure markup. You can set `CHROMIUM_EXECUTABLE` for this comparison script. Browser results are not VoiceOver speech evidence.

`vo_pairs.json` and `vo_truth.json` are a separate VoiceOver protocol input and key. An AI agent ran a live English VoiceOver check on `5adff53`; the supervising agent reviewed the speech log. The check found 6/6 relevant first cards and 6/6 successful evidence-link returns. Its misleading zero heading was corrected later. The automated replay does not run or score VoiceOver.

Neon and DeepSeek wrote the synthetic pairs in separate sessions that were not given the app code. Both models had advised on the English rules beforehand, and before round C a separate DeepSeek advisory session had read and run them. The two new DeepSeek sessions that wrote C received no rule files and made no tool calls. Each English evaluation used 28 synthetic notice pairs. Each pair covers 12 grade/class selections. Recall and omission totals count labeled changes paired with selections, not notices or people.
