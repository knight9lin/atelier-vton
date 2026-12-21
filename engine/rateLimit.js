// Sliding-window IP rate limiter + daily Clothsy AI credit budget guard for public judge demos
export function createCreditGuard({ maxPerIpPerHour = 6, dailyBudget = 40 } = {}) {
  const ipHits = new Map();
  let dayKey = new Date().toISOString().slice(0, 10);
  let dailyUsed = 0;

  function resetIfNewDay(nowMs) {
    const key = new Date(nowMs).toISOString().slice(0, 10);
    if (key !== dayKey) {
      dayKey = key;
      dailyUsed = 0;
    }
  }

  return {
    checkAndConsume(ip = 'local', nowMs = Date.now()) {
      resetIfNewDay(nowMs);
      const cutoff = nowMs - 3600 * 1000;
      const list = (ipHits.get(ip) || []).filter(t => t > cutoff);
      if (list.length >= maxPerIpPerHour) {
        ipHits.set(ip, list);
        return {
          ok: false,
          code: 'IP_RATE_LIMITED',
          error: `Rate limit reached (${maxPerIpPerHour} live try-ons/hour per visitor) to protect shared hackathon credits.`,
          remainingIp: 0,
          remainingDaily: Math.max(0, dailyBudget - dailyUsed),
        };
      }
      if (dailyUsed >= dailyBudget) {
        return {
          ok: false,
          code: 'DAILY_BUDGET_REACHED',
          error: `Daily live credit cap (${dailyBudget}) reached; showcase mode remains available.`,
          remainingIp: Math.max(0, maxPerIpPerHour - list.length),
          remainingDaily: 0,
        };
      }
      list.push(nowMs);
      ipHits.set(ip, list);
      dailyUsed += 1;
      return {
        ok: true,
        remainingIp: Math.max(0, maxPerIpPerHour - list.length),
        remainingDaily: Math.max(0, dailyBudget - dailyUsed),
      };
    },
    status(nowMs = Date.now()) {
      resetIfNewDay(nowMs);
      return { dayKey, dailyUsed, dailyBudget, remainingDaily: Math.max(0, dailyBudget - dailyUsed), maxPerIpPerHour };
    },
  };
}
