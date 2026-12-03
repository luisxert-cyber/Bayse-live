import { chartScale, format, linePath, monthLabel, type Kpi } from '@/lib/reports/kpis';

const W = 300, H = 96, PAD = 6;
// Black, white and grey to match the brand; the second and third series step down in brightness.
const TONE = ['#ffffff', '#9a9a9a', '#5c5c5c'];
const DELTA: Record<Kpi['trend'], string> = { 'up-good': 'text-[#8fd6a6]', 'down-good': 'text-[#8fd6a6]', 'up-bad': 'text-[#f29b9b]', 'down-bad': 'text-[#f29b9b]', flat: 'text-muted' };
const ARROW: Record<Kpi['trend'], string> = { 'up-good': '▲', 'up-bad': '▲', 'down-good': '▼', 'down-bad': '▼', flat: '' };

/** One KPI: the latest month's figure, the change on the month before, a 12-month trend and the monthly figures behind it. */
export function KpiCard({ kpi, months }: { kpi: Kpi; months: string[] }) {
  const lines = kpi.series.filter((s) => s.as !== 'bar');
  const bars = kpi.series.filter((s) => s.as === 'bar');
  const { min, max, n, x, y, zero } = chartScale(kpi.series, W - PAD * 2, H - PAD * 2);
  const px = (i: number) => PAD + x(i), py = (v: number) => PAD + y(v);
  const empty = kpi.series.every((s) => s.values.every((v) => v === null || v === 0));
  const slot = (W - PAD * 2) / Math.max(1, n);
  const barW = Math.max(2, (slot * 0.7) / Math.max(1, bars.length));
  const first = lines[0];
  const area = first && !bars.length ? linePath(first.values, px, py) : '';
  const lastIdx = first ? first.values.reduce<number>((a, v, i) => (v !== null ? i : a), -1) : -1;
  const firstIdx = first ? first.values.findIndex((v) => v !== null) : -1;
  return (
    <div className="flex flex-col bg-bg p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs uppercase tracking-[0.08em] text-muted">{kpi.title}</p>
        {kpi.delta && <p className={`shrink-0 text-xs font-bold ${DELTA[kpi.trend]}`}>{ARROW[kpi.trend]} {kpi.delta}</p>}
      </div>
      <p className="mt-1 text-2xl font-bold">{kpi.value}</p>
      <p className="text-xs text-muted">{months.length ? `${monthLabel(months[months.length - 1])} so far · vs ${months.length > 1 ? monthLabel(months[months.length - 2]) : 'the month before'}` : ''}</p>

      <div className="relative mt-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" preserveAspectRatio="none" role="img"
          aria-label={`${kpi.title}: ${kpi.series.map((s) => `${s.name} ${s.values.map((v, i) => `${monthLabel(months[i] ?? '')} ${format(v, kpi.unit)}`).join(', ')}`).join('. ')}`}>
          <line x1={PAD} x2={W - PAD} y1={PAD + zero} y2={PAD + zero} stroke="#3a3a3a" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {bars.map((s, bi) => s.values.map((v, i) => {
            if (v === null || v === 0) return null;
            const cx = PAD + slot * i + slot / 2 - (barW * bars.length) / 2 + barW * bi;
            const top = Math.min(py(v), PAD + zero), h = Math.abs(py(v) - (PAD + zero));
            return <rect key={`${s.name}-${i}`} x={cx} y={top} width={barW - 1} height={Math.max(1, h)} fill={TONE[bi + 1]} />;
          }))}
          {area && lastIdx > firstIdx && (
            <path d={`${area} L${px(lastIdx).toFixed(1)} ${(PAD + zero).toFixed(1)} L${px(firstIdx).toFixed(1)} ${(PAD + zero).toFixed(1)} Z`} fill="#ffffff" fillOpacity={0.08} />
          )}
          {lines.map((s, li) => (
            <path key={s.name} d={bars.length ? linePath(s.values, (i) => PAD + slot * i + slot / 2, py) : linePath(s.values, px, py)} fill="none"
              stroke={TONE[li]} strokeWidth={li ? 1.5 : 2} strokeDasharray={li ? '4 3' : undefined} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {empty && <p className="absolute inset-0 flex items-center justify-center text-xs text-muted">No figures yet</p>}
        {!empty && <p className="pointer-events-none absolute left-1 top-0 text-[10px] text-muted">{format(max, kpi.unit)}</p>}
        {!empty && min < 0 && <p className="pointer-events-none absolute bottom-0 left-1 text-[10px] text-muted">{format(min, kpi.unit)}</p>}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{months.length ? monthLabel(months[0]) : ''}</span>
        <span>{months.length ? monthLabel(months[months.length - 1]) : ''}</span>
      </div>
      {kpi.series.length > 1 && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
          {[...lines, ...bars].map((s, i) => {
            const tone = s.as === 'bar' ? TONE[bars.indexOf(s) + 1] : TONE[lines.indexOf(s)];
            return <span key={s.name} className="inline-flex items-center gap-1"><span aria-hidden className="inline-block h-2 w-2" style={{ background: tone, borderRadius: s.as === 'bar' ? 0 : 999 }} />{s.name}{i === 0 && s.as !== 'bar' && bars.length ? ' (line)' : ''}</span>;
          })}
        </p>
      )}

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-muted hover:text-ink">Monthly figures</summary>
        {kpi.note && <p className="mt-2 text-muted">{kpi.note}</p>}
        <table className="mt-2 w-full">
          <thead><tr className="text-left text-muted"><th className="py-1 font-normal">Month</th>{kpi.series.map((s) => <th key={s.name} className="py-1 text-right font-normal">{s.name}</th>)}</tr></thead>
          <tbody>
            {months.map((mth, i) => (
              <tr key={mth} className="border-t border-stone">
                <td className="py-1">{monthLabel(mth)}{i === months.length - 1 ? ' (so far)' : ''}</td>
                {kpi.series.map((s) => <td key={s.name} className="py-1 text-right">{format(s.values[i] ?? null, kpi.unit)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
