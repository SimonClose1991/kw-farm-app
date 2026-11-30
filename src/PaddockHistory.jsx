import React from "react";
import { KINDS, buildPaddockHistory, lastDone } from "./paddockHistory.js";

// "History" tab of the paddock screen — one list, newest first, of everything recorded for the paddock:
// Feed on Offer, fertiliser/urea/lime, spray, soil tests, stock moving in/out, field notes.
// Fertiliser and soil tests are fetched here; the rest are already loaded by the app and passed in.

const TONES = {
  green:  "bg-green-50 text-green-700 border-green-200",
  sky:    "bg-sky-50 text-sky-700 border-sky-200",
  amber:  "bg-amber-50 text-amber-700 border-amber-200",
  violet: "bg-violet-50 text-violet-700 border-violet-200",
  rose:   "bg-rose-50 text-rose-700 border-rose-200",
  slate:  "bg-slate-100 text-slate-600 border-slate-200",
};
const PAGE = 30;

const dmy = (d) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : "No date"; };
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function ago(iso) {
  if (!iso) return "";
  const days = Math.round((new Date(todayISO() + "T00:00:00") - new Date(iso + "T00:00:00")) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 60) return `${days} days ago`;
  if (days < 730) return `${Math.round(days / 30.4)} months ago`;
  return `${(days / 365).toFixed(1)} years ago`;
}

export default function PaddockHistory({ paddock, farmName, api, fooHistory, sprayInventory, allMobHistory, fieldNotes }) {
  const [fert, setFert] = React.useState(null);   // null = still loading
  const [soil, setSoil] = React.useState(null);
  const [moves, setMoves] = React.useState(null); // every mob's history for the farm — the app only loads it on some screens, so fetch it here
  const [failed, setFailed] = React.useState(false);
  const [filter, setFilter] = React.useState("all");
  const [shown, setShown] = React.useState(PAGE);

  React.useEffect(() => {
    let live = true;
    setFert(null); setSoil(null); setMoves(null); setFailed(false); setFilter("all"); setShown(PAGE);
    api.listFertiliser(farmName, paddock.name).then((r) => live && setFert(r || [])).catch(() => { if (live) { setFert([]); setFailed(true); } });
    api.listSoilTests(farmName, paddock.name).then((r) => live && setSoil(r || [])).catch(() => { if (live) { setSoil([]); setFailed(true); } });
    api.listAllMobHistory(farmName).then((r) => live && setMoves(r || [])).catch(() => { if (live) { setMoves(allMobHistory || []); setFailed(true); } });
    return () => { live = false; };
  }, [api, farmName, paddock.id, paddock.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = React.useMemo(() => buildPaddockHistory({
    paddock: paddock.name, fert, spray: sprayInventory, foo: fooHistory, soil, mobHistory: moves, notes: fieldNotes,
  }), [paddock.name, fert, soil, moves, sprayInventory, fooHistory, fieldNotes]);

  const last = lastDone(all);
  const counts = all.reduce((c, e) => { c[e.kind] = (c[e.kind] || 0) + 1; return c; }, {});
  const rows = filter === "all" ? all : all.filter((e) => e.kind === filter);
  const loading = fert === null || soil === null || moves === null;

  const Tile = ({ kind, label }) => (
    <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-100 min-w-0">
      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">{label}</div>
      {last[kind] ? (
        <>
          <div className="text-sm font-extrabold text-slate-800 mt-0.5">{dmy(last[kind].date)}</div>
          <div className="text-[11px] text-slate-400">{ago(last[kind].date)}</div>
        </>
      ) : (
        <div className="text-sm text-slate-300 mt-0.5">{loading && (kind === "fert") ? "…" : "None yet"}</div>
      )}
    </div>
  );

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 mb-4">
        <Tile kind="fert" label="Last fertiliser" />
        <Tile kind="spray" label="Last spray" />
        <Tile kind="foo" label="Last feed on offer" />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2 -mx-1 px-1">
        {[["all", "All", all.length], ...Object.keys(KINDS).filter((k) => counts[k]).map((k) => [k, KINDS[k].label, counts[k]])].map(([k, label, n]) => (
          <button key={k} onClick={() => { setFilter(k); setShown(PAGE); }}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${filter === k ? "bg-red-950 text-white border-red-950" : "bg-white text-slate-500 border-slate-200"}`}>
            {label} <span className="opacity-60">{n}</span>
          </button>
        ))}
      </div>

      {failed && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3">Couldn't load all the records (fertiliser, soil or stock moves) — what's shown may be incomplete.</div>}
      {loading && <div className="text-center text-slate-400 text-sm py-3">Loading fertiliser, soil and stock records…</div>}

      {!loading && rows.length === 0 && (
        <p className="text-slate-400 text-sm">{all.length === 0
          ? "Nothing recorded for this paddock yet. Feed on Offer, fertiliser, spray, soil tests and stock moves will all appear here."
          : "Nothing of that type yet."}</p>
      )}

      {rows.slice(0, shown).map((e) => {
        const k = KINDS[e.kind];
        return (
          <div key={e.key} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 mb-3">
            <div className="flex justify-between items-start gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`flex-shrink-0 w-8 h-8 rounded-xl border flex items-center justify-center text-base ${TONES[k.tone]}`}>{k.icon}</span>
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 leading-tight break-words">{e.title || k.label}</div>
                  <div className="text-[11px] text-slate-400 font-semibold">{k.label}{e.badge ? ` · ${e.badge}` : ""}</div>
                </div>
              </div>
              <span className="text-slate-400 text-xs flex-shrink-0 mt-0.5">{dmy(e.date)}</span>
            </div>
            {e.detail && <div className="text-sm text-slate-500 mt-2 whitespace-pre-line break-words">{e.detail}</div>}
            {e.by && <div className="text-xs text-slate-400 mt-1">by {e.by}</div>}
          </div>
        );
      })}

      {rows.length > shown && (
        <button onClick={() => setShown((n) => n + PAGE)} className="w-full py-3 text-sm font-bold text-slate-500 bg-slate-100 rounded-2xl">
          Show more ({rows.length - shown} older)
        </button>
      )}
    </div>
  );
}
