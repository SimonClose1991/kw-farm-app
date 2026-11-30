// Builds one date-ordered history for a paddock out of everything the app already records about it:
// Feed on Offer readings, fertiliser/lime/urea, spray treatments, soil tests, stock moving in and out,
// and field notes. Pure functions — no React, no network — so they can be tested on their own.

export const KINDS = {
  foo:    { label: "Feed on Offer", icon: "🌾", tone: "green" },
  fert:   { label: "Fertiliser",    icon: "🧪", tone: "sky" },
  spray:  { label: "Spray",         icon: "🌿", tone: "amber" },
  soil:   { label: "Soil test",     icon: "🔬", tone: "violet" },
  stock:  { label: "Stock",         icon: "🐑", tone: "rose" },
  note:   { label: "Field note",    icon: "📍", tone: "slate" },
};

const arr = (x) => (Array.isArray(x) ? x : []);
const has = (v) => v !== null && v !== undefined && String(v).trim() !== "";
const num = (v) => (has(v) && Number.isFinite(Number(v)) ? Number(v) : null);

// yyyy-mm-dd from whatever the record holds (a date string, an ISO timestamp, or a Date)
export function isoDay(d) {
  if (!has(d)) return "";
  const s = String(d).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const t = new Date(s);
  if (Number.isNaN(t.getTime())) return "";
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

const dmyDay = (d) => { const i = isoDay(d); return i ? `${i.slice(8, 10)}/${i.slice(5, 7)}/${i.slice(0, 4)}` : String(d); };
const join = (parts, sep = " · ") => parts.filter(has).join(sep);

// Mob history says where stock went in free text. Read the three shapes the app writes:
//   "Moved from A to B"                                  (move all)
//   "Split: 20 head moved to B, 100 remain in A"         (split off part of a mob)
//   "Move to paddock: B"                                 (the Move form — it doesn't record where from)
export function parseMove(detail) {
  const s = String(detail || "");
  let m = s.match(/Moved from (.+?) to ([^\n,]+)/);
  if (m) return { from: m[1].trim(), to: m[2].trim() };
  m = s.match(/Split: (\d+) head moved to (.+?), \d+ remain in ([^\n,]+)/);
  if (m) return { from: m[3].trim(), to: m[2].trim(), head: Number(m[1]) };
  m = s.match(/Move to paddock: ([^\n,]+)/);
  if (m) return { from: null, to: m[1].trim() };
  return null;
}

export function buildPaddockHistory({ paddock, fert, spray, foo, soil, mobHistory, notes }) {
  const P = String(paddock || "").trim();
  if (!P) return [];
  const out = [];
  const push = (e) => out.push({ ...e, date: isoDay(e.date) });

  arr(foo).filter((r) => r && r.paddock === P).forEach((r) => {
    const kg = num(r.kgDm);
    push({
      key: `foo-${r.id ?? r.date}`, kind: "foo", date: r.date, created: r.createdAt,
      title: kg != null ? `${kg.toLocaleString()} kg DM/ha` : "Feed on Offer recorded",
      detail: join([num(r.height) != null ? `Height ${num(r.height)} cm` : "", num(r.cover) != null ? `Cover ${num(r.cover)}%` : "", r.notes]),
    });
  });

  arr(fert).filter((r) => r && r.paddock === P).forEach((r) => {
    push({
      key: `fert-${r.id}`, kind: "fert", date: r.date, created: r.createdAt,
      title: join([r.product, has(r.rate) ? `@ ${r.rate}` : ""], " "),
      badge: r.category === "capital" ? "Capital" : "Maintenance",
      detail: join([
        num(r.areaHa) != null ? `${num(r.areaHa)} ha` : "",
        has(r.totalQuantity) ? `${r.totalQuantity} total` : "",
        has(r.contractor) ? `Contractor: ${r.contractor}` : "",
        num(r.cost) != null ? `$${num(r.cost).toLocaleString()}` : "",
        r.notes,
      ]),
      by: r.authorName,
    });
  });

  arr(spray).forEach((r) => {
    if (!r || !has(r.treatmentDate) || !has(r.location)) return;
    if (!String(r.location).split(",").map((x) => x.trim()).includes(P)) return;
    push({
      key: `spray-${r.id}`, kind: "spray", date: r.treatmentDate, created: r.createdAt,
      title: join([r.title, has(r.applicationRate) ? `@ ${r.applicationRate}` : ""], " "),
      detail: join([
        has(r.applicationMethod) ? r.applicationMethod : "",
        has(r.areaTreated) ? `${r.areaTreated} ha` : "",
        has(r.whp) ? `WHP ${r.whp}` : "",
        has(r.esi) ? `ESI ${r.esi}` : "",
        has(r.batchNumber) ? `Batch ${r.batchNumber}` : "",
        r.notes,
      ]),
    });
  });

  arr(soil).filter((r) => r && r.paddock === P).forEach((r) => {
    const el = r.elements || {};
    const readings = [
      num(el.phCaCl2) != null ? `pH ${num(el.phCaCl2)}` : "",
      num(el.olsenP) != null ? `Olsen P ${num(el.olsenP)}` : "",
      num(el.colwellK) != null ? `Colwell K ${num(el.colwellK)}` : "",
      num(el.sulphurKcl) != null ? `S ${num(el.sulphurKcl)}` : "",
    ];
    push({
      key: `soil-${r.id}`, kind: "soil", date: r.testDate, created: r.createdAt,
      title: has(r.zone) ? `Soil test — ${r.zone}` : "Soil test",
      detail: join([
        join(readings),
        has(r.limedDate) ? `Limed ${dmyDay(r.limedDate)}${has(r.limeRate) ? ` @ ${r.limeRate}` : ""}` : "",
        r.notes,
      ]),
      by: r.authorName,
    });
  });

  arr(mobHistory).forEach((h) => {
    if (!h || h.action !== "Move") return;
    const mv = parseMove(h.detail);
    if (!mv) return;
    const name = h.mobName || "A mob";
    if (mv.to === P) {
      push({ key: `in-${h.id}`, kind: "stock", date: h.date, created: h.createdAt, title: `${name} moved in`, detail: join([mv.head ? `${mv.head} head` : "", mv.from ? `From ${mv.from}` : ""]), by: h.authorName });
    } else if (mv.from === P) {
      push({ key: `out-${h.id}`, kind: "stock", date: h.date, created: h.createdAt, title: `${name} moved out`, detail: join([mv.head ? `${mv.head} head` : "", `To ${mv.to}`]), by: h.authorName });
    }
  });

  arr(notes).filter((n) => n && n.paddock === P).forEach((n) => {
    push({
      key: `note-${n.id}`, kind: "note", date: n.createdAt, created: n.createdAt,
      title: join([n.category, n.priority === "urgent" ? "Urgent" : ""]),
      detail: n.body, by: n.authorName,
      badge: n.resolvedAt ? "Resolved" : undefined,
    });
  });

  // newest first; undated records sink to the bottom; ties keep the order they were entered
  out.sort((a, b) => {
    if (a.date !== b.date) return !a.date ? 1 : !b.date ? -1 : a.date < b.date ? 1 : -1;
    return String(b.created || "").localeCompare(String(a.created || ""));
  });
  return out;
}

// Short summary line for the top of the screen: when each thing was last done
export function lastDone(entries) {
  const seen = {};
  for (const e of entries) if (e.date && !seen[e.kind]) seen[e.kind] = e;
  return seen;
}
