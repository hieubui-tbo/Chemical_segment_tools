/* ═════════ BƯỚC 8 — LỌC DỮ LIỆU (FULL → CLEAN) ═════════
   Khai sản phẩm mục tiêu (Q2), thứ tự ưu tiên nguồn & cột so trùng (Q4), xem trước, chạy và xem kết quả Q1–Q4. */
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, ArrowUp, ArrowDown, Check, Undo2, Eye, ListOrdered, Columns3, RotateCcw, Target } from "lucide-react";
import { useApp } from "../ui/store.jsx";
import { Card, Kpi, Btn, Pill, Callout, Table, StepHero, RunBar, Empty, Tabs, Toggle } from "../ui/components.jsx";
import { n, pct, usd } from "../ui/format.js";
import { compileTargets, Q2_WHY } from "../engine/steps/filter.js";

const PALETTE = ["#0B8A61", "#2a78d6", "#eb6834", "#6250d6", "#e87ba4", "#eda100"];
let _pid = 0;
const lines = (t) => String(t || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
const toDraft = (S) => ({
  products: (S.targetProducts || []).map((p) => ({ id: ++_pid, name: p.name, inc: (p.include || []).join("\n"), exc: (p.exclude || []).join("\n") })),
  excl: (S.targetExclusions || []).join("\n"),
});
const fromDraft = (d) => ({
  products: d.products.map((p) => ({ name: p.name.trim(), include: lines(p.inc), exclude: lines(p.exc) })).filter((p) => p.name || p.include.length),
  exclusions: lines(d.excl),
});
const RULE_LABEL = { Q1: "Q1 - Trống cả ba giá trị gốc", Q2: "Q2 - Không phải sản phẩm mục tiêu", Q3: "Q3 - Đơn giá × Lượng không khớp Trị giá", Q4: "Q4 - Trùng giữa các nguồn" };
const RULE_COLOR = { Q1: "#7B8AA8", Q2: "#E8590C", Q3: "#D6336C", Q4: "#7B3FE4" };

export function FilterStep() {
  const { state, run, query, toast } = useApp();
  const S = state?.settings || {};
  const R = state?.results?.filter;
  const years = state?.years?.map((y) => y.year) || [];
  const schemaDone = state?.steps?.find((s) => s.id === "schema")?.state === "done";
  const sKey = JSON.stringify([S.targetProducts, S.targetExclusions]);
  const [draft, setDraft] = useState(() => toDraft(S));
  const [base, setBase] = useState(() => JSON.stringify(fromDraft(toDraft(S))));
  const [pv, setPv] = useState(null);
  const [pvBusy, setPvBusy] = useState(false);
  useEffect(() => { const d = toDraft(S); setDraft(d); setBase(JSON.stringify(fromDraft(d))); setPv(null); }, [sKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const def = useMemo(() => fromDraft(draft), [draft]);
  const dirty = JSON.stringify(def) !== base;
  const [testText, setTestText] = useState("");
  const tester = useMemo(() => compileTargets(def.products, def.exclusions), [def]);
  const testRes = testText.trim() ? tester.match(testText) : null;
  const [info, setInfo] = useState(null);
  const sig = useMemo(() => JSON.stringify([state?.steps?.map((s) => s.state), S.sourcePriority, S.q4IgnoreColumns]), [state, S.sourcePriority, S.q4IgnoreColumns]);
  useEffect(() => { if (schemaDone) query("getFilterInfo").then(setInfo).catch(() => setInfo(null)); else setInfo(null); }, [schemaDone, sig, query]);
  const [tab, setTab] = useState("Q2");

  const updP = (id, patch) => setDraft((d) => ({ ...d, products: d.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const moveP = (i, dir) => setDraft((d) => { const a = [...d.products]; const j = i + dir; if (j < 0 || j >= a.length) return d; [a[i], a[j]] = [a[j], a[i]]; return { ...d, products: a }; });
  const delP = (p) => { if (!lines(p.inc).length || window.confirm(`Xóa sản phẩm mục tiêu "${p.name}"?`)) setDraft((d) => ({ ...d, products: d.products.filter((x) => x.id !== p.id) })); };
  const addP = () => setDraft((d) => ({ ...d, products: [...d.products, { id: ++_pid, name: `Sản phẩm ${d.products.length + 1}`, inc: "", exc: "" }] }));
  const addTerm = (term, target) => {
    if (target === "__excl") setDraft((d) => ({ ...d, excl: (d.excl ? d.excl + "\n" : "") + term }));
    else setDraft((d) => ({ ...d, products: d.products.map((p) => (String(p.id) === target ? { ...p, inc: (p.inc ? p.inc + "\n" : "") + term } : p)) }));
  };
  const apply = async () => {
    const r = await run("Lưu sản phẩm mục tiêu", "updateSettings", { partial: { targetProducts: def.products, targetExclusions: def.exclusions } }, [], { success: "Đã lưu sản phẩm mục tiêu", successDesc: "Bước 8 trở đi sẽ tính lại khi bạn chạy." });
    if (r) setBase(JSON.stringify(def));
  };
  const preview = async () => {
    setPvBusy(true);
    try { setPv(await query("previewTargets", { def })); }
    catch (e) { toast("bad", "Không xem trước được", e.message); }
    finally { setPvBusy(false); }
  };

  const tot = R ? years.reduce((a, yr) => { const v = R.years[yr]; if (!v) return a; ["rows", "value", "Q1", "Q2", "Q3", "Q4", "kept", "keptValue", "suspect", "internalDup"].forEach((k) => (a[k] = (a[k] || 0) + v[k])); return a; }, {}) : null;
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
    Q1: [...sampleCols.base, ...sampleCols.nums],
    Q2: [...sampleCols.base, { key: "why", label: "Lý do", className: "wrap-s", render: (r) => <span className="small">{r.why}</span> }, { key: "value", label: "Trị giá (sạch)", num: true, render: (r) => usd(r.value) }],
    Q3: [...sampleCols.base, ...sampleCols.nums, { key: "diff", label: "Lệch", num: true, render: (r) => <Pill tone="bad">{pct(r.diff, 0)}</Pill> }],
    Q4: [...sampleCols.base, { key: "keep", label: "Giữ bản ở nguồn", render: (r) => <b>{r.keep}</b> }, { key: "keepRow", label: "Dòng được giữ", num: true }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }],
    suspect: [...sampleCols.base, { key: "keep", label: "Nguồn ưu tiên", render: (r) => <b>{r.keep}</b> }, { key: "mk", label: "Số dòng A ≠ B", render: (r) => `${r.m} ≠ ${r.k}` }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }],
  };

  return (
    <>
      <StepHero id="filter" />
      <Callout kind="info" title="Full → Clean.">Mọi dòng giữ nguyên ở sheet <b>Full</b> kèm cột <b>Giữ lại sau lọc</b> và <b>Lý do loại</b>. Áp dụng lần lượt <b>Q1</b> trống cả ba giá trị gốc → <b>Q2</b> không phải sản phẩm mục tiêu → <b>Q3</b> đơn giá × lượng không khớp trị giá ({(S.valueToleranceMode || "auto") === "manual" ? `ngưỡng cố định ${Math.round((S.valueTolerance ?? 0.05) * 100)}%` : "ngưỡng tự tính cho từng năm"}, xem ở bước 7) → <b>Q4</b> trùng giữa các nguồn. Các bước 9–14 chỉ dùng dòng <b>Clean</b>. Dòng trùng lặp cùng nguồn, giá/tấn phi lý và ngoại lai IQR không bị loại — chỉ gắn cờ.</Callout>

      <Card title="Sản phẩm mục tiêu (Q2)" icon={<Target size={20} color="var(--phase-B)" />}
        sub={`${def.products.length} sản phẩm · ${n(def.products.reduce((a, p) => a + p.include.length, 0))} từ khóa nhận diện · ${n(def.exclusions.length)} từ khóa loại trừ chung. Dòng được giữ khi mô tả có từ khóa nhận diện của ít nhất một sản phẩm và không có từ khóa loại trừ.`}
        tools={<>
          <Btn kind="soft" size="sm" icon={Plus} onClick={addP}>Thêm sản phẩm</Btn>
          {dirty && <Btn kind="ghost" size="sm" icon={Undo2} onClick={() => setDraft(toDraft({ targetProducts: JSON.parse(base).products, targetExclusions: JSON.parse(base).exclusions }))}>Hoàn tác</Btn>}
          <Btn kind="soft" size="sm" icon={Eye} disabled={!state?.years?.length || pvBusy} onClick={preview}>{pvBusy ? "Đang xem trước…" : "Xem trước"}</Btn>
          <Btn kind="primary" size="sm" color="var(--phase-B)" icon={Check} disabled={!dirty} onClick={apply}>Lưu</Btn>
        </>}>
        {dirty && <Callout kind="warn">Có thay đổi chưa lưu — bấm <b>Lưu</b> để dùng khi chạy bước này.</Callout>}
        {!def.products.length && !def.exclusions.length && <Callout kind="warn" title="Chưa khai sản phẩm mục tiêu.">Quy tắc Q2 chưa áp dụng — mọi mô tả đều được giữ. Bấm <b>Thêm sản phẩm</b> và khai từ khóa nhận diện (nên gồm các cách viết đa ngôn ngữ).</Callout>}
        <div className="seg-grid">
          {draft.products.map((p, i) => (
            <div key={p.id} className="seg-card" style={{ "--seg-c": PALETTE[i % PALETTE.length] }}>
              <div className="seg-head">
                <input className="input" value={p.name} onChange={(e) => updP(p.id, { name: e.target.value })} placeholder="Tên sản phẩm mục tiêu" />
                <button className="seg-ico" title="Lên" disabled={i === 0} onClick={() => moveP(i, -1)}><ArrowUp size={15} /></button>
                <button className="seg-ico" title="Xuống" disabled={i === draft.products.length - 1} onClick={() => moveP(i, 1)}><ArrowDown size={15} /></button>
                <button className="seg-ico" title="Xóa sản phẩm" onClick={() => delP(p)}><Trash2 size={15} /></button>
              </div>
              <div className="lab"><span>Từ khóa nhận diện — mỗi dòng một từ</span><span>{lines(p.inc).length}</span></div>
              <textarea className="input" value={p.inc} onChange={(e) => updP(p.id, { inc: e.target.value })} placeholder={"UREA\nCARBAMIDE\nURE\nUREIA"} />
              <div className="lab"><span>Từ khóa loại trừ của sản phẩm này</span><span>{lines(p.exc).length}</span></div>
              <textarea className="input" style={{ minHeight: 64 }} value={p.exc} onChange={(e) => updP(p.id, { exc: e.target.value })} placeholder={"UREA FORMALDEHYDE\nUREA PHOSPHATE"} />
            </div>
          ))}
          <div className="seg-card out">
            <div className="seg-head"><b style={{ color: "var(--bad-d)" }}>Từ khóa loại trừ chung</b></div>
            <div className="hint">Áp dụng cho mọi sản phẩm mục tiêu: mô tả chứa các từ này bị loại theo Q2 (ví dụ: hàng khác lẫn trong dữ liệu vận đơn).</div>
            <textarea className="input" value={draft.excl} onChange={(e) => setDraft((d) => ({ ...d, excl: e.target.value }))} placeholder={"AMMONIUM SULPHATE\nTHIOUREA"} />
          </div>
        </div>
        <div className="hint mt12">Quy ước: so khớp chuỗi con sau khi chuyển chữ hoa, bỏ dấu, gộp khoảng trắng (giữ dấu câu) · từ khóa ngắn ≤ 4 chữ/số (DAP, UREA) so theo ranh giới từ ⇒ UREA không khớp THIOUREA · chỉ xét mô tả hàng hóa, không dùng mã HS · mô tả trống bị loại.</div>
        <div className="mt12">
          <input className="input" value={testText} onChange={(e) => setTestText(e.target.value)} placeholder="Thử nhanh: dán một mô tả hàng hóa để xem có được giữ không" />
          {testRes && (
            <div className="test-res">
              <b>Kết quả:</b>{" "}
              {testRes.ok ? <Pill tone="ok">Giữ{testRes.product >= 0 ? ` — ${tester.prods[testRes.product].name}` : ""}</Pill> : <Pill tone="bad">Loại (Q2) — {Q2_WHY[testRes.why]}</Pill>}
              {testRes.why === "inactive" && <span className="muted small"> · chưa khai sản phẩm mục tiêu</span>}
              {testRes.inc && <span className="small"> · khớp <span className="chip">{testRes.inc.raw}</span></span>}
              {testRes.exc && <span className="small"> · loại trừ <span className="chip">{testRes.exc.raw}</span></span>}
            </div>
          )}
        </div>
      </Card>

      {pv && <TargetPreview pv={pv} products={draft.products} onAdd={addTerm} />}

      <div className="grid-2">
        <SourcePriority info={info} S={S} run={run} />
        <CompareColumns info={info} S={S} run={run} />
      </div>

      <RunBar id="filter" label="Chạy lọc Full → Clean" note={dirty ? "Có thay đổi sản phẩm mục tiêu chưa lưu." : "Áp dụng lần lượt Q1 → Q4; dòng bị loại vẫn có ở sheet Full."} />

      {R && tot && (
        <>
          <div className="kpis mb12">
            <Kpi label="Dòng Clean" value={n(tot.kept)} sub={`${pct(tot.kept / Math.max(1, tot.rows), 1)} số dòng · ${usd(tot.keptValue)}`} color="var(--ok)" />
            {["Q1", "Q2", "Q3", "Q4"].map((k) => <Kpi key={k} label={RULE_LABEL[k]} value={n(tot[k])} color={RULE_COLOR[k]} sub={k === "Q2" && !R.targets.active ? "chưa khai sản phẩm mục tiêu" : k === "Q4" && tot.suspect ? `+ ${n(tot.suspect)} dòng nghi trùng (giữ lại)` : `${pct(tot[k] / Math.max(1, tot.rows), 1)} số dòng`} />)}
            <Kpi label="Dòng trùng lặp cùng nguồn" value={n(tot.internalDup)} color="var(--text-3)" sub="chỉ gắn cờ, không loại" />
          </div>
          <Card title="Kết quả theo năm">
            <Table columns={[
              { key: "y", label: "Năm" }, { key: "rows", label: "Tổng dòng (Full)", num: true, render: (r) => n(r.rows) },
              ...["Q1", "Q2", "Q3", "Q4"].map((k) => ({ key: k, label: k, num: true, render: (r) => (r[k] ? <span style={{ color: RULE_COLOR[k], fontWeight: 700 }}>{n(r[k])}</span> : "0") })),
              { key: "kept", label: "Dòng Clean", num: true, render: (r) => <b style={{ color: "var(--ok-d)" }}>{n(r.kept)}</b> },
              { key: "keptValue", label: "Trị giá Clean", num: true, render: (r) => usd(r.keptValue) },
              { key: "dv", label: "Trị giá bị loại", num: true, render: (r) => usd(r.dropValue.Q1 + r.dropValue.Q2 + r.dropValue.Q3 + r.dropValue.Q4) },
              { key: "suspect", label: "Nghi trùng (giữ)", num: true, render: (r) => n(r.suspect) },
            ]} rows={years.filter((yr) => R.years[yr]).map((yr) => ({ y: yr, __key: yr, ...R.years[yr] }))} />
          </Card>
          {R.targets.products.length > 0 && (
            <Card title="Dòng khớp từng sản phẩm mục tiêu" sub="Một dòng khớp nhiều sản phẩm được tính cho sản phẩm khai trước.">
              <Table columns={[{ key: "name", label: "Sản phẩm mục tiêu", render: (r) => <b>{r.name}</b> }, { key: "include", label: "Từ khóa nhận diện", num: true }, { key: "exclude", label: "Từ khóa loại trừ", num: true }, { key: "rows", label: "Dòng khớp", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={R.targets.products.map((p, i) => ({ ...p, __key: i }))} />
            </Card>
          )}
          <Card title="Dòng bị loại & nghi trùng (mẫu)" sub="Tối đa 40 dòng mỗi nhóm. Đầy đủ trong tệp dữ liệu chi tiết (sheet Full, lọc cột Lý do loại) và tệp rà soát ở bước 16.">
            <Tabs color="var(--phase-B)" value={tab} onChange={setTab} tabs={[...["Q1", "Q2", "Q3", "Q4"].map((k) => ({ value: k, label: k, count: R.samples[k].length })), { value: "suspect", label: "Nghi trùng", count: R.samples.suspect.length }]} />
            {R.samples[tab]?.length ? <Table maxHeight={380} columns={SAMPLE_COLS[tab]} rows={R.samples[tab].map((r, i) => ({ ...r, __key: i }))} /> : <Empty title="Không có dòng nào" />}
          </Card>
          {R.q4Pairs.length > 0 && (
            <Card title="Cặp nguồn trùng (Q4)" sub="A = nguồn bị so, B = nguồn ưu tiên có mặt trong nhóm giống hệt.">
              <Table columns={[{ key: "pair", label: "A → B", render: (r) => <b>{r.a} → {r.b}</b> }, { key: "dropped", label: "Dòng bị loại", num: true, render: (r) => n(r.dropped) }, { key: "droppedValue", label: "Trị giá bị loại", num: true, render: (r) => usd(r.droppedValue) }, { key: "suspect", label: "Nghi trùng (giữ)", num: true, render: (r) => n(r.suspect) }]} rows={R.q4Pairs.map((r, i) => ({ ...r, __key: i }))} />
            </Card>
          )}
          {R.q2Top.length > 0 && (
            <Card title="Mô tả bị loại theo Q2 nhiều trị giá nhất" sub="Rà nhanh: là sản phẩm mục tiêu bị bỏ sót ⇒ thêm từ khóa nhận diện ở trên rồi chạy lại.">
              <Table maxHeight={360} columns={[{ key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "why", label: "Lý do", className: "wrap-s" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={R.q2Top.map((r, i) => ({ ...r, __key: i }))} />
            </Card>
          )}
        </>
      )}
    </>
  );
}

/** Xem trước Q2 trên toàn bộ dữ liệu với bộ sản phẩm đang soạn. */
function TargetPreview({ pv, products, onAdd }) {
  const T = pv.totals;
  const [pick, setPick] = useState({});
  return (
    <Card title="Xem trước Q2 (bộ sản phẩm đang soạn)" sub="Chạy trên mọi dòng, chưa áp dụng Q1, Q3, Q4 — không thay đổi kết quả đang có.">
      {!pv.active ? <Callout kind="info">Chưa khai sản phẩm mục tiêu hay từ khóa loại trừ ⇒ mọi dòng được giữ ở Q2.</Callout> : (
        <>
          <div className="kpis mb12">
            <Kpi label="Giữ ở Q2" value={n(T.kept)} sub={`${pct(T.kept / Math.max(1, T.rows), 1)} số dòng · ${pct(T.keptValue / Math.max(1, T.value), 1)} trị giá`} color="var(--ok)" />
            <Kpi label="Loại ở Q2" value={n(T.dropped)} sub={usd(T.droppedValue)} color="#E8590C" />
            <Kpi label="Không có từ khóa nhận diện" value={n(T.noinclude || 0)} color="var(--text-3)" />
            <Kpi label="Khớp từ khóa loại trừ" value={n(T.excluded || 0)} color="var(--bad)" />
            <Kpi label="Mô tả trống" value={n(T.empty || 0)} color="var(--text-3)" />
          </div>
          {pv.products.length > 0 && (
            <div className="grid-2">
              {pv.products.map((p, i) => (
                <div key={i} className="card" style={{ padding: 12 }}>
                  <div className="row" style={{ justifyContent: "space-between" }}><b>{p.name}</b><span className="small muted">{n(p.rows)} dòng · {usd(p.value)}</span></div>
                  <div className="row mt8" style={{ gap: 6, flexWrap: "wrap" }}>
                    {p.kw.map((k) => <span key={k.keyword} className="chip" title="Số dòng được nhận diện bởi từ khóa này (từ khóa đầu tiên khớp)">{k.keyword} <b>{n(k.rows)}</b></span>)}
                    {p.exc.map((k) => <span key={"x" + k.keyword} className="chip" style={{ color: "var(--bad-d)" }}>−{k.keyword} <b>{n(k.rows)}</b></span>)}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="grid-2 mt12">
            <div style={{ minWidth: 0 }}>
              <div className="label mb8">Mô tả không có từ khóa nhận diện (nhiều trị giá nhất)</div>
              <Table maxHeight={340} columns={[
                { key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) },
                { key: "add", label: "Thêm làm từ khóa", render: (r, i) => products.length ? (
                  <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                    <select className="select" style={{ width: 120, padding: "4px 6px", fontSize: 12 }} value={pick[r.desc] ?? String(products[0].id)} onChange={(e) => setPick({ ...pick, [r.desc]: e.target.value })}>
                      {products.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                      <option value="__excl">Loại trừ chung</option>
                    </select>
                    <Btn size="sm" kind="ghost" icon={Plus} onClick={() => { const term = window.prompt("Từ khóa thêm vào (có thể rút gọn mô tả):", r.desc.slice(0, 60)); if (term && term.trim()) onAdd(term.trim(), pick[r.desc] ?? String(products[0].id)); }} />
                  </div>
                ) : <span className="muted small">—</span> },
              ]} rows={pv.unmatched.map((r, i) => ({ ...r, __key: i }))} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="label mb8">Mô tả bị loại do từ khóa loại trừ</div>
              <Table maxHeight={340} columns={[{ key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "why", label: "Từ khóa", className: "wrap-s" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={pv.excluded.map((r, i) => ({ ...r, __key: i }))} />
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
