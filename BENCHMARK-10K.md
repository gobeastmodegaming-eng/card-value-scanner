# 100-card eBay recently-sold accuracy pilot

## Test objective

This pilot checks two different things:

1. **Identification accuracy:** Does CardSight identify the exact card shown in a real eBay sold-listing photo?
2. **Sold-price accuracy:** Once the exact card is identified, does the app's displayed value agree with comparable completed sales?

Do not combine these into one score. A correct card match with an incorrect price is an identification success but a pricing failure.

## Sold-sale source

Use completed auction sales only for the price reference. CardSight's pricing API exposes historical completed auction records, including listing title, sale price, sale date, and source; its pricing search endpoint can search by listing title. Buy-It-Now prices are asking prices and must not be counted as sold comps. See the [CardSight pricing endpoint](https://play.cardsight.ai/endpoints/pricing) and [pricing-search endpoint documentation](https://app.cardsight.ai/changelog/v2026.06.30).

eBay's official Browse API returns active listings, not sold listings. eBay's Marketplace Insights sold-history API is restricted to approved partners, and eBay Product Research in Seller Hub is the official manual research option. Do not use the active-listing collector as a sold-data source.

## Sample size and method

- Exactly 100 distinct card instances.
- Use primary photos from eBay listings that are marked sold/completed.
- Prefer single-card listings with a clear front image. Exclude lots, mystery packs, altered cards, and listings where the image does not show the card being sold.
- Record the sold listing URL, sale date, sale price, shipping, listing title, and image reference.
- A human must independently verify the card's name, year, manufacturer, set, card number, language, parallel/variant, and grade/condition from the photo and listing. Seller titles are clues, not ground truth.
- Run the 100 photos through the same identification path used by the app.
- Compare only like-for-like sold comps: raw vs raw, same grading company and grade, same parallel/variant, and same language when relevant.
- Use the median of relevant recent sold prices rather than a simple average. Report the number of valid comps and date range for each card.
- Do not count a card with no suitable sold comps as a pricing success or failure; report it as insufficient comparable sales.

## Run the recognition test

The benchmark runner is `scripts/benchmark-cardsight.mjs`. It requires a JSONL manifest with exactly 100 independently labeled card instances and local image paths:

```json
{"image":"photos/sold-001.jpg","segment":"baseball","expected":[{"name":"Example Player","year":"2024","manufacturer":"Topps","releaseName":"Series 1","number":"101"}]}
```

Set `CARDSIGHTAI_API_KEY` as an environment variable in a trusted runner; never commit it or paste it into chat. Then run:

```bash
npm install
CARDSIGHTAI_API_KEY="YOUR_KEY" node scripts/benchmark-cardsight.mjs --manifest data/benchmark-100.jsonl --target 100
```

The runner reports exact-match recall, precision, F1, confidence, misses, false positives, and API errors. A valid test must not use CardSight's own prediction as the expected label.

## Pricing score

For each correctly identified card, retrieve completed auction records only (not active Buy-It-Now asks). Calculate the median of comparable sales and compare the app's price to that median:

- Absolute percentage error = `abs(app_value - sold_median) / sold_median * 100`
- Report median absolute percentage error across all cards with enough comparable sales.
- Also report the number of comparable sales, newest sale date, and whether the price sample mixes raw and graded copies (it must not).

## Current status

The runner is now limited to a 100-card pilot. **The test has not yet been run.** No 100 eBay sold-listing photos, independent labels, or CardSight API key are available in this repository at present, so there is no honest accuracy score to report. The CardSight API also has usage limits; check the account's remaining quota before starting.
