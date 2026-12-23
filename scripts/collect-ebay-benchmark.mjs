#!/usr/bin/env node
/**
 * Collect a temporary evaluation set from eBay's official Browse API.
 *
 * This intentionally does NOT scrape eBay pages. It uses the official API and
 * requires an eBay developer application's Client ID and Client Secret.
 *
 * Output:
 *   <out>/images/*                 downloaded primary listing photos
 *   <out>/candidates.jsonl        listing metadata; seller title is NOT truth
 *   <out>/review.csv              human review sheet for independent labels
 *
 * Do not feed candidates directly to the accuracy benchmark. A person must
 * verify the exact card(s) visible in each photo and create expected[] labels.
 */
import { mkdir, writeFile, appendFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const clientId = process.env.EBAY_CLIENT_ID;
const clientSecret = process.env.EBAY_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error("Missing EBAY_CLIENT_ID or EBAY_CLIENT_SECRET. Create an eBay developer app; never commit credentials.");
  process.exit(2);
}

const argv = process.argv.slice(2);
const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const target = Math.max(1, Math.min(10000, Number(arg("--target") || 10000)));
const outDir = path.resolve(arg("--out") || "data/ebay-candidates");
const marketplace = process.env.EBAY_MARKETPLACE_ID || "EBAY_US";
const apiBase = "https://api.ebay.com";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const searches = [
  { segment: "baseball", category: "261328", q: "baseball trading card single" },
  { segment: "football", category: "261328", q: "football trading card single" },
  { segment: "basketball", category: "261328", q: "basketball trading card single" },
  { segment: "hockey", category: "261328", q: "hockey trading card single" },
  { segment: "soccer", category: "261328", q: "soccer trading card single" },
  { segment: "mma", category: "261328", q: "MMA UFC trading card single" },
  { segment: "wrestling", category: "261328", q: "wrestling trading card single" },
  { segment: "pokemon", category: "183454", q: "Pokemon individual trading card" },
  { segment: "magic", category: "183454", q: "Magic the Gathering individual card" },
  { segment: "onepiece", category: "183454", q: "One Piece TCG individual card" }
];

async function getToken() {
  const basic = Buffer.from(clientId + ":" + clientSecret).toString("base64");
  const response = await fetch(apiBase + "/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + basic,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "https://api.ebay.com/oauth/api_scope"
    })
  });
  if (!response.ok) throw new Error("eBay OAuth failed (" + response.status + "): " + (await response.text()).slice(0, 500));
  return (await response.json()).access_token;
}

const token = await getToken();
const imageDir = path.join(outDir, "images");
await mkdir(imageDir, { recursive: true });
const candidatesPath = path.join(outDir, "candidates.jsonl");
const reviewPath = path.join(outDir, "review.csv");
await writeFile(candidatesPath, "");
await writeFile(reviewPath, "image,segment,listing_title,listing_url,item_id,verified_card_name,year,set_name,card_number,notes\n");

const seenItems = new Set();
const seenImages = new Set();
let collected = 0;
let failures = 0;

async function searchPage(search, offset) {
  const url = new URL(apiBase + "/buy/browse/v1/item_summary/search");
  url.searchParams.set("q", search.q);
  url.searchParams.set("category_ids", search.category);
  url.searchParams.set("limit", "200");
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("filter", "buyingOptions:{FIXED_PRICE|AUCTION}");
  const response = await fetch(url, {
    headers: {
      Authorization: "Bearer " + token,
      "X-EBAY-C-MARKETPLACE-ID": marketplace,
      "Accept": "application/json"
    }
  });
  if (!response.ok) throw new Error("Browse API search failed (" + response.status + "): " + (await response.text()).slice(0, 500));
  return response.json();
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

for (const search of searches) {
  if (collected >= target) break;
  let offset = 0;
  while (collected < target && offset < 10000) {
    let page;
    try {
      page = await searchPage(search, offset);
    } catch (error) {
      console.error("Search failed for " + search.segment + " at offset " + offset + ": " + error.message);
      failures++;
      break;
    }
    const items = page.itemSummaries || [];
    if (!items.length) break;
    for (const item of items) {
      if (collected >= target) break;
      if (!item.itemId || seenItems.has(item.itemId)) continue;
      const imageUrl = item.image?.imageUrl;
      if (!imageUrl || seenImages.has(imageUrl)) continue;
      seenItems.add(item.itemId);
      seenImages.add(imageUrl);
      try {
        const imageResponse = await fetch(imageUrl);
        if (!imageResponse.ok) throw new Error("image HTTP " + imageResponse.status);
        const bytes = Buffer.from(await imageResponse.arrayBuffer());
        if (bytes.length < 3000) throw new Error("image too small to be a useful card photo");
        const type = (imageResponse.headers.get("content-type") || "").toLowerCase();
        const extension = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
        const filename = String(collected + 1).padStart(5, "0") + "-" + item.itemId.replace(/[^a-zA-Z0-9_-]/g, "_") + "." + extension;
        const relativeImage = "images/" + filename;
        await writeFile(path.join(imageDir, filename), bytes);
        const record = {
          image: relativeImage,
          segment: search.segment,
          itemId: item.itemId,
          listingTitle: item.title || "",
          listingUrl: item.itemWebUrl || "",
          imageUrl,
          price: item.price || null,
          sellerLabelIsUnverified: true
        };
        await appendFile(candidatesPath, JSON.stringify(record) + "\n");
        await appendFile(reviewPath, [
          relativeImage, search.segment, item.title || "", item.itemWebUrl || "",
          item.itemId, "", "", "", "", ""
        ].map(csvCell).join(",") + "\n");
        collected++;
        if (collected % 100 === 0) console.log("Collected " + collected + "/" + target + " listing photos.");
      } catch (error) {
        failures++;
        console.warn("Skipped image for " + item.itemId + ": " + error.message);
      }
    }
    offset += items.length;
    if (items.length < 200) break;
    await sleep(350);
  }
}

const report = {
  source: "eBay Browse API (official API; EBAY_US unless configured otherwise)",
  collectedListingPhotos: collected,
  targetListingPhotos: target,
  failedItems: failures,
  candidatesFile: candidatesPath,
  humanReviewFile: reviewPath,
  warning: "These are listing photos, not verified card labels. Listing titles may be wrong, photos may show multiple cards or lots, and a human must verify each card before an accuracy benchmark."
};
await writeFile(path.join(outDir, "collection-summary.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (collected < target) process.exitCode = 1;
