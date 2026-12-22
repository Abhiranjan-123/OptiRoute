"use client";

import React, { useMemo, useState } from "react";

const METHOD_ORDER = ["NN", "NN_2OPT", "MULTI_START_2OPT", "PERTURB_2OPT"];

const METHOD_COLORS = {
  NN: "#2563eb",
  NN_2OPT: "#0d9488",
  MULTI_START_2OPT: "#d97706",
  PERTURB_2OPT: "#e11d48",
};

const DEFAULT_ROWS = [
  { BudgetMs: 2, Method: "NN", BestDist: 637, MeanDist: 10491.09, StdDev: 7640.94, AvgMs: 0.04, AvgCycles: 1.0 },
  { BudgetMs: 2, Method: "NN_2OPT", BestDist: 556, MeanDist: 9083.55, StdDev: 6614.1, AvgMs: 1.0, AvgCycles: 1.0 },
  { BudgetMs: 2, Method: "MULTI_START_2OPT", BestDist: 552, MeanDist: 8946.44, StdDev: 6528.6, AvgMs: 2.36, AvgCycles: 10.4 },
  { BudgetMs: 2, Method: "PERTURB_2OPT", BestDist: 547, MeanDist: 8915.89, StdDev: 6530.93, AvgMs: 2.33, AvgCycles: 14.2 },
  { BudgetMs: 5, Method: "NN", BestDist: 612, MeanDist: 10386.41, StdDev: 0.0, AvgMs: 0.03, AvgCycles: 1.0 },
  { BudgetMs: 5, Method: "NN_2OPT", BestDist: 556, MeanDist: 8907.36, StdDev: 0.0, AvgMs: 1.94, AvgCycles: 1.0 },
  { BudgetMs: 5, Method: "MULTI_START_2OPT", BestDist: 552, MeanDist: 8755.86, StdDev: 0.0, AvgMs: 5.42, AvgCycles: 22.02 },
  { BudgetMs: 5, Method: "PERTURB_2OPT", BestDist: 542, MeanDist: 8758.26, StdDev: 0.0, AvgMs: 5.36, AvgCycles: 35.74 },
  { BudgetMs: 10, Method: "NN", BestDist: 642, MeanDist: 10315.79, StdDev: 0.0, AvgMs: 0.08, AvgCycles: 1.0 },
  { BudgetMs: 10, Method: "NN_2OPT", BestDist: 552, MeanDist: 8757.42, StdDev: 0.0, AvgMs: 2.58, AvgCycles: 1.0 },
  { BudgetMs: 10, Method: "MULTI_START_2OPT", BestDist: 552, MeanDist: 8625.05, StdDev: 0.0, AvgMs: 10.86, AvgCycles: 41.02 },
  { BudgetMs: 10, Method: "PERTURB_2OPT", BestDist: 541, MeanDist: 8590.84, StdDev: 0.0, AvgMs: 10.5, AvgCycles: 57.02 },
];

function parseResultsCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed = [];

  for (const line of lines) {
    const parts = line.split(",").map((p) => p.trim());
    if (!parts.length) continue;
    const first = parts[0].toLowerCase();
    if (["budgetms", "run_id", "instance"].includes(first)) continue;

    let row = null;
    if (parts.length === 8) {
      row = {
        BudgetMs: Number(parts[0]),
        Method: parts[1],
        BestDist: Number(parts[2]),
        MeanDist: Number(parts[3]),
        StdDev: Number(parts[4]) || 0,
        AvgMs: Number(parts[6]) || 0,
        AvgCycles: Number(parts[7]) || 1,
      };
    } else if (parts.length === 7) {
      row = {
        BudgetMs: Number(parts[0]),
        Method: parts[1],
        BestDist: Number(parts[2]),
        MeanDist: Number(parts[3]),
        StdDev: Number(parts[4]) || 0,
        AvgMs: Number(parts[5]) || 0,
        AvgCycles: Number(parts[6]) || 1,
      };
    }

    if (row && METHOD_ORDER.includes(row.Method) && !Number.isNaN(row.BudgetMs) && !Number.isNaN(row.MeanDist)) {
      parsed.push(row);
    }
  }

  return parsed.length ? parsed : DEFAULT_ROWS;
}

function LineChart({ title, subtitle, budgets, series, yLabel, formatY = (v) => v.toFixed(0) }) {
  const width = 560;
  const height = 250;
  const pad = { top: 20, right: 20, bottom: 38, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = series.flatMap((s) => s.points.map((p) => p.y).filter((v) => v != null));
  const minY = allVals.length ? Math.min(...allVals) : 0;
  const maxY = allVals.length ? Math.max(...allVals) : 1;
  const spanY = maxY - minY || 1;

  const xScale = (b, idx) =>
    budgets.length === 1 ? pad.left + plotW / 2 : pad.left + (idx / (budgets.length - 1)) * plotW;
  const yScale = (v) => pad.top + plotH - ((v - minY) / spanY) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * spanY);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        {ticks.map((t, i) => {
          const y = yScale(t);
          return (
            <g key={i}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {formatY(t)}
              </text>
            </g>
          );
        })}

        {budgets.map((b, idx) => (
          <text key={b} x={xScale(b, idx)} y={height - 12} textAnchor="middle" fontSize="11" fill="#475569">
            {b} ms
          </text>
        ))}

        <text
          x={14}
          y={pad.top + plotH / 2}
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          textAnchor="middle"
          fontSize="11"
          fill="#475569"
        >
          {yLabel}
        </text>

        {series.map((s) => {
          const valid = s.points.filter((p) => p.y != null);
          const d = valid
            .map((p, i) => `${i === 0 ? "M" : "L"} ${xScale(p.x, p.xIndex)} ${yScale(p.y)}`)
            .join(" ");
          return (
            <g key={s.method}>
              {valid.length > 1 && (
                <path d={d} fill="none" stroke={METHOD_COLORS[s.method]} strokeWidth="2.5" />
              )}
              {valid.map((p) => (
                <circle
                  key={`${s.method}-${p.x}`}
                  cx={xScale(p.x, p.xIndex)}
                  cy={yScale(p.y)}
                  r="4"
                  fill={METHOD_COLORS[s.method]}
                >
                  <title>{`${s.method} @ ${p.x}ms: ${formatY(p.y)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function GroupedBarChart({ title, subtitle, budgets, rows }) {
  const width = 560;
  const height = 250;
  const pad = { top: 20, right: 20, bottom: 42, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(...rows.map((r) => r.improvementPct), 1);
  const groupW = plotW / budgets.length;
  const barW = Math.min(28, (groupW - 16) / 3);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mb-3 text-xs text-slate-500">{subtitle}</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        {[0, 0.5, 1].map((t, i) => {
          const val = t * maxVal;
          const y = pad.top + plotH - t * plotH;
          return (
            <g key={i}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {val.toFixed(1)}%
              </text>
            </g>
          );
        })}

        {budgets.map((b, bIdx) => {
          const methods = METHOD_ORDER.filter((m) => m !== "NN");
          const startX = pad.left + bIdx * groupW + (groupW - methods.length * barW) / 2;
          return (
            <g key={b}>
              {methods.map((m, mIdx) => {
                const found = rows.find((r) => r.BudgetMs === b && r.Method === m);
                const pct = found ? Math.max(0, found.improvementPct) : 0;
                const h = (pct / maxVal) * plotH;
                const x = startX + mIdx * barW;
                const y = pad.top + plotH - h;
                return (
                  <rect
                    key={m}
                    x={x}
                    y={y}
                    width={barW - 3}
                    height={h}
                    rx="3"
                    fill={METHOD_COLORS[m]}
                  >
                    <title>{`${m} @ ${b}ms: ${pct.toFixed(2)}% better than NN`}</title>
                  </rect>
                );
              })}
              <text x={pad.left + bIdx * groupW + groupW / 2} y={height - 14} textAnchor="middle" fontSize="11" fill="#475569">
                {b} ms
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TradeoffScatter({ title, subtitle, rows }) {
  const width = 560;
  const height = 250;
  const pad = { top: 20, right: 20, bottom: 40, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minX = 0;
  const maxX = Math.max(...rows.map((r) => r.AvgMs), 1);
  const minY = Math.min(...rows.map((r) => r.MeanDist));
  const maxY = Math.max(...rows.map((r) => r.MeanDist));
  const spanY = maxY - minY || 1;

  const sx = (v) => pad.left + (v / maxX) * plotW;
  const sy = (v) => pad.top + plotH - ((v - minY) / spanY) * plotH;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mb-3 text-xs text-slate-500">{subtitle}</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#cbd5e1" />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + plotH} stroke="#cbd5e1" />

        {rows.map((r, idx) => (
          <g key={idx}>
            <circle
              cx={sx(r.AvgMs)}
              cy={sy(r.MeanDist)}
              r={Math.max(4, Math.min(11, r.AvgCycles / 6))}
              fill={METHOD_COLORS[r.Method]}
              fillOpacity="0.85"
              stroke="#0f172a"
              strokeWidth="0.8"
            >
              <title>{`${r.Method} (${r.BudgetMs}ms): AvgMs=${r.AvgMs}, MeanDist=${r.MeanDist}, Cycles=${r.AvgCycles}`}</title>
            </circle>
          </g>
        ))}

        <text x={pad.left + plotW / 2} y={height - 10} textAnchor="middle" fontSize="11" fill="#475569">
          Avg Runtime (ms) — bubble size = AvgCycles
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          textAnchor="middle"
          fontSize="11"
          fill="#475569"
        >
          MeanDist
        </text>
      </svg>
    </div>
  );
}

export default function VisualizationPage() {
  const [rows, setRows] = useState(DEFAULT_ROWS);
  const [selectedBudget, setSelectedBudget] = useState("ALL");
  const [activeMethods, setActiveMethods] = useState(METHOD_ORDER);

  const budgets = useMemo(
    () => Array.from(new Set(rows.map((r) => r.BudgetMs))).sort((a, b) => a - b),
    [rows]
  );

  const enrichedRows = useMemo(() => {
    const nnByBudget = new Map();
    for (const r of rows) {
      if (r.Method === "NN") nnByBudget.set(r.BudgetMs, r.MeanDist);
    }

    return rows.map((r) => {
      const nnMean = nnByBudget.get(r.BudgetMs);
      const improvementPct = nnMean ? ((nnMean - r.MeanDist) / nnMean) * 100 : 0;
      const cyclesPerMs = r.AvgMs > 0 ? r.AvgCycles / r.AvgMs : 0;
      const gapToBest = r.MeanDist - r.BestDist;
      return { ...r, improvementPct, cyclesPerMs, gapToBest };
    });
  }, [rows]);

  const filteredRows = useMemo(
    () =>
      enrichedRows.filter(
        (r) =>
          activeMethods.includes(r.Method) &&
          (selectedBudget === "ALL" || r.BudgetMs === Number(selectedBudget))
      ),
    [enrichedRows, activeMethods, selectedBudget]
  );

  const kpis = useMemo(() => {
    const bestRow = [...rows].sort((a, b) => a.BestDist - b.BestDist)[0];
    const meanRow = [...rows].sort((a, b) => a.MeanDist - b.MeanDist)[0];
    const fastestRow = [...rows].sort((a, b) => a.AvgMs - b.AvgMs)[0];
    const cycleRow = [...rows].sort((a, b) => b.AvgCycles - a.AvgCycles)[0];
    return { bestRow, meanRow, fastestRow, cycleRow };
  }, [rows]);

  const buildSeries = (key) =>
    activeMethods.map((method) => ({
      method,
      points: budgets.map((b, xIndex) => {
        const match = rows.find((r) => r.BudgetMs === b && r.Method === method);
        return { x: b, xIndex, y: match ? match[key] : null };
      }),
    }));

  const toggleMethod = (method) => {
    setActiveMethods((prev) =>
      prev.includes(method) ? (prev.length > 1 ? prev.filter((m) => m !== method) : prev) : [...prev, method]
    );
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRows(parseResultsCsv(text));
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">OptiRoute TSP Heuristic Analysis</h1>
            <p className="text-sm text-slate-600">
              Tour quality, optimality gain vs NN, runtime trade-offs, cycle throughput, aur stability visualizations.
            </p>
          </div>
          <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-100">
            Upload results.csv
            <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* KPI Cards */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Lowest BestDist</p>
            <p className="mt-1 text-2xl font-bold">{kpis.bestRow.BestDist}</p>
            <p className="mt-1 text-xs text-slate-600">
              {kpis.bestRow.Method} @ {kpis.bestRow.BudgetMs} ms
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Best MeanDist</p>
            <p className="mt-1 text-2xl font-bold">{kpis.meanRow.MeanDist.toFixed(1)}</p>
            <p className="mt-1 text-xs text-slate-600">
              {kpis.meanRow.Method} @ {kpis.meanRow.BudgetMs} ms
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Fastest AvgMs</p>
            <p className="mt-1 text-2xl font-bold">{kpis.fastestRow.AvgMs} ms</p>
            <p className="mt-1 text-xs text-slate-600">
              {kpis.fastestRow.Method} @ {kpis.fastestRow.BudgetMs} ms
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Peak Search Cycles</p>
            <p className="mt-1 text-2xl font-bold">{kpis.cycleRow.AvgCycles}</p>
            <p className="mt-1 text-xs text-slate-600">
              {kpis.cycleRow.Method} @ {kpis.cycleRow.BudgetMs} ms
            </p>
          </div>
        </section>

        {/* Controls */}
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {METHOD_ORDER.map((m) => {
              const active = activeMethods.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMethod(m)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: METHOD_COLORS[m] }} />
                  {m}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="budgetFilter" className="text-xs font-medium text-slate-600">
              Table Budget:
            </label>
            <select
              id="budgetFilter"
              value={selectedBudget}
              onChange={(e) => setSelectedBudget(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
            >
              <option value="ALL">All Budgets</option>
              {budgets.map((b) => (
                <option key={b} value={b}>
                  {b} ms
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Data sanity note */}
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Dataset Note:</strong> `2.0 ms` runs mein `StdDev` high (~6528–7640) hai, jabki `5.0 ms` aur `10.0 ms` par `0.00` hai—agar yeh single-seed/aggregated export hai to multi-seed variance verify kar lena.
        </div>

        {/* Visualizations Grid */}
        <section className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <LineChart
            title="Mean Tour Distance vs. Time Budget"
            subtitle="Lower is better across budgets"
            budgets={budgets}
            series={buildSeries("MeanDist")}
            yLabel="MeanDist"
          />
          <GroupedBarChart
            title="Optimality Gain vs. NN (%)"
            subtitle="Percentage reduction in MeanDist relative to NN at each budget"
            budgets={budgets}
            rows={enrichedRows.filter((r) => activeMethods.includes(r.Method))}
          />
          <LineChart
            title="Average Cycles vs. Time Budget"
            subtitle="Search depth / restarts per budget"
            budgets={budgets}
            series={buildSeries("AvgCycles")}
            yLabel="AvgCycles"
            formatY={(v) => v.toFixed(1)}
          />
          <TradeoffScatter
            title="Runtime vs. Quality Trade-off"
            subtitle="AvgMs (x) vs MeanDist (y), bubble size shows AvgCycles"
            rows={enrichedRows.filter((r) => activeMethods.includes(r.Method))}
          />
          <LineChart
            title="StdDev Across Budgets"
            subtitle="Dispersion check across time budgets"
            budgets={budgets}
            series={buildSeries("StdDev")}
            yLabel="StdDev"
          />
          <LineChart
            title="Best Tour Distance vs. Time Budget"
            subtitle="Best observed tour length per method"
            budgets={budgets}
            series={buildSeries("BestDist")}
            yLabel="BestDist"
          />
        </section>

        {/* Derived Metrics Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Derived Metrics & Benchmark Table</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">BestDist</th>
                  <th className="px-4 py-3">MeanDist</th>
                  <th className="px-4 py-3">Gain vs NN</th>
                  <th className="px-4 py-3">Mean-Best Gap</th>
                  <th className="px-4 py-3">StdDev</th>
                  <th className="px-4 py-3">AvgMs</th>
                  <th className="px-4 py-3">AvgCycles</th>
                  <th className="px-4 py-3">Cycles/ms</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r, i) => (
                  <tr key={`${r.BudgetMs}-${r.Method}-${i}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">{r.BudgetMs} ms</td>
                    <td className="px-4 py-2.5 font-medium" style={{ color: METHOD_COLORS[r.Method] }}>
                      {r.Method}
                    </td>
                    <td className="px-4 py-2.5">{r.BestDist.toFixed(1)}</td>
                    <td className="px-4 py-2.5">{r.MeanDist.toFixed(2)}</td>
                    <td className="px-4 py-2.5">{r.Method === "NN" ? "Baseline" : `${r.improvementPct.toFixed(2)}%`}</td>
                    <td className="px-4 py-2.5">{r.gapToBest.toFixed(2)}</td>
                    <td className="px-4 py-2.5">{r.StdDev.toFixed(2)}</td>
                    <td className="px-4 py-2.5">{r.AvgMs.toFixed(2)}</td>
                    <td className="px-4 py-2.5">{r.AvgCycles.toFixed(2)}</td>
                    <td className="px-4 py-2.5">{r.cyclesPerMs.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
