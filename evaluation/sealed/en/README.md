# English held-out evaluation: historical replay

Run `npm run eval:sealed` from the repository root. It prints the unchanged Korean v3/v4 JSON record, then an English A/B JSON record. For English only, use `node evaluation/sealed/en/run.mjs`. No services, API calls, credentials, external paths or Git history are needed. The scorer's legacy result-file writes are confined to a temporary directory and removed after comparison. A is an expected historical failure, not a replay error. B is a different 28-pair set, not a rerun on A.

- A: `fcc060f851af4d5b0b18be39787d0a99eb995ee6`; [result record](RESULT_A_fcc060f.md).
- B: `5adff53a24d7e40cda3855b974ef76156dc7af92`; [result record](RESULT_B_5adff53.md).
- Each engine directory contains the exact three transitive module blobs from its named commit. B is also checked against the repository's frozen app engine. The package runner compares entire result JSON objects (including diagnostics), not just the reported metrics.
- `SEALED.sha256` is the supervisor's original receipt, preserved verbatim: the old `score.mjs` digest on line 3 now corresponds to `score_sealed_original.mjs`. The final receipt line identifies the revised digest. `PACKAGED.sha256` maps the packaged filenames to their bytes, also covering the engine modules, input texts, result files, and the later VoiceOver materials. The runner separately requires the four historical A/B file digests before replay.
- **Only scorer change, line 5:** `app+'/src/changed-sentences.js'` became `app+'/src/comparison.js'`. No scorer rules, output shape, target, or ground truth changed. The operator passes a resolved repository-relative engine directory to the unchanged scorer interface. The scorer copies used for execution sit in a temporary directory with the matching set JSON and output folder.
- `vo_pairs.json` and `vo_truth.json` are a separate VoiceOver protocol input and key. Replaying segmentation and ranking does not run or score VoiceOver. English VoiceOver result: [VO_EN].

The synthetic notices are not sampled school correspondence or parent research. Two models authored the frozen pairs without the app code; both had previously advised on the scope of the English rules. Each pair is checked for 12 grade/class selections. The coverage counts refer to labeled changes paired with selections, not notices or people.
