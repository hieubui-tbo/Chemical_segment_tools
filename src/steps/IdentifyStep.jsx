/* ═════════ BƯỚC 4 — NHẬN DIỆN SẢN PHẨM ═════════
   Khai sản phẩm mục tiêu (tên + từ khóa nhận diện), xem trước độ phủ, chạy và xem dòng bị Q0.
   Từ khóa loại trừ riêng của từng sản phẩm khai ở bước 9 (quy tắc Q2). */
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, ArrowUp, ArrowDown, Check, Undo2, Eye, Target } from "lucide-react";
import { useApp } from "../ui/store.jsx";
import { Card, Kpi, Btn, Pill, Callout, Table, StepHero, RunBar, Empty } from "../ui/components.jsx";
import { n, pct, usd } from "../ui/format.js";
import { compileTargets } from "../engine/steps/filter.js";

const PALETTE = ["#0B8A61", "#2a78d6", "#eb6834", "#6250d6", "#e87ba4", "#eda100"];
let _pid = 0;
const lines = (t) => String(t || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
const toDraft = (S) => (S.targetProducts || []).map((p) => ({ id: ++_pid, name: p.name, inc: (p.include || []).join("\n"), exclude: [...(p.exclude || [])] }));
const fromDraft = (d) => d.map((p) => ({ name: p.name.trim(), include: lines(p.inc), exclude: p.exclude || [] })).filter((p) => p.name || p.include.length);

export function IdentifyStep() {
  const { state, run, query, toast, yLabel } = useApp();
  const S = state?.settings || {};
  const R = state?.results?.identify;
  const years = state?.years?.map((y) => y.year) || [];
  const schemaDone = state?.steps?.find((s) => s.id === "schema")?.state === "done";
  const sKey = JSON.stringify(S.targetProducts);
  const [draft, setDraft] = useState(() => toDraft(S));
  const [base, setBase] = useState(() => JSON.stringify(fromDraft(toDraft(S))));
  const [pv, setPv] = useState(null);
  const [pvBusy, setPvBusy] = useState(false);
  useEffect(() => { const d = toDraft(S); setDraft(d); setBase(JSON.stringify(fromDraft(d))); setPv(null); }, [sKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const def = useMemo(() => fromDraft(draft), [draft]);
  const dirty = JSON.stringify(def) !== base;
  const [testText, setTestText] = useState("");
  const tester = useMemo(() => compileTargets(def), [def]);
  const testRes = testText.trim() ? tester.test(testText) : null;

  const updP = (id, patch) => setDraft((d) => d.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const moveP = (i, dir) => setDraft((d) => { const a = [...d]; const j = i + dir; if (j < 0 || j >= a.length) return d; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const delP = (p) => { if (!lines(p.inc).length || window.confirm(`Xóa sản phẩm mục tiêu "${p.name}"? Từ khóa loại trừ của sản phẩm này (bước 9) cũng bị xóa.`)) setDraft((d) => d.filter((x) => x.id !== p.id)); };
  const addP = () => setDraft((d) => [...d, { id: ++_pid, name: `Sản phẩm ${d.length + 1}`, inc: "", exclude: [] }]);
  const addTerm = (term, pid) => setDraft((d) => d.map((p) => (String(p.id) === pid ? { ...p, inc: (p.inc ? p.inc + "\n" : "") + term } : p)));
  const apply = async () => {
    const r = await run("Lưu sản phẩm mục tiêu", "updateSettings", { partial: { targetProducts: def } }, [], { success: "Đã lưu sản phẩm mục tiêu", successDesc: "Bước 4 trở đi sẽ tính lại khi bạn chạy." });
    if (r) setBase(JSON.stringify(def));
  };
  const preview = async () => {
    setPvBusy(true);
    try { setPv(await query("previewIdentify", { def: { products: def } })); }
    catch (e) { toast("bad", "Không xem trước được", e.message); }
    finally { setPvBusy(false); }
  };
  const noInclude = def.filter((p) => !p.include.length);

  return (
    <>
      <StepHero id="identify" />
      <Callout kind="info" title="Nhận diện trước khi làm sạch.">Dòng được nhận diện khi <b>mô tả hàng hóa</b> chứa ít nhất một từ khóa nhận diện của một sản phẩm mục tiêu. Bước này không xét từ khóa loại trừ (khai ở <b>bước 9</b>, quy tắc Q2) và không dùng mã HS. Dòng không khớp sản phẩm nào — kể cả mô tả trống — bị loại theo <b>Q0</b> nhưng vẫn được xử lý ở bước 5–8 và vẫn có ở sheet Full. Ngưỡng lệch ở bước 8 chỉ ước lượng trên các dòng đã nhận diện.</Callout>

      <Card title="Sản phẩm mục tiêu" icon={<Target size={20} color="var(--phase-A)" />}
        sub={`${def.length} sản phẩm · ${n(def.reduce((a, p) => a + p.include.length, 0))} từ khóa nhận diện. Thứ tự khai là thứ tự hiển thị trong cột Sản phẩm nhận diện.`}
        tools={<>
          <Btn kind="soft" size="sm" icon={Plus} onClick={addP}>Thêm sản phẩm</Btn>
          {dirty && <Btn kind="ghost" size="sm" icon={Undo2} onClick={() => setDraft(toDraft({ targetProducts: JSON.parse(base) }))}>Hoàn tác</Btn>}
          <Btn kind="soft" size="sm" icon={Eye} disabled={!schemaDone || pvBusy} onClick={preview}>{pvBusy ? "Đang xem trước…" : "Xem trước"}</Btn>
          <Btn kind="primary" size="sm" color="var(--phase-A)" icon={Check} disabled={!dirty} onClick={apply}>Lưu</Btn>
        </>}>
        {dirty && <Callout kind="warn">Có thay đổi chưa lưu — bấm <b>Lưu</b> để dùng khi chạy bước này.</Callout>}
        {!def.length && <Callout kind="warn" title="Chưa khai sản phẩm mục tiêu.">Bước này sẽ coi mọi dòng là đã nhận diện; Q0 và Q2 không áp dụng. Bấm <b>Thêm sản phẩm</b> và khai từ khóa nhận diện (nên gồm các cách viết đa ngôn ngữ).</Callout>}
        {noInclude.length > 0 && <Callout kind="warn">Sản phẩm chưa có từ khóa nhận diện: {noInclude.map((p) => p.name).join(", ")} — không dòng nào được nhận diện là sản phẩm này.</Callout>}
        <div className="seg-grid">
          {draft.map((p, i) => (
            <div key={p.id} className="seg-card" style={{ "--seg-c": PALETTE[i % PALETTE.length] }}>
              <div className="seg-head">
                <input className="input" value={p.name} onChange={(e) => updP(p.id, { name: e.target.value })} placeholder="Tên sản phẩm mục tiêu" />
                <button className="seg-ico" title="Lên" disabled={i === 0} onClick={() => moveP(i, -1)}><ArrowUp size={15} /></button>
                <button className="seg-ico" title="Xuống" disabled={i === draft.length - 1} onClick={() => moveP(i, 1)}><ArrowDown size={15} /></button>
                <button className="seg-ico" title="Xóa sản phẩm" onClick={() => delP(p)}><Trash2 size={15} /></button>
              </div>
              <div className="lab"><span>Từ khóa nhận diện — mỗi dòng một từ</span><span>{lines(p.inc).length}</span></div>
              <textarea className="input" value={p.inc} onChange={(e) => updP(p.id, { inc: e.target.value })} placeholder={"UREA\nCARBAMIDE\nURE\nUREIA"} />
              <div className="hint">{p.exclude.length ? `${p.exclude.length} từ khóa loại trừ (sửa ở bước 9)` : "Chưa có từ khóa loại trừ (khai ở bước 9)"}</div>
            </div>
          ))}
        </div>
        <div className="hint mt12">Quy ước: so khớp chuỗi con sau khi chuyển chữ hoa, bỏ dấu, gộp khoảng trắng (giữ dấu câu) · từ khóa ngắn ≤ 4 chữ/số (URE, UREA) so theo ranh giới từ ⇒ URE không khớp PURE, UREA không khớp THIOUREA · chỉ xét mô tả hàng hóa, không dùng mã HS · mô tả trống ⇒ Q0.</div>
        <div className="mt12">
          <input className="input" value={testText} onChange={(e) => setTestText(e.target.value)} placeholder="Thử nhanh: dán một mô tả hàng hóa để xem có nhận diện được không" />
          {testRes && (
            <div className="test-res">
              <b>Kết quả:</b>{" "}
              {!tester.active ? <Pill tone="mute">Chưa khai sản phẩm — mọi dòng coi như đã nhận diện</Pill>
                : testRes.rule === "Q0" ? <Pill tone="bad">Q0 — không nhận diện được sản phẩm</Pill>
                : <Pill tone="ok">Nhận diện: {testRes.identified.map((x) => x.name).join("; ")}</Pill>}
              {testRes.identified.map((x) => <span key={x.name} className="small"> · {x.name} <span className="chip">{x.keyword}</span></span>)}
              {testRes.excluded.length > 0 && <span className="small muted"> · ở bước 9 sẽ gặp từ khóa loại trừ: {testRes.excluded.map((x) => `${x.name} “${x.keyword}”`).join(", ")}{testRes.rule === "Q2" ? " ⇒ Q2" : ""}</span>}
            </div>
          )}
        </div>
      </Card>

      {pv && <IdentifyPreview pv={pv} products={draft} onAdd={addTerm} />}

      <RunBar id="identify" label="Chạy nhận diện sản phẩm" note={dirty ? "Có thay đổi sản phẩm mục tiêu chưa lưu." : "Không loại dòng nào khỏi dữ liệu — dòng Q0 vẫn đi tiếp qua bước 5–8 và có ở sheet Full."} />

      {R && (
        <>
          {!R.active ? <Callout kind="info" title="Chưa khai sản phẩm mục tiêu.">Mọi dòng coi như đã nhận diện; Q0 và Q2 không áp dụng.</Callout> : (
            <>
              <div className="kpis mb12">
                <Kpi label="Dòng nhận diện được" value={n(R.totals.identified)} sub={`${pct(R.totals.identified / Math.max(1, R.totals.rows), 1)} số dòng · ${usd(R.totals.identifiedValue)}`} color="var(--ok)" />
                <Kpi label="Q0 — Không nhận diện được sản phẩm" value={n(R.totals.q0)} sub={`${pct(R.totals.q0Value / Math.max(1, R.totals.value), 1)} trị giá · ${usd(R.totals.q0Value)}`} color="var(--bad)" />
                <Kpi label="Dòng thuộc từ 2 sản phẩm" value={n(R.totals.multi)} color="var(--text-3)" sub="Q2 ở bước 9 xét riêng từng sản phẩm" />
              </div>
              <Card title="Kết quả theo năm" sub="Trị giá là trị giá gốc (chưa bổ sung — bước 6 chạy sau bước này).">
                <Table columns={[
                  { key: "y", label: "Năm", render: (r) => <b>{yLabel(r.y)}</b> }, { key: "rows", label: "Tổng dòng", num: true, render: (r) => n(r.rows) },
                  { key: "identified", label: "Nhận diện được", num: true, render: (r) => <b style={{ color: "var(--ok-d)" }}>{n(r.identified)}</b> },
                  { key: "identifiedValue", label: "Trị giá nhận diện", num: true, render: (r) => usd(r.identifiedValue) },
                  { key: "q0", label: "Q0", num: true, render: (r) => (r.q0 ? <b style={{ color: "var(--bad-d)" }}>{n(r.q0)}</b> : "0") },
                  { key: "q0Value", label: "Trị giá Q0", num: true, render: (r) => usd(r.q0Value) },
                ]} rows={years.filter((yr) => R.years[yr]).map((yr) => ({ y: yr, __key: yr, ...R.years[yr] }))} />
              </Card>
              <Card title="Dòng nhận diện theo sản phẩm và từ khóa" sub="Một dòng khớp nhiều sản phẩm được tính cho từng sản phẩm. Số dòng của từ khóa = dòng mà từ khóa đó là từ khóa khớp đầu tiên.">
                <div className="grid-2">
                  {R.products.map((p, i) => (
                    <div key={i} className="card" style={{ padding: 12 }}>
                      <div className="row" style={{ justifyContent: "space-between" }}><b>{p.name}</b><span className="small muted">{n(p.rows)} dòng · {usd(p.value)}</span></div>
                      <div className="row mt8" style={{ gap: 6, flexWrap: "wrap" }}>
                        {p.keywords.map((k) => <span key={k.keyword} className="chip">{k.keyword} <b>{n(k.rows)}</b></span>)}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card title="Mô tả bị Q0 — nhiều trị giá nhất" sub={`Gom theo mô tả đã chuẩn hóa, xếp theo tổng trị giá giảm dần (${n(R.q0Distinct)} mô tả khác nhau). Là sản phẩm mục tiêu bị bỏ sót (cách viết khác, ngôn ngữ khác) ⇒ thêm từ khóa nhận diện rồi chạy lại.`}>
                {R.q0Top.length ? <Table maxHeight={420} columns={[{ key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) }]} rows={R.q0Top.map((r, i) => ({ ...r, __key: i }))} /> : <Empty title="Không có dòng Q0" />}
              </Card>
            </>
          )}
        </>
      )}
    </>
  );
}

/** Xem trước bước 4 với bộ sản phẩm đang soạn (không thay đổi kết quả đang có). */
function IdentifyPreview({ pv, products, onAdd }) {
  const T = pv.totals;
  const [pick, setPick] = useState({});
  return (
    <Card title="Xem trước nhận diện (bộ sản phẩm đang soạn)" sub="Chạy trên mọi dòng — không thay đổi kết quả đang có.">
      {!pv.active ? <Callout kind="info">Chưa khai sản phẩm mục tiêu ⇒ mọi dòng coi như đã nhận diện.</Callout> : (
        <>
          <div className="kpis mb12">
            <Kpi label="Nhận diện được" value={n(T.identified)} sub={`${pct(T.identified / Math.max(1, T.rows), 1)} số dòng · ${pct(T.identifiedValue / Math.max(1, T.value), 1)} trị giá`} color="var(--ok)" />
            <Kpi label="Q0" value={n(T.q0)} sub={usd(T.q0Value)} color="var(--bad)" />
          </div>
          <div className="grid-2">
            {pv.products.map((p, i) => (
              <div key={i} className="card" style={{ padding: 12 }}>
                <div className="row" style={{ justifyContent: "space-between" }}><b>{p.name}</b><span className="small muted">{n(p.rows)} dòng · {usd(p.value)}</span></div>
                <div className="row mt8" style={{ gap: 6, flexWrap: "wrap" }}>{p.keywords.map((k) => <span key={k.keyword} className="chip">{k.keyword} <b>{n(k.rows)}</b></span>)}</div>
              </div>
            ))}
          </div>
          <div className="label mb8 mt12">Mô tả không nhận diện được (nhiều trị giá nhất)</div>
          <Table maxHeight={340} columns={[
            { key: "desc", label: "Mô tả (chuẩn hóa)", className: "wrap" }, { key: "rows", label: "Dòng", num: true, render: (r) => n(r.rows) }, { key: "value", label: "Trị giá", num: true, render: (r) => usd(r.value) },
            { key: "add", label: "Thêm làm từ khóa nhận diện", render: (r) => products.length ? (
              <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                <select className="select" style={{ width: 130, padding: "4px 6px", fontSize: 12 }} value={pick[r.desc] ?? String(products[0].id)} onChange={(e) => setPick({ ...pick, [r.desc]: e.target.value })}>
                  {products.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                </select>
                <Btn size="sm" kind="ghost" icon={Plus} onClick={() => { const term = window.prompt("Từ khóa thêm vào (có thể rút gọn mô tả):", r.desc.slice(0, 60)); if (term && term.trim()) onAdd(term.trim(), pick[r.desc] ?? String(products[0].id)); }} />
              </div>
            ) : <span className="muted small">—</span> },
          ]} rows={pv.q0Top.map((r, i) => ({ ...r, __key: i }))} />
        </>
      )}
    </Card>
  );
}
