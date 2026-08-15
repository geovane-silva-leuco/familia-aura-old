import { describe, it, expect } from "vitest";
import { inferCategory } from "../lib/shared/categorization";

describe("Expense Categorization Logic", () => {
  it("should categorize Uber as transporte", () => {
    expect(inferCategory("Uber Trip 123")).toBe("transporte");
  });

  it("should categorize iFood as alimentação", () => {
    expect(inferCategory("IFOOD *RESTAURANTE")).toBe("alimentação");
  });

  it("should categorize Netflix as streaming", () => {
    expect(inferCategory("NETFLIX.COM")).toBe("streaming");
  });

  it("should categorize fuel stations as combustível", () => {
    expect(inferCategory("POSTO SHELL MARGINAL")).toBe("combustível");
  });

  it("should return null for unknown descriptions", () => {
    expect(inferCategory("Algo Desconhecido")).toBe(null);
  });

  it("should handle case insensitivity", () => {
    expect(inferCategory("supermercado extra")).toBe("alimentação");
    expect(inferCategory("Supermercado Extra")).toBe("alimentação");
  });
});
