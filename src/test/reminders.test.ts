import { describe, it, expect } from "vitest";
import { calculateNextOccurrence } from "../lib/shared/reminders";

describe("Reminder Recurrence Calculation", () => {
  it("should calculate daily recurrence (next day)", () => {
    const from = new Date("2026-08-06T10:00:00");
    const cron = "0 8 * * *"; // Daily at 8am
    const next = calculateNextOccurrence(cron, from);
    // 8am today is in the past, so should be 8am tomorrow
    expect(next.getDate()).toBe(7);
    expect(next.getHours()).toBe(8);
  });

  it("should calculate weekly recurrence (next Monday)", () => {
    const from = new Date("2026-08-06T10:00:00"); // It's a Thursday (dow 4)
    const cron = "0 9 * * 1"; // Mondays at 9am
    const next = calculateNextOccurrence(cron, from);
    expect(next.getDay()).toBe(1); // Monday
    expect(next.getDate()).toBe(10); // Aug 10
  });

  it("should handle month-end dates (transition from 31 to 1)", () => {
    const from = new Date("2026-08-31T10:00:00");
    const cron = "0 10 * * *"; // Daily at 10am
    const next = calculateNextOccurrence(cron, from);
    // Today at 10am is NOT <= from (it's exactly from, but seconds/ms might differ)
    // Actually, the code sets seconds/ms to 0. 
    // If next <= from, it adds a day.
    expect(next.getMonth()).toBe(8); // September
    expect(next.getDate()).toBe(1);
  });

  it("should handle day of month recurrence", () => {
    const from = new Date("2026-08-10T10:00:00");
    const cron = "0 8 5 * *"; // Every 5th at 8am
    const next = calculateNextOccurrence(cron, from);
    expect(next.getMonth()).toBe(8); // September
    expect(next.getDate()).toBe(5);
  });

  it("should handle leap years correctly (Feb 28 to Mar 1 in non-leap)", () => {
    const from = new Date("2026-02-28T10:00:00"); // 2026 is not a leap year
    const cron = "0 10 * * *";
    const next = calculateNextOccurrence(cron, from);
    expect(next.getMonth()).toBe(2); // March
    expect(next.getDate()).toBe(1);
  });
});
