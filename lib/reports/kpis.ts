// Exec KPIs for the back-office Reports screen. Turns the monthly rows from the admin_kpis() database
// function into cards: a headline figure for the latest month, the change on the month before, and a trend.
// No imports, so it can be unit tested on its own.

export type KpiMonth = {
  month: string; // 'YYYY-MM', UK time. The last row is the current, part-complete month.
  mrr_pence: number; revenue_pence: number;
  live_members: number; members_at_start: number; joiners: number; cancellations: number;
  length_avg_months: number | null; length_median_months: number | null;
  active_30d: number; booked: number; attended: number; classes: number;
  trials_ended: number; trials_to_member: number; trials_to_session: number;
};

export type Unit = 'money' | 'count' | 'percent' | 'months' | 'decimal';
export type Series = { name: string; values: (number | null)[]; as?: 'line' | 'bar' };
export type Kpi = {
  key: string; title: string; note?: string; unit: Unit;
  /** The latest month's figure and the change on the month before, ready to show. */
  value: string; delta: string;
  /** Whether the change is good, bad or neither, so colour never has to carry the meaning alone. */
  trend: 'up-good' | 'up-bad' | 'down-good' | 'down-bad' | 'flat';
  series: Series[];
};
export type KpiGroup = { title: string; about: string; kpis: Kpi[] };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;

const ratio = (a: number, b: number): number | null => (b > 0 ? (a / b) * 100 : null);
const round1 = (n: number) => Math.round(n * 10) / 10;

export function format(v: number | null, unit: Unit): string {
  if (v === null || !Number.isFinite(v)) return '–';
  switch (unit) {
    case 'money': return `£${(v / 100).toLocaleString('en-GB', { minimumFractionDigits: Math.abs(v) < 100000 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 100000 ? 2 : 0 })}`;
    case 'percent': return `${round1(v).toFixed(1)}%`;
    case 'months': return `${round1(v).toFixed(1)} mo`;
    case 'decimal': return round1(v).toFixed(1);
    default: return Math.round(v).toLocaleString('en-GB');
  }
}

/** Change on the month before, with a sign. Percentages change in points, so "+3.5%" means 3.6% to 7.1%. */
export function formatDelta(now: number | null, before: number | null, unit: Unit): string {
  if (now === null || before === null) return '';
  const d = now - before;
  const body = format(Math.abs(d), unit);
  return `${d < 0 ? '−' : '+'}${body}`;
}

function trendOf(now: number | null, before: number | null, unit: Unit, lowerIsBetter: boolean): Kpi['trend'] {
  if (now === null || before === null) return 'flat';
  // Compare what is shown, so a change too small to see reads as flat.
  if (format(Math.abs(now - before), unit) === format(0, unit)) return 'flat';
  const up = now > before;
  if (up) return lowerIsBetter ? 'up-bad' : 'up-good';
  return lowerIsBetter ? 'down-good' : 'down-bad';
}

function kpi(key: string, title: string, unit: Unit, series: Series[], opts: { note?: string; lowerIsBetter?: boolean } = {}): Kpi {
  const main = series[0].values;
  const now = main.length ? main[main.length - 1] : null;
  const before = main.length > 1 ? main[main.length - 2] : null;
  return { key, title, unit, note: opts.note, value: format(now, unit), delta: formatDelta(now, before, unit), trend: trendOf(now, before, unit, !!opts.lowerIsBetter), series };
}

/** Average of this month and the two before it, skipping months with nothing to measure. */
export function rolling3(values: (number | null)[]): (number | null)[] {
  return values.map((_, i) => {
    const w = values.slice(Math.max(0, i - 2), i + 1).filter((x): x is number => x !== null);
    return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
  });
}

export function buildKpis(rows: KpiMonth[]): KpiGroup[] {
  const col = <T,>(f: (r: KpiMonth) => T) => rows.map(f);
  const churn = col((r) => ratio(r.cancellations, r.members_at_start));
  return [
    {
      title: 'Revenue', about: 'Income from memberships and 1-to-1 sessions.',
      kpis: [
        kpi('mrr', 'Monthly recurring revenue', 'money', [{ name: 'MRR', values: col((r) => r.mrr_pence) }], { note: 'Members’ prices as a monthly amount (a 28-day price counts 13 times a year).' }),
        kpi('revenue', 'Total revenue (month to date)', 'money', [{ name: 'Revenue', values: col((r) => r.revenue_pence) }], { note: 'Estimated from each member’s renewal dates, plus paid 1-to-1s. Stripe is the record of what was taken.' }),
        kpi('arpm', 'Average revenue per member', 'money', [{ name: 'Per member', values: col((r) => (r.live_members ? r.mrr_pence / r.live_members : null)) }], { note: 'Monthly recurring revenue divided by live members.' }),
      ],
    },
    {
      title: 'Members', about: 'Paying members, joiners, cancellations and how long people stay.',
      kpis: [
        kpi('live', 'Live members', 'count', [{ name: 'Members', values: col((r) => r.live_members) }], { note: 'Paying members at the month end. Free trials are not counted until the first payment.' }),
        kpi('net', 'Net member growth', 'count', [
          { name: 'Net growth', values: col((r) => r.joiners - r.cancellations) },
          { name: 'Joiners', values: col((r) => r.joiners), as: 'bar' },
          { name: 'Cancellations', values: col((r) => r.cancellations), as: 'bar' },
        ]),
        kpi('churn', 'Churn', 'percent', [{ name: 'Churn', values: churn }, { name: 'Three-month average', values: rolling3(churn) }], { lowerIsBetter: true, note: 'Cancellations in the month as a share of members at the start of it.' }),
        kpi('length', 'Average membership length', 'months', [
          { name: 'Average', values: col((r) => r.length_avg_months) },
          { name: 'Median', values: col((r) => r.length_median_months) },
        ], { note: 'How long current members have been paying.' }),
      ],
    },
    {
      title: 'Attendance', about: 'Who is active and how well live classes are attended.',
      kpis: [
        kpi('active', 'Unique active members (30 days)', 'count', [{ name: 'Active', values: col((r) => r.active_30d) }], { note: 'Joined a live class, logged a workout or had a 1-to-1 in the 30 days to the month end.' }),
        kpi('showup', 'Live class show-up rate', 'percent', [{ name: 'Show-up', values: col((r) => ratio(r.attended, r.booked)) }], { note: 'Bookings where the member joined. Live classes have no size limit, so this stands in for capacity utilisation.' }),
        kpi('perclass', 'Average members per live class', 'decimal', [{ name: 'Per class', values: col((r) => (r.classes ? r.attended / r.classes : null)) }], { note: 'Members who joined, per class that had a booking. Stands in for class occupancy.' }),
      ],
    },
    {
      title: 'Trials', about: 'How free trials turn into customers.',
      kpis: [
        kpi('trial-member', 'Trial to member conversion', 'percent', [{ name: 'To member', values: col((r) => ratio(r.trials_to_member, r.trials_ended)) }], { note: 'Trials that finished in the month and went on to pay.' }),
        kpi('trial-session', 'Trial to 1-to-1 (pay as you go)', 'percent', [{ name: 'To 1-to-1', values: col((r) => ratio(r.trials_to_session, r.trials_ended)) }], { note: 'Trials that finished without a membership but paid for a 1-to-1 session.' }),
      ],
    },
  ];
}

/** Chart geometry: scales every series into a w x h box. The scale always includes zero. */
export function chartScale(series: Series[], w: number, h: number) {
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null && Number.isFinite(v));
  const max = Math.max(0, ...all), min = Math.min(0, ...all);
  const span = max - min || 1;
  const n = Math.max(1, ...series.map((s) => s.values.length));
  const x = (i: number) => (n === 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v: number) => h - ((v - min) / span) * h;
  return { min, max, n, x, y, zero: y(0) };
}

/** An SVG path through the points that have a value; a gap starts a new stroke. */
export function linePath(values: (number | null)[], x: (i: number) => number, y: (v: number) => number): string {
  let d = '', pen = false;
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `;
    pen = true;
  });
  return d.trim();
}

/** A y-axis with round steps that always includes zero. With no figures yet it still gives a sensible empty axis. */
export function niceAxis(series: Series[], unit: Unit, steps = 4): { min: number; max: number; step: number; ticks: number[] } {
  const k = unit === 'money' ? 100 : 1; // money is held in pence; pick round pounds
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null && Number.isFinite(v)).map((v) => v / k);
  const lo = Math.min(0, ...all);
  let hi = Math.max(0, ...all);
  if (hi === lo) hi = unit === 'money' ? 100 : unit === 'count' ? 4 : unit === 'months' ? 4 : unit === 'percent' ? 20 : 4;
  const raw = (hi - lo) / steps;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  if (unit === 'count' && step < 1) step = 1; // people come in whole numbers
  const min = Math.floor(lo / step + 1e-9) * step, max = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6 * k);
  return { min: min * k, max: max * k, step: step * k, ticks };
}

/** Short axis label: whole pounds, whole percents where the step allows. */
export function formatTick(v: number, unit: Unit, step: number): string {
  const dp = (n: number) => (Number.isInteger(Math.round(n * 1e6) / 1e6) ? 0 : Number.isInteger(Math.round(n * 1e7) / 1e6) ? 1 : 2);
  switch (unit) {
    case 'money': { const d = dp(step / 100); return `£${(v / 100).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d })}`; }
    case 'percent': return `${v.toFixed(dp(step))}%`;
    case 'months': return `${v.toFixed(dp(step))} mo`;
    default: return v.toLocaleString('en-GB', { minimumFractionDigits: dp(step), maximumFractionDigits: dp(step) });
  }
}

export const shortMonth = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? '';
