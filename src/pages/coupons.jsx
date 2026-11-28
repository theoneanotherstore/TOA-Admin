// TOA-Admin: src/pages/Coupons.jsx  (add a "Coupons" item to the sidebar + a route)
// Adjust the supabase import to your admin's client. Admin must be logged in with the admin role (see SQL step 1).
import { useEffect, useState, useCallback } from "react";
import { supabase } from "../lib/supabase";

const EMPTY = {
  code: "", description: "", discount_type: "percent", discount_value: 10, max_discount: "",
  min_order_amount: 249, applies_to: "all", applies_to_ids: "", starts_at: "", expires_at: "",
  usage_limit: "", per_customer_limit: 1, is_active: true, show_in_banner: false, banner_text: "",
};

const toLocalInput = (iso) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

function describe(c) {
  if (c.discount_type === "free_shipping") return "Free shipping";
  if (c.discount_type === "flat") return `₹${c.discount_value} off`;
  return `${c.discount_value}% off${c.max_discount ? ` (max ₹${c.max_discount})` : ""}`;
}

function status(c) {
  const now = Date.now();
  if (!c.is_active) return "Paused";
  if (c.expires_at && new Date(c.expires_at) < now) return "Expired";
  if (c.starts_at && new Date(c.starts_at) > now) return "Scheduled";
  if (c.usage_limit && c.used_count >= c.usage_limit) return "Fully claimed";
  return "Live";
}

export default function Coupons() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [history, setHistory] = useState(null); // { coupon, rows }

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("coupons").select("*").order("created_at", { ascending: false });
    if (error) setMsg(error.message); else setRows(data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function startNew() { setForm({ ...EMPTY, starts_at: toLocalInput(new Date().toISOString()) }); setEditingId(null); setOpen(true); setMsg(""); }
  function startEdit(c) {
    setForm({
      ...c,
      max_discount: c.max_discount ?? "", usage_limit: c.usage_limit ?? "", per_customer_limit: c.per_customer_limit ?? "",
      applies_to_ids: (c.applies_to_ids || []).join(", "),
      starts_at: toLocalInput(c.starts_at), expires_at: toLocalInput(c.expires_at),
      description: c.description ?? "", banner_text: c.banner_text ?? "",
    });
    setEditingId(c.id); setOpen(true); setMsg("");
  }

  function generate() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    set("code", "TOA" + Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""));
  }

  async function save(e) {
    e.preventDefault();
    setMsg("");
    const code = form.code.trim().toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return setMsg("Code must be 3–20 letters/numbers (no spaces).");
    if (form.discount_type !== "free_shipping" && !(Number(form.discount_value) > 0)) return setMsg("Enter a discount value.");
    if (form.discount_type === "percent" && Number(form.discount_value) > 100) return setMsg("Percent cannot be above 100.");
    if (form.applies_to !== "all" && !form.applies_to_ids.trim()) return setMsg("List the categories or product ids this applies to.");
    if (form.show_in_banner && !form.banner_text.trim()) return setMsg("Write the banner text or turn off 'Show in banner'.");

    const payload = {
      code,
      description: form.description.trim() || null,
      discount_type: form.discount_type,
      discount_value: form.discount_type === "free_shipping" ? 0 : Number(form.discount_value),
      max_discount: form.discount_type === "percent" ? num(form.max_discount) : null,
      min_order_amount: Number(form.min_order_amount) || 0,
      applies_to: form.applies_to,
      applies_to_ids: form.applies_to === "all" ? [] : form.applies_to_ids.split(",").map((s) => s.trim()).filter(Boolean),
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : new Date().toISOString(),
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      usage_limit: num(form.usage_limit),
      per_customer_limit: num(form.per_customer_limit),
      is_active: form.is_active,
      show_in_banner: form.show_in_banner,
      banner_text: form.show_in_banner ? form.banner_text.trim() : null,
    };

    const { error } = editingId
      ? await supabase.from("coupons").update(payload).eq("id", editingId)
      : await supabase.from("coupons").insert(payload);
    if (error) return setMsg(error.code === "23505" ? "That code already exists." : error.message);
    setOpen(false); load();
  }

  async function toggle(c) {
    await supabase.from("coupons").update({ is_active: !c.is_active }).eq("id", c.id); load();
  }
  async function remove(c) {
    if (!window.confirm(`Delete ${c.code}? Its redemption history is deleted too. Pause it instead to keep history.`)) return;
    await supabase.from("coupons").delete().eq("id", c.id); load();
  }
  async function showHistory(c) {
    const { data } = await supabase.from("coupon_redemptions").select("*").eq("coupon_id", c.id).order("created_at", { ascending: false });
    setHistory({ coupon: c, rows: data || [] });
  }

  return (
    <div className="cp-page">
      <div className="cp-head">
        <h2>Coupons &amp; offers</h2>
        <button onClick={startNew}>New coupon</button>
      </div>
      {msg && !open && <p className="cp-error">{msg}</p>}

      <div className="cp-scroll">
        <table className="cp-table">
          <thead><tr><th>Code</th><th>Offer</th><th>Min order</th><th>Used</th><th>Valid until</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7}>No coupons yet. Create one to give customers a code to paste at checkout.</td></tr>}
            {rows.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.code}</strong>{c.description && <div className="cp-sub">{c.description}</div>}</td>
                <td>{describe(c)}{c.applies_to !== "all" && <div className="cp-sub">{c.applies_to}: {(c.applies_to_ids || []).join(", ")}</div>}</td>
                <td>₹{c.min_order_amount}</td>
                <td>{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</td>
                <td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString("en-IN") : "No expiry"}</td>
                <td>{status(c)}</td>
                <td className="cp-actions">
                  <button onClick={() => showHistory(c)}>Orders</button>
                  <button onClick={() => startEdit(c)}>Edit</button>
                  <button onClick={() => toggle(c)}>{c.is_active ? "Pause" : "Resume"}</button>
                  <button onClick={() => remove(c)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="cp-modal" role="dialog" aria-modal="true">
          <form className="cp-form" onSubmit={save}>
            <h3>{editingId ? "Edit coupon" : "New coupon"}</h3>

            <label>Code
              <span className="cp-inline">
                <input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="DIWALI20" required />
                <button type="button" onClick={generate}>Generate</button>
              </span>
            </label>
            <label>Note for you (customers don't see this)
              <input value={form.description} onChange={(e) => set("description", e.target.value)} />
            </label>

            <label>Offer
              <select value={form.discount_type} onChange={(e) => set("discount_type", e.target.value)}>
                <option value="percent">Percent off</option>
                <option value="flat">Flat ₹ off</option>
                <option value="free_shipping">Free shipping</option>
              </select>
            </label>
            {form.discount_type !== "free_shipping" && (
              <label>{form.discount_type === "percent" ? "Percent" : "Amount (₹)"}
                <input type="number" min="1" value={form.discount_value} onChange={(e) => set("discount_value", e.target.value)} />
              </label>
            )}
            {form.discount_type === "percent" && (
              <label>Maximum discount (₹, optional)
                <input type="number" min="1" value={form.max_discount} onChange={(e) => set("max_discount", e.target.value)} />
              </label>
            )}

            <label>Minimum order (₹)
              <input type="number" min="0" value={form.min_order_amount} onChange={(e) => set("min_order_amount", e.target.value)} />
            </label>

            <label>Applies to
              <select value={form.applies_to} onChange={(e) => set("applies_to", e.target.value)}>
                <option value="all">Whole cart</option>
                <option value="category">Specific categories</option>
                <option value="product">Specific products</option>
              </select>
            </label>
            {form.applies_to !== "all" && (
              <label>{form.applies_to === "category" ? "Category names" : "Product ids"} (comma separated, exactly as stored)
                <input value={form.applies_to_ids} onChange={(e) => set("applies_to_ids", e.target.value)} placeholder={form.applies_to === "category" ? "Posters, Stickers" : "id1, id2"} />
              </label>
            )}

            <div className="cp-two">
              <label>Starts<input type="datetime-local" value={form.starts_at} onChange={(e) => set("starts_at", e.target.value)} /></label>
              <label>Ends (optional)<input type="datetime-local" value={form.expires_at} onChange={(e) => set("expires_at", e.target.value)} /></label>
            </div>
            <div className="cp-two">
              <label>Total uses (blank = unlimited)<input type="number" min="1" value={form.usage_limit} onChange={(e) => set("usage_limit", e.target.value)} /></label>
              <label>Uses per customer phone (blank = unlimited)<input type="number" min="1" value={form.per_customer_limit} onChange={(e) => set("per_customer_limit", e.target.value)} /></label>
            </div>

            <label className="cp-check"><input type="checkbox" checked={form.show_in_banner} onChange={(e) => set("show_in_banner", e.target.checked)} /> Show in the store's top banner</label>
            {form.show_in_banner && (
              <label>Banner text (the code is not shown unless you type it here)
                <input value={form.banner_text} onChange={(e) => set("banner_text", e.target.value)} placeholder="Use DIWALI20 for 20% off posters" />
              </label>
            )}
            <label className="cp-check"><input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} /> Active</label>

            {msg && <p className="cp-error">{msg}</p>}
            <div className="cp-inline">
              <button type="submit">Save coupon</button>
              <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {history && (
        <div className="cp-modal" role="dialog" aria-modal="true">
          <div className="cp-form">
            <h3>{history.coupon.code}: orders that used it</h3>
            {history.rows.length === 0 ? <p>No paid orders yet.</p> : (
              <table className="cp-table">
                <thead><tr><th>Order</th><th>Phone</th><th>Saved</th><th>Date</th></tr></thead>
                <tbody>{history.rows.map((r) => (
                  <tr key={r.id}><td>{r.order_id}</td><td>{r.customer_phone}</td><td>₹{r.discount_amount}</td><td>{new Date(r.created_at).toLocaleString("en-IN")}</td></tr>
                ))}</tbody>
              </table>
            )}
            <button onClick={() => setHistory(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* Minimal styles — move into your admin stylesheet and match the admin theme.
.cp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.cp-scroll { overflow-x: auto; }
.cp-table { width: 100%; border-collapse: collapse; }
.cp-table th, .cp-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(128,128,128,.25); vertical-align: top; }
.cp-sub { font-size: .8em; opacity: .7; }
.cp-actions { white-space: nowrap; display: flex; gap: 6px; }
.cp-modal { position: fixed; inset: 0; background: rgba(0,0,0,.6); display: grid; place-items: center; padding: 16px; z-index: 50; overflow-y: auto; }
.cp-form { background: var(--surface, #161616); color: inherit; padding: 20px; width: min(560px, 100%); max-height: 90vh; overflow-y: auto; display: grid; gap: 12px; border-radius: 10px; }
.cp-form label { display: grid; gap: 4px; font-size: .9em; }
.cp-form input, .cp-form select { padding: 8px 10px; }
.cp-inline { display: flex; gap: 8px; } .cp-inline input { flex: 1; }
.cp-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.cp-check { display: flex !important; align-items: center; gap: 8px; }
.cp-error { color: #ff6b4a; }
@media (max-width: 520px) { .cp-two { grid-template-columns: 1fr; } }
*/
