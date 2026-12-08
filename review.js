(() => {
  'use strict';

  // Older daily entries used true for study, which also works as flag 1.
  const STUDY = 1;
  const REVIEW = 2;
  const order = {retry:0, missed:1, yesterday:2};

  function agenda(state, today, calendar) {
    const yesterday = calendar.dayKey(calendar.dayNumber(today) - 1);
    const began = calendar.dayNumber(state.reviewStarted);
    const earliest = Number.isFinite(began) ? calendar.dayKey(began - 1) : yesterday;
    const due = new Map();
    const done = [];

    for (const [day, items] of Object.entries(state.daily)) {
      if (day >= today || day < earliest) continue;
      for (const [key, flags] of Object.entries(items)) {
        const card = state.records[key];
        if (!(flags & STUDY) || !card || state.reviews[key]?.day > day) continue;
        const previous = due.get(key);
        const reason = day === yesterday || previous?.reason === 'yesterday' ? 'yesterday' : 'missed';
        due.set(key, {...card, reason, from:previous && previous.from < day ? previous.from : day});
      }
    }

    for (const [key, result] of Object.entries(state.reviews)) {
      const card = state.records[key];
      if (!card) continue;
      if (result.day === today) done.push({...card, ...result});
      if (result.day < today && result.failed) due.set(key, {...card, reason:'retry', from:result.day});
    }

    return {
      pending:[...due.values()].sort((first, second) => order[first.reason] - order[second.reason] || first.from.localeCompare(second.from)),
      done
    };
  }

  window.wordLabReview = {agenda, STUDY, REVIEW};
})();
