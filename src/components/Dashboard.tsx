import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line,
  type DefaultTooltipContentProps,
} from "recharts";
import rawData from "../data/surgery-data.json";
import { useMemo } from "react";

interface PromPoint { timepoint: string; mean: number; n: number }
interface CategoryStats {
  totalCases: number;
  dateRange: { earliest: string; latest: string };
  byYear: Record<string, number>;
  bySex: Record<string, number>;
  byLevel: Record<string, number>;
  bySurgeon: Record<string, number>;
  byHospital: Record<string, number>;
  byClassA: Record<string, number>;
  byClassB: Record<string, number>;
  byClassC: Record<string, number>;
  byCTL: Record<string, number>;
  byLevelCount: Record<string, number>;
  totalLevels: number;
  complicationRate: { total: number; withCx: number };
  ageDistribution: { mean: number; min: number; max: number; buckets: Record<string, number> };
  promTrends: { vas: PromPoint[]; odi: PromPoint[]; ndi: PromPoint[]; joa: PromPoint[]; eq5d: PromPoint[] };
}

interface CaseRecord {
  id: string;
  opDate: string;
  year: number;
  age: number;
  sex: string;
  level: string;
  opCategory: string[];
  ctl: string[];
  classA: string[];
  classB: string[];
  classC: string[];
  surgeon: string[];
  hospital: string;
  cx: string;
  preVAS: number | null;
  oneMonthVAS: number | null;
  threeMonthVAS: number | null;
  sixMonthVAS: number | null;
  oneYearVAS: number | null;
  preODI: number | null;
  oneMonthODI: number | null;
  threeMonthODI: number | null;
  sixMonthODI: number | null;
  oneYearODI: number | null;
  preJOA: number | null;
  oneMonthJOA: number | null;
  threeMonthJOA: number | null;
  sixMonthJOA: number | null;
  oneYearJOA: number | null;
  preNDI: number | null;
  oneMonthNDI: number | null;
  threeMonthNDI: number | null;
  sixMonthNDI: number | null;
  oneYearNDI: number | null;
  preEQ5D: number | null;
  oneMonthEQ5D: number | null;
  threeMonthEQ5D: number | null;
  sixMonthEQ5D: number | null;
  oneYearEQ5D: number | null;
  opTime: number | null;
  rsFactor: string[] | null;
}

const data = rawData as unknown as {
  generatedAt: string;
  overallStats: CategoryStats;
  categoryCounts: Record<string, number>;
  categoryStats: Record<string, CategoryStats>;
  cases: CaseRecord[];
};

// All unique surgeon names from the dataset
const ALL_SURGEONS = (() => {
  const s = new Set<string>();
  data.cases.forEach((c) => c.surgeon.forEach((n) => s.add(n)));
  return [...s].sort();
})();

// Primary surgeons for the toggle UI
const PRIMARY_SURGEONS = ["여운탁", "최일"];
const surgeonLabel = (name: string) => name === PRIMARY_SURGEONS[0] ? "Woon Tak Yuh"
  : name === PRIMARY_SURGEONS[1] ? "Il Choi" : name;

function inc(obj: Record<string, number>, key: string) {
  obj[key] = (obj[key] || 0) + 1;
}

function ageBucket(age: number): string {
  const d = Math.floor(age / 10) * 10;
  return d >= 90 ? "90s" : `${d}s`;
}

/** Parse surgical level string → number of operated levels.
 *  e.g. L4-5 → 1, L3-5 → 2, L5-S1 → 1, C3-6 → 3 */
function parseLevelCount(s: string | null | undefined): number | null {
  if (!s) return null;
  s = s.trim();

  // Multiple levels separated by comma or +
  if (s.includes(",") || s.includes("+")) {
    const parts = s.split(/[,+]/).map((p) => p.trim()).filter(Boolean);
    let total = 0;
    for (const p of parts) {
      const n = parseLevelCount(p);
      if (n) total += n;
    }
    return total > 0 ? total : null;
  }

  // Normalize spaces and slashes
  s = s.replace(/\s+/g, "").replace(/\//g, "-");

  // Single level: L1, T12, C5, S1
  if (/^[CTLS]\d+$/i.test(s)) return 1;

  // Cross-region concatenated: L5S1, C7T1
  let m = s.match(/^([CTLS])(\d+)([CTLS])(\d+)$/i);
  if (m) {
    const R: Record<string, number> = { C: 0, T: 7, L: 19, S: 24 };
    const a = (R[m[1].toUpperCase()] || 0) + parseInt(m[2]);
    const b = (R[m[3].toUpperCase()] || 0) + parseInt(m[4]);
    return Math.abs(b - a);
  }

  // Multi-dash same region: C4-5-6, T10-11-12, C3-4-5-6, L1-2-3
  m = s.match(/^([CTLS])(\d+(?:-\d+)+)$/i);
  if (m) {
    const nums = m[2].split("-").map(Number);
    if (nums.length >= 2) return Math.abs(nums[nums.length - 1] - nums[0]);
  }

  // Range same region short: L4-5, L3-5, C3-6
  m = s.match(/^([CTLS])(\d+)-(\d+)$/i);
  if (m) return Math.abs(parseInt(m[3]) - parseInt(m[2]));

  // Range cross-region: L4-L5, T12-L2, L5-S1
  m = s.match(/^([CTLS])(\d+)-([CTLS])(\d+)$/i);
  if (m) {
    const R: Record<string, number> = { C: 0, T: 7, L: 19, S: 24 };
    const a = (R[m[1].toUpperCase()] || 0) + parseInt(m[2]);
    const b = (R[m[3].toUpperCase()] || 0) + parseInt(m[4]);
    return Math.abs(b - a);
  }

  // Iliac anchor: L2-iliac ≈ L2 to S1
  m = s.match(/^([CTLS])(\d+)-iliac$/i);
  if (m) {
    const R: Record<string, number> = { C: 0, T: 7, L: 19, S: 24 };
    return Math.abs(25 - ((R[m[1].toUpperCase()] || 0) + parseInt(m[2])));
  }

  // Concatenated 2-digit: C56, L45
  m = s.match(/^([CTLS])(\d)(\d)$/i);
  if (m) return Math.abs(parseInt(m[3]) - parseInt(m[2]));

  // Concatenated 3-digit: C456
  m = s.match(/^([CTLS])(\d)(\d)(\d)$/i);
  if (m) return Math.abs(parseInt(m[4]) - parseInt(m[2]));

  return null;
}

function computePromPoints(
  cases: CaseRecord[],
  field: "vas" | "odi" | "ndi" | "joa" | "eq5d"
): PromPoint[] {
  const fieldMap: Record<string, [string, string][]> = {
    vas: [["Pre", "preVAS"], ["1mo", "oneMonthVAS"], ["3mo", "threeMonthVAS"], ["6mo", "sixMonthVAS"], ["1y", "oneYearVAS"]],
    odi: [["Pre", "preODI"], ["1mo", "oneMonthODI"], ["3mo", "threeMonthODI"], ["6mo", "sixMonthODI"], ["1y", "oneYearODI"]],
    ndi: [["Pre", "preNDI"], ["1mo", "oneMonthNDI"], ["3mo", "threeMonthNDI"], ["6mo", "sixMonthNDI"], ["1y", "oneYearNDI"]],
    joa: [["Pre", "preJOA"], ["1mo", "oneMonthJOA"], ["3mo", "threeMonthJOA"], ["6mo", "sixMonthJOA"], ["1y", "oneYearJOA"]],
    eq5d: [["Pre", "preEQ5D"], ["1mo", "oneMonthEQ5D"], ["3mo", "threeMonthEQ5D"], ["6mo", "sixMonthEQ5D"], ["1y", "oneYearEQ5D"]],
  };
  const timepointKeys = fieldMap[field];

  return timepointKeys.map(([tp, key]) => {
    const vals = cases.map((c) => c[key as keyof CaseRecord] as number | null).filter((v): v is number => v != null);
    return {
      timepoint: tp,
      mean: vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0,
      n: vals.length,
    };
  });
}

function computeStatsFromCases(cases: CaseRecord[]): CategoryStats {
  const byYear: Record<string, number> = {};
  const bySex: Record<string, number> = {};
  const byLevel: Record<string, number> = {};
  const bySurgeon: Record<string, number> = {};
  const byHospital: Record<string, number> = {};
  const byClassA: Record<string, number> = {};
  const byClassB: Record<string, number> = {};
  const byClassC: Record<string, number> = {};
  const byCTL: Record<string, number> = {};
  const byLevelCount: Record<string, number> = {};
  const buckets: Record<string, number> = {};
  let ageSum = 0, ageMin = Infinity, ageMax = -Infinity;
  let cxTotal = 0, cxWith = 0;
  let earliest = "9999-99", latest = "0000-00";
  let levelCountSum = 0, levelCountN = 0;

  for (const c of cases) {
    inc(byYear, String(c.year));
    if (c.sex) inc(bySex, c.sex);
    if (c.level) inc(byLevel, c.level);
    c.surgeon.forEach((s) => inc(bySurgeon, s));
    if (c.hospital) inc(byHospital, c.hospital);
    c.classA.forEach((s) => inc(byClassA, s));
    c.classB.forEach((s) => inc(byClassB, s));
    c.classC.forEach((s) => inc(byClassC, s));
    c.ctl.forEach((s) => inc(byCTL, s));
    // Level count (number of surgical levels)
    const lc = parseLevelCount(c.level);
    if (lc != null && lc > 0 && lc <= 15) {
      inc(byLevelCount, `${lc}L`);
      levelCountSum += lc;
      levelCountN++;
    }
    if (c.age != null) {
      ageSum += c.age;
      if (c.age < ageMin) ageMin = c.age;
      if (c.age > ageMax) ageMax = c.age;
      inc(buckets, ageBucket(c.age));
    }
    cxTotal++;
    if (c.cx && c.cx.trim().length > 0) cxWith++;
    if (c.opDate < earliest) earliest = c.opDate;
    if (c.opDate > latest) latest = c.opDate;
  }

  const n = cases.length;
  return {
    totalCases: n,
    dateRange: { earliest: earliest === "9999-99" ? "" : earliest, latest: latest === "0000-00" ? "" : latest },
    byYear, bySex, byLevel, bySurgeon, byHospital,
    byClassA, byClassB, byClassC, byCTL,
    byLevelCount,
    totalLevels: levelCountSum,
    complicationRate: { total: cxTotal, withCx: cxWith },
    ageDistribution: {
      mean: n > 0 ? Math.round(ageSum / n * 10) / 10 : 0,
      min: ageMin === Infinity ? 0 : ageMin,
      max: ageMax === -Infinity ? 0 : ageMax,
      buckets,
    },
    promTrends: {
      vas: computePromPoints(cases, "vas"),
      odi: computePromPoints(cases, "odi"),
      ndi: computePromPoints(cases, "ndi"),
      joa: computePromPoints(cases, "joa"),
      eq5d: computePromPoints(cases, "eq5d"),
    },
  };
}

function filterCases(cases: CaseRecord[], surgeons: string[]): CaseRecord[] {
  if (surgeons.length === 0) return cases;
  return cases.filter((c) => c.surgeon.some((s) => surgeons.includes(s)));
}

interface FilteredData {
  overallStats: CategoryStats;
  categoryCounts: Record<string, number>;
  categoryStats: Record<string, CategoryStats>;
  cases: CaseRecord[];
}

function computeFilteredData(cases: CaseRecord[]): FilteredData {
  // Count each individual category from opCategory arrays
  // e.g. ["VP","MBB"] → VP +1, MBB +1 (individual category counts)
  // but patient count = 1 case
  const categoryCounts: Record<string, number> = {};
  const categoryBuckets: Record<string, CaseRecord[]> = {};

  for (const c of cases) {
    const cats = c.opCategory && c.opCategory.length > 0 ? c.opCategory : ["Uncategorized"];
    for (const cat of cats) {
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
      if (!categoryBuckets[cat]) categoryBuckets[cat] = [];
      categoryBuckets[cat].push(c);
    }
  }

  const categoryStats: Record<string, CategoryStats> = {};
  for (const [cat, bucket] of Object.entries(categoryBuckets)) {
    categoryStats[cat] = computeStatsFromCases(bucket);
  }

  return {
    overallStats: computeStatsFromCases(cases),
    categoryCounts,
    categoryStats,
    cases,
  };
}

const TEAL = ["#0d9488", "#14b8a6", "#2dd4bf", "#5eead4", "#99f6e4", "#ccfbf1"];
const CATEGORY_COLORS = [
  "#0d9488", "#f59e0b", "#6366f1", "#ec4899", "#14b8a6",
  "#8b5cf6", "#f97316", "#06b6d4", "#84cc16", "#ef4444",
  "#a855f7", "#10b981", "#e11d48", "#0ea5e9", "#eab308",
  "#d946ef", "#22d3ee", "#f43f5e", "#34d399", "#fb923c",
];
const PIE_COLORS_SEX = ["#0d9488", "#f472b6", "#a3a3a3"];
const ease = [0.22, 1, 0.36, 1] as const;

function sorted(obj: Record<string, number>, limit?: number, by: "key" | "value" = "value") {
  const entries = Object.entries(obj).map(([name, value]) => ({ name, value }));
  entries.sort(by === "value" ? (a, b) => b.value - a.value : (a, b) => a.name.localeCompare(b.name));
  return limit ? entries.slice(0, limit) : entries;
}

/** Sort level count keys numerically: 1L, 2L, 3L, ... */
function sortedLevelCounts(obj: Record<string, number>) {
  return Object.entries(obj)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => parseInt(a.name) - parseInt(b.name));
}

function fmtDateRange(e: string, l: string) {
  const f = (d: string) => { const [y, m] = d.split("-"); return `${y}.${m}`; };
  return `${f(e)} — ${f(l)}`;
}

type ChartTooltipProps = Pick<DefaultTooltipContentProps<number, string>, "payload" | "label"> & {
  readonly active?: boolean;
};

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white rounded-xl shadow-lg border border-neutral-100 px-4 py-3">
      <p className="text-sm font-medium text-neutral-900">{label}</p>
      {payload.map((e, i) => (
        <p key={i} className="text-sm text-teal-600 font-semibold">{e.value} cases</p>
      ))}
    </div>
  );
}

function StatCard({ label, value, sub, i }: { label: string; value: string | number; sub?: string; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: i * 0.06, ease }}
      className="bg-white rounded-2xl p-5 sm:p-6"
    >
      <div className="text-sm text-neutral-400 font-medium">{label}</div>
      <div className="text-3xl sm:text-4xl font-bold text-teal-600 mt-1">{value}</div>
      {sub && <div className="text-xs text-neutral-400 mt-1">{sub}</div>}
    </motion.div>
  );
}

function ChartCard({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, ease }}
      className={`bg-white rounded-2xl p-5 sm:p-6 ${className}`}
    >
      <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-4">{title}</h3>
      {children}
    </motion.div>
  );
}

function HBarChart({ items, color = TEAL[0] }: { items: { name: string; value: number }[]; color?: string }) {
  const h = Math.max(200, items.length * 36);
  return (
    <div style={{ height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: "#525252" }} axisLine={false} tickLine={false} width={100} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function VBarChart({ items, color = TEAL[0] }: { items: { name: string; value: number }[]; color?: string }) {
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function PromLineChart({ points, color, label }: { points: PromPoint[]; color: string; label: string }) {
  const hasData = points.some((p) => p.n > 0);
  if (!hasData) return <div className="h-48 flex items-center justify-center text-neutral-300 text-sm">No data</div>;

  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" />
          <XAxis dataKey="timepoint" tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
          <Tooltip
            content={({ active, payload, label: tp }) => {
              if (!active || !payload?.length) return null;
              const pt = points.find((p) => p.timepoint === tp);
              return (
                <div className="bg-white rounded-xl shadow-lg border border-neutral-100 px-4 py-3">
                  <p className="text-sm font-medium text-neutral-900">{label} — {tp}</p>
                  <p className="text-sm font-semibold" style={{ color }}>
                    {payload[0].value} <span className="text-neutral-400 font-normal">(n={pt?.n})</span>
                  </p>
                </div>
              );
            }}
          />
          <Line type="monotone" dataKey="mean" stroke={color} strokeWidth={2.5} dot={{ r: 4, fill: color }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function OverviewView({ onSelectCategory, onSelectYear, stats, categoryCounts }: { onSelectCategory: (cat: string) => void; onSelectYear: (year: string) => void; stats: CategoryStats; categoryCounts: Record<string, number> }) {
  const s = stats;
  const catData = sorted(categoryCounts, 20);

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <StatCard label="Total operations" value={s.totalCases} sub="cases" i={0} />
        <StatCard label="Levels operated" value={s.totalLevels} sub="levels" i={1} />
        <StatCard label="Date range" value={fmtDateRange(s.dateRange.earliest, s.dateRange.latest)} i={2} />
        <StatCard label="Surgical categories" value={Object.keys(categoryCounts).length} sub="categories" i={3} />
        <StatCard label="Mean age" value={s.ageDistribution.mean} sub={`${s.ageDistribution.min}–${s.ageDistribution.max} years`} i={4} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Cases by category" className="lg:col-span-2">
          <div className="flex flex-col lg:flex-row items-center gap-6">
            <div className="h-72 w-full lg:w-1/2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={catData} cx="50%" cy="50%" outerRadius={110} innerRadius={50}
                    paddingAngle={1} dataKey="value" stroke="none" cursor="pointer"
                    onClick={(_, idx) => onSelectCategory(catData[idx].name)}
                  >
                    {catData.map((_, i) => <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as { name: string; value: number };
                      return (
                        <div className="bg-white rounded-xl shadow-lg border border-neutral-100 px-4 py-3">
                          <p className="text-sm font-medium text-neutral-900">{d.name}</p>
                          <p className="text-sm text-teal-600 font-semibold">{d.value} cases ({((d.value / s.totalCases) * 100).toFixed(1)}%)</p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 w-full lg:w-1/2 max-h-72 overflow-y-auto">
              {catData.map((d, i) => (
                <button key={d.name} onClick={() => onSelectCategory(d.name)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-neutral-50 transition-colors text-left"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} />
                  <span className="text-sm text-neutral-700 truncate">{d.name}</span>
                  <span className="text-xs text-neutral-400 ml-auto">{d.value}</span>
                </button>
              ))}
            </div>
          </div>
        </ChartCard>

        <ChartCard title="Anatomical region (CTL)">
          <VBarChart items={sorted(s.byCTL)} color="#14b8a6" />
        </ChartCard>

        <ChartCard title="Number of levels per operation">
          <VBarChart items={sortedLevelCounts(s.byLevelCount)} color="#0d9488" />
        </ChartCard>

        <ChartCard title="Class A distribution">
          <HBarChart items={sorted(s.byClassA, 10)} color="#0d9488" />
        </ChartCard>

        <ChartCard title="Diagnoses (Class B)">
          <HBarChart items={sorted(s.byClassB, 10)} color="#14b8a6" />
        </ChartCard>

        {Object.keys(s.byClassC).length > 0 && (
          <ChartCard title="Class C distribution">
            <HBarChart items={sorted(s.byClassC, 10)} color="#2dd4bf" />
          </ChartCard>
        )}

        <ChartCard title="Cases by year (click for details)" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sorted(s.byYear, undefined, "key")} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 13, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="value" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={64} cursor="pointer"
                  onClick={(d) => { if (d?.name) onSelectYear(String(d.name)); }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="VAS trend (all cases)">
          <PromLineChart points={s.promTrends.vas} color="#0d9488" label="VAS" />
        </ChartCard>

        <ChartCard title="ODI trend (all cases)">
          <PromLineChart points={s.promTrends.odi} color="#f59e0b" label="ODI" />
        </ChartCard>

        <ChartCard title="NDI trend (all cases)">
          <PromLineChart points={s.promTrends.ndi} color="#06b6d4" label="NDI" />
        </ChartCard>

        <ChartCard title="JOA trend (all cases)">
          <PromLineChart points={s.promTrends.joa} color="#a78bfa" label="JOA" />
        </ChartCard>

        <ChartCard title="EQ-5D trend (all cases)">
          <PromLineChart points={s.promTrends.eq5d} color="#fb923c" label="EQ-5D" />
        </ChartCard>
      </div>
    </>
  );
}

function DetailView({ category, categoryStats, onSelectYear }: { category: string; categoryStats: Record<string, CategoryStats>; onSelectYear: (year: string) => void }) {
  const stats = categoryStats[category];
  if (!stats) return <div className="text-neutral-400 text-center py-12">No details available.</div>;

  const cxRate = stats.totalCases > 0 ? ((stats.complicationRate.withCx / stats.complicationRate.total) * 100).toFixed(1) : "0";
  const ageBucketOrder = ["10s", "20s", "30s", "40s", "50s", "60s", "70s", "80s", "90s"];
  const ageItems = ageBucketOrder.filter((b) => stats.ageDistribution.buckets[b] != null).map((b) => ({ name: b, value: stats.ageDistribution.buckets[b] }));
  const sexItems = sorted(stats.bySex);

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <StatCard label="Operations" value={stats.totalCases} i={0} />
        <StatCard label="Levels operated" value={stats.totalLevels} sub="levels" i={1} />
        <StatCard label="Date range" value={fmtDateRange(stats.dateRange.earliest, stats.dateRange.latest)} i={2} />
        <StatCard label="Mean age" value={stats.ageDistribution.mean} sub={`${stats.ageDistribution.min}–${stats.ageDistribution.max} years`} i={3} />
        <StatCard label="Complication rate" value={`${cxRate}%`} sub={`${stats.complicationRate.withCx}/${stats.complicationRate.total}`} i={4} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Cases by year (click for details)" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sorted(stats.byYear, undefined, "key")} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 13, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="value" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={64} cursor="pointer"
                  onClick={(d) => { if (d?.name) onSelectYear(String(d.name)); }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Diagnoses (ClassB)">
          <HBarChart items={sorted(stats.byClassB, 8)} color="#14b8a6" />
        </ChartCard>

        <ChartCard title="Operated levels">
          <HBarChart items={sorted(stats.byLevel, 10)} color="#0d9488" />
        </ChartCard>

        <ChartCard title="Number of levels per operation">
          <VBarChart items={sortedLevelCounts(stats.byLevelCount)} color="#f59e0b" />
        </ChartCard>

        <ChartCard title="Cases by surgeon">
          <VBarChart items={sorted(stats.bySurgeon).map(row => ({ ...row, name: surgeonLabel(row.name) }))} color="#0d9488" />
        </ChartCard>

        <ChartCard title="Age distribution">
          <VBarChart items={ageItems} color="#2dd4bf" />
        </ChartCard>

        <ChartCard title="Sex distribution">
          <div className="flex flex-col items-center">
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sexItems} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={3} dataKey="value" stroke="none">
                    {sexItems.map((_, i) => <Cell key={i} fill={PIE_COLORS_SEX[i % PIE_COLORS_SEX.length]} />)}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as { name: string; value: number };
                      return (
                        <div className="bg-white rounded-xl shadow-lg border border-neutral-100 px-4 py-3">
                          <p className="text-sm font-medium text-neutral-900">{d.name === "M" ? "Male" : d.name === "F" ? "Female" : "Not recorded"}</p>
                          <p className="text-sm text-teal-600 font-semibold">{d.value} cases ({((d.value / stats.totalCases) * 100).toFixed(1)}%)</p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex gap-5 mt-1 text-sm">
              {sexItems.map((d, i) => (
                <span key={d.name} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS_SEX[i] }} />
                  <span className="text-neutral-600">{d.name === "M" ? "M" : d.name === "F" ? "F" : "?"}</span>
                  <span className="text-neutral-400">{d.value}</span>
                </span>
              ))}
            </div>
          </div>
        </ChartCard>

        {Object.keys(stats.byCTL).length > 0 && (
          <ChartCard title="Anatomical region (CTL)">
            <VBarChart items={sorted(stats.byCTL)} color="#14b8a6" />
          </ChartCard>
        )}

        <ChartCard title="VAS trend" className="lg:col-span-2">
          <PromLineChart points={stats.promTrends.vas} color="#0d9488" label="VAS" />
        </ChartCard>

        <ChartCard title="ODI trend" className="lg:col-span-2">
          <PromLineChart points={stats.promTrends.odi} color="#f59e0b" label="ODI" />
        </ChartCard>

        <ChartCard title="NDI trend" className="lg:col-span-2">
          <PromLineChart points={stats.promTrends.ndi} color="#06b6d4" label="NDI" />
        </ChartCard>

        <ChartCard title="JOA trend" className="lg:col-span-2">
          <PromLineChart points={stats.promTrends.joa} color="#a78bfa" label="JOA" />
        </ChartCard>

        <ChartCard title="EQ-5D trend" className="lg:col-span-2">
          <PromLineChart points={stats.promTrends.eq5d} color="#fb923c" label="EQ-5D" />
        </ChartCard>
      </div>
    </>
  );
}

function YearDetailView({ year, cases, category }: { year: string; cases: CaseRecord[]; category?: string }) {
  const yearCases = useMemo(() => {
    let filtered = cases.filter((c) => String(c.year) === year);
    if (category) filtered = filtered.filter((c) => c.opCategory.includes(category));
    return filtered;
  }, [year, cases, category]);

  const stats = useMemo(() => computeStatsFromCases(yearCases), [yearCases]);

  if (yearCases.length === 0)
    return <div className="text-neutral-400 text-center py-12">No data for {year}.</div>;

  const cxRate = stats.complicationRate.total > 0
    ? ((stats.complicationRate.withCx / stats.complicationRate.total) * 100).toFixed(1)
    : "0";
  const ageBucketOrder = ["10s", "20s", "30s", "40s", "50s", "60s", "70s", "80s", "90s"];
  const ageItems = ageBucketOrder.filter((b) => stats.ageDistribution.buckets[b] != null).map((b) => ({ name: b, value: stats.ageDistribution.buckets[b] }));
  const sexItems = sorted(stats.bySex);
  const catItems = sorted(
    yearCases.reduce<Record<string, number>>((acc, c) => {
      const cats = c.opCategory && c.opCategory.length > 0 ? c.opCategory : ["Uncategorized"];
      for (const cat of cats) {
        acc[cat] = (acc[cat] || 0) + 1;
      }
      return acc;
    }, {}),
    15
  );

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <StatCard label="Operations" value={stats.totalCases} i={0} />
        <StatCard label="Levels operated" value={stats.totalLevels} sub="levels" i={1} />
        <StatCard label="Mean age" value={stats.ageDistribution.mean} sub={`${stats.ageDistribution.min}–${stats.ageDistribution.max} years`} i={2} />
        <StatCard label="Complication rate" value={`${cxRate}%`} sub={`${stats.complicationRate.withCx}/${stats.complicationRate.total}`} i={3} />
        <StatCard label="Surgical categories" value={Object.keys(stats.byClassA).length} sub="types" i={4} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {!category && (
          <ChartCard title="Cases by category" className="lg:col-span-2">
            <div className="flex flex-col lg:flex-row items-center gap-6">
              <div className="h-64 w-full lg:w-1/2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={catItems} cx="50%" cy="50%" outerRadius={100} innerRadius={40}
                      paddingAngle={1} dataKey="value" stroke="none"
                    >
                      {catItems.map((_, i) => <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as { name: string; value: number };
                        return (
                          <div className="bg-white rounded-xl shadow-lg border border-neutral-100 px-4 py-3">
                            <p className="text-sm font-medium text-neutral-900">{d.name}</p>
                            <p className="text-sm text-teal-600 font-semibold">{d.value} cases ({((d.value / stats.totalCases) * 100).toFixed(1)}%)</p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 w-full lg:w-1/2 max-h-64 overflow-y-auto">
                {catItems.map((d, i) => (
                  <div key={d.name} className="flex items-center gap-2 px-3 py-2 text-left">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} />
                    <span className="text-sm text-neutral-700 truncate">{d.name}</span>
                    <span className="text-xs text-neutral-400 ml-auto">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </ChartCard>
        )}

        <ChartCard title="Diagnoses (ClassB)">
          <HBarChart items={sorted(stats.byClassB, 8)} color="#14b8a6" />
        </ChartCard>

        <ChartCard title="Operated levels">
          <HBarChart items={sorted(stats.byLevel, 10)} color="#0d9488" />
        </ChartCard>

        <ChartCard title="Number of levels per operation">
          <VBarChart items={sortedLevelCounts(stats.byLevelCount)} color="#f59e0b" />
        </ChartCard>

        <ChartCard title="Cases by surgeon">
          <VBarChart items={sorted(stats.bySurgeon).map(row => ({ ...row, name: surgeonLabel(row.name) }))} color="#0d9488" />
        </ChartCard>

        <ChartCard title="Age distribution">
          <VBarChart items={ageItems} color="#2dd4bf" />
        </ChartCard>

        <ChartCard title="Sex distribution">
          <div className="flex flex-col items-center">
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sexItems} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={3} dataKey="value" stroke="none">
                    {sexItems.map((_, i) => <Cell key={i} fill={PIE_COLORS_SEX[i % PIE_COLORS_SEX.length]} />)}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as { name: string; value: number };
                      return (
                        <div className="bg-white rounded-xl shadow-lg border border-neutral-100 px-4 py-3">
                          <p className="text-sm font-medium text-neutral-900">{d.name === "M" ? "Male" : d.name === "F" ? "Female" : "Not recorded"}</p>
                          <p className="text-sm text-teal-600 font-semibold">{d.value} cases ({((d.value / stats.totalCases) * 100).toFixed(1)}%)</p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex gap-5 mt-1 text-sm">
              {sexItems.map((d, i) => (
                <span key={d.name} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS_SEX[i] }} />
                  <span className="text-neutral-600">{d.name === "M" ? "M" : d.name === "F" ? "F" : "?"}</span>
                  <span className="text-neutral-400">{d.value}</span>
                </span>
              ))}
            </div>
          </div>
        </ChartCard>

        {Object.keys(stats.byCTL).length > 0 && (
          <ChartCard title="Anatomical region (CTL)">
            <VBarChart items={sorted(stats.byCTL)} color="#14b8a6" />
          </ChartCard>
        )}

        <ChartCard title="VAS trend">
          <PromLineChart points={stats.promTrends.vas} color="#0d9488" label="VAS" />
        </ChartCard>

        <ChartCard title="ODI trend">
          <PromLineChart points={stats.promTrends.odi} color="#f59e0b" label="ODI" />
        </ChartCard>

        <ChartCard title="NDI trend">
          <PromLineChart points={stats.promTrends.ndi} color="#06b6d4" label="NDI" />
        </ChartCard>

        <ChartCard title="JOA trend">
          <PromLineChart points={stats.promTrends.joa} color="#a78bfa" label="JOA" />
        </ChartCard>

        <ChartCard title="EQ-5D trend">
          <PromLineChart points={stats.promTrends.eq5d} color="#fb923c" label="EQ-5D" />
        </ChartCard>
      </div>
    </>
  );
}

function SurgeonFilter({ selected, onChange }: { selected: string[]; onChange: (s: string[]) => void }) {
  const isAll = selected.length === 0;

  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((s) => s !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-neutral-400 font-medium mr-1">Surgeon</span>
      <button
        onClick={() => onChange([])}
        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
          isAll
            ? "bg-teal-600 text-white shadow-sm"
            : "bg-white text-neutral-500 hover:bg-neutral-50 border border-neutral-200"
        }`}
      >
        All
      </button>
      {PRIMARY_SURGEONS.map((name) => {
        const active = selected.includes(name);
        return (
          <button
            key={name}
            onClick={() => toggle(name)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              active
                ? "bg-teal-600 text-white shadow-sm"
                : "bg-white text-neutral-500 hover:bg-neutral-50 border border-neutral-200"
            }`}
          >
            {surgeonLabel(name)}
          </button>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [selectedSurgeons, setSelectedSurgeons] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const cases = filterCases(data.cases, selectedSurgeons);
    return computeFilteredData(cases);
  }, [selectedSurgeons]);

  const isFiltered = selectedSurgeons.length > 0;
  const filterLabel = isFiltered ? selectedSurgeons.map(surgeonLabel).join(", ") : "";

  // Breadcrumb label logic
  const backArrow = (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
    </svg>
  );

  let title = "Surgery Dashboard";
  let subtitle = `Surgical Case Analytics${isFiltered ? ` · ${filterLabel}` : ""}`;
  if (selectedYear && selectedCategory) {
    title = `${selectedCategory} · ${selectedYear}`;
    subtitle = `Year + Category Detail${isFiltered ? ` · ${filterLabel}` : ""}`;
  } else if (selectedYear) {
    title = `${selectedYear}`;
    subtitle = `Year Detail${isFiltered ? ` · ${filterLabel}` : ""}`;
  } else if (selectedCategory) {
    title = selectedCategory;
    subtitle = `Category Detail${isFiltered ? ` · ${filterLabel}` : ""}`;
  }

  const handleBack = () => {
    if (selectedYear) {
      setSelectedYear(null);
    } else if (selectedCategory) {
      setSelectedCategory(null);
    }
  };

  const hasBack = selectedCategory || selectedYear;
  const backLabel = selectedYear
    ? selectedCategory ? selectedCategory : "All operations"
    : "All operations";

  return (
    <main className="min-h-screen bg-neutral-100 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease }}
          className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4"
        >
          <div>
            {hasBack ? (
              <button onClick={handleBack}
                className="text-sm text-neutral-400 hover:text-teal-600 transition-colors inline-flex items-center gap-1 mb-2">
                {backArrow}
                {backLabel}
              </button>
            ) : (
              <a href="/" className="text-sm text-neutral-400 hover:text-teal-600 transition-colors inline-flex items-center gap-1 mb-2">
                {backArrow}
                Portfolio
              </a>
            )}
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900">{title}</h1>
            <p className="text-neutral-500 text-sm mt-1">{subtitle}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <SurgeonFilter selected={selectedSurgeons} onChange={setSelectedSurgeons} />
            <div className="text-xs text-neutral-300">
              Updated {new Date(data.generatedAt).toLocaleDateString("ko-KR")}
            </div>
          </div>
        </motion.div>

        <AnimatePresence mode="wait">
          {selectedYear ? (
            <motion.div key={`year-${selectedYear}-${selectedCategory || "all"}-${selectedSurgeons.join(",")}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3, ease }}>
              <YearDetailView year={selectedYear} cases={filtered.cases} category={selectedCategory ?? undefined} />
            </motion.div>
          ) : selectedCategory ? (
            <motion.div key={`cat-${selectedCategory}-${selectedSurgeons.join(",")}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3, ease }}>
              <DetailView category={selectedCategory} categoryStats={filtered.categoryStats} onSelectYear={setSelectedYear} />
            </motion.div>
          ) : (
            <motion.div key={`overview-${selectedSurgeons.join(",")}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease }}>
              <OverviewView onSelectCategory={setSelectedCategory} onSelectYear={setSelectedYear} stats={filtered.overallStats} categoryCounts={filtered.categoryCounts} />
            </motion.div>
          )}
        </AnimatePresence>

        <motion.footer initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}
          className="mt-8 text-center text-sm text-neutral-300">
          Data sourced from clinical records · Anonymized aggregate statistics only
        </motion.footer>
      </div>
    </main>
  );
}
