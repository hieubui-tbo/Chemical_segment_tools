// Chạy toàn bộ pipeline bằng Node (không cần giao diện) — dùng kiểm thử với dữ liệu thật
// npm run pipeline -- <file dữ liệu> [<file bộ từ khóa> | ""] [<tệp hồ sơ .json>]
import { readFileSync } from "node:fs";
import { Engine } from "../src/engine/engine.js";
const [,, dataPath, kwPath, ...rest] = process.argv;
const t0 = Date.now();
const e = new Engine();
let last = 0;
e.onProgress = ({ step, pct, message }) => { if (Date.now() - last > 3000) { last = Date.now(); console.log(`  … ${step} ${(pct*100).toFixed(0)}% ${message}`); } };
const buf = readFileSync(dataPath);
const r = e.addFiles([{ name: dataPath.split("/").pop(), buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) }]);
console.log("Sources:", r.sources.map((s) => `${s.sheet}:${s.year}:${s.nRows}r:hdr${s.headerRowNo}`).join(" | "), "errors", r.errors, `${Date.now()-t0}ms`);
e.confirmSources([]);
const si = e.getSchemaInfo();
console.log("Auto mapping:", JSON.stringify(si.global));
console.log("Schema validation:", si.validation);
e.confirmSchema();
// tham số thứ 3 (tùy chọn): tệp hồ sơ sản phẩm .json (sản phẩm mục tiêu, thứ tự nguồn…)
if (rest[0]) { const pr = e.applyProfile(JSON.parse(readFileSync(rest[0], "utf8"))); console.log("Profile:", e.profile?.name, pr.warnings?.length ? pr.warnings : ""); }
if (kwPath) { const kb = readFileSync(kwPath); const k = e.loadKeywords(kb.buffer.slice(kb.byteOffset, kb.byteOffset + kb.byteLength), kwPath.split("/").pop()); console.log("Keywords:", k.segments.map((s) => `${s.name}(${s.include.length}/-${s.exclude.length})`).join(", "), "LOẠI TRỪ → loại trừ của sản phẩm (bước 9):", k.movedExclusions || 0, "bỏ (chưa khai sản phẩm):", k.droppedExclusions || 0, "conflicts", k.conflicts.length); }
else if (!e.refs.keywords) e.skipStep("keywords");
for (const st of ["quality", "identify", "entity", "backfill", "units", "validate", "filter", "ranking"]) { const t = Date.now(); e.runStep(st); console.log(`✓ ${st} ${Date.now()-t}ms`); }
const F = e.results.filter; for (const [yr, v] of Object.entries(F.years)) console.log(`  ${yr}: Q1 ${v.Q1} · Q2 ${v.Q2} · Q3 ${v.Q3} · Q4 ${v.Q4} (nghi trùng ${v.suspect}) ⇒ Clean ${v.kept}/${v.rows}`);
e.skipStep("industry"); console.log("✓ industry skipped");
for (const st of ["classify","iqr","metrics"]) { const t = Date.now(); e.runStep(st); console.log(`✓ ${st} ${Date.now()-t}ms`); }
console.log(`TOTAL ${Date.now()-t0}ms  heap ${(process.memoryUsage().heapUsed/1e6).toFixed(0)}MB`);
globalThis.__engine = e;
export default e;
