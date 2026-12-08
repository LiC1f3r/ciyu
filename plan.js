(() => {
  'use strict';

  const day = 86400000;

  function dayNumber(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return NaN;
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) && dayKey(time / day) === value ? time / day : NaN;
  }

  function dayKey(value) { return new Date(value * day).toISOString().slice(0, 10); }

  function calculate(total, draft) {
    const start = dayNumber(draft.start);
    if (!Number.isFinite(start)) return null;
    if (!total) return {days:0, start, total:0, daily:0};
    if (draft.mode === 'deadline') {
      const end = dayNumber(draft.deadline);
      const days = end - start + 1;
      if (!Number.isFinite(days) || days < 1) return null;
      return {start, end, days, daily:Math.ceil(total / days), total, mode:draft.mode};
    }
    const daily = Number(draft.daily);
    if (!Number.isInteger(daily) || daily < 1 || daily > 20000) return null;
    const days = Math.ceil(total / daily);
    const end = start + days - 1;
    if (end > dayNumber('9999-12-31')) return null;
    return {start, end, days, daily, total, mode:'daily'};
  }

  function quota(plan, offset) {
    if (offset < 0 || offset >= plan.days) return 0;
    if (plan.mode === 'deadline') {
      return Math.floor((offset + 1) * plan.total / plan.days) - Math.floor(offset * plan.total / plan.days);
    }
    return Math.min(plan.daily, plan.total - offset * plan.daily);
  }

  window.wordLabPlan = {calculate, quota, dayNumber, dayKey};
})();
