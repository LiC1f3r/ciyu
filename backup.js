(() => {
  'use strict';

  const format = 'ciyu-study-backup';
  const bookId = /^(?:toefl|sat|custom-[a-z0-9-]{1,80})$/u;
  const day = /^\d{4}-\d{2}-\d{2}$/u;
  const maxWordFieldLength = 12000;
  const map = value => value && typeof value === 'object' && !Array.isArray(value);
  const date = value => typeof value === 'string' && day.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
  const time = value => Number.isFinite(value) && value >= 0 && value <= 8640000000000000;
  const word = value => Array.isArray(value) && value.length >= 1 && value.length <= 5 && typeof value[0] === 'string' && value[0].trim() && value[0].length <= 500 && value.every(field => typeof field === 'string' && field.length <= maxWordFieldLength);
  const keyFor = (id, entry) => `${id}:${entry[0].toLowerCase()}`;
  const keyOK = key => bookId.test(key.split(':',1)[0]) && key.includes(':') && key.length <= 600;

  function check(condition) {
    if (!condition) throw new Error('这份备份格式有误，未导入任何内容。');
  }

  function checkedMap(source, validate) {
    check(source === undefined || map(source));
    return Object.fromEntries(Object.entries(source ?? {}).map(([key, item]) => {
      check(validate(key, item));
      return [key, item];
    }));
  }

  function parse(value) {
    check(map(value) && value.format === format && value.version === 1 && map(value.state) && Array.isArray(value.books));
    const books = new Map();
    for (const item of value.books) {
      check(map(item) && typeof item.id === 'string' && item.id.startsWith('custom-') && bookId.test(item.id));
      check(typeof item.name === 'string' && item.name.trim() && item.name.length <= 120 && Array.isArray(item.words) && item.words.length && item.words.length <= 20000 && item.words.every(word));
      check(!books.has(item.id));
      books.set(item.id, {id:item.id, name:item.name, kind:'personal', category:'自定义词书', icon:'book', count:item.words.length, words:item.words});
    }
    const source = value.state;
    const entry = (key, item) => map(item) && typeof item.deckId === 'string' && bookId.test(item.deckId) && word(item.word) && key === keyFor(item.deckId, item.word);
    const records = checkedMap(source.records, (key, item) => entry(key, item) && time(item.last) && time(item.due) && Number.isInteger(item.stage) && item.stage >= -1 && item.stage <= 5 && (item.first === undefined || time(item.first)));
    const bookmarks = checkedMap(source.bookmarks, (key, item) => entry(key, item) && time(item.added));
    const daily = checkedMap(source.daily, (key, items) => date(key) && map(items) && Object.entries(items).every(([id, flag]) => keyOK(id) && [true,1,2,3].includes(flag)));
    const reviews = checkedMap(source.reviews, (key, item) => keyOK(key) && map(item) && date(item.day) && typeof item.failed === 'boolean' && ['yesterday','retry','missed'].includes(item.reason));
    const plans = checkedMap(source.plans, (id, item) => bookId.test(id) && map(item) && ['daily','deadline'].includes(item.mode) && date(item.start) && time(item.createdAt) && Number.isInteger(item.total) && item.total >= 0 && item.total <= 20000 && (item.mode === 'daily' ? Number.isInteger(Number(item.daily)) && Number(item.daily) >= 1 && Number(item.daily) <= 20000 : date(item.deadline) && item.deadline >= item.start));
    const usableId = id => typeof id === 'string' && bookId.test(id);
    return {
      books:[...books.values()],
      state:{active:usableId(source.active) ? source.active : 'toefl', goal:[5,10,15,20,30,50].includes(source.goal) ? source.goal : 20,
        planBook:usableId(source.planBook) ? source.planBook : null, reviewStarted:date(source.reviewStarted) ? source.reviewStarted : null,
        records, bookmarks, daily, reviews, plans}
    };
  }

  function create(state, books) { return {format, version:1, savedAt:new Date().toISOString(), state, books}; }

  function union(left, right, choose) {
    const result = {...left};
    for (const [key, value] of Object.entries(right)) result[key] = Object.hasOwn(result,key) ? choose(result[key], value) : value;
    return result;
  }

  function merge(local, incoming) {
    const {definition} = window.wordLabPractice;
    const books = new Map(local.books.map(book => [book.id, book]));
    for (const book of incoming.books) {
      if (!books.has(book.id)) { books.set(book.id, book); continue; }
      const existing = books.get(book.id);
      const words = new Map(existing.words.map(entry => [entry[0].toLowerCase(), entry]));
      for (const item of book.words) {
        const key = item[0].toLowerCase();
        const previous = words.get(key);
        if (!previous) { words.set(key, item); continue; }
        const merged = Array.from({length:Math.max(previous.length,item.length)}, (_, index) => previous[index] || item[index] || '');
        if (previous[1] && !definition(previous) && definition(item)) {
          merged[1] = `${item[1]}\n${previous[1]}`.slice(0, maxWordFieldLength);
        }
        if (previous[3] && previous[3] !== item[3]) merged[4] = previous[4] || '';
        if (!previous[3] && item[3]) merged[4] = item[4] || '';
        words.set(key, merged);
      }
      books.set(book.id, {...existing, count:words.size, words:[...words.values()]});
    }
    const a = local.state, b = incoming.state;
    const present = a.active !== 'toefl' || a.goal !== 20 || local.books.length || [a.records,a.bookmarks,a.plans].some(items => Object.keys(items).length);
    const preferences = present ? a : b;
    const bookExists = id => id === 'sat' || id === 'toefl' || books.has(id);
    const records = union(a.records,b.records,(x,y) => ({...(y.last > x.last ? y : x), first:Math.min(x.first ?? x.last, y.first ?? y.last)}));
    const bookmarks = union(a.bookmarks,b.bookmarks,(x,y) => y.added > x.added ? y : x);
    const plans = union(a.plans,b.plans,(x,y) => y.createdAt > x.createdAt ? y : x);
    const reviews = union(a.reviews,b.reviews,(x,y) => y.day > x.day || (y.day === x.day && !y.failed) ? y : x);
    const daily = union(a.daily,b.daily,(x,y) => union(x,y,(l,r) => l | r));
    const reviewStarted = [a.reviewStarted,b.reviewStarted].filter(Boolean).sort()[0] ?? null;
    return {books:[...books.values()], state:{...a, active:bookExists(preferences.active) ? preferences.active : 'toefl', goal:preferences.goal,
      planBook:bookExists(preferences.planBook) ? preferences.planBook : null, reviewStarted, records, bookmarks, daily, reviews, plans}};
  }

  window.wordLabBackup = {create, parse, merge};
})();
