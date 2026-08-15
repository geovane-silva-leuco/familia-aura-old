/**
 * Calculate next occurrence from a cron expression.
 * Supports: minute hour dayOfMonth month dayOfWeek
 * Simple parser for common patterns.
 */
export function calculateNextOccurrence(cron: string, from: Date): Date {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) {
    // Fallback: add 24 hours
    return new Date(from.getTime() + 24 * 60 * 60 * 1000);
  }

  const [minStr, hourStr, domStr, monStr, dowStr] = parts;
  const minute = minStr === "*" ? from.getMinutes() : parseInt(minStr);
  const hour = hourStr === "*" ? from.getHours() : parseInt(hourStr);

  const next = new Date(from);
  next.setSeconds(0, 0);
  next.setMinutes(minute);
  next.setHours(hour);

  // Day of month specific (e.g., "0 8 5 * *" = every 5th at 8am)
  if (domStr !== "*") {
    const dom = parseInt(domStr);
    next.setDate(dom);
    if (next <= from) {
      next.setMonth(next.getMonth() + 1);
      next.setDate(dom);
    }
    return next;
  }

  // Day of week specific (e.g., "0 9 * * 1" = every Monday at 9am)
  if (dowStr !== "*") {
    const dow = parseInt(dowStr); // 0=Sun, 1=Mon, ...
    const currentDow = next.getDay();
    let daysAhead = dow - currentDow;
    if (daysAhead <= 0) daysAhead += 7;
    if (daysAhead === 0 && next <= from) daysAhead = 7;
    next.setDate(next.getDate() + daysAhead);
    return next;
  }

  // Default: next day at same time
  if (next <= from) {
    next.setDate(next.getDate() + 1);
  }

  return next;
}
