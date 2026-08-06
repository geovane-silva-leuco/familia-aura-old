import { describe, it, expect } from "vitest";
import { buildFinanceDashboardData, FinanceFilters, AccountRecord, TransactionRecord } from "../lib/finance-dashboard";
import { format } from "date-fns";

describe("finance-dashboard logic", () => {
  const mockAccounts: AccountRecord[] = [
    { 
      id: "acc1", 
      name: "Conta Principal", 
      type: "bank", 
      balance: 1000, 
      user_id: "user1", 
      created_at: new Date().toISOString(),
      linked_card_id: null
    },
    { 
      id: "acc2", 
      name: "Cartão de Crédito", 
      type: "wallet", 
      balance: -500, 
      user_id: "user1", 
      created_at: new Date().toISOString(),
      linked_card_id: null
    },
  ];

  const now = new Date();
  const currentMonthStr = format(now, "yyyy-MM");
  
  const mockTransactions: TransactionRecord[] = [
    {
      id: "tx1",
      account_id: "acc1",
      amount: 2000,
      category: "salário",
      created_at: `${currentMonthStr}-01T10:00:00Z`,
      description: "Salário Mensal",
      type: "income",
      user_id: "user1",
      is_private: false,
      source: "manual"
    },
    {
      id: "tx2",
      account_id: "acc1",
      amount: 150.50,
      category: "alimentação",
      created_at: `${currentMonthStr}-05T12:00:00Z`,
      description: "Supermercado",
      type: "expense",
      user_id: "user1",
      is_private: false,
      source: "manual"
    },
    {
      id: "tx3",
      account_id: "acc2",
      amount: 49.90,
      category: "streaming",
      created_at: `${currentMonthStr}-10T08:00:00Z`,
      description: "Netflix",
      type: "expense",
      user_id: "user1",
      is_private: false,
      source: "manual"
    },
    // Transaction in previous month for trend comparison
    {
      id: "tx4",
      account_id: "acc1",
      amount: 100,
      category: "lazer",
      created_at: "2026-01-01T10:00:00Z",
      description: "Old Tx",
      type: "expense",
      user_id: "user1",
      is_private: false,
      source: "manual"
    }
  ];

  const filters: FinanceFilters = {
    accountId: "all",
    category: "all",
    from: "",
    period: "month",
    to: "",
    type: "all",
  };

  it("should calculate correct summary totals", () => {
    const data = buildFinanceDashboardData(mockAccounts, mockTransactions, filters);
    
    expect(data.summary.revenue).toBe(2000);
    expect(data.summary.expenses).toBe(150.50 + 49.90);
    expect(data.summary.net).toBe(2000 - (150.50 + 49.90));
    expect(data.summary.balance).toBe(1000 - 500);
  });

  it("should filter by account correctly", () => {
    const accountFilters: FinanceFilters = { ...filters, accountId: "acc1" };
    const data = buildFinanceDashboardData(mockAccounts, mockTransactions, accountFilters);
    
    expect(data.filteredTransactions.every(tx => tx.account_id === "acc1")).toBe(true);
    expect(data.summary.revenue).toBe(2000);
    expect(data.summary.expenses).toBe(150.50);
  });

  it("should handle zero amounts and empty data gracefully", () => {
    const data = buildFinanceDashboardData([], [], filters);
    expect(data.summary.revenue).toBe(0);
    expect(data.summary.expenses).toBe(0);
    expect(data.summary.balance).toBe(0);
    expect(data.kpis.length).toBeGreaterThan(0);
  });

  it("should calculate KPIs correctly including changes", () => {
    const data = buildFinanceDashboardData(mockAccounts, mockTransactions, filters);
    const revenueKpi = data.kpis.find(k => k.title === "Receita Operacional");
    expect(revenueKpi).toBeDefined();
    expect(revenueKpi?.value).toBe(2000);
  });

  it("should build correct waterfall data", () => {
    const data = buildFinanceDashboardData(mockAccounts, mockTransactions, filters);
    expect(data.waterfallData.length).toBeGreaterThan(0);
    expect(data.waterfallData[0].name).toBe("Receitas");
    expect(data.waterfallData[data.waterfallData.length - 1].name).toBe("Saldo");
  });
});