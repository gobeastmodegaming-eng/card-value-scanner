# 10,000-card accuracy benchmark

The benchmark runner is committed at `scripts/benchmark-cardsight.mjs`. The eBay photo collector is `scripts/collect-ebay-benchmark.mjs`.

## What counts as a valid test

- Exactly 10,000 expected card instances, across one or more real photographs.
- Each photograph must be a real card photo, not a catalog text record or generated placeholder.
- Each expected card must have independently verified ground truth: preferably the provider's stable `cardId`; otherwise include at least two identity fields such as name, year, manufacturer, release/set and number.
- Include varied sports and TCG segments, vintage/modern cards, different lighting, angles, glare, sleeves, slabs, and multi-card layouts.
- Do not use CardSight's own prediction as ground truth. That would make the benchmark circular.

## Collect real eBay listing photos

The collector uses eBay's official Browse API; it does not scrape eBay webpages. eBay Browse API access requires an eBay developer application and an OAuth application access token. Set `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` as environment variables in a trusted runner, then run:

```bash
EBAY_CLIENT_ID="YOUR_APP_ID" EBAY_CLIENT_SECRET="YOUR_CERT_ID" node scripts/collect-ebay-benchmark.mjs --target 10000
```

It saves up to 10,000 primary listing photos under `data/ebay-candidates/images/`, listing metadata in `candidates.jsonl`, and a `review.csv` sheet. It samples sports and TCG listing searches. Do not commit credentials or upload them into chat. The listing title is only a clue: eBay sellers can misidentify cards, photos can show lots or multiple cards, and a listing image may not show the exact card clearly.

**Important:** eBay listing photos are seller-owned/user-submitted content. Use the official API and comply with eBay API license, display, retention, and attribution requirements; do not scrape pages or redistribute the downloaded photos. The collector is intended for a controlled evaluation workflow, not for republishing eBay images.

Before the accuracy run, a human must inspect each image and fill the verified card name, year, set, and number in `review.csv`. Then convert verified labels into the JSONL benchmark manifest. Unverified listing titles must never be treated as ground truth.

## Run

Use Node.js 22 or newer and the CardSight API key in an environment variable. Never put the key in source control or paste it into chat.

```bash
npm install
CARDSIGHTAI_API_KEY="YOUR_KEY" node scripts/benchmark-cardsight.mjs --manifest data/benchmark-10k.jsonl
```

Manifest format (one JSON object per line; image paths are relative to the manifest):

```json
{"image":"photos/scan-0001.jpg","segment":"baseball","expected":[{"cardId":"known-catalog-id","name":"Example card","year":"2024","manufacturer":"Topps","releaseName":"Series 1","number":"101"}]}
{"image":"photos/scan-0002.jpg","segment":"pokemon","expected":[{"name":"Pikachu","year":"2023","releaseName":"Example set","number":"001/100"}]}
```

The expected arrays across the whole manifest must total exactly 10,000 cards. The runner validates that total before calling the recognition API. The runner makes one identification request per photograph, sequentially, with retry/backoff for transient errors. It deliberately does not request prices: pricing does not test recognition accuracy and would consume additional calls.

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

The eBay collector and benchmark runner are committed, but the eBay photo collection has not yet been run: it needs your eBay developer app credentials in a secure environment. The 10,000-card recognition test also needs 10,000 independently verified card instances and a CardSight API key. No accuracy result is claimed until those steps complete. No eBay images or credentials are included in this repository.
