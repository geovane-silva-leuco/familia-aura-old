import { TrendingDown, TrendingUp } from 'lucide-react';

import { FinanceSparkline } from '@/components/finance/FinanceSparkline';
import { Card } from '@/components/ui/card';
import { formatCurrency, formatPercent } from '@/lib/finance-dashboard';

type FinanceKpiCardProps = {
  change: number;
  title: string;
  tone: 'positive' | 'negative' | 'neutral';
  trend: number[];
  value: number;
  valueType?: 'currency' | 'percentage';
};

const toneClassMap = {
  negative: 'text-finance-negative',
  neutral: 'text-finance-neutral',
  positive: 'text-finance-positive',
};

export const FinanceKpiCard = ({
  change,
  title,
  tone,
  trend,
  value,
  valueType = 'currency',
}: FinanceKpiCardProps) => {
  const TrendIcon = change >= 0 ? TrendingUp : TrendingDown;

  return (
    <Card className="overflow-hidden border-border/70 bg-card/95 shadow-card backdrop-blur">
      <div className="h-1 w-full gradient-analytic" />
      <div className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">{title}</p>
            <p className="text-2xl font-extrabold tracking-tight text-foreground">
              {valueType === 'percentage' ? `${value.toFixed(1)}%` : formatCurrency(value)}
            </p>
          </div>

          <div className={`inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold ${toneClassMap[tone]}`}>
            <TrendIcon className="h-3.5 w-3.5" />
            {formatPercent(change)}
          </div>
        </div>

        <div className="h-14 w-full rounded-xl bg-muted/60 p-2">
          <FinanceSparkline data={trend} tone={tone} />
        </div>
      </div>
    </Card>
  );
};