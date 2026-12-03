// Unit tests for the exec KPIs on the back-office Reports screen. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildKpis, chartScale, format, formatTick, niceAxis, shortMonth, formatDelta, linePath, monthLabel, rolling3, type KpiMonth } from '../../lib/reports/kpis';

const month = (over: Partial<KpiMonth>): KpiMonth => ({
  month: '2026-11', mrr_pence: 0, revenue_pence: 0, live_members: 0, members_at_start: 0, joiners: 0, cancellations: 0,
  length_avg_months: null, length_median_months: null, active_30d: 0, booked: 0, attended: 0, classes: 0,
  trials_ended: 0, trials_to_member: 0, trials_to_session: 0, ...over,
});
const find = (rows: KpiMonth[], key: string) => buildKpis(rows).flatMap((g) => g.kpis).find((k) => k.key === key)!;

const rows = [
  month({ month: '2026-10', mrr_pence: 866500, live_members: 200, members_at_start: 180, joiners: 30, cancellations: 10, booked: 100, attended: 80, classes: 20, trials_ended: 50, trials_to_member: 20, trials_to_session: 1 }),
  month({ month: '2026-11', mrr_pence: 1040000, live_members: 232, members_at_start: 200, joiners: 40, cancellations: 8, booked: 120, attended: 90, classes: 24, trials_ended: 40, trials_to_member: 22, trials_to_session: 2 }),
];

test('kpis: every KPI from the exec report is there, in four groups', () => {
  const groups = buildKpis(rows);
  assert.deepEqual(groups.map((g) => g.title), ['Revenue', 'Members', 'Attendance', 'Trials']);
  assert.deepEqual(groups.flatMap((g) => g.kpis).map((k) => k.key), ['mrr', 'revenue', 'arpm', 'live', 'net', 'churn', 'length', 'active', 'showup', 'perclass', 'trial-member', 'trial-session']);
});

test('kpis: headline is the latest month and the change is against the month before', () => {
  const live = find(rows, 'live');
  assert.equal(live.value, '232');
  assert.equal(live.delta, '+32');
  assert.equal(live.trend, 'up-good');
  assert.equal(find(rows, 'mrr').value, '£10,400');
  assert.equal(find(rows, 'arpm').value, '£44.83');
  assert.equal(find(rows, 'net').value, '32');
});

test('kpis: churn is cancellations over members at the start, and falling churn is good', () => {
  const churn = find(rows, 'churn');
  assert.equal(churn.value, '4.0%');
  assert.equal(churn.delta, '−1.6%');
  assert.equal(churn.trend, 'down-good');
  assert.deepEqual(churn.series.map((s) => s.name), ['Churn', 'Three-month average']);
});

test('kpis: rates show a dash, not 0%, when there is nothing to measure', () => {
  const empty = [month({ month: '2026-10' }), month({ month: '2026-11' })];
  for (const key of ['churn', 'showup', 'perclass', 'trial-member', 'trial-session', 'arpm', 'length']) {
    assert.equal(find(empty, key).value, '–', key);
    assert.equal(find(empty, key).delta, '', key);
  }
  assert.equal(find(empty, 'live').value, '0');
  assert.equal(find(empty, 'live').trend, 'flat');
  assert.equal(buildKpis([]).flatMap((g) => g.kpis).length, 12);
});

test('kpis: attendance and trial rates', () => {
  assert.equal(find(rows, 'showup').value, '75.0%');
  assert.equal(find(rows, 'perclass').value, '3.8');
  assert.equal(find(rows, 'trial-member').value, '55.0%');
  assert.equal(find(rows, 'trial-member').delta, '+15.0%');
  assert.equal(find(rows, 'trial-session').value, '5.0%');
});

test('kpis: formatting', () => {
  assert.equal(format(8796, 'money'), '£87.96');
  assert.equal(format(2040700, 'money'), '£20,407');
  assert.equal(format(7.44, 'months'), '7.4 mo');
  assert.equal(format(null, 'percent'), '–');
  assert.equal(formatDelta(8796, 8829, 'money'), '−£0.33');
  assert.equal(formatDelta(5, null, 'count'), '');
  assert.equal(monthLabel('2026-12'), 'Dec 2026');
});

test('kpis: three-month average skips empty months', () => {
  assert.deepEqual(rolling3([null, 10, 20, 30, null]), [null, 10, 15, 20, 25]);
});

test('kpis: chart scale includes zero and lines break at gaps', () => {
  const s = chartScale([{ name: 'a', values: [10, -10, 20] }], 100, 60);
  assert.equal(s.min, -10);
  assert.equal(s.max, 20);
  assert.equal(s.y(20), 0);
  assert.equal(s.y(-10), 60);
  assert.equal(s.zero, 40);
  assert.equal(linePath([1, null, 2, 3], (i) => i * 10, (v) => v), 'M0.0 1.0 M20.0 2.0 L30.0 3.0');
  assert.equal(linePath([null, null], (i) => i, (v) => v), '');
});

test('kpis: graph axis uses round steps, includes zero and never comes back empty', () => {
  assert.deepEqual(niceAxis([{ name: 'a', values: [173300, 1152400] }], 'money').ticks, [0, 500000, 1000000, 1500000]);
  assert.deepEqual(niceAxis([{ name: 'a', values: [40, 268] }], 'count').ticks, [0, 100, 200, 300]);
  assert.deepEqual(niceAxis([{ name: 'a', values: [6, -16, 22] }], 'count').ticks, [-20, -10, 0, 10, 20, 30]);
  assert.deepEqual(niceAxis([{ name: 'a', values: [0, 0, null] }], 'count').ticks, [0, 1, 2, 3, 4]);
  assert.deepEqual(niceAxis([{ name: 'a', values: [null] }], 'percent').ticks, [0, 5, 10, 15, 20]);
  assert.deepEqual(niceAxis([{ name: 'a', values: [1, 2] }], 'count').ticks, [0, 1, 2]);
  assert.equal(formatTick(500000, 'money', 500000), '£5,000');
  assert.equal(formatTick(2.5, 'percent', 2.5), '2.5%');
  assert.equal(formatTick(100, 'count', 100), '100');
  assert.equal(shortMonth('2026-09'), 'Sep');
});
