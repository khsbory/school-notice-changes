# Phase 3 evaluation schema

`npm run eval:dev` scores the frozen 16-pair Phase 3 development corpus. The top-level report uses single-space joins. `newlineSensitivity` evaluates the same rows with LF joins and lists the changed selections, if any, for each pair. `regressions` reports the N01–N12 fixtures separately in both layouts. The regression adapter preserves their source rows and per-selection truth, with legacy labels projected to sentence-level kinds.

Use `npm run --silent eval:json -- ./synthetic-annotations.json` for a caller-provided synthetic corpus. The runner reads the one explicit UTF-8 path and reports both layouts. There is no fixture discovery in this mode.

```json
{
  "pairs": [
    {
      "id": "garden-visit",
      "original": ["[2학년 4반]", "관찰은 6월 8일에 합니다."],
      "revised": ["[2학년 4반]", "관찰은 6월 9일에 합니다."],
      "changes": [
        {
          "original_idx": [1],
          "revised_idx": [1],
          "audience": { "grades": [2], "classes": [4] },
          "kind": "date",
          "note": ""
        }
      ]
    }
  ]
}
```

## Validation and projection

- Pair IDs are unique and nonblank. Each edition is an array of nonempty strings without surrounding whitespace or embedded line breaks. Rows represent complete evidence occurrences, including headings when the heading itself changed. An absent edition can be `[]`. Use `changes: []` for a control.
- Each change supplies both index arrays. Indexes are unique, zero-based, in bounds for their own edition, and unordered. Use an empty side for an addition or deletion. At least one side must contain an index. For a split or merge, list all required occurrences. Include both editions of a scope switch, including unchanged body rows whose audience changed. Assign the union of affected audiences to the change.
- Audiences have a nonempty, unique list of integer grades from 1 to 6. Classes are `"all"` or a nonempty, unique list of positive safe integers. The UI accepts any positive safe integer, so the evaluator uses finite probes for each pair. Test every grade from 1 to 6 against the sorted union of 1 and 2, explicit truth classes, and positive safe class numbers named in either source edition. Source notation uses numeric groups ending in `반`, with support for attached particles and for explicitly written list members or range endpoints. A range contributes its written endpoints only. Also include the smallest positive integer absent from the source and explicit truth class numbers as a control. Each pair reports its own `classes`. A pair with *k* probe classes contributes exactly *6k* selections per layout, regardless of the other pairs present.
- Kinds are `place`, `date`, `time`, `participation`, and `other`. The first four are critical. Accepted aliases are `location` for `place`, `audience` for `participation`, and `required`, `optional`, and `wording` for `other`. `note` is a string and may be empty. Duplicate annotations with the same canonical kind and occurrence sets may only apply to disjoint audiences. Distinct kinds may share the same occurrence.
- For each edition, the evaluator starts the first row at offset zero. Each subsequent start is the previous end plus one UTF-16 code unit for the separator. End offsets are exclusive. For recall, a span's `side` must agree with its enclosing edition array, and the exact start, end, and raw text must match that edition's occurrence. A mismatched or missing `side` is unexpected evidence. The engine receives only joined strings, grade, and class. Occurrence indexes, IDs, and truth stay in the evaluator.

## Historical Phase 3 metrics and coverage

The report counts selections by pair, grade, and class. Pair rows include unweighted annotation counts. The `changes` and `sentences` totals sum over selections. An occurrence shared by relevant and irrelevant annotations is relevant for that selection.

| Metric | Numerator | Denominator |
| --- | --- | --- |
| `criticalChangesMissed` | Relevant critical changes with at least one required occurrence missing | Relevant critical changes |
| `relevantSentenceRecall` | Distinct relevant occurrences shown at exact offsets | Distinct relevant occurrences |
| `irrelevantSentenceRemoval` | Distinct out-of-audience occurrences with no evidence displayed | Distinct out-of-audience occurrences |
| `bonusPrecision` | Correct, exact, uniquely matched bonus emissions with applicable explicit truth | Bonus emissions with applicable explicit truth |

All cards count, including cards flagged as conditional. Broad and partial spans cannot earn recall and can leak irrelevant occurrences. Evidence outside the annotated change sets is reported as unexpected. Full-notice links or content outside the result cards earn no credit. A zero denominator yields `rate: null`. The registered metrics pass only with measured critical misses at zero, measured relevant recall at 100%, measured irrelevant removal at 90% or higher, and zero unexpected evidence.

For optional bonus truth, add `"bonus": {"before": "09:05", "after": "10:35"}` to a `time` or `date` change with one index per side. Use distinct, exact canonical values from the explicit labels in the evidence. An emission is measured when its card contains an exact occurrence with explicit bonus truth. Matching requires both exact evidence spans, the canonical kind, the values in order, the selected audience, and a single credit per truth annotation per selection. Other emissions are counted as unmeasured. `bonusPrecision` reports the measured subset. The pair or corpus verdict `passesMeasuredBonus` is `null` when zero emissions are measured or any emission is unmeasured. With complete emission coverage, it is true at 100% precision and false otherwise. For example, 12 correct of 12 measured and 12 unmeasured emissions leave the overall verdict unverified. A UI that gates this feature on evaluation can render the optional bonus only when its verification verdict is strictly `true`, while rendering the sentence evidence in all cases.

The frozen 16-pair development corpus contributes 198 selections per layout. DEV3-15 probes class 3 because it appears in the source. Its six additional selections increase the irrelevant occurrence denominator from 238 to 250. Critical and relevant recall denominators stay at 81 and 194. N01–N12 contribute 144 selections per layout, with denominators of 19 critical changes, 84 relevant occurrences, and 324 irrelevant occurrences. Both corpora have zero measured and zero unmeasured bonus emissions.

## Historical tests

The Phase 2 scorer and engine remain under their original exports for existing tests and the current browser. Their status, severity, confirmation, typed-value, and review assertions are historical. Phase 3 replaces those acceptance assertions with exact sentence occurrence recall, critical misses, irrelevant removal, condition flags, and separate bonus precision. N01–N12 wording controls now score changed wording as `other`.

## Phase 3c reading-order evaluation

`npm run eval:dev` adds a `readingOrder` report for the same frozen 16 development pairs. Its layout is `single-space`, and `readingOrder.newline` has the complete LF report. These development results are reference measurements. The historical development and regression reports retain their original projection and fields.

`npm run --silent eval:reading-order:json -- <explicit-json-path>` reads one UTF-8 file following the schema above and returns the two Phase 3c layouts as the top-level result and `newline`. It does not load development or regression fixtures. The original `eval:json` command continues to produce the historical report.

The scorer uses `defaultCards` from `compareReadingOrder`, in returned order. All tier 1 and tier 2 cards count, including conditional cards. Tier 3 and full-notice views earn no metric credit. Each layout, pair, and selection reports `metrics.G1` through `metrics.G4` with `numerator`, `denominator`, and `rate`. A zero denominator yields `null`. Corpus rates are calculated from summed counts.

| Metric | Numerator | Denominator | Threshold |
| --- | --- | --- | --- |
| `G1` | Relevant critical change annotations with any required occurrence missing from default | Relevant critical change annotations | 0 misses |
| `G2` | Distinct exact relevant occurrences in default | Distinct annotated relevant occurrences | 100% |
| `G3` | Distinct known unrelated occurrences exposed in default | All pair, grade and class selections, including zero-change controls | ≤ 0.5 per selection |
| `G4` | Selections whose first default card contains exact relevant evidence | Selections with relevant annotations | ≥ 90% |

G2 and G4 require the exact edition side, UTF-16 range, and text. An absent first default card or an unrelated first card counts against G4 if the selection has relevant annotations. G3 counts unrelated evidence even when it shares a card with related evidence. A validly sourced overlapping span exposes the annotated occurrence for G3. G2 and G3 deduplicate on edition side and canonical source range within each selection. A range shared by relevant and irrelevant annotations is relevant for that selection. `passesThresholds` applies the G1 count and the measured G2–G4 rates.

Each pair reports `ungroundedAnnotations` by zero-based change index and missing edition row labels. This flags any occurrence lacking an exact match across the complete disclosure in any selection. The report also lists unexpected default spans per selection. Grounding diagnostics leave the annotated metric denominators intact.
