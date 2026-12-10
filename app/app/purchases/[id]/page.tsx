"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import Stepper, { StepEvent } from "@/components/Stepper";
import WarehouseShelfSelect from "@/components/WarehouseShelfSelect";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";
import { PR_STEPS, PR_LABEL, PRIORITY_LABEL, PRIORITY_PILL, dOnly, dt, money, num, saNo, spNo, todayIst } from "@/lib/format";

type Note = { kind: string; text: string } | null;
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }); };

export default function PurchaseDetail() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const role = profile?.role;
  const [r, setR] = useState<any>(null);
  const [missing, setMissing] = useState(false);
  const [events, setEvents] = useState<StepEvent[]>([]);
  const [quotes, setQuotes] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [stocks, setStocks] = useState<any[]>([]);
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  // formlar
  const [qf, setQf] = useState({ supplier: "", price: "", days: "5", note: "" });
  const [of, setOf] = useState({ supplier: "", qty: "", price: "", order: todayIst(), expected: addDays(5), desc: "" });
  const [edit, setEdit] = useState(false);
  const [cancel, setCancel] = useState(false); const [reason, setReason] = useState("");
  const [gr, setGr] = useState({ loc: "", recv: "", dmg: "0", date: todayIst(), note: "" });

  const load = useCallback(async () => {
    const { data } = await supabase.from("v_purchase_requests").select("*").eq("id", id).maybeSingle();
    if (!data) { setMissing(true); return; }
    setR(data);
    const [ev, q, sp, st] = await Promise.all([
      supabase.from("v_purchase_events").select("status, at, user_name, note").eq("request_id", id).order("seq"),
      supabase.from("v_quotes").select("*").eq("request_id", id).order("unit_price"),
      supabase.from("suppliers").select("id, name, is_active").eq("is_active", true).order("name"),
      supabase.rpc("product_stock_all", { p_product: data.product_id }),
    ]);
    setEvents((ev.data as any) ?? []); setQuotes(q.data ?? []); setSuppliers(sp.data ?? []); setStocks((st.data as any) ?? []);
    setOf((o) => ({ ...o, qty: o.qty || String(data.order_qty ?? data.quantity), supplier: data.supplier_id ?? "" }));
    setGr((g) => ({ ...g, recv: g.recv || String(data.order_qty ?? data.quantity) }));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function act(fn: string, args: Record<string, unknown>, ok: string, after?: () => void) {
    setBusy(true); setNote(null);
    const x = await callRpc(fn, args);
    setBusy(false);
    setNote(x.ok ? { kind: "ok", text: x.duplicate ? "Bu işlem daha önce yapılmıştı; tekrar uygulanmadı." : ok } : { kind: x.uncertain ? "warn" : "err", text: x.message });
    if (x.ok) after?.();
    load();
  }

  if (missing) return <Shell title="Satın alma talebi"><div className="notice err">Talep bulunamadı veya görüntüleme yetkiniz yok.</div><Link className="btn ghost small" href="/purchases">Listeye dön</Link></Shell>;
  if (!r) return <Shell title="Satın alma talebi"><p className="muted">Yükleniyor…</p></Shell>;

  const st = r.status as string;
  const cancelled = st === "iptal";
  const buyer = role === "satin_alma", boss = role === "sorumlu", staff = role === "personel";
  const total = stocks.reduce((a, s) => a + Number(s.quantity), 0);
  const cheapest = quotes.length ? Math.min(...quotes.map((q) => Number(q.unit_price))) : 0;
  const fastest = quotes.length ? Math.min(...quotes.map((q) => Number(q.delivery_days))) : 0;
  const hasOrder = !!r.order_no;
  const editable = hasOrder && ["siparis_olusturuldu", "siparis_verildi", "teslimat_bekleniyor"].includes(st);
  const recvN = Number(gr.recv.replace(",", ".")), dmgN = Number((gr.dmg || "0").replace(",", "."));
  const accepted = isFinite(recvN) && isFinite(dmgN) ? Math.max(0, recvN - dmgN) : 0;
  const ordered = Number(r.order_qty ?? r.quantity);

  return (
    <Shell title={saNo(r.request_no)}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <h1 className="pagetitle" style={{ margin: 0 }}>{saNo(r.request_no)} · {r.sku} – {r.product_name}</h1>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><span className={"pill " + PRIORITY_PILL[r.priority]}>{PRIORITY_LABEL[r.priority]} öncelik</span>
          {r.is_late && <span className="pill err">Teslimat gecikti</span>}{r.is_short && <span className="pill warn">Eksik teslim</span>}
          <span className={"pill " + (cancelled ? "err" : st === "tamamlandi" ? "ok" : "neutral")}>{PR_LABEL[st]}</span></span>
      </div>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      <div className="card"><Stepper steps={PR_STEPS} labels={PR_LABEL} current={st} events={events} cancelled={cancelled} /></div>

      <div className="two">
        <div className="card"><h2 style={{ marginTop: 0 }}>Talep bilgileri</h2>
          <div className="tablewrap"><table><tbody>
            <tr><td className="muted">Talep edilen</td><td><b>{num(r.entered_qty)} {r.entered_unit}</b>{r.entered_unit !== r.base_unit && <> ({num(r.quantity)} {r.base_unit})</>}</td></tr>
            <tr><td className="muted">Talep nedeni</td><td>{r.reason}</td></tr>
            <tr><td className="muted">Talep eden</td><td>{r.requester_name}{r.department ? ` · ${r.department}` : ""}</td></tr>
            <tr><td className="muted">Talep tarihi</td><td>{dOnly(r.requested_date)}</td></tr>
            <tr><td className="muted">İhtiyaç tarihi</td><td>{dOnly(r.needed_date)}</td></tr>
            {r.description && <tr><td className="muted">Açıklama</td><td>{r.description}</td></tr>}
            {cancelled && <tr><td className="muted">İptal gerekçesi</td><td>{r.cancel_reason}</td></tr>}
          </tbody></table></div></div>
        <div className="card"><h2 style={{ marginTop: 0 }}>Tüm depolardaki stok</h2>
          <div className="tablewrap"><table><tbody>
            {stocks.map((s) => <tr key={s.warehouse_code}><td>{s.warehouse_name}</td><td><b>{num(s.quantity)}</b> {r.base_unit}</td></tr>)}
            <tr><td><b>Toplam</b></td><td><b>{num(total)}</b> {r.base_unit}</td></tr></tbody></table></div>
          <p className="muted">Sipariş verilmesi stoğu artırmaz; stok yalnızca mal kabul tamamlandığında artar.</p></div>
      </div>

      {/* Depo sorumlusu: onay / iptal */}
      {boss && st === "talep" && <div className="card"><h2 style={{ marginTop: 0 }}>Onay</h2><p className="muted" style={{ marginTop: 0 }}>Talebi değerlendirin. Onaylanırsa satın alma personeli tedarikçi seçimine geçer.</p>
        <div className="btnrow"><button className="btn" disabled={busy} onClick={() => act("rpc_pr_approve", { p_id: id }, "Talep onaylandı.")}>Talebi onayla</button></div></div>}
      {boss && ["talep", "onaylandi", "tedarikci_secildi", "siparis_olusturuldu"].includes(st) && (
        <div className="card">{!cancel ? <button className="btn ghost small" onClick={() => setCancel(true)}>Talebi iptal et…</button> : (
          <><label className="lbl" style={{ marginTop: 0 }} htmlFor="cr">İptal gerekçesi (zorunlu)<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="cr" className="inp" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="btnrow"><button className="btn danger" disabled={busy} onClick={() => act("rpc_pr_cancel", { p_id: id, p_reason: reason }, "Talep iptal edildi.", () => setCancel(false))}>İptal et</button><button className="btn ghost" onClick={() => setCancel(false)}>Vazgeç</button></div></>)}</div>
      )}

      {/* Teklifler (satın alma, sorumlu, yönetici görür) */}
      {role !== "personel" && ["onaylandi", "tedarikci_secildi"].includes(st) || (role !== "personel" && quotes.length > 0) ? (
        <div className="card"><h2 style={{ marginTop: 0 }}>Tedarikçi teklifleri ve karşılaştırma</h2>
          {quotes.length === 0 ? <p className="muted">Henüz teklif yok.{buyer ? " Aşağıdan tedarikçilerden aldığınız teklifleri girin." : ""}</p> : (
            <div className="tablewrap"><table><thead><tr><th>Tedarikçi</th><th>Birim fiyat</th><th>Toplam ({num(r.quantity)} {r.base_unit})</th><th>Teslimat</th><th>Not</th><th /></tr></thead>
              <tbody>{quotes.map((q) => (
                <tr key={q.id} style={q.is_selected ? { background: "var(--blue-soft)" } : undefined}>
                  <td><b>{q.supplier_name}</b>{q.is_selected && <span className="pill ok" style={{ marginLeft: 6 }}>Seçildi</span>}</td>
                  <td>{money(q.unit_price)}{Number(q.unit_price) === cheapest && quotes.length > 1 && <span className="pill ok" style={{ marginLeft: 6 }}>En ucuz</span>}</td>
                  <td>{money(q.total_price)}</td>
                  <td>{q.delivery_days} gün{Number(q.delivery_days) === fastest && quotes.length > 1 && <span className="pill neutral" style={{ marginLeft: 6 }}>En hızlı</span>}</td>
                  <td className="muted">{q.note}</td>
                  <td>{buyer && ["onaylandi", "tedarikci_secildi"].includes(st) && !q.is_selected && <button className="btn small" disabled={busy} onClick={() => act("rpc_quote_select", { p_quote: q.id }, "Tedarikçi seçildi.", () => setOf((o) => ({ ...o, price: String(q.unit_price), expected: addDays(Number(q.delivery_days)) })))}>Seç</button>}</td>
                </tr>))}</tbody></table></div>)}
          {buyer && ["onaylandi", "tedarikci_secildi"].includes(st) && (
            <>
              <h2>Teklif ekle / güncelle</h2>
              <div className="filters">
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="qs">Tedarikçi</label><select id="qs" className="inp" value={qf.supplier} onChange={(e) => setQf({ ...qf, supplier: e.target.value })}><option value="">Seçin…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="qp">Birim fiyat (₺)<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="qp" className="inp" inputMode="decimal" value={qf.price} onChange={(e) => setQf({ ...qf, price: e.target.value })} /></div>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="qd">Teslimat süresi (gün)</label><input id="qd" className="inp" inputMode="numeric" value={qf.days} onChange={(e) => setQf({ ...qf, days: e.target.value })} /></div>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="qn">Not</label><input id="qn" className="inp" value={qf.note} onChange={(e) => setQf({ ...qf, note: e.target.value })} /></div>
              </div>
              <div className="btnrow"><button className="btn" disabled={busy || !qf.supplier} onClick={() => act("rpc_quote_add", { p_request: id, p_supplier: qf.supplier, p_unit_price: Number(qf.price.replace(",", ".")), p_delivery_days: Number(qf.days), p_note: qf.note || null }, "Teklif kaydedildi.", () => setQf({ supplier: "", price: "", days: "5", note: "" }))}>Teklifi kaydet</button>
                <Link className="btn ghost" href="/suppliers">Tedarikçileri yönet</Link></div>
            </>)}
        </div>
      ) : null}

      {/* Sipariş oluşturma */}
      {buyer && st === "tedarikci_secildi" && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Sipariş oluştur — {r.supplier_name}</h2>
          <div className="filters">
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="oq">Sipariş miktarı ({r.base_unit})<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="oq" className="inp" inputMode="decimal" value={of.qty} onChange={(e) => setOf({ ...of, qty: e.target.value })} /></div>
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="op">Birim fiyat (₺)<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="op" className="inp" inputMode="decimal" value={of.price || String(quotes.find((q) => q.is_selected)?.unit_price ?? "")} onChange={(e) => setOf({ ...of, price: e.target.value })} /></div>
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="od">Sipariş tarihi</label><input id="od" type="date" className="inp" value={of.order} onChange={(e) => setOf({ ...of, order: e.target.value })} /></div>
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="oe">Teslimat tarihi</label><input id="oe" type="date" className="inp" min={of.order} value={of.expected} onChange={(e) => setOf({ ...of, expected: e.target.value })} /></div>
          </div>
          <label className="lbl" htmlFor="ot">Açıklama</label><input id="ot" className="inp" value={of.desc} onChange={(e) => setOf({ ...of, desc: e.target.value })} />
          <button className="btn" disabled={busy} onClick={() => act("rpc_order_create", { p_request: id, p_qty: Number(of.qty.replace(",", ".")), p_unit_price: Number((of.price || String(quotes.find((q) => q.is_selected)?.unit_price ?? "")).replace(",", ".")), p_expected: of.expected, p_order_date: of.order, p_description: of.desc || null }, "Sipariş oluşturuldu.")}>Siparişi oluştur</button></div>
      )}

      {/* Sipariş bilgisi + durum güncelleme + düzenleme */}
      {hasOrder && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Sipariş {spNo(Number(r.order_no))}</h2>
          <div className="tablewrap"><table><tbody>
            <tr><td className="muted">Tedarikçi</td><td><b>{r.supplier_name ?? "—"}</b></td><td className="muted">Sipariş miktarı</td><td><b>{num(r.order_qty)} {r.base_unit}</b></td></tr>
            <tr><td className="muted">Birim fiyat</td><td>{money(r.unit_price)}</td><td className="muted">Toplam tutar</td><td><b>{money(r.total_price)}</b></td></tr>
            <tr><td className="muted">Sipariş tarihi</td><td>{dOnly(r.order_date)}</td><td className="muted">Beklenen teslim</td><td className={r.is_late ? "neg" : ""}>{dOnly(r.expected_date)}{r.is_late ? " (gecikti)" : ""}</td></tr>
            {r.order_description && <tr><td className="muted">Açıklama</td><td colSpan={3}>{r.order_description}</td></tr>}
          </tbody></table></div>
          {buyer && (
            <div className="btnrow">
              {st === "siparis_olusturuldu" && <button className="btn" disabled={busy} onClick={() => act("rpc_order_advance", { p_request: id, p_to: "siparis_verildi" }, "Sipariş tedarikçiye verildi.")}>Siparişi tedarikçiye ver</button>}
              {st === "siparis_verildi" && <button className="btn" disabled={busy} onClick={() => act("rpc_order_advance", { p_request: id, p_to: "teslimat_bekleniyor" }, "Durum: Teslimat bekleniyor. Depo mal kabul yapabilir.")}>Teslimat bekleniyor olarak işaretle</button>}
              {editable && <button className="btn ghost" onClick={() => { setEdit(!edit); setOf((o) => ({ ...o, supplier: r.supplier_id ?? "", qty: String(r.order_qty), price: String(r.unit_price), expected: r.expected_date, desc: r.order_description ?? "" })); }}>{edit ? "Düzenlemeyi kapat" : "Sipariş bilgilerini düzenle"}</button>}
            </div>)}
          {buyer && edit && editable && (
            <>
              <div className="filters" style={{ marginTop: 10 }}>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="es">Tedarikçi</label><select id="es" className="inp" value={of.supplier} onChange={(e) => setOf({ ...of, supplier: e.target.value })}>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="eq">Miktar</label><input id="eq" className="inp" inputMode="decimal" value={of.qty} onChange={(e) => setOf({ ...of, qty: e.target.value })} /></div>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="ep">Birim fiyat (₺)<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="ep" className="inp" inputMode="decimal" value={of.price} onChange={(e) => setOf({ ...of, price: e.target.value })} /></div>
                <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="ee">Teslimat tarihi</label><input id="ee" type="date" className="inp" value={of.expected} onChange={(e) => setOf({ ...of, expected: e.target.value })} /></div>
              </div>
              <label className="lbl" htmlFor="ed">Açıklama</label><input id="ed" className="inp" value={of.desc} onChange={(e) => setOf({ ...of, desc: e.target.value })} />
              <button className="btn" disabled={busy} onClick={() => act("rpc_order_update", { p_request: id, p_supplier: of.supplier || null, p_qty: Number(of.qty.replace(",", ".")), p_unit_price: Number(of.price.replace(",", ".")), p_expected: of.expected, p_description: of.desc || null }, "Sipariş bilgileri güncellendi.", () => setEdit(false))}>Değişiklikleri kaydet</button>
            </>)}
        </div>
      )}

      {/* Mal kabul (depo personeli) */}
      {staff && st === "teslimat_bekleniyor" && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Mal kabul</h2>
          <p className="muted" style={{ marginTop: 0 }}>Ürün fiziksel olarak ulaştığında sayıp kontrol edin. Kabul edilen miktar seçtiğiniz rafa eklenir ve stok hareketlerine kaydedilir.</p>
          <div className="tablewrap"><table><tbody>
            <tr><td className="muted">Gelen ürün</td><td><b>{r.sku} – {r.product_name}</b></td><td className="muted">Sipariş miktarı</td><td><b>{num(ordered)} {r.base_unit}</b></td></tr>
            <tr><td className="muted">Mal kabulü yapan</td><td>{profile?.full_name}</td><td className="muted">Teslim tarihi</td><td>{gr.date}</td></tr></tbody></table></div>
          <div className="grid2">
            <div><label className="lbl" htmlFor="gq">Teslim alınan miktar ({r.base_unit})<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="gq" className="inp" inputMode="decimal" value={gr.recv} onChange={(e) => setGr({ ...gr, recv: e.target.value })} /></div>
            <div><label className="lbl" htmlFor="gd">Hasarlı miktar ({r.base_unit})</label><input id="gd" className="inp" inputMode="decimal" value={gr.dmg} onChange={(e) => setGr({ ...gr, dmg: e.target.value })} /></div>
          </div>
          <div className="notice" style={{ background: "var(--blue-soft)", color: "var(--navy)", borderColor: "#bfd2fb" }}>Stoğa eklenecek (kabul edilen): <b>{num(accepted)} {r.base_unit}</b>{isFinite(recvN) && recvN < ordered ? <> · Eksik teslimat: <b>{num(ordered - recvN)}</b></> : null}{dmgN > 0 ? <> · Hasarlı: <b>{num(dmgN)}</b></> : null}</div>
          <div style={{ marginTop: 12 }}><WarehouseShelfSelect label="Teslim alınan depo ve raf" value={gr.loc} onChange={(loc) => setGr({ ...gr, loc })} mine /></div>
          <div className="grid2"><div><label className="lbl" htmlFor="gt">Teslim tarihi</label><input id="gt" type="date" className="inp" value={gr.date} onChange={(e) => setGr({ ...gr, date: e.target.value })} /></div>
            <div><label className="lbl" htmlFor="gn">Not (eksik/hasar açıklaması)</label><input id="gn" className="inp" value={gr.note} onChange={(e) => setGr({ ...gr, note: e.target.value })} /></div></div>
          <button className="btn" disabled={busy || !gr.loc} onClick={() => act("rpc_goods_receive", { p_request: id, p_location: gr.loc, p_received: recvN, p_damaged: dmgN, p_received_date: gr.date, p_note: gr.note || null }, "Mal kabul yapıldı; stok seçilen rafa eklendi. Depo sorumlusu kaydı kontrol edecek.")}>Mal kabulü kaydet</button></div>
      )}

      {/* Mal kabul kaydı + sorumlu onayı */}
      {r.received_qty != null && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Mal kabul kaydı</h2>
          <div className="tablewrap"><table><tbody>
            <tr><td className="muted">Sipariş miktarı</td><td>{num(r.ordered_qty)} {r.base_unit}</td><td className="muted">Teslim alınan</td><td>{num(r.received_qty)} {r.base_unit}</td></tr>
            <tr><td className="muted">Hasarlı</td><td>{num(r.damaged_qty)} {r.base_unit}</td><td className="muted">Stoğa eklenen</td><td><b>{num(r.accepted_qty)} {r.base_unit}</b></td></tr>
            <tr><td className="muted">Eksik teslimat</td><td className={Number(r.ordered_qty) > Number(r.received_qty) ? "neg" : ""}>{num(Math.max(0, Number(r.ordered_qty) - Number(r.received_qty)))} {r.base_unit}</td><td className="muted">Teslim edilen depo / raf</td><td>{r.receipt_location}</td></tr>
            <tr><td className="muted">Teslim tarihi</td><td>{dOnly(r.received_date)}</td><td className="muted">Mal kabulü yapan</td><td>{r.receipt_by}</td></tr>
            {r.approved_by_name && <tr><td className="muted">Kontrol ve onay</td><td colSpan={3}>{r.approved_by_name} · {dt(r.approved_at)}</td></tr>}
          </tbody></table></div>
          {boss && st === "mal_kabul" && <div className="btnrow"><button className="btn" disabled={busy} onClick={() => act("rpc_receipt_approve", { p_request: id }, "Mal kabul onaylandı; talep tamamlandı.")}>Mal kabulü kontrol ettim, onayla ve tamamla</button></div>}
        </div>
      )}
      <Link className="btn ghost small" href="/purchases">Listeye dön</Link>
    </Shell>
  );
}
