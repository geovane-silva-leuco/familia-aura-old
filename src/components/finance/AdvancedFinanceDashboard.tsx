import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { FinanceKpiCard } from '@/components/finance/FinanceKpiCard';
import { Card } from '@/components/ui/card';
import {
  formatCurrency,
  formatPercent,
  type AdvancedKpis,
  type HeatmapCell,
  type ParetoItem,
  type RunningTotalPoint,
  type WaterfallPoint,
} from '@/lib/finance-dashboard';
import { Flame, Percent, Timer, ShieldCheck, TrendingUp, TrendingDown } from 'lucide-react';

type AdvancedFinanceDashboardProps = {
  bestPeriod: { label: string; margin: number } | null;
  channelSeries: Array<{ expense: number; label: string; revenue: number }>;
  insights: string[];
  kpis: Array<{
    change: number;
    title: string;
    tone: 'positive' | 'negative' | 'neutral';
    trend: number[];
    value: number;
  }>;
  lineSeries: Array<{ expense: number; income: number; label: string; margin: number }>;
  marginSeries: Array<{ label: string; margin: number; marginPct: number }>;
  ranking: Array<{ expense: number; margin: number; marginPct: number; name: string; revenue: number }>;
  worstPeriod: { label: string; margin: number } | null;
  waterfallData: WaterfallPoint[];
  heatmapData: HeatmapCell[];
  paretoData: ParetoItem[];
  runningTotalData: RunningTotalPoint[];
  advancedKpis: AdvancedKpis;
};

const tooltipStyle = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 18,
};

const AdvancedKpiCards = ({ kpis }: { kpis: AdvancedKpis }) => {
  const items = [
    { icon: Flame, label: 'Burn Rate', value: formatCurrency(kpis.burnRate), sub: '/mês', tone: 'negative' as const },
    { icon: Percent, label: 'Taxa de Poupança', value: `${kpis.savingsRate.toFixed(1)}%`, sub: 'da renda', tone: kpis.savingsRate >= 20 ? 'positive' as const : kpis.savingsRate >= 0 ? 'neutral' as const : 'negative' as const },
    { icon: Timer, label: 'Runway', value: kpis.runway >= 99 ? '∞' : `${kpis.runway.toFixed(1)}`, sub: 'meses', tone: kpis.runway >= 3 ? 'positive' as const : 'negative' as const },
    { icon: ShieldCheck, label: 'Essencial vs Total', value: `${kpis.essentialRatio.toFixed(0)}%`, sub: 'essencial', tone: 'neutral' as const },
    { icon: TrendingUp, label: 'Receita MoM', value: `${kpis.momRevenue >= 0 ? '+' : ''}${kpis.momRevenue.toFixed(1)}%`, sub: 'vs anterior', tone: kpis.momRevenue >= 0 ? 'positive' as const : 'negative' as const },
    { icon: TrendingDown, label: 'Despesa MoM', value: `${kpis.momExpense >= 0 ? '+' : ''}${kpis.momExpense.toFixed(1)}%`, sub: 'vs anterior', tone: kpis.momExpense <= 0 ? 'positive' as const : 'negative' as const },
  ];

  const toneColors = {
    positive: 'text-finance-positive',
    negative: 'text-finance-negative',
    neutral: 'text-finance-neutral',
  };

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <Card key={item.label} className="rounded-2xl border border-border/70 bg-card/95 p-3 shadow-soft">
          <div className="flex items-center gap-2 mb-2">
            <item.icon className={`h-4 w-4 ${toneColors[item.tone]}`} />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</span>
          </div>
          <p className={`text-xl font-extrabold ${toneColors[item.tone]}`}>{item.value}</p>
          <p className="text-[10px] text-muted-foreground">{item.sub}</p>
        </Card>
      ))}
    </div>
  );
};

const WaterfallChart = ({ data }: { data: WaterfallPoint[] }) => {
  if (data.length === 0) return null;

  const chartData = data.map((d) => ({
    name: d.name,
    value: Math.abs(d.value),
    start: Math.min(d.start, d.end),
    invisible: Math.min(d.start, d.end),
    fill: d.fill,
  }));

  return (
    <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Waterfall</p>
      <h3 className="mt-1 text-xl font-bold text-foreground">Composição do resultado</h3>
      <ResponsiveContainer height={300} width="100%" className="mt-4">
        <BarChart data={chartData}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
          <Bar dataKey="invisible" stackId="waterfall" fill="transparent" />
          <Bar dataKey="value" stackId="waterfall" radius={[6, 6, 0, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={index} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
};

const HeatmapChart = ({ data }: { data: HeatmapCell[] }) => {
  if (data.length === 0) return null;
  const maxVal = Math.max(...data.map(d => d.value), 1);

  return (
    <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Heatmap de gastos</p>
      <h3 className="mt-1 text-xl font-bold text-foreground">Quando você mais gasta</h3>
      <div className="mt-4 overflow-x-auto">
        <div className="grid grid-cols-[auto_repeat(4,1fr)] gap-1 min-w-[280px]">
          <div />
          {['00-06h', '06-12h', '12-18h', '18-24h'].map(h => (
            <div key={h} className="text-center text-[10px] text-muted-foreground font-medium pb-1">{h}</div>
          ))}
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day, dayIdx) => (
            <>
              <div key={`label-${day}`} className="text-[10px] text-muted-foreground font-medium pr-2 flex items-center">{day}</div>
              {[0, 1, 2, 3].map(h => {
                const cell = data.find(c => c.dayIndex === dayIdx && c.hour === ['00-06h', '06-12h', '12-18h', '18-24h'][h]);
                const intensity = cell ? cell.value / maxVal : 0;
                return (
                  <div
                    key={`${day}-${h}`}
                    className="rounded-lg h-8 flex items-center justify-center text-[9px] font-bold transition-colors"
                    style={{
                      backgroundColor: intensity > 0
                        ? `hsla(var(--finance-negative), ${Math.max(intensity * 0.8, 0.05)})`
                        : 'hsl(var(--muted))',
                      color: intensity > 0.3 ? 'hsl(var(--card))' : 'hsl(var(--muted-foreground))',
                    }}
                    title={cell ? formatCurrency(cell.value) : 'R$ 0'}
                  >
                    {cell && cell.value > 0 ? formatCurrency(cell.value) : ''}
                  </div>
                );
              })}
            </>
          ))}
        </div>
      </div>
    </Card>
  );
};

const ParetoChart = ({ data }: { data: ParetoItem[] }) => {
  if (data.length === 0) return null;

  return (
    <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Pareto 80/20</p>
      <h3 className="mt-1 text-xl font-bold text-foreground">Concentração de despesas</h3>
      <ResponsiveContainer height={300} width="100%" className="mt-4">
        <ComposedChart data={data}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} tickLine={false} axisLine={false} />
          <YAxis yAxisId="left" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} unit="%" />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number, name: string) => name === 'cumPct' ? `${v.toFixed(1)}%` : formatCurrency(v)} />
          <Bar yAxisId="left" dataKey="expense" fill="hsl(var(--finance-negative))" radius={[6, 6, 0, 0]} name="Despesa" />
          <Line yAxisId="right" dataKey="cumPct" stroke="hsl(var(--finance-neutral))" strokeWidth={2.5} dot={{ r: 3, fill: 'hsl(var(--finance-neutral))' }} name="% Acumulado" />
        </ComposedChart>
      </ResponsiveContainer>
    </Card>
  );
};

const RunningTotalChart = ({ data }: { data: RunningTotalPoint[] }) => {
  if (data.length === 0) return null;

  return (
    <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Saldo acumulado</p>
      <h3 className="mt-1 text-xl font-bold text-foreground">Curva de resultado no período</h3>
      <ResponsiveContainer height={300} width="100%" className="mt-4">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="runningGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--finance-positive))" stopOpacity={0.3} />
              <stop offset="100%" stopColor="hsl(var(--finance-positive))" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
          <Area dataKey="total" fill="url(#runningGradient)" stroke="hsl(var(--finance-positive))" strokeWidth={3} type="monotone" name="Acumulado" />
        </AreaChart>
      </ResponsiveContainer>
    </Card>
  );
};

export const AdvancedFinanceDashboard = ({
  bestPeriod,
  channelSeries,
  insights,
  kpis,
  lineSeries,
  marginSeries,
  ranking,
  worstPeriod,
  waterfallData,
  heatmapData,
  paretoData,
  runningTotalData,
  advancedKpis,
}: AdvancedFinanceDashboardProps) => {
  const rankingMax = Math.max(...ranking.map((item) => item.revenue + item.expense), 1);

  return (
    <div className="space-y-5">
      {/* Advanced KPI strip */}
      <AdvancedKpiCards kpis={advancedKpis} />

      {/* Original KPIs */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <FinanceKpiCard
            key={kpi.title}
            change={kpi.change}
            title={kpi.title}
            tone={kpi.tone}
            trend={kpi.trend}
            value={kpi.value}
            valueType={kpi.title.includes('%') || kpi.title === 'Crescimento' ? 'percentage' : 'currency'}
          />
        ))}
      </div>

      {/* Main chart + insights */}
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Evolução financeira</p>
              <h3 className="mt-1 text-xl font-bold text-foreground">Receita vs despesa ao longo do tempo</h3>
            </div>
            <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              <div className="rounded-2xl bg-muted/70 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.18em]">Melhor período</p>
                <p className="mt-1 font-semibold text-finance-positive">
                  {bestPeriod ? `${bestPeriod.label} · ${formatCurrency(bestPeriod.margin)}` : 'Sem dados'}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/70 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.18em]">Pior período</p>
                <p className="mt-1 font-semibold text-finance-negative">
                  {worstPeriod ? `${worstPeriod.label} · ${formatCurrency(worstPeriod.margin)}` : 'Sem dados'}
                </p>
              </div>
            </div>
          </div>
          <ResponsiveContainer height={360} width="100%">
            <ComposedChart data={lineSeries}>
              <defs>
                <linearGradient id="financeIncomeGradient" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--finance-analytic-start))" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="hsl(var(--finance-analytic-start))" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="financeExpenseGradient" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--finance-negative))" stopOpacity={0.24} />
                  <stop offset="100%" stopColor="hsl(var(--finance-negative))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
              <XAxis axisLine={false} dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} />
              <YAxis axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatCurrency(Number(value))} />
              <Area dataKey="income" fill="url(#financeIncomeGradient)" stroke="hsl(var(--finance-analytic-start))" strokeWidth={3} type="monotone" />
              <Area dataKey="expense" fill="url(#financeExpenseGradient)" stroke="hsl(var(--finance-negative))" strokeWidth={2.5} type="monotone" />
              <Line dataKey="margin" dot={false} stroke="hsl(var(--finance-positive))" strokeDasharray="7 5" strokeWidth={2.5} type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </Card>

        <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Insights automáticos</p>
          <h3 className="mt-1 text-xl font-bold text-foreground">Leituras estratégicas da Aura</h3>
          <div className="mt-5 space-y-3">
            {insights.map((insight) => (
              <div key={insight} className="rounded-2xl border border-border/60 bg-muted/60 px-4 py-3 text-sm leading-relaxed text-foreground">
                {insight}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Executive Charts Row: Waterfall + Pareto */}
      <div className="grid gap-5 xl:grid-cols-2">
        <WaterfallChart data={waterfallData} />
        <ParetoChart data={paretoData} />
      </div>

      {/* Heatmap + Running Total */}
      <div className="grid gap-5 xl:grid-cols-2">
        <HeatmapChart data={heatmapData} />
        <RunningTotalChart data={runningTotalData} />
      </div>

      {/* Margin + Channel */}
      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Análise de margem</p>
            <h3 className="mt-1 text-xl font-bold text-foreground">Evolução da margem de contribuição</h3>
          </div>
          <ResponsiveContainer height={320} width="100%">
            <AreaChart data={marginSeries}>
              <defs>
                <linearGradient id="financeMarginGradient" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--finance-positive))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="hsl(var(--finance-positive))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
              <XAxis axisLine={false} dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} />
              <YAxis axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: number, name: string) =>
                  name === 'marginPct' ? `${Number(value).toFixed(1)}%` : formatCurrency(Number(value))
                }
              />
              <Area dataKey="margin" fill="url(#financeMarginGradient)" stroke="hsl(var(--finance-positive))" strokeWidth={3} type="monotone" />
              <Line dataKey="marginPct" dot={false} stroke="hsl(var(--finance-neutral))" strokeWidth={2.5} type="monotone" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Receita por conta</p>
            <h3 className="mt-1 text-xl font-bold text-foreground">Breakdown por canal disponível</h3>
          </div>
          <ResponsiveContainer height={320} width="100%">
            <BarChart data={channelSeries} layout="vertical">
              <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} type="number" />
              <YAxis axisLine={false} dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} type="category" width={92} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatCurrency(Number(value))} />
              <Bar dataKey="revenue" fill="hsl(var(--finance-analytic-start))" name="Receita" radius={[0, 10, 10, 0]} stackId="accounts" />
              <Bar dataKey="expense" fill="hsl(var(--finance-negative))" name="Despesa" radius={[0, 10, 10, 0]} stackId="accounts" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Ranking */}
      <Card className="rounded-[1.75rem] border border-border/70 bg-card/95 p-5 shadow-card">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Top performance</p>
          <h3 className="mt-1 text-xl font-bold text-foreground">Ranking por categoria</h3>
        </div>
        <div className="grid grid-cols-[minmax(0,1.4fr)_0.8fr_0.8fr_0.7fr_1fr] gap-3 border-b border-border/70 pb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          <span>Categoria</span>
          <span>Receita</span>
          <span>Margem</span>
          <span>% Margem</span>
          <span>Comparativo</span>
        </div>
        <div className="mt-2 space-y-2">
          {ranking.map((row) => (
            <div key={row.name} className="grid grid-cols-[minmax(0,1.4fr)_0.8fr_0.8fr_0.7fr_1fr] items-center gap-3 rounded-2xl bg-muted/40 px-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{row.name}</p>
                <p className="text-xs text-muted-foreground">Despesa: {formatCurrency(row.expense)}</p>
              </div>
              <span className="font-medium text-finance-neutral">{formatCurrency(row.revenue)}</span>
              <span className={`font-semibold ${row.margin >= 0 ? 'text-finance-positive' : 'text-finance-negative'}`}>
                {formatCurrency(row.margin)}
              </span>
              <span className={`font-semibold ${row.marginPct >= 0 ? 'text-finance-positive' : 'text-finance-negative'}`}>
                {formatPercent(row.marginPct)}
              </span>
              <div className="h-2.5 overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full gradient-analytic"
                  style={{ width: `${Math.max(((row.revenue + row.expense) / rankingMax) * 100, 8)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
