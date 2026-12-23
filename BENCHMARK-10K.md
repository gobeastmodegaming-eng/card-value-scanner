# 10,000-card accuracy benchmark

The benchmark runner is committed at `scripts/benchmark-cardsight.mjs`.

## What counts as a valid test

- Exactly 10,000 expected card instances, across one or more real photographs.
- Each photograph must be a real card photo, not a catalog text record or generated placeholder.
- Each expected card must have independently verified ground truth: preferably the provider's stable `cardId`; otherwise include at least two identity fields such as name, year, manufacturer, release/set and number.
- Include varied sports and TCG segments, vintage/modern cards, different lighting, angles, glare, sleeves, slabs, and multi-card layouts.
- Do not use CardSight's own prediction as ground truth. That would make the benchmark circular.

## Run

Use Node.js 22 or newer and the API key in an environment variable. Never put the key in source control or paste it into chat.

```bash
npm install
CARDSIGHTAI_API_KEY="YOUR_KEY" node scripts/benchmark-cardsight.mjs --manifest data/benchmark-10k.jsonl
```

Manifest format (one JSON object per line; image paths are relative to the manifest):

```json
{"image":"photos/scan-0001.jpg","segment":"baseball","expected":[{"cardId":"known-catalog-id","name":"Example card","year":"2024","manufacturer":"Topps","releaseName":"Series 1","number":"101"}]}
{"image":"photos/scan-0002.jpg","segment":"pokemon","expected":[{"name":"Pikachu","year":"2023","releaseName":"Example set","number":"001/100"}]}
```

The expected arrays across the whole manifest must total exactly 10,000 cards. The runner makes one identification request per photograph, sequentially, with retry/backoff for transient errors. It deliberately does not request prices: pricing does not test recognition accuracy and would consume additional calls.

## Metrics and output

- Exact-match recall: correctly identified expected cards / all expected cards.
- Detection precision: correctly matched detections / all returned detections.
- F1 score: harmonic mean of precision and recall.
- Per-segment missed and false-positive counts.
- Confidence distribution for correctly matched cards.
- Per-image CSV rows for matches, misses, false positives and API errors.

Results are written to `benchmark-results/summary.json` and `benchmark-results/detections.csv`.

## Cost / access constraint

CardSight advertises 750 calls/month on its free tier. The number of calls is the number of photographs, not the number of cards, because a photograph can contain multiple cards. A 10,000-card benchmark may fit under the free allowance only if the cards are arranged into sufficiently many multi-card photographs and the provider's current billing rules permit it. Check the account usage dashboard before running. Do not assume 10,000 single-card photos fit the free plan.

## Current status

The runner is ready, but no accuracy result is claimed until a real image set with independently verified labels and a working API key is supplied and the run completes. No benchmark image corpus is included in this repository.
