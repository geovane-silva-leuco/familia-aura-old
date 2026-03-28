import {
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfDay,
  endOfMonth,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfYear,
  subDays,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

export type FinanceMode = 'basic' | 'advanced';
export type FinancePeriod = 'month' | 'year' | 'custom';
export type FinanceTypeFilter = 'all' | 'income' | 'expense';

export type AccountRecord = {
  id: string;
  name: string;
  type: string;
  balance: number | string;
};

export type TransactionRecord = {
  id: string;
  account_id: string;
  amount: number | string;
  category: string | null;
  created_at: string;
  description: string | null;
  type: 'income' | 'expense';
};

export type FinanceFilters = {
  accountId: string;
  category: string;
  from: string;
  period: FinancePeriod;
  to: string;
  type: FinanceTypeFilter;
};

export const PERIOD_OPTIONS: Array<{ label: string; value: FinancePeriod }> = [
  { label: 'Este mês', value: 'month' },
  { label: 'Este ano', value: 'year' },
  { label: 'Personalizado', value: 'custom' },
];

export const TYPE_OPTIONS: Array<{ label: string; value: FinanceTypeFilter }> = [
  { label: 'Tudo', value: 'all' },
  { label: 'Receitas', value: 'income' },
  { label: 'Despesas', value: 'expense' },
];

type SeriesPoint = {
  expense: number;
  income: number;
  label: string;
  margin: number;
  monthKey: string;
};

type KpiCard = {
  change: number;
  title: string;
  tone: 'positive' | 'negative' | 'neutral';
  trend: number[];
  value: number;
};

type RankingRow = {
  expense: number;
  margin: number;
  marginPct: number;
  name: string;
  revenue: number;
};

export type WaterfallPoint = {
  name: string;
  value: number;
  fill: string;
  start: number;
  end: number;
};

export type HeatmapCell = {
  day: string;
  dayIndex: number;
  hour: string;
  value: number;
};

export type ParetoItem = {
  name: string;
  expense: number;
  cumPct: number;
};

export type RunningTotalPoint = {
  label: string;
  total: number;
};

export type AdvancedKpis = {
  burnRate: number;
  savingsRate: number;
  runway: number;
  essentialRatio: number;
  momRevenue: number;
  momExpense: number;
};

export type FinanceDashboardData = {
  bestPeriod: SeriesPoint | null;
  categories: string[];
  channelSeries: Array<{ expense: number; label: string; revenue: number }>;
  filteredTransactions: TransactionRecord[];
  insights: string[];
  kpis: KpiCard[];
  latestTransactions: TransactionRecord[];
  lineSeries: SeriesPoint[];
  marginSeries: Array<{ label: string; margin: number; marginPct: number }>;
  ranking: RankingRow[];
  summary: {
    balance: number;
    expenses: number;
    net: number;
    revenue: number;
  };
  worstPeriod: SeriesPoint | null;
  // Executive charts data
  waterfallData: WaterfallPoint[];
  heatmapData: HeatmapCell[];
  paretoData: ParetoItem[];
  runningTotalData: RunningTotalPoint[];
  advancedKpis: AdvancedKpis;
};

const toNumber = (value: number | string | null | undefined) => Number(value ?? 0);

const calculateChange = (current: number, previous: number) => {
  if (!previous) return current ? 100 : 0;
  return ((current - previous) / Math.abs(previous)) * 100;
};

const formatMonthKey = (date: Date) => format(date, 'yyyy-MM');

export const formatCurrency = (value: number) =>
  value.toLocaleString('pt-BR', { currency: 'BRL', minimumFractionDigits: 2, style: 'currency' });

export const formatPercent = (value: number) => `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;

export const getDateRange = (filters: FinanceFilters) => {
  const today = new Date();

  if (filters.period === 'year') {
    return {
      end: endOfYear(today),
      start: startOfYear(today),
    };
  }

  if (filters.period === 'custom') {
    const fallbackStart = startOfMonth(today);
    const start = filters.from ? startOfDay(new Date(`${filters.from}T00:00:00`)) : fallbackStart;
    const end = filters.to ? endOfDay(new Date(`${filters.to}T23:59:59`)) : endOfDay(today);

    return {
      end,
      start,
    };
  }

  return {
    end: endOfMonth(today),
    start: startOfMonth(today),
  };
};

const buildSeries = (transactions: TransactionRecord[], start: Date, end: Date): SeriesPoint[] => {
  const days = Math.max(differenceInCalendarDays(end, start), 0);
  const points = days > 75 ? eachMonthOfInterval({ start, end }) : eachDayOfInterval({ start, end });
  const byMonth = days > 75;

  return points.map((point) => {
    const currentKey = byMonth ? formatMonthKey(point) : format(point, 'yyyy-MM-dd');
    const pointTransactions = transactions.filter((transaction) => {
      const transactionDate = new Date(transaction.created_at);
      const transactionKey = byMonth ? formatMonthKey(transactionDate) : format(transactionDate, 'yyyy-MM-dd');
      return transactionKey === currentKey;
    });

    const income = pointTransactions
      .filter((transaction) => transaction.type === 'income')
      .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0);

    const expense = pointTransactions
      .filter((transaction) => transaction.type === 'expense')
      .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0);

    return {
      expense,
      income,
      label: byMonth ? format(point, 'MMM/yy', { locale: ptBR }) : format(point, 'dd/MM'),
      margin: income - expense,
      monthKey: formatMonthKey(point),
    };
  });
};

const buildRanking = (transactions: TransactionRecord[]): RankingRow[] => {
  const rankingMap = new Map<string, RankingRow>();

  transactions.forEach((transaction) => {
    const key = transaction.category || 'Sem categoria';
    const current = rankingMap.get(key) || {
      expense: 0,
      margin: 0,
      marginPct: 0,
      name: key,
      revenue: 0,
    };

    if (transaction.type === 'income') current.revenue += toNumber(transaction.amount);
    if (transaction.type === 'expense') current.expense += toNumber(transaction.amount);
    current.margin = current.revenue - current.expense;
    current.marginPct = current.revenue > 0 ? (current.margin / current.revenue) * 100 : 0;
    rankingMap.set(key, current);
  });

  return [...rankingMap.values()].sort(
    (first, second) => second.revenue + second.expense - (first.revenue + first.expense),
  );
};

const buildChannelSeries = (accounts: AccountRecord[], transactions: TransactionRecord[]) =>
  accounts
    .map((account) => ({
      expense: transactions
        .filter((transaction) => transaction.account_id === account.id && transaction.type === 'expense')
        .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0),
      label: account.name,
      revenue: transactions
        .filter((transaction) => transaction.account_id === account.id && transaction.type === 'income')
        .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0),
    }))
    .filter((item) => item.expense > 0 || item.revenue > 0)
    .sort((first, second) => second.revenue - first.revenue);

const buildInsights = ({
  change,
  marginSeries,
  ranking,
}: {
  change: number;
  marginSeries: Array<{ label: string; margin: number; marginPct: number }>;
  ranking: RankingRow[];
}) => {
  const insights: string[] = [];

  insights.push(
    change >= 0
      ? `Sua receita cresceu ${Math.abs(change).toFixed(1)}% em relação ao período anterior.`
      : `Sua receita caiu ${Math.abs(change).toFixed(1)}% em relação ao período anterior.`,
  );

  if (ranking.length > 0) {
    const topExpense = [...ranking].sort((first, second) => second.expense - first.expense)[0];
    if (topExpense?.expense > 0) {
      insights.push(`Sua maior despesa está concentrada em ${topExpense.name}.`);
    }
  }

  const recentMargins = marginSeries.slice(-3).map((item) => item.margin);
  if (recentMargins.length === 3 && recentMargins[0] > recentMargins[1] && recentMargins[1] > recentMargins[2]) {
    insights.push('A margem caiu nos últimos 3 períodos analisados.');
  }

  return insights.slice(0, 3);
};
const ESSENTIAL_CATEGORIES = new Set([
  'alimentação', 'moradia', 'saúde', 'utilidades', 'educação', 'combustível', 'transporte',
]);

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const buildWaterfall = (revenue: number, expenses: number, ranking: RankingRow[]): WaterfallPoint[] => {
  const points: WaterfallPoint[] = [];
  let running = 0;

  points.push({ name: 'Receitas', value: revenue, fill: 'hsl(var(--finance-positive))', start: 0, end: revenue });
  running = revenue;

  const topExpenses = [...ranking].sort((a, b) => b.expense - a.expense).slice(0, 5);
  let accounted = 0;
  for (const cat of topExpenses) {
    if (cat.expense <= 0) continue;
    points.push({ name: cat.name, value: -cat.expense, fill: 'hsl(var(--finance-negative))', start: running, end: running - cat.expense });
    running -= cat.expense;
    accounted += cat.expense;
  }

  const other = expenses - accounted;
  if (other > 0) {
    points.push({ name: 'Outros', value: -other, fill: 'hsl(var(--finance-negative))', start: running, end: running - other });
    running -= other;
  }

  points.push({ name: 'Saldo', value: running, fill: 'hsl(var(--finance-neutral))', start: 0, end: running });
  return points;
};

const buildHeatmap = (transactions: TransactionRecord[]): HeatmapCell[] => {
  const grid: number[][] = Array.from({ length: 7 }, () => Array(4).fill(0));
  
  transactions.forEach((tx) => {
    if (tx.type !== 'expense') return;
    const d = new Date(tx.created_at);
    const dayIdx = d.getDay();
    const hourBlock = Math.min(Math.floor(d.getHours() / 6), 3);
    grid[dayIdx][hourBlock] += toNumber(tx.amount);
  });

  const hourLabels = ['00-06h', '06-12h', '12-18h', '18-24h'];
  const cells: HeatmapCell[] = [];
  for (let day = 0; day < 7; day++) {
    for (let h = 0; h < 4; h++) {
      cells.push({ day: WEEKDAY_LABELS[day], dayIndex: day, hour: hourLabels[h], value: grid[day][h] });
    }
  }
  return cells;
};

const buildPareto = (ranking: RankingRow[]): ParetoItem[] => {
  const sorted = [...ranking].filter(r => r.expense > 0).sort((a, b) => b.expense - a.expense);
  const totalExpense = sorted.reduce((s, r) => s + r.expense, 0);
  let cumulative = 0;
  return sorted.map((r) => {
    cumulative += r.expense;
    return { name: r.name, expense: r.expense, cumPct: totalExpense > 0 ? (cumulative / totalExpense) * 100 : 0 };
  });
};

const buildRunningTotal = (lineSeries: SeriesPoint[]): RunningTotalPoint[] => {
  let total = 0;
  return lineSeries.map((p) => {
    total += p.margin;
    return { label: p.label, total };
  });
};


export const buildFinanceDashboardData = (
  accounts: AccountRecord[],
  transactions: TransactionRecord[],
  filters: FinanceFilters,
): FinanceDashboardData => {
  const { start, end } = getDateRange(filters);

  const filteredTransactions = transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.created_at);
    const insideRange = transactionDate >= start && transactionDate <= end;
    const byCategory = filters.category === 'all' || (transaction.category || 'Sem categoria') === filters.category;
    const byAccount = filters.accountId === 'all' || transaction.account_id === filters.accountId;
    const byType = filters.type === 'all' || transaction.type === filters.type;

    return insideRange && byCategory && byAccount && byType;
  });

  const durationDays = Math.max(differenceInCalendarDays(end, start) + 1, 1);
  const previousEnd = endOfDay(subDays(start, 1));
  const previousStart = startOfDay(subDays(previousEnd, durationDays - 1));
  const previousTransactions = transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.created_at);
    const byCategory = filters.category === 'all' || (transaction.category || 'Sem categoria') === filters.category;
    const byAccount = filters.accountId === 'all' || transaction.account_id === filters.accountId;
    const byType = filters.type === 'all' || transaction.type === filters.type;

    return transactionDate >= previousStart && transactionDate <= previousEnd && byCategory && byAccount && byType;
  });

  const revenue = filteredTransactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0);
  const expenses = filteredTransactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0);
  const net = revenue - expenses;
  const balance = accounts.reduce((sum, account) => sum + toNumber(account.balance), 0);

  const previousRevenue = previousTransactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0);
  const previousExpenses = previousTransactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + toNumber(transaction.amount), 0);
  const previousNet = previousRevenue - previousExpenses;

  const revenueCount = filteredTransactions.filter((transaction) => transaction.type === 'income').length;
  const previousRevenueCount = previousTransactions.filter((transaction) => transaction.type === 'income').length;
  const averageTicket = revenueCount ? revenue / revenueCount : 0;
  const previousAverageTicket = previousRevenueCount ? previousRevenue / previousRevenueCount : 0;
  const marginPct = revenue ? (net / revenue) * 100 : 0;
  const previousMarginPct = previousRevenue ? (previousNet / previousRevenue) * 100 : 0;
  const revenueChange = calculateChange(revenue, previousRevenue);

  const lineSeries = buildSeries(filteredTransactions, start, end);
  const marginSeries = lineSeries.map((item) => ({
    label: item.label,
    margin: item.margin,
    marginPct: item.income ? (item.margin / item.income) * 100 : 0,
  }));

  const ranking = buildRanking(filteredTransactions).slice(0, 6);
  const channelSeries = buildChannelSeries(accounts, filteredTransactions).slice(0, 6);
  const categories = Array.from(
    new Set(transactions.map((transaction) => transaction.category || 'Sem categoria')),
  ).sort((first, second) => first.localeCompare(second));

  const bestPeriod = [...lineSeries].sort((first, second) => second.margin - first.margin)[0] || null;
  const worstPeriod = [...lineSeries].sort((first, second) => first.margin - second.margin)[0] || null;

  return {
    bestPeriod,
    categories,
    channelSeries,
    filteredTransactions,
    insights: buildInsights({ change: revenueChange, marginSeries, ranking }),
    kpis: [
      {
        change: revenueChange,
        title: 'Receita Operacional',
        tone: 'neutral',
        trend: lineSeries.map((item) => item.income),
        value: revenue,
      },
      {
        change: calculateChange(net, previousNet),
        title: 'Margem de Contribuição',
        tone: net >= 0 ? 'positive' : 'negative',
        trend: lineSeries.map((item) => item.margin),
        value: net,
      },
      {
        change: calculateChange(marginPct, previousMarginPct),
        title: '% Margem de Contribuição',
        tone: marginPct >= 0 ? 'positive' : 'negative',
        trend: marginSeries.map((item) => item.marginPct),
        value: marginPct,
      },
      {
        change: calculateChange(averageTicket, previousAverageTicket),
        title: 'Ticket Médio',
        tone: 'neutral',
        trend: lineSeries.map((item) => item.income),
        value: averageTicket,
      },
      {
        change: revenueChange,
        title: 'Crescimento',
        tone: revenueChange >= 0 ? 'positive' : 'negative',
        trend: lineSeries.map((item) => item.income - item.expense),
        value: revenueChange,
      },
    ],
    latestTransactions: [...filteredTransactions]
      .sort((first, second) => {
        const diff = new Date(second.created_at).getTime() - new Date(first.created_at).getTime();
        if (diff !== 0) return diff;
        return first.id.localeCompare(second.id);
      })
      .slice(0, 50),
    lineSeries,
    marginSeries,
    ranking,
    summary: {
      balance,
      expenses,
      net,
      revenue,
    },
    worstPeriod,
    // Executive charts
    waterfallData: buildWaterfall(revenue, expenses, ranking),
    heatmapData: buildHeatmap(filteredTransactions),
    paretoData: buildPareto(ranking),
    runningTotalData: buildRunningTotal(lineSeries),
    advancedKpis: (() => {
      const daysInPeriod = Math.max(differenceInCalendarDays(end, start) + 1, 1);
      const monthlyExpense = (expenses / daysInPeriod) * 30;
      const monthlyRevenue = (revenue / daysInPeriod) * 30;
      const essentialExpense = filteredTransactions
        .filter(t => t.type === 'expense' && ESSENTIAL_CATEGORIES.has(t.category || ''))
        .reduce((s, t) => s + toNumber(t.amount), 0);

      return {
        burnRate: monthlyExpense,
        savingsRate: monthlyRevenue > 0 ? ((monthlyRevenue - monthlyExpense) / monthlyRevenue) * 100 : 0,
        runway: monthlyExpense > 0 ? balance / monthlyExpense : 999,
        essentialRatio: expenses > 0 ? (essentialExpense / expenses) * 100 : 0,
        momRevenue: calculateChange(revenue, previousRevenue),
        momExpense: calculateChange(expenses, previousExpenses),
      };
    })(),
  };
};