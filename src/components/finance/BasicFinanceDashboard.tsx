import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/finance-dashboard';

type BasicFinanceDashboardProps = {
  expenses: number;
  net: number;
  revenue: number;
  series: Array<{ expense: number; income: number; label: string; margin: number }>;
};

const metricCardClass = 'rounded-2xl border border-border/70 bg-card/95 p-5 shadow-soft';

export const BasicFinanceDashboard = ({ expenses, net, revenue, series }: BasicFinanceDashboardProps) => {
  const chartData = series.slice(-6);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Card className={metricCardClass}>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Receita total</p>
          <p className="mt-3 text-3xl font-extrabold text-finance-positive">{formatCurrency(revenue)}</p>
        </Card>

        <Card className={metricCardClass}>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Despesas totais</p>
          <p className="mt-3 text-3xl font-extrabold text-finance-negative">{formatCurrency(expenses)}</p>
        </Card>

        <Card className={metricCardClass}>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Saldo do período</p>
          <p className={`mt-3 text-3xl font-extrabold ${net >= 0 ? 'text-finance-positive' : 'text-finance-negative'}`}>
            {formatCurrency(net)}
          </p>
        </Card>
      </div>

      <Card className="rounded-[1.5rem] border border-border/70 bg-card/95 p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Evolução financeira</p>
            <h3 className="mt-1 text-lg font-bold text-foreground">Receitas e despesas no período</h3>
          </div>
        </div>

        <ResponsiveContainer height={320} width="100%">
          <BarChart data={chartData}>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
            <XAxis axisLine={false} dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} />
            <YAxis axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} />
            <Tooltip
              contentStyle={{
                background: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: 16,
              }}
              cursor={{ fill: 'hsl(var(--muted) / 0.35)' }}
              formatter={(value: number) => formatCurrency(Number(value))}
            />
            <Bar dataKey="income" fill="hsl(var(--finance-positive))" name="Receitas" radius={[8, 8, 0, 0]} />
            <Bar dataKey="expense" fill="hsl(var(--finance-negative))" name="Despesas" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
};