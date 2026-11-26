/* ═════════ BƯỚC 9 — LỌC DỮ LIỆU (FULL → CLEAN) VÀ KIỂM TRA GIÁ/TẤN ═════════
   Từ khóa loại trừ riêng từng sản phẩm (Q2), thứ tự ưu tiên nguồn & cột so trùng (Q4), hệ số khoảng giá k,
   xem trước, chạy và xem kết quả Q0–Q4, giá tham chiếu & cờ giá/tấn phi lý. */
import { useEffect, useMemo, useState } from "react";
import { Check, Undo2, Eye, ListOrdered, Columns3, RotateCcw, Ban, Scale, ArrowUp, ArrowDown } from "lucide-react";
import { useApp } from "../ui/store.jsx";
import { Card, Kpi, Btn, Pill, Callout, Table, StepHero, RunBar, Empty, Tabs, Toggle } from "../ui/components.jsx";
import { n, pct, usd, price } from "../ui/format.js";
import { compileTargets, shortExclusionWarnings, PRICE_BAND } from "../engine/steps/filter.js";

const PALETTE = ["#0B8A61", "#2a78d6", "#eb6834", "#6250d6", "#e87ba4", "#eda100"];
const lines = (t) => String(t || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
const RULE_LABEL = { Q0: "Q0 - Không nhận diện được sản phẩm", Q1: "Q1 - Trống cả ba giá trị gốc", Q2: "Q2 - Ngoài phạm vi nghiên cứu", Q3: "Q3 - Đơn giá × Lượng không khớp Trị giá", Q4: "Q4 - Trùng giữa các nguồn" };
const RULE_COLOR = { Q0: "#9A6B00", Q1: "#7B8AA8", Q2: "#E8590C", Q3: "#D6336C", Q4: "#7B3FE4" };
const RULES = ["Q0", "Q1", "Q2", "Q3", "Q4"];
const bandText = (p, k) => (p.ref ? `ngoài ${price(p.lo)} – ${price(p.hi)} USD/t (giá tham chiếu ÷ ${k} đến × ${k})` : "không đủ dữ liệu");

export function FilterStep() {
  const { state, run, query, toast, go } = useApp();
  const S = state?.settings || {};
  const R = state?.results?.filter;
  const years = state?.years?.map((y) => y.year) || [];
  const schemaDone = state?.steps?.find((s) => s.id === "schema")?.state === "done";
  const identifyDone = state?.steps?.find((s) => s.id === "identify")?.state === "done";
  const prods = S.targetProducts || [];
  const sKey = JSON.stringify(prods);
  const toDraft = () => prods.map((p) => (p.exclude || []).join("\n"));
  const [draft, setDraft] = useState(toDraft);
  const [pv, setPv] = useState(null);
  const [pvBusy, setPvBusy] = useState(false);
  useEffect(() => { setDraft(toDraft()); setPv(null); }, [sKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const def = useMemo(() => prods.map((p, i) => ({ ...p, exclude: lines(draft[i]) })), [sKey, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(def) !== sKey;
  const warns = useMemo(() => shortExclusionWarnings(def), [def]);
  const [testText, setTestText] = useState("");
  const tester = useMemo(() => compileTargets(def), [def]);
  const testRes = testText.trim() ? tester.test(testText) : null;
  const [info, setInfo] = useState(null);
  const sig = useMemo(() => JSON.stringify([state?.steps?.map((s) => s.state), S.sourcePriority, S.q4IgnoreColumns]), [state, S.sourcePriority, S.q4IgnoreColumns]);
  useEffect(() => { if (schemaDone) query("getFilterInfo").then(setInfo).catch(() => setInfo(null)); else setInfo(null); }, [schemaDone, sig, query]);
  const [tab, setTab] = useState("Q0");

  const apply = async () => {
    await run("Lưu từ khóa loại trừ", "updateSettings", { partial: { targetProducts: def } }, [], { success: "Đã lưu từ khóa loại trừ", successDesc: "Chỉ bước 9 trở đi cần chạy lại." });
  };
  const preview = async () => {
    setPvBusy(true);
    try { setPv(await query("previewExclusions", { def: { products: def } })); }
    catch (e) { toast("bad", "Không xem trước được", e.message); }
    finally { setPvBusy(false); }
  };

  const tot = R ? years.reduce((a, yr) => { const v = R.years[yr]; if (!v) return a; ["rows", "value", ...RULES, "kept", "keptValue", "suspect", "internalDup", "insane", "insaneValue"].forEach((k) => (a[k] = (a[k] || 0) + (v[k] || 0))); return a; }, {}) : null;
  const sampleCols = {
    base: [
      { key: "year", label: "Năm" }, { key: "row", label: "Dòng", num: true }, { key: "source", label: "Nguồn", className: "clip" },
      { key: "desc", label: "Mô tả hàng hóa", className: "clip", render: (r) => String(r.desc ?? "") },
    ],
    nums: [
      { key: "unitPrice", label: "Đơn giá", num: true, render: (r) => String(r.unitPrice ?? "") }, { key: "quantity", label: "Lượng", num: true, render: (r) => String(r.quantity ?? "") },
      { key: "unit", label: "ĐV" }, { key: "totalValue", label: "Trị giá", num: true, render: (r) => String(r.totalValue ?? "") },
    ],
  };
  const SAMPLE_COLS = {
    Q0: [...sampleCols.base, { key: "value", label: "Trị giá (sạch)", num: true, render: (r) => usd(r.value) }],
    Q1: [...sampleCols.base, ...sampleCols.nums],
    Q2: [...sampleCols.base, { key: "why", label: "Ghi chú phạm vi", className: "wrap-s", render: (r) => <span className="small">{r.why}</span> }, { key: "value", label: "Trị giá (sạch)", num: true, render: (r) => usd(r.value) }],
    Q3: [...sampleCols.base, ...sampleCols.nums, { key: "diff", label: "Lệch", num: true, render: (r) => <Pill tone="bad">{pct(r.diff, 0)}</Pill> }],
    Q4: [...sampleCols.base, { key: "keep", label: "Giữ bản ở nguồn", render: (r) => <b>{r.keep}</b> }, { key: "keepRow", label: "Dòng được giữ", num: true }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }],
    suspect: [...sampleCols.base, { key: "keep", label: "Nguồn ưu tiên", render: (r) => <b>{r.keep}</b> }, { key: "mk", label: "Số dòng A ≠ B", render: (r) => `${r.m} ≠ ${r.k}` }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }],
  };

  return (
    <>
      <StepHero id="filter" />
      <Callout kind="info" title="Full → Clean.">Mọi dòng giữ nguyên ở sheet <b>Full</b> kèm cột <b>Giữ lại sau lọc</b> và <b>Lý do loại</b>. Thứ tự: <b>Q0</b> không nhận diện được sản phẩm (bước 4) → <b>Q1</b> trống cả ba giá trị gốc → <b>Q2</b> ngoài phạm vi nghiên cứu (từ khóa loại trừ riêng của từng sản phẩm) → <b>Q3</b> đơn giá × lượng không khớp trị giá ({(S.valueToleranceMode || "auto") === "manual" ? `ngưỡng cố định ${Math.round((S.valueTolerance ?? 0.05) * 100)}%` : "ngưỡng tự tính cho từng năm"}, xem ở bước 8) → <b>Q4</b> trùng giữa các nguồn. Sau đó kiểm tra giá/tấn trên Clean. Các bước 10–15 chỉ dùng dòng <b>Clean</b>. Dòng trùng lặp cùng nguồn, nghi trùng, giá/tấn phi lý và ngoại lai IQR không bị loại — chỉ gắn cờ.</Callout>

      <Card title="Từ khóa loại trừ riêng từng sản phẩm (Q2)" icon={<Ban size={20} color="var(--phase-B)" />}
        sub="Xét từng sản phẩm dòng đã nhận diện được ở bước 4: mô tả có từ khóa loại trừ của sản phẩm nào thì sản phẩm đó bị gạt. Còn ít nhất một sản phẩm ⇒ giữ dòng; bị gạt hết ⇒ loại Q2. Không dùng mã HS."
        tools={<>
          {dirty && <Btn kind="ghost" size="sm" icon={Undo2} onClick={() => setDraft(toDraft())}>Hoàn tác</Btn>}
          <Btn kind="soft" size="sm" icon={Eye} disabled={!identifyDone || pvBusy || !prods.length} onClick={preview}>{pvBusy ? "Đang xem trước…" : "Xem trước"}</Btn>
          <Btn kind="primary" size="sm" color="var(--phase-B)" icon={Check} disabled={!dirty} onClick={apply}>Lưu</Btn>
        </>}>
        {!prods.length ? (
          <Callout kind="warn" title="Chưa khai sản phẩm mục tiêu.">Q0 và Q2 không áp dụng. Khai sản phẩm và từ khóa nhận diện ở <b>bước 4</b> trước. <Btn size="sm" kind="ghost" onClick={() => go("identify")}>Mở bước 4</Btn></Callout>
        ) : (
          <>
            {dirty && <Callout kind="warn">Có thay đổi chưa lưu — bấm <b>Lưu</b> để dùng khi chạy bước này.</Callout>}
            {warns.length > 0 && (
              <Callout kind="warn" title="Từ khóa loại trừ ngắn dễ khớp nhầm:">
                {warns.map((w) => `${w.product}: “${w.keyword}” (→ ${w.normalized})`).join(" · ")}. Sau khi bỏ dấu, một từ đơn từ 4 ký tự trở xuống dễ trùng với từ khác (vd “khô” → KHO trùng “kho”) — nên dùng cụm từ, vd “dạng khô”.
              </Callout>
            )}
            <div className="seg-grid">
              {prods.map((p, i) => (
                <div key={p.name + i} className="seg-card" style={{ "--seg-c": PALETTE[i % PALETTE.length] }}>
                  <div className="seg-head"><b>{p.name}</b><span className="small muted" style={{ marginLeft: "auto" }}>{(p.include || []).length} từ khóa nhận diện</span></div>
                  <div className="lab"><span>Từ khóa loại trừ — mỗi dòng một từ</span><span>{lines(draft[i]).length}</span></div>
                  <textarea className="input" style={{ minHeight: 84 }} value={draft[i] ?? ""} onChange={(e) => setDraft((d) => d.map((x, k) => (k === i ? e.target.value : x)))} placeholder={"UREA FORMALDEHYDE\nUREA PHOSPHATE"} />
                </div>
              ))}
            </div>
            <div className="hint mt12">So khớp như bước 4: chữ hoa, bỏ dấu, gộp khoảng trắng; từ khóa ≤ 4 chữ/số so theo ranh giới từ. Tên sản phẩm và từ khóa nhận diện sửa ở bước 4.</div>
            <div className="mt12">
              <input className="input" value={testText} onChange={(e) => setTestText(e.target.value)} placeholder="Thử nhanh: dán một mô tả hàng hóa để xem kết quả bước 4 + Q2" />
              {testRes && (
                <div className="test-res">
                  <b>Kết quả:</b>{" "}
                  {testRes.rule === "Q0" ? <Pill tone="bad">Q0 — không nhận diện được sản phẩm</Pill>
                    : testRes.rule === "Q2" ? <Pill tone="bad">Loại Q2 — ngoài phạm vi nghiên cứu</Pill>
                    : <Pill tone="ok">Giữ — {testRes.kept.join("; ")}</Pill>}
                  {testRes.excluded.map((x) => <span key={x.name} className="small"> · {x.name}: loại trừ <span className="chip">{x.keyword}</span></span>)}
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      {pv && <ExclusionPreview pv={pv} />}

      <div className="grid-2">
        <SourcePriority info={info} S={S} run={run} />
        <CompareColumns info={info} S={S} run={run} />
      </div>

      <PriceBandCard S={S} run={run} toast={toast} />

      <RunBar id="filter" label="Chạy lọc Full → Clean" note={dirty ? "Có thay đổi từ khóa loại trừ chưa lưu." : "Áp dụng Q0 → Q4, rồi kiểm tra giá/tấn trên Clean; dòng bị loại vẫn có ở sheet Full."} />

      {R && tot && (
        <>
          <div className="kpis mb12">
            <Kpi label="Dòng Clean" value={n(tot.kept)} sub={`${pct(tot.kept / Math.max(1, tot.rows), 1)} số dòng · ${usd(tot.keptValue)}`} color="var(--ok)" />
            {RULES.map((k) => <Kpi key={k} label={RULE_LABEL[k]} value={n(tot[k])} color={RULE_COLOR[k]} sub={(k === "Q0" || k === "Q2") && !R.targets.active ? "chưa khai sản phẩm mục tiêu" : k === "Q4" && tot.suspect ? `+ ${n(tot.suspect)} dòng nghi trùng (giữ lại)` : `${pct(tot[k] / Math.max(1, tot.rows), 1)} số dòng`} />)}
            <Kpi label="Giá/tấn phi lý – nghi sai đơn vị" value={n(tot.insane)} color="var(--bad)" sub={`trên Clean · ${usd(tot.insaneValue)} — chỉ gắn cờ`} />
            <Kpi label="Dòng trùng lặp cùng nguồn" value={n(tot.internalDup)} color="var(--text-3)" sub="chỉ gắn cờ, không loại" />
          </div>
          <Card title="Kết quả theo năm" sub="Phễu: Tổng → Q0 → Q1 → Q2 → Q3 → Q4 → Clean.">
            <Table columns={[
              { key: "y", label: "Năm" }, { key: "rows", label: "Tổng dòng (Full)", num: true, render: (r) => n(r.rows) },
              ...RULES.map((k) => ({ key: k, label: k, num: true, render: (r) => (r[k] ? <span style={{ color: RULE_COLOR[k], fontWeight: 700 }}>{n(r[k])}</span> : "0") })),
              { key: "kept", label: "Dòng Clean", num: true, render: (r) => <b style={{ color: "var(--ok-d)" }}>{n(r.kept)}</b> },
              { key: "keptValue", label: "Trị giá Clean", num: true, render: (r) => usd(r.keptValue) },
              { key: "dv", label: "Trị giá bị loại", num: true, render: (r) => usd(RULES.reduce((a, k) => a + (r.dropValue[k] || 0), 0)) },
              { key: "suspect", label: "Nghi trùng (giữ)", num: true, render: (r) => n(r.suspect) },
              { key: "insane", label: "Giá/tấn phi lý", num: true, render: (r) => n(r.insane) },
            ]} rows={years.filter((yr) => R.years[yr]).map((yr) => ({ y: yr, __key: yr, ...R.years[yr] }))} />
          </Card>
          <Card title="Giá tham chiếu & cờ giá/tấn phi lý theo sản phẩm" icon={<Scale size={20} color="var(--phase-B)" />} sub={`Giá tham chiếu = trung vị có trọng số trị giá của Unit Price (final), gộp mọi năm, trên dòng Clean thuộc đúng một sản phẩm, Unit (final) = TNE, không có giá trị bổ sung (cần ít nhất ${R.price.minRows} dòng). Cờ: mọi dòng Clean TNE ngoài khoảng — vẫn cộng trị giá và lượng, không dùng tính giá.`}>
            {!R.price.enabled && <Callout kind="warn">Đang tắt gắn cờ giá/tấn phi lý.</Callout>}
            <Table columns={[
              { key: "name", label: "Sản phẩm", render: (r) => <b>{r.name}</b> },
              { key: "eligible", label: "Dòng đủ điều kiện", num: true, render: (r) => n(r.eligible) },
              { key: "ref", label: "Giá tham chiếu (USD/t)", num: true, render: (r) => (r.ref ? <b>{price(r.ref)}</b> : <Pill tone="warn">không đủ dữ liệu</Pill>) },
              { key: "band", label: `Khoảng hợp lý (k = ${R.price.factor})`, render: (r) => <span className="small">{bandText(r, R.price.factor)}</span> },
              { key: "flagged", label: "Dòng gắn cờ", num: true, render: (r) => (r.flagged ? <b style={{ color: "var(--bad-d)" }}>{n(r.flagged)}</b> : "0") },
              { key: "flaggedValue", label: "Trị giá gắn cờ", num: true, render: (r) => usd(r.flaggedValue) },
            ]} rows={R.price.products.map((p, i) => ({ ...p, __key: i }))} />
          </Card>
          {R.targets.active && (
            <div className="grid-2">
              <div style={{ minWidth: 0 }}><Card title="Q2 theo sản phẩm × từ khóa loại trừ" sub="Dòng bị loại theo Q2 tính cho từ khóa đầu tiên khớp của từng sản phẩm.">
                {R.q2Table.length ? <Table maxHeight={360} columns={[{ key: "product", label: "Sản phẩm", render: (r) => <b>{r.product}</b> }, { key: "keyword", label: "Từ khóa loại trừ" }, { key: "rows", label: "Dòng loại", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá loại", num: true, render: (r) => usd(r.value) }]} rows={R.q2Table.map((r, i) => ({ ...r, __key: i }))} /> : <Empty title="Chưa khai từ khóa loại trừ nào" />}
              </Card></div>
              <div style={{ minWidth: 0 }}><Card title="Dòng Clean theo sản phẩm mục tiêu" sub="Một dòng thuộc nhiều sản phẩm được tính cho từng sản phẩm.">
                <Table columns={[{ key: "name", label: "Sản phẩm mục tiêu", render: (r) => <b>{r.name}</b> }, { key: "include", label: "Từ khóa nhận diện", num: true }, { key: "exclude", label: "Từ khóa loại trừ", num: true }, { key: "rows", label: "Dòng Clean", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={R.targets.products.map((p, i) => ({ ...p, __key: i }))} />
              </Card></div>
            </div>
          )}
          <Card title="Dòng bị loại & nghi trùng (mẫu)" sub="Tối đa 40 dòng mỗi nhóm. Đầy đủ trong tệp dữ liệu chi tiết (sheet Full, lọc cột Lý do loại) và tệp rà soát ở bước 17.">
            <Tabs color="var(--phase-B)" value={tab} onChange={setTab} tabs={[...RULES.map((k) => ({ value: k, label: k, count: R.samples[k].length })), { value: "suspect", label: "Nghi trùng", count: R.samples.suspect.length }]} />
            {R.samples[tab]?.length ? <Table maxHeight={380} columns={SAMPLE_COLS[tab]} rows={R.samples[tab].map((r, i) => ({ ...r, __key: i }))} /> : <Empty title="Không có dòng nào" />}
          </Card>
          {R.q4Pairs.length > 0 && (
            <Card title="Cặp nguồn trùng (Q4)" sub="A = nguồn bị so, B = nguồn ưu tiên có mặt trong nhóm giống hệt.">
              <Table columns={[{ key: "pair", label: "A → B", render: (r) => <b>{r.a} → {r.b}</b> }, { key: "dropped", label: "Dòng bị loại", num: true, render: (r) => n(r.dropped) }, { key: "droppedValue", label: "Trị giá bị loại", num: true, render: (r) => usd(r.droppedValue) }, { key: "suspect", label: "Nghi trùng (giữ)", num: true, render: (r) => n(r.suspect) }]} rows={R.q4Pairs.map((r, i) => ({ ...r, __key: i }))} />
            </Card>
          )}
          {R.q2Top.length > 0 && (
            <Card title="Mô tả bị loại theo Q2 nhiều trị giá nhất" sub="Rà nhanh: từ khóa loại trừ bắt nhầm hàng đúng phạm vi ⇒ sửa từ khóa loại trừ ở trên rồi chạy lại.">
              <Table maxHeight={360} columns={[{ key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "why", label: "Ghi chú phạm vi", className: "wrap-s" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={R.q2Top.map((r, i) => ({ ...r, __key: i }))} />
            </Card>
          )}
        </>
      )}
    </>
  );
}

/** Hệ số khoảng giá k và công tắc gắn cờ giá/tấn phi lý. */
function PriceBandCard({ S, run, toast }) {
  const k0 = S.priceBandFactor ?? PRICE_BAND.DEFAULT_K;
  const [k, setK] = useState(String(k0));
  useEffect(() => setK(String(k0)), [k0]);
  const num = Number(String(k).replace(",", "."));
  const ok = Number.isFinite(num) && num >= PRICE_BAND.MIN_K && num <= PRICE_BAND.MAX_K;
  const save = async () => {
    if (!ok) { toast("bad", "Không lưu được", `k phải từ ${PRICE_BAND.MIN_K} đến ${PRICE_BAND.MAX_K}.`); return; }
    await run("Cập nhật hệ số khoảng giá", "updateSettings", { partial: { priceBandFactor: num } });
  };
  return (
    <Card title="Kiểm tra giá/tấn trên Clean" icon={<Scale size={20} color="var(--phase-B)" />} sub="Chạy sau Q1–Q4. Giá tham chiếu tính riêng từng sản phẩm; khoảng hợp lý đối xứng = giá tham chiếu ÷ k đến × k.">
      <Toggle checked={S.priceSanityCheck !== false} onChange={(v) => run("Cập nhật", "updateSettings", { partial: { priceSanityCheck: v } })} color="var(--phase-B)" label="Gắn cờ giá/tấn phi lý (nghi sai đơn vị): dòng vẫn ở Clean, vẫn cộng trị giá và lượng, không dùng tính giá" />
      <div className="row mt12" style={{ gap: 8 }}>
        <span className="label" style={{ margin: 0 }}>Hệ số k</span>
        <input className="input" style={{ width: 90 }} inputMode="decimal" value={k} onChange={(e) => setK(e.target.value)} />
        <Btn size="sm" kind="soft" disabled={String(num) === String(k0) || !String(k).trim()} onClick={save}>Áp dụng</Btn>
        {!ok && <span className="small" style={{ color: "var(--bad)" }}>k phải từ {PRICE_BAND.MIN_K} đến {PRICE_BAND.MAX_K}</span>}
      </div>
      <div className="hint mt8">Mặc định k = {PRICE_BAND.DEFAULT_K}. Giới hạn trên {PRICE_BAND.MAX_K}: với k² &lt; 1.000, mọi lỗi nhầm kg/tấn (giá lệch đúng 1.000 lần) đều rơi ra ngoài khoảng. Ví dụ giá tham chiếu 574 USD/t, k = 30 ⇒ ngoài 19 – 17.220 USD/t bị gắn cờ.</div>
    </Card>
  );
}

/** Xem trước Q2 trên các dòng đã nhận diện ở bước 4 (không thay đổi kết quả đang có). */
function ExclusionPreview({ pv }) {
  const T = pv.totals;
  return (
    <Card title="Xem trước Q2 (từ khóa loại trừ đang soạn)" sub="Chạy trên các dòng đã nhận diện ở bước 4, chưa áp dụng Q1, Q3, Q4 — không thay đổi kết quả đang có.">
      {!pv.ready ? <Callout kind="info">Chạy bước 4 trước để xem trước Q2.</Callout> : !pv.active ? <Callout kind="info">Chưa khai sản phẩm ⇒ Q2 không áp dụng.</Callout> : !pv.sameProducts ? <Callout kind="warn">Danh sách sản phẩm đã đổi sau khi chạy bước 4 — chạy lại bước 4 trước.</Callout> : (
        <>
          <div className="kpis mb12">
            <Kpi label="Dòng đã nhận diện" value={n(T.identified)} sub={usd(T.identifiedValue)} color="var(--text-3)" />
            <Kpi label="Giữ ở Q2" value={n(T.kept)} sub={usd(T.keptValue)} color="var(--ok)" />
            <Kpi label="Loại ở Q2" value={n(T.dropped)} sub={usd(T.droppedValue)} color="#E8590C" />
          </div>
          <div className="grid-2">
            <div style={{ minWidth: 0 }}>
              <div className="label mb8">Theo sản phẩm × từ khóa loại trừ</div>
              <Table maxHeight={320} columns={[{ key: "product", label: "Sản phẩm" }, { key: "keyword", label: "Từ khóa" }, { key: "rows", label: "Dòng loại", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={pv.table.map((r, i) => ({ ...r, __key: i }))} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="label mb8">Mô tả bị loại (nhiều trị giá nhất)</div>
              <Table maxHeight={320} columns={[{ key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "why", label: "Ghi chú phạm vi", className: "wrap-s" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }]} rows={pv.dropped.map((r, i) => ({ ...r, __key: i }))} />
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

/** Thứ tự ưu tiên nguồn dữ liệu (Q4). */
function SourcePriority({ info, S, run }) {
  const [order, setOrder] = useState(null);
  const key = info ? info.order.join("§") : "";
  useEffect(() => { setOrder(info ? [...info.order] : null); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const byName = useMemo(() => Object.fromEntries((info?.sources || []).map((s) => [s.name, s])), [info]);
  const dirty = order && info && order.join("§") !== info.order.join("§");
  const move = (i, dir) => setOrder((o) => { const a = [...o]; const j = i + dir; if (j < 0 || j >= a.length) return o; [a[i], a[j]] = [a[j], a[i]]; return a; });
  return (
    <Card title="Thứ tự ưu tiên nguồn (Q4)" icon={<ListOrdered size={20} color="var(--phase-B)" />} sub="Trong mỗi nhóm dòng giống hệt, bản ở nguồn đứng trên được giữ. Mặc định: nguồn mang tên quốc gia → nguồn khác → nguồn đuôi (EXP)/(QK).">
      {!info ? <Empty title="Cần xác nhận ánh xạ cột (bước 2) để xem danh sách nguồn" /> : (
        <>
          {!info.mapped && <Callout kind="info">Chưa ánh xạ cột <b>Nguồn dữ liệu</b> ở bước 2 ⇒ dùng tên tệp làm nguồn.</Callout>}
          {info.sources.length < 2 && <div className="hint mb8">Chỉ có một nguồn ⇒ Q4 không loại dòng nào.</div>}
          <div className="tbl-wrap" style={{ maxHeight: 300 }}>
            <table className="tbl">
              <thead><tr><th>#</th><th>Nguồn</th><th className="num">Số dòng</th><th>Nhóm mặc định</th><th /></tr></thead>
              <tbody>
                {(order || []).map((nm, i) => (
                  <tr key={nm}>
                    <td>{i + 1}</td><td><b>{nm}</b></td><td className="num">{n(byName[nm]?.rows)}</td><td className="small muted">{byName[nm]?.tierLabel}</td>
                    <td className="nowrap">
                      <button className="seg-ico" disabled={i === 0} onClick={() => move(i, -1)} title="Lên"><ArrowUp size={14} /></button>
                      <button className="seg-ico" disabled={i === order.length - 1} onClick={() => move(i, 1)} title="Xuống"><ArrowDown size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row mt12">
            <Btn size="sm" kind="primary" color="var(--phase-B)" icon={Check} disabled={!dirty} onClick={() => run("Lưu thứ tự nguồn", "updateSettings", { partial: { sourcePriority: order } })}>Lưu thứ tự</Btn>
            {(S.sourcePriority || []).length > 0 && <Btn size="sm" kind="ghost" icon={RotateCcw} onClick={() => run("Về thứ tự mặc định", "updateSettings", { partial: { sourcePriority: [] } })}>Về mặc định</Btn>}
            {dirty && <span className="small" style={{ color: "var(--warn-d)" }}>Chưa lưu</span>}
          </div>
        </>
      )}
    </Card>
  );
}

/** Cột gốc dùng để so trùng (Q4) — mặc định mọi cột trừ cột Nguồn. */
function CompareColumns({ info, S, run }) {
  const ign = new Set(S.q4IgnoreColumns || []);
  const toggle = (h, on) => {
    const next = new Set(ign);
    if (on) next.delete(h); else next.add(h);
    run("Cập nhật cột so trùng", "updateSettings", { partial: { q4IgnoreColumns: [...next] } });
  };
  return (
    <Card title="Cột so trùng (Q4)" icon={<Columns3 size={20} color="var(--phase-B)" />} sub="Hai dòng chỉ là trùng khi giống hệt MỌI cột được chọn: chữ so sau chuẩn hóa, số làm tròn 4 chữ số thập phân, ngày phải cùng ngày. Thiết kế mặc định: mọi cột gốc trừ cột Nguồn.">
      {!info ? <Empty title="Cần xác nhận ánh xạ cột (bước 2)" /> : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 6 }}>
            {info.headers.map((h) => <Toggle key={h} checked={!ign.has(h)} onChange={(v) => toggle(h, v)} color="var(--phase-B)" label={h} />)}
          </div>
          {ign.size > 0 && <div className="hint mt8">Đang bỏ qua {ign.size} cột. Chỉ bỏ qua khi một nguồn không có cột đó (ví dụ cột chỉ có ở một nhà cung cấp dữ liệu).</div>}
        </>
      )}
    </Card>
  );
}
