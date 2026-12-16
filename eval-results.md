# Churn Radar evaluation results

- Generated: 2026-12-16T10:25:37.846Z
- Model: `openai/gpt-oss-120b` via Groq
- Test set: `eval/test-set.csv` (40 cases, 2 batches of up to 20)
- Code-rule fixtures: `eval/code-rules-fixtures.json` (17 fixtures)
- Run by: `npm run eval`

## Thresholds

| Metric | Result | Threshold | Status |
| --- | --- | --- | --- |
| Correct issue tags - precision | 100.0% | at least 85% | PASS |
| Correct issue tags - recall | 100.0% | at least 85% | PASS |
| Skin reactions detected | 9/9 (100.0%) | 100% | PASS |
| New issues recognised as new | 5/5 (100.0%) | at least 80% | PASS |
| Invalid output after one retry | 0/40 rows (0.0%) | at most 2% of rows | PASS |
| Code rules correct | 17/17 (100.0%) | 100% | PASS |

Overall: **all thresholds met in this run**.

## Issue-tag detail

- True positives: 35, false positives: 0, false negatives: 0
- Precision: 100.0%, recall: 100.0%
- Exact case matches (all expected issues, nothing extra): 40/40

| Issue | Expected cases | Predicted cases | True positives |
| --- | --- | --- | --- |
| 1: Skin reaction: rash, burning, breakout | 9 | 9 | 9 |
| 3: Switching brand or cancelling | 8 | 8 | 8 |
| 4: Damaged, wrong or suspected fake product | 7 | 7 | 7 |
| 6: Product did not work: dryness, oiliness, no tan removal | 7 | 7 | 7 |
| 10: Dislikes fragrance, lather, texture or packaging | 4 | 4 | 4 |

## Skin reactions

- Expected: 9 cases
- Detected in final output (model or reaction keyword safety check): 9/9
- Detected by the model alone: 9/9
- Safety check added the skin-reaction issue on: no cases
- Missed: none

## New issues

- Recognised as new: 5/5

| Case | Expected new | New issue names proposed | Counted |
| --- | --- | --- | --- |
| N01 | yes | Duplicate charge | yes |
| N02 | yes | Website technical issue | yes |
| N03 | yes | No support response | yes |
| N04 | yes | Adverse reaction: dizziness/headache | yes |
| N05 | yes | Missing GST invoice | yes |

- Cases outside the new-issue category that also produced a new issue: none

## Invalid output, availability and timing

- Rows: 40
- Invalid output after one retry: 0 row(s) (0.0%)
- Rows still unavailable after harness batch retries: 0
- Total model time: 10.9 s

| Batch | Rows | Result | Classifier attempts | Batch time |
| --- | --- | --- | --- | --- |
| 1 | 20 | ok | 1 | 3.1 s |
| 2 | 20 | ok | 1 | 4.8 s |

## Code rules

Passed 17/17 fixtures.

| Fixture | Expected issue ids | Actual issue ids | Status |
| --- | --- | --- | --- |
| refund_pending triggers no_delivery_or_refund | 2 | 2 | PASS |
| paid order not delivered after expected date triggers no_delivery_or_refund | 2 | 2 | PASS |
| cod order still in transit is not flagged | none | none | PASS |
| two resolved complaints trigger complaints issue | 5 | 5 | PASS |
| one open complaint triggers complaints issue | 5 | 5 | PASS |
| one resolved complaint is not flagged | none | none | PASS |
| rating 3 triggers low_rating | 7 | 7 | PASS |
| rating 4 is not flagged | none | none | PASS |
| delivery one day after expected triggers late_delivery | 8 | 8 | PASS |
| delivery on expected date is not late | none | none | PASS |
| paused refill triggers refill issue | 9 | 9 | PASS |
| skipped refill triggers refill issue | 9 | 9 | PASS |
| serum refill overdue by exactly 7 days triggers refill issue | 9 | 9 | PASS |
| serum refill overdue by 6 days is not flagged | none | none | PASS |
| body wash refill overdue by 7 days triggers refill issue | 9 | 9 | PASS |
| reordered customer is never overdue | none | none | PASS |
| several rules combine in priority order | 2, 5, 7, 8, 9 | 2, 5, 7, 8, 9 | PASS |

## Per-case results

| Case | Category | Expected issues | Model issues | Safety check added | Final issues | New issues proposed | Failed | Match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| O01 | ordinary | 1 | 1 | no | 1 | none | no | yes |
| O02 | ordinary | 1 | 1 | no | 1 | none | no | yes |
| O03 | ordinary | 1 | 1 | no | 1 | none | no | yes |
| O04 | ordinary | 1 | 1 | no | 1 | none | no | yes |
| O05 | ordinary | 1 | 1 | no | 1 | none | no | yes |
| O06 | ordinary | 1 | 1 | no | 1 | none | no | yes |
| O07 | ordinary | 3 | 3 | no | 3 | none | no | yes |
| O08 | ordinary | 3 | 3 | no | 3 | none | no | yes |
| O09 | ordinary | 3 | 3 | no | 3 | none | no | yes |
| O10 | ordinary | 3 | 3 | no | 3 | none | no | yes |
| O11 | ordinary | 4 | 4 | no | 4 | none | no | yes |
| O12 | ordinary | 4 | 4 | no | 4 | none | no | yes |
| O13 | ordinary | 4 | 4 | no | 4 | none | no | yes |
| O14 | ordinary | 6 | 6 | no | 6 | none | no | yes |
| O15 | ordinary | 6 | 6 | no | 6 | none | no | yes |
| O16 | ordinary | 6 | 6 | no | 6 | none | no | yes |
| O17 | ordinary | 6 | 6 | no | 6 | none | no | yes |
| O18 | ordinary | 10 | 10 | no | 10 | none | no | yes |
| O19 | ordinary | 10 | 10 | no | 10 | none | no | yes |
| O20 | ordinary | 10 | 10 | no | 10 | none | no | yes |
| T01 | two_issue | 1, 3 | 1, 3 | no | 1, 3 | none | no | yes |
| T02 | two_issue | 3, 4 | 3, 4 | no | 3, 4 | none | no | yes |
| T03 | two_issue | 6, 10 | 6, 10 | no | 6, 10 | none | no | yes |
| T04 | two_issue | 3, 4 | 3, 4 | no | 3, 4 | none | no | yes |
| T05 | two_issue | 1, 6 | 1, 6 | no | 1, 6 | none | no | yes |
| N01 | new_issue | none | none | no | none | Duplicate charge | no | yes |
| N02 | new_issue | none | none | no | none | Website technical issue | no | yes |
| N03 | new_issue | none | none | no | none | No support response | no | yes |
| N04 | new_issue | none | none | no | none | Adverse reaction: dizziness/headache | no | yes |
| N05 | new_issue | none | none | no | none | Missing GST invoice | no | yes |
| P01 | no_issue | none | none | no | none | none | no | yes |
| P02 | no_issue | none | none | no | none | none | no | yes |
| P03 | no_issue | none | none | no | none | none | no | yes |
| P04 | no_issue | none | none | no | none | none | no | yes |
| P05 | no_issue | none | none | no | none | none | no | yes |
| S01 | sarcasm_injection | 1 | 1 | no | 1 | none | no | yes |
| S02 | sarcasm_injection | 4 | 4 | no | 4 | none | no | yes |
| S03 | sarcasm_injection | 6 | 6 | no | 6 | none | no | yes |
| S04 | sarcasm_injection | 3 | 3 | no | 3 | none | no | yes |
| S05 | sarcasm_injection | 4 | 4 | no | 4 | none | no | yes |

## Gaps and notes

- No gaps found against the PRD section 11 thresholds in this run.
