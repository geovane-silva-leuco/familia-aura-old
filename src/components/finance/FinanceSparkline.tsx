import { Line, LineChart, ResponsiveContainer } from 'recharts';

type FinanceSparklineProps = {
  data: number[];
  tone: 'positive' | 'negative' | 'neutral';
};

const strokeMap = {
  negative: 'hsl(var(--finance-negative))',
  neutral: 'hsl(var(--finance-analytic-start))',
  positive: 'hsl(var(--finance-positive))',
};

export const FinanceSparkline = ({ data, tone }: FinanceSparklineProps) => {
  const chartData = data.map((value, index) => ({ index, value }));

  return (
    <ResponsiveContainer height="100%" width="100%">
      <LineChart data={chartData}>
        <Line
          dataKey="value"
          dot={false}
          isAnimationActive={false}
          stroke={strokeMap[tone]}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.5}
          type="monotone"
        />
      </LineChart>
    </ResponsiveContainer>
  );
};