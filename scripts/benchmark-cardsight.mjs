#!/usr/bin/env node
/**
 * CardSight 100-card eBay sold-listing pilot.
 *
 * Manifest: JSONL, one image per line:
 * {"image":"images/scan-001.jpg","segment":"baseball","expected":[{"cardId":"...","name":"...","year":"2024","manufacturer":"Topps","releaseName":"Series 1","number":"101"}]}
 *
 * Ground truth must be independently verified by a human. Do not use the
 * provider's own prediction as expected truth.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { CardSightAI } from "cardsightai";

const DEFAULT_TARGET_CARDS = 100;
const key = process.env.CARDSIGHTAI_API_KEY;
if (!key) {
  console.error("Missing CARDSIGHTAI_API_KEY environment variable. Never commit an API key.");
  process.exit(2);
}
const args = process.argv.slice(2);
const arg = name => { const i=args.indexOf(name); return i>=0?args[i+1]:null; };
const manifestArg = arg("--manifest");
if (!manifestArg) {
  console.error("Usage: CARDSIGHTAI_API_KEY=... node scripts/benchmark-cardsight.mjs --manifest data/benchmark-100.jsonl --target 100 [--out benchmark-results]");
  process.exit(2);
}
const outputDir = path.resolve(arg("--out") || "benchmark-results");
const targetCards = Math.max(1, Math.min(100, Number(arg("--target") || DEFAULT_TARGET_CARDS)));
const manifestPath = path.resolve(manifestArg);
const client = new CardSightAI({apiKey:key});
const norm = v => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g,"");
const fields = ["name","year","manufacturer","releaseName","setName","number"];
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const csv = rows => rows.map(row=>row.map(v=>{const s=String(v??"");return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(",")).join("\n");

const raw = await readFile(manifestPath,"utf8");
const entries = raw.split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{
  try { return JSON.parse(line); } catch { throw new Error("Invalid JSON on manifest line "+(i+1)); }
});
const expectedCount = entries.reduce((n,e)=>n+(Array.isArray(e.expected)?e.expected.length:0),0);
if (expectedCount !== targetCards) {
  console.error("Manifest contains "+expectedCount+" expected cards; benchmark requires exactly "+targetCards+".");
  process.exit(2);
}
for (let i=0;i<entries.length;i++) {
  if (!entries[i].image || !entries[i].segment || !Array.isArray(entries[i].expected) || !entries[i].expected.length) {
    throw new Error("Manifest line "+(i+1)+" needs image, segment shortname, and a non-empty expected[] array.");
  }
  for (const truth of entries[i].expected) {
    if (!truth.cardId && !truth.name) throw new Error("Every expected card needs cardId or name for strict matching (manifest line "+(i+1)+").");
  }
}
console.log("Benchmark target: "+targetCards+" cards across "+entries.length+" photographs.");
console.log("This will make up to "+entries.length+" paid identification calls. Pricing calls are deliberately excluded.");
console.log("Running sequentially to avoid rate spikes.");

const rows=[];
const perSegment={};
let matched=0, falsePositives=0, apiErrors=0, high=0,medium=0,low=0,unknown=0;
const segmentKey = e => String(e.segment || "unspecified");
const detectionMatches = (truth,det) => {
  const card=det?.card||{};
  if (truth.cardId) return norm(truth.cardId)===norm(card.id);
  const provided=fields.filter(f=>truth[f]!==undefined && truth[f]!==null && String(truth[f]).trim()!=="");
  return provided.length>=2 && provided.every(f=>norm(truth[f])===norm(card[f]));
};
const waitForRetry = async (error,attempt) => {
  const msg=String(error?.message||error);
  if (attempt>=5 || !/(429|rate.?limit|temporar|timeout|502|503|504)/i.test(msg)) throw error;
  const ms=Math.min(60000,2000*Math.pow(2,attempt));
  console.warn("Transient API error; retrying in "+ms+"ms: "+msg);
  await sleep(ms);
};
for (let index=0;index<entries.length;index++) {
  const entry=entries[index];
  const imagePath=path.resolve(path.dirname(manifestPath),entry.image);
  let response, lastError;
  for(let attempt=0;attempt<6;attempt++) {
    try {
      const buf=await readFile(imagePath);
      const imageBuffer=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
      response=await client.identify.cardBySegment(entry.segment,imageBuffer);
      break;
    } catch(error) {
      lastError=error;
      try { await waitForRetry(error,attempt); } catch { break; }
    }
  }
  const detections=response?.data?.detections || [];
  if (!response) {
    apiErrors++;
    const seg=segmentKey(entry);
    perSegment[seg] ||= {expected:0,matched:0,missed:0,falsePositives:0};
    perSegment[seg].expected += entry.expected.length;
    perSegment[seg].missed += entry.expected.length;
    rows.push([index+1,entry.image,seg,"API_ERROR",String(lastError?.message||lastError||"Unknown error"),entry.expected.length,0,0]);
    console.error("["+ (index+1)+"/"+entries.length +"] API ERROR "+entry.image+": "+String(lastError?.message||lastError));
    continue;
  }
  const used=new Set();
  let imageMatched=0;
  for(const truth of entry.expected) {
    const seg=segmentKey(entry);
    perSegment[seg] ||= {expected:0,matched:0,missed:0,falsePositives:0};
    perSegment[seg].expected++;
    const foundIndex=detections.findIndex((d,i)=>!used.has(i)&&detectionMatches(truth,d));
    if(foundIndex>=0) {
      used.add(foundIndex); matched++;imageMatched++;perSegment[seg].matched++;
      const conf=detections[foundIndex].confidence;
      if(conf==="High")high++;else if(conf==="Medium")medium++;else if(conf==="Low")low++;else unknown++;
      rows.push([index+1,entry.image,seg,"MATCH",conf||"Unknown",truth.cardId||truth.name,detections[foundIndex]?.card?.id||"",detections[foundIndex]?.card?.name||""]);
    } else {
      perSegment[seg].missed++;
      rows.push([index+1,entry.image,seg,"MISSED","",truth.cardId||truth.name,"",""]);
    }
  }
  for(let i=0;i<detections.length;i++) if(!used.has(i)) {
    falsePositives++;
    const seg=segmentKey(entry);perSegment[seg] ||= {expected:0,matched:0,missed:0,falsePositives:0};perSegment[seg].falsePositives++;
    rows.push([index+1,entry.image,seg,"FALSE_POSITIVE",detections[i]?.confidence||"Unknown","",detections[i]?.card?.id||"",detections[i]?.card?.name||""]);
  }
  if(index===0 || (index+1)%25===0 || index===entries.length-1) {
    console.log("["+(index+1)+"/"+entries.length+"] cards matched so far: "+matched+"/"+expectedCount+" ("+(expectedCount?((matched/expectedCount)*100).toFixed(2):"0")+"%)");
  }
  await sleep(250);
}
const precision=matched+falsePositives?matched/(matched+falsePositives):0;
const recall=expectedCount?matched/expectedCount:0;
const summary={
  provider:"CardSight AI",benchmark:"100 independently labeled card detections",
  runAt:new Date().toISOString(),manifest:manifestPath,photographs:entries.length,
  expectedCards:expectedCount,matched,missed:expectedCount-matched,falsePositives,apiErrors,
  exactMatchRecallPercent:Number((recall*100).toFixed(2)),
  detectionPrecisionPercent:Number((precision*100).toFixed(2)),
  f1Percent:Number((precision+recall?2*precision*recall/(precision+recall):0)*100).toFixed(2),
  matchedConfidence:{high,medium,low,unknown},perSegment:perSegment,
  methodology:"Strict exact cardId match when supplied; otherwise every provided identity field must match exactly after case/punctuation normalization. Ground truth must be independently verified. API errors are counted as not correctly identified in recall, and are separately reported so operational failures are distinguishable from recognition misses."
};
await mkdir(outputDir,{recursive:true});
await writeFile(path.join(outputDir,"summary.json"),JSON.stringify(summary,null,2));
await writeFile(path.join(outputDir,"detections.csv"),csv([["image_number","image","segment","result","confidence","expected_card","identified_card_id","identified_card_name"],...rows]));
console.log("\n100-CARD PILOT COMPLETE");
console.log(JSON.stringify(summary,null,2));
console.log("Saved "+path.join(outputDir,"summary.json")+" and detections.csv");
