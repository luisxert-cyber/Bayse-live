import { format, formatTick, linePath, monthLabel, niceAxis, shortMonth, type Kpi, type Series } from '@/lib/reports/kpis';

// Chart colours, checked for colour-blind separation on the black back-office surface.
const LINE = ['#8b7cf6', '#4fb286'];
const BAR = ['#4fb286', '#d9534f'];
const GOOD = '#4fb286', BAD = '#e8706b';
const TREND: Record<Kpi['trend'], { color: string; arrow: string }> = {
  'up-good': { color: GOOD, arrow: '▲' }, 'down-good': { color: GOOD, arrow: '▼' },
  'up-bad': { color: BAD, arrow: '▲' }, 'down-bad': { color: BAD, arrow: '▼' }, flat: { color: 'rgb(var(--muted))', arrow: '' },
};
const has = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);

/** One KPI as a full chart: headline figure and change, a 12-month graph with axes, a tooltip per month, and the monthly figures as a table. */
export function KpiCard({ kpi, months, wide = false }: { kpi: Kpi; months: string[]; wide?: boolean }) {
  const lines = kpi.series.filter((s) => s.as !== 'bar');
  const bars = kpi.series.filter((s) => s.as === 'bar');
  const colorOf = (s: Series) => (s.as === 'bar' ? BAR[bars.indexOf(s)] : LINE[lines.indexOf(s)]) ?? '#9a9a9a';
  const axis = niceAxis(kpi.series, kpi.unit);
  const n = Math.max(1, months.length);
  const band = 100 / n;
  const x = (i: number) => band * (i + 0.5);                                   // percent across
  const y = (v: number) => 100 - ((v - axis.min) / (axis.max - axis.min)) * 100; // percent down
  const zero = y(0);
  const first = lines[0];
  const pts = first ? first.values.map((v, i) => (has(v) ? i : -1)).filter((i) => i >= 0) : [];
  const area = first && !bars.length && pts.length > 1 ? `${linePath(first.values, x, y)} L${x(pts[pts.length - 1]).toFixed(1)} ${zero.toFixed(1)} L${x(pts[0]).toFixed(1)} ${zero.toFixed(1)} Z` : '';
  const empty = kpi.series.every((s) => s.values.every((v) => !has(v)));
  const barW = (band * 0.62) / Math.max(1, bars.length);
  const t = TREND[kpi.trend];
  const last = months.length - 1;
  return (
    <div className={`flex flex-col bg-bg p-4 sm:p-5 ${wide ? 'lg:col-span-2' : ''}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-base font-semibold leading-tight">{kpi.title}</p>
          <p className="mt-1 text-xs text-muted">{months.length ? `${monthLabel(months[last])} (so far) · vs previous month` : ''}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xl font-bold leading-none">{kpi.value}</p>
          {kpi.delta && <p className="mt-1 text-sm font-bold" style={{ color: t.color }}>{t.arrow} {kpi.delta}</p>}
        </div>
      </div>

      {kpi.series.length > 1 && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {[...bars, ...lines].map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block" style={{ background: colorOf(s), width: s.as === 'bar' ? 10 : 14, height: s.as === 'bar' ? 10 : 3, borderRadius: 2 }} />{s.name}
            </span>
          ))}
        </p>
      )}

      <div className="mt-4 flex" role="img" aria-label={`${kpi.title} by month. ${kpi.series.map((s) => `${s.name}: ${s.values.map((v, i) => `${monthLabel(months[i] ?? '')} ${format(v, kpi.unit)}`).join(', ')}`).join('. ')}`}>
        {/* y axis */}
        <div className="relative w-11 shrink-0 text-[10px] text-muted" style={{ height: 208 }} aria-hidden>
          {axis.ticks.map((tk) => <span key={tk} className="absolute right-2 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(tk)}%` }}>{formatTick(tk, kpi.unit, axis.step)}</span>)}
        </div>
        {/* plot */}
        <div className="relative min-w-0 flex-1" style={{ height: 208 }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            {axis.ticks.map((tk) => <line key={tk} x1={0} x2={100} y1={y(tk)} y2={y(tk)} stroke={tk === 0 ? '#5c5c5c' : '#262626'} strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            {bars.map((s, bi) => s.values.map((v, i) => {
              if (!has(v) || v === 0) return null;
              const left = x(i) - (barW * bars.length) / 2 + barW * bi;
              return <rect key={`${s.name}-${i}`} x={left + 0.25} width={Math.max(0.5, barW - 0.5)} y={Math.min(y(v), zero)} height={Math.abs(y(v) - zero)} fill={BAR[bi]} />;
            }))}
            {area && <path d={area} fill={LINE[0]} fillOpacity={0.16} />}
            {lines.map((s, li) => <path key={s.name} d={linePath(s.values, x, y)} fill="none" stroke={LINE[li] ?? '#9a9a9a'} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
          </svg>
          {/* points stay round whatever the width */}
          {lines.map((s, li) => s.values.map((v, i) => has(v) && (
            <span key={`${s.name}-${i}`} aria-hidden className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(i)}%`, top: `${y(v)}%`, background: LINE[li] ?? '#9a9a9a', boxShadow: '0 0 0 2px rgb(var(--bg))' }} />
          )))}
          {empty && <p className="absolute inset-0 flex items-center justify-center text-xs text-muted">No figures yet</p>}
          {/* one hover or tap target per month */}
          {months.map((mth, i) => (
            <div key={mth} tabIndex={0} className="group absolute inset-y-0 outline-none" style={{ left: `${band * i}%`, width: `${band}%` }}>
              <span className="absolute inset-y-0 left-1/2 hidden w-px bg-muted/60 group-hover:block group-focus:block" />
              <div className={`pointer-events-none absolute top-1 z-10 hidden min-w-[128px] border border-stone bg-surface px-2.5 py-2 text-xs shadow-lg group-hover:block group-focus:block ${i < n / 2 ? 'left-1/2 ml-2' : 'right-1/2 mr-2'}`}>
                <p className="font-bold">{monthLabel(mth)}{i === last ? ' (so far)' : ''}</p>
                {kpi.series.map((s) => (
                  <p key={s.name} className="mt-1 flex items-center justify-between gap-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-muted"><span className="inline-block h-2 w-2 rounded-full" style={{ background: colorOf(s) }} />{s.name}</span>
                    <span className="font-bold">{format(s.values[i] ?? null, kpi.unit)}</span>
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* x axis: every month on a wide screen, every other month on a phone */}
      <div className="ml-11 mt-2 flex text-[10px] text-muted" aria-hidden>
        {months.map((mth, i) => (
          <span key={mth} className={`min-w-0 flex-1 text-center ${(last - i) % 2 ? 'hidden lg:block' : ''}`} style={(last - i) % 2 ? undefined : { overflow: 'visible', whiteSpace: 'nowrap' }}>
            {shortMonth(mth)}{mth.endsWith('-01') || i === 0 ? ` ’${mth.slice(2, 4)}` : ''}
          </span>
        ))}
      </div>

      <details className="mt-4 text-xs">
        <summary className="cursor-pointer text-muted hover:text-ink">Source figures</summary>
        {kpi.note && <p className="mt-2 text-muted">{kpi.note}</p>}
        <table className="mt-2 w-full">
          <thead><tr className="text-left text-muted"><th className="py-1 font-normal">Month</th>{kpi.series.map((s) => <th key={s.name} className="py-1 text-right font-normal">{s.name}</th>)}</tr></thead>
          <tbody>
            {months.map((mth, i) => (
              <tr key={mth} className="border-t border-stone">
                <td className="py-1">{monthLabel(mth)}{i === last ? ' (so far)' : ''}</td>
                {kpi.series.map((s) => <td key={s.name} className="py-1 text-right">{format(s.values[i] ?? null, kpi.unit)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
