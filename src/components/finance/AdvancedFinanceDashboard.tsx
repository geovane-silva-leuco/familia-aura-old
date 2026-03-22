import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { FinanceKpiCard } from '@/components/finance/FinanceKpiCard';
import { Card } from '@/components/ui/card';
import { formatCurrency, formatPercent } from '@/lib/finance-dashboard';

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
};

const tooltipStyle = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 18,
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
}: AdvancedFinanceDashboardProps) => {
  const rankingMax = Math.max(...ranking.map((item) => item.revenue + item.expense), 1);

  return (
    <div className="space-y-5">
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