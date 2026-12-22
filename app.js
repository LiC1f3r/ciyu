(() => {
  'use strict';

  const icons = {
    brand:'<path d="M12 7C9 4.7 6 4.2 3 5.3v13c3.3-1 6.5-.5 9 2 2.5-2.5 5.7-3 9-2v-13c-3-1.1-6-.6-9 1.7zm0 0v13"/><path d="M17 1.5v6m-3-3h6" stroke="#f5df89"/>',
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
    books:'<path d="M3 4h5v16H3zM8 6h5v14H8zM14 5l4.5-1.2L23 19l-4.5 1.2z"/>',
    upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
    bookmark:'<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    book:'<path d="M12 5C9 3 6 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    edit:'<path d="m4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM14 6l4 4"/>',
    globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a16 16 0 0 1 0 18 16 16 0 0 1 0-18z"/>',
    cap:'<path d="m2 9 10-5 10 5-10 5zM6 11v5c2.8 2.7 9.2 2.7 12 0v-5m4-2v7"/>',
    plus:'<path d="M12 5v14M5 12h14"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check:'<path d="m5 12 4 4L19 6"/>', target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    shield:'<path d="m12 3 8 3v6c0 5-5 8-8 9-3-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    sound:'<path d="M3 9v6h4l5 4V5L7 9zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>',
    cross:'<path d="m6 6 12 12M18 6 6 18"/>', settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="white"/><circle cx="15" cy="17" r="2.5" fill="white"/>'
  };

  const main = document.querySelector('#main');
  const dialog = document.querySelector('#dialog');
  const toast = document.querySelector('#toast');
  const storageKey = 'ciyu-progress-v1';
  const listeningKey = 'ciyu-listening';
  const bookChangeKey = 'ciyu-books-revision';
  const backup = window.wordLabBackup;
  const accountButton = document.querySelector('#account-button');
  const toeflKeys = new Set(window.wordLabToeflKeys);
  const referenceKeys = new Set([...toeflKeys, ...(window.wordLabExtraReferenceKeys ?? [])]);
  const practice = window.wordLabPractice;
  const isGrammarLabel = window.wordLabImport.isGrammarLabel;
  const wordIndexes = new WeakMap();
  const dailyReview = window.wordLabReview;
  const reviewReasons = {yesterday:'昨日背诵', retry:'延续错词', missed:'漏做补复习'};
  const decks = [
    {id:'toefl', name:'托福词汇', icon:'globe', kind:'toefl', category:'精选词书', count:window.wordLabCounts.toefl},
    {id:'sat', name:'SAT 词汇', icon:'cap', kind:'sat', category:'例句优先', count:window.wordLabCounts.sat}
  ];
  const stages = [1, 3, 7, 15, 30, 60];
  const goalValues = [5, 10, 15, 20, 30, 50];
  const number = new Intl.NumberFormat('zh-CN');
  const dayMs = 86400000;
  const scripts = new Map();
  const limit = 24;
  let customBooks = [];
  let state = readState();
  let view = {};
  let session = null;
  let toastTimeout;
  let pasteTimeout;
  let importRequest = 0;
  let imported = null;
  let booksRefresh = 0;
  let pendingViewRefresh = false;
  window.wordLabDecks = {};

  function icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? ''}</svg>`;
  }

  function safe(value) {
    return String(value ?? '').replace(/[&<>"']/gu, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
  }

  function richLabel(name, value) { return `${icon(name)}${value}`; }

  function alertUser(message) {
    clearTimeout(toastTimeout);
    toast.textContent = message;
    toast.hidden = false;
    toastTimeout = setTimeout(() => { toast.hidden = true; }, 3600);
  }

  function readState() {
    const defaults = {active:'toefl', goal:20, records:{}, bookmarks:{}, daily:{}, plans:{}, planBook:null, reviewStarted:null, reviews:{}};
    try { return {...defaults, ...JSON.parse(localStorage.getItem(storageKey) || '{}')}; }
    catch { return defaults; }
  }

  function changeState(change) {
    const next = readState();
    change(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { alertUser('浏览器无法写入学习记录。请检查存储空间后再试。'); return false; }
    state = next;
    return true;
  }

  function dateKey(date = new Date()) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, '0')).join('-');
  }

  function todayCards(flag = dailyReview.STUDY | dailyReview.REVIEW) {
    return Object.entries(state.daily[dateKey()] ?? {}).flatMap(([key, flags]) => {
      const card = state.records[key];
      return (flags & flag) && card && isCurrentBookWord(card) ? [card] : [];
    });
  }

  function dailyCount() { return todayCards(dailyReview.STUDY).length; }

  function itemKey(deckId, word) { return `${deckId}:${word[0].toLowerCase()}`; }

  function allBooks() { return [...decks, ...customBooks]; }

  function getBook(id) { return allBooks().find(book => book.id === id); }

  function activeBook() { return getBook(state.active) ?? decks[0]; }

  function visibleBook(book) {
    const words = book.words.filter(word => !isGrammarLabel(word[0], word[1]));
    const hiddenLabels = book.words.length - words.length;
    // A column header inside a definition is a fingerprint of the old flattened Word import.
    const needsRepair = !book.repairedAt && book.words.some(([, meaning]) => /\n序号(?:\n|$)/u.test(meaning));
    return hiddenLabels || needsRepair ? {...book, words, count:words.length, hiddenLabels, needsRepair} : book;
  }

  function wordIndex(book, words = book.words) {
    if (!wordIndexes.has(book)) wordIndexes.set(book, new Map(words.map(word => [word[0].toLowerCase(), word])));
    return wordIndexes.get(book);
  }

  function isCurrentBookWord(card, book = getBook(card.deckId)) {
    if (!book) return false;
    if (book.kind !== 'personal') return true;
    return !isGrammarLabel(card.word[0], card.word[1]) && (!book.repairedAt || wordIndex(book).has(card.word[0].toLowerCase()));
  }

  function canShowQuestion(word) {
    return Boolean(word && (referenceKeys.has(word[0].toLowerCase()) || practice.definition(word)));
  }

  function canReview(card, book) {
    if (book.needsRepair) return false;
    const current = book.words && wordIndex(book).get(card.word[0].toLowerCase());
    return canShowQuestion(current) || (!book.repairedAt && canShowQuestion(card.word));
  }

  function spacedReviewItems() {
    return Object.values(state.records).filter(item => item.due <= Date.now() && isCurrentBookWord(item)).sort((a, b) => a.due - b.due);
  }

  function todayReviews() {
    const agenda = dailyReview.agenda(state, dateKey(), planner);
    const books = new Map(allBooks().map(book => [book.id, book]));
    const pending = [], missing = [];
    for (const card of agenda.pending) {
      const book = books.get(card.deckId);
      if (isCurrentBookWord(card, book)) (canReview(card, book) ? pending : missing).push(card);
    }
    return {pending, missing, done:agenda.done.filter(item => isCurrentBookWord(item, books.get(item.deckId)))};
  }

  function dailyLearningDone(book) {
    const plan = savedPlanToday(book);
    return plan ? plan.left === 0 : dailyCount() >= state.goal;
  }

  function spellingReady(book, pending = todayReviews().pending) {
    return pending.length === 0 && dailyLearningDone(book) && todayCards().some(card => canReview(card, getBook(card.deckId)));
  }

  function spellingButton(book) {
    return `<button class="button primary" data-action="spell-start" data-id="${book.id}">开始拼写</button>`;
  }

  function spellingPrompt(book, pending, nextNewWords) {
    return spellingReady(book, pending) ? `<p>今天的任务已完成。要练习拼写吗？</p>
      <div class="result-actions">${spellingButton(book)}${nextNewWords}<button class="button outline" data-action="exit">暂不拼写</button></div>` : '';
  }

  function savedItems() {
    return Object.values(state.bookmarks).flatMap(item => {
      const book = getBook(item.deckId);
      if (!isCurrentBookWord(item, book)) return [];
      return [book.repairedAt ? {...item, word:wordIndex(book).get(item.word[0].toLowerCase())} : item];
    }).sort((a, b) => b.added - a.added);
  }

  function belongsToBook(item, id) {
    return item.deckId === id && isCurrentBookWord(item) && (id !== 'toefl' || toeflKeys.has(item.word[0].toLowerCase()));
  }

  function bookStats(id) {
    return {seen:Object.values(state.records).filter(item => belongsToBook(item, id)).length};
  }

  function remainingNewWords(book) {
    if (!book.words) return Math.max(0, book.count - bookStats(book.id).seen);
    return book.words.filter(word => canShowQuestion(word) && !state.records[itemKey(book.id, word)]).length;
  }

  function canContinueNewWords(book, today = savedPlanToday(book)) {
    if (!book || book.needsRepair) return false;
    if (today) return Boolean(today.started && !today.left && today.remaining);
    return dailyCount() >= state.goal && remainingNewWords(book) > 0;
  }

  function continueNewWordsButton(book) {
    return `<button class="button primary" data-action="start" data-id="${book.id}">继续背新词</button>`;
  }

  function studyFilter(id, pending) {
    const practiced = state.daily[dateKey()] ?? {};
    const reviewKeys = new Set(pending.filter(card => card.deckId === id).map(card => itemKey(id, card.word)));
    return word => {
      if (!canShowQuestion(word)) return false;
      const key = itemKey(id, word);
      return !practiced[key] && !reviewKeys.has(key);
    };
  }

  function loadScript(path) {
    if (!scripts.has(path)) {
      scripts.set(path, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = path;
        script.onload = resolve;
        script.onerror = () => { script.remove(); scripts.delete(path); reject(new Error('文件加载失败，请稍后重试。')); };
        document.head.append(script);
      }));
    }
    return scripts.get(path);
  }

  async function bookWords(book) {
    if (book.words) return book.words;
    if (!window.wordLabDecks[book.id]) await loadScript(`data/${book.id}.js?v=26`);
    return window.wordLabDecks[book.id];
  }

  async function resolveReviewWords(items) {
    const byBook = new Map();
    return Promise.all(items.map(async item => {
      const book = getBook(item.deckId);
      if (!book || (!book.repairedAt && item.word[1] && practice.definition(item.word))) return item;
      if (!byBook.has(item.deckId)) {
        const lookup = bookWords(book).then(words => wordIndex(book, words));
        byBook.set(item.deckId, lookup);
      }
      const words = await byBook.get(item.deckId);
      return {...item, word:words.get(item.word[0].toLowerCase()) ?? item.word};
    }));
  }

  const database = new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open('ciyu-books', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('books', {keyPath:'id'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('词书存储被其他标签页占用。'));
    } catch (error) { reject(error); }
  }).catch(() => null);

  function addBookWords(book, entries) {
    if (!book) throw new Error('这本词书已删除。');
    const words = backup.mergeWords(book.words, entries);
    if (words.length > 20000) throw new Error('每本词书最多 20,000 个词条。');
    const previousCount = new Set(book.words.map(word => word[0].toLowerCase())).size;
    return {book:{...book, words, count:words.length}, added:words.length - previousCount};
  }

  async function bookStorage(method, value) {
    const db = await database;
    if (!db) {
      const key = 'ciyu-books-fallback';
      const books = JSON.parse(localStorage.getItem(key) || '[]');
      if (method === 'getAll') return books;
      if (method === 'get') return books.find(book => book.id === value);
      if (method === 'appendWords' || method === 'mergeMany') {
        const updated = new Map(books.map(book => [book.id, book]));
        let appended;
        if (method === 'appendWords') {
          appended = addBookWords(updated.get(value.id), value.entries);
          updated.set(value.id, appended.book);
        } else {
          for (const book of value) updated.set(book.id, backup.mergeBook(updated.get(book.id), book));
        }
        localStorage.setItem(key, JSON.stringify([...updated.values()]));
        return appended;
      }
      const changed = books.filter(book => book.id !== (value.id ?? value));
      if (method === 'put') changed.push(value);
      localStorage.setItem(key, JSON.stringify(changed));
      return;
    }
    return new Promise((resolve, reject) => {
      const reading = method === 'getAll' || method === 'get';
      const transaction = db.transaction('books', reading ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('books');
      let operation, appended;
      if (method === 'appendWords') {
        operation = store.get(value.id);
        operation.onsuccess = () => {
          try {
            appended = addBookWords(operation.result, value.entries);
            store.put(appended.book);
          } catch (error) {
            reject(error);
            transaction.abort();
          }
        };
      } else if (method === 'mergeMany') {
        for (const book of value) {
          const existing = store.get(book.id);
          existing.onsuccess = () => store.put(backup.mergeBook(existing.result, book));
        }
      } else operation = method === 'getAll' ? store.getAll() : store[method](value);
      transaction.oncomplete = () => resolve(method === 'appendWords' ? appended : operation?.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? operation?.error);
    });
  }

  function announceBookChange() {
    try { localStorage.setItem(bookChangeKey, `${Date.now()}-${Math.random()}`); }
    catch {}
  }

  function deckCard(book) {
    const {seen} = bookStats(book.id);
    const count = book.count;
    const percentage = count ? Math.min(seen / count * 100, 100) : 0;
    return `<article class="deck-card ${book.kind}">
      <div class="deck-head"><span class="deck-badge ${book.kind}">${icon(book.icon)}</span><div><h3><a class="deck-name" href="#book/${book.id}">${safe(book.name)}</a></h3><p class="deck-type">${safe(book.category)} · ${number.format(count)} 词</p></div></div>
      <div class="deck-progress progress-track" role="progressbar" aria-label="${safe(book.name)}学习进度" aria-valuenow="${Math.min(seen, count)}" aria-valuemin="0" aria-valuemax="${count}"><span class="progress-fill" style="width:${percentage}%"></span></div>
      <div class="deck-bottom"><span>已学 ${number.format(seen)} 词</span><button class="text-button" data-action="start" data-id="${book.id}">${canContinueNewWords(book) ? '继续背新词' : '开始学习'}</button></div>
    </article>`;
  }

  function addCard(extra = '') {
    return `<button class="add-book ${extra}" data-action="import"><span class="small-icon">${icon('plus')}</span><span><strong>添加自己的词书</strong><small>上传 Word、TXT，或直接粘贴笔记</small></span></button>`;
  }

  function includeListening() {
    try { return localStorage.getItem(listeningKey) !== 'off'; }
    catch { return true; }
  }

  function listeningOption() {
    return `<label class="listening-option"><input type="checkbox" data-listening ${includeListening() ? 'checked' : ''}> 听力题</label>`;
  }

  function renderHome() {
    const book = activeBook();
    const plan = savedPlanToday(book);
    const moreNewWords = canContinueNewWords(book, plan);
    const studied = plan?.learned ?? dailyCount();
    const target = plan?.target ?? state.goal;
    const {pending} = todayReviews();
    const due = pending.length;
    const saved = savedItems().length;
    const progress = target ? Math.min(100, Math.round(studied / target * 100)) : 0;
    const targetMarkup = plan && !target ? `<p>${safe(plan.message)}</p>`
      : `<p><span class="number">${studied}</span> / ${target} 词</p>`;
    const date = new Intl.DateTimeFormat('zh-CN', {month:'long', day:'numeric', weekday:'long'}).format(new Date());
    main.innerHTML = `<div class="page-heading"><h1>今日学习</h1><span class="date-pill">${richLabel('calendar', safe(date))}</span></div>
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-content"><span class="hero-label">${richLabel('book', safe(book.name))}</span>
          <h2 id="hero-title">今天背单词</h2><p>每组最多 5 词，英语选中文和中文选英语各一次，听力选做。</p>
          <div class="hero-actions">${moreNewWords ? continueNewWordsButton(book) : `<button class="button primary" data-action="${plan ? 'plan-start' : 'start'}" data-id="${book.id}" ${plan && !plan.left ? 'disabled' : ''}>${richLabel('layers', plan ? (plan.left ? '开始今日新词' : '今日暂无新词待学') : '开始背词')}</button>`}<a class="button outline" href="#plan/${book.id}">${richLabel('calendar', '安排学习计划')}</a>
          ${listeningOption()}${spellingReady(book, pending) ? spellingButton(book) : ''}</div>
        </div><div class="hero-visual" aria-hidden="true"><img src="media/flashcards.webp" alt="" width="500" height="350"></div>
      </section>
      <div class="dashboard">
        <section aria-labelledby="shelf-title"><div class="section-heading"><h2 id="shelf-title">我的词书</h2><a class="text-button" href="#library">查看全部</a></div><div class="deck-grid">${decks.map(deckCard).join('')}</div>${addCard()}</section>
        <section aria-labelledby="progress-title"><div class="section-heading"><h2 id="progress-title">学习进度</h2>${plan ? `<a class="text-button" href="#plan/${book.id}">${richLabel('calendar', '查看日程')}</a>` : `<button class="text-button" data-action="goal">${richLabel('settings', '设定目标')}</button>`}</div>
          <div class="panel stats-panel"><div class="stats-top">${target ? `<div class="ring" style="--percent:${progress}%"><span>${progress}%</span></div>` : ''}<div><strong>${plan ? '今日新词' : '今日目标'}</strong>${targetMarkup}</div></div>
          <div class="stats-row"><span>${richLabel('clock', '今日待复习')}</span><strong>${number.format(due)} 词</strong></div><div class="stats-row"><span>${richLabel('bookmark', '已收藏生词')}</span><strong>${number.format(saved)} 词</strong></div>
          <a class="button secondary review-link" href="#review">打开每日复习</a></div>
        </section>
      </div>`;
  }

  function renderLibrary() {
    main.innerHTML = `<div class="page-heading"><div><h1>我的词书</h1><p>${allBooks().length} 本词书</p></div>${listeningOption()}</div><div class="deck-grid list-grid">${allBooks().map(deckCard).join('')}</div>${addCard('library-add')}`;
  }

  function renderReview() {
    view.date = dateKey();
    const {pending, missing, done} = todayReviews();
    const failed = done.filter(item => item.failed).length;
    const date = new Intl.DateTimeFormat('zh-CN', {month:'long', day:'numeric', weekday:'long'}).format(new Date());
    const buckets = {yesterday:0, retry:0, missed:0};
    for (const item of pending) buckets[item.reason]++;
    const pages = Math.max(1, Math.ceil(pending.length / limit));
    view.page = Math.min(view.page, pages - 1);
    const rows = pending.slice(view.page * limit, (view.page + 1) * limit).map(item => `<li><span><strong lang="en">${safe(item.word[0])}</strong><span class="review-book">${safe(getBook(item.deckId).name)}</span></span><span class="review-reason ${item.reason}">${reviewReasons[item.reason]}</span></li>`);
    const pagination = pages > 1 ? `<div class="pagination"><span>第 ${view.page + 1} / ${pages} 页 · ${number.format(pending.length)} 词</span><div><button class="button outline" data-action="review-prev" ${view.page === 0 ? 'disabled' : ''}>上一页</button><button class="button outline" data-action="review-next" ${view.page + 1 >= pages ? 'disabled' : ''}>下一页</button></div></div>` : '';
    main.innerHTML = `<div class="subpage review-page"><div class="page-heading"><div><h1>每日复习</h1><p>复习昨天背过的词。每组错题在组末重练，直到答对。</p></div><span class="date-pill">${richLabel('calendar', safe(date))}</span></div>
      <div class="panel review-overview"><div class="review-overview-top"><div><h2>今日复习进度</h2><p>已复习 <strong id="review-done">${number.format(done.length)}</strong> / ${number.format(pending.length + done.length)} 词${failed ? ` · ${number.format(failed)} 个错词将在明天继续` : ''}</p></div>
      ${pending.length ? `<div class="practice-actions">${listeningOption()}<button class="button primary" data-action="review">${richLabel('layers', done.length ? '继续复习' : '开始复习')}</button></div>` : ''}</div>
      <ul class="review-breakdown" aria-label="今日待复习词条">${Object.entries(buckets).map(([reason, count]) => `<li><strong data-reason="${reason}">${number.format(count)}</strong><span>${reviewReasons[reason]}</span></li>`).join('')}</ul></div>
      <section class="panel review-list"><div class="section-heading"><h2>待复习单词</h2><span id="review-pending">${number.format(pending.length)} 词</span></div>
      ${rows.length ? `<ul class="review-words">${rows.join('')}</ul>${pagination}` : `<div class="empty review-empty"><span class="deck-badge">${icon(done.length ? 'check' : 'clock')}</span><h3>${done.length ? '今天的可练复习已完成' : '今天暂时没有可练的复习词'}</h3><p>${failed ? '今天答错的词会出现在明天的复习里。' : '今天背过的词会在第二天出现在这里。'}</p></div>`}</section>
      ${missing.length ? `<section class="panel review-list"><div class="section-heading"><h2>待检查中文释义</h2><span>${number.format(missing.length)} 词</span></div><p class="dialog-copy">这些词保留在记录中，补全或修复释义后即可继续复习。</p><ul class="review-words">${missing.slice(0, limit).map(card => `<li><span lang="en">${safe(card.word[0])}</span><a href="#book/${safe(card.deckId)}">${safe(getBook(card.deckId).name)}</a></li>`).join('')}</ul></section>` : ''}</div>`;
  }

  const planner = window.wordLabPlan;
  const planPageDays = 14;
  const planDate = new Intl.DateTimeFormat('zh-CN', {year:'numeric', month:'short', day:'numeric', timeZone:'UTC'});
  const planWeekday = new Intl.DateTimeFormat('zh-CN', {weekday:'short', timeZone:'UTC'});

  function planHistory(bookId, plan) {
    const days = new Map();
    if (!plan) return days;
    for (const item of Object.values(state.records)) {
      if (!belongsToBook(item, bookId) || !item.first || item.first < plan.createdAt) continue;
      const day = dateKey(new Date(item.first));
      if (day >= plan.start) days.set(day, (days.get(day) ?? 0) + 1);
    }
    return days;
  }

  function studyPlan(book, draft, saved, history) {
    const remaining = remainingNewWords(book);
    const completed = [...history.values()].reduce((sum, count) => sum + count, 0);
    return planner.calculate(saved ? Math.min(saved.total, remaining + completed) : remaining, draft);
  }

  function planToday(book, saved, plan, history) {
    const key = dateKey();
    const today = planner.dayNumber(key);
    const learned = history.get(key) ?? 0;
    const remaining = remainingNewWords(book);
    if (!saved || !plan?.days) return {learned:0, target:0, left:0, message:saved ? '这本词书已学完。' : ''};
    if (today < plan.start) return {learned, target:0, left:0, message:`计划于 ${planDate.format(plan.start * dayMs)} 开始。`};
    const late = today > plan.end;
    let quota = late ? plan.daily : planner.quota(plan, today - plan.start);
    if (!late && plan.mode === 'deadline') {
      const earlier = [...history].reduce((total, [day, count]) => total + (day < key ? count : 0), 0);
      quota = Math.max(0, planner.cumulativeQuota(plan, today - plan.start) - earlier);
    }
    const target = Math.min(remaining + learned, quota);
    const left = Math.min(remaining, Math.max(0, target - learned));
    return {started:true, learned, target, left, remaining, message:!remaining ? '这本词书已学完。' : late ? `计划结束后还有 ${number.format(remaining)} 个新词。` : target ? `今日新词 ${learned} / ${target}` : '今天的日程没有安排新词。'};
  }

  function savedPlanToday(book) {
    const saved = book && state.plans[book.id];
    if (!saved) return null;
    const history = planHistory(book.id, saved);
    return planToday(book, saved, studyPlan(book, saved, saved, history), history);
  }

  function renderPlan(id) {
    const book = getBook(id) ?? getBook(state.planBook) ?? activeBook();
    view.id = book.id;
    const today = dateKey();
    const saved = state.plans[book.id];
    const draft = saved ?? {mode:'daily', daily:state.goal, start:today, deadline:planner.dayKey(planner.dayNumber(today) + 29)};
    const active = saved && studyPlan(book, draft, saved, planHistory(book.id, saved));
    view.planPage = active?.days ? Math.floor(Math.max(0, Math.min(active.days - 1, planner.dayNumber(today) - active.start)) / planPageDays) : 0;
    view.planDirty = !saved;
    main.innerHTML = `<div class="plan-page"><div class="page-heading"><div><h1>学习计划</h1><p>选一本词书，安排每天的新词。</p></div></div>
      <div class="plan-grid"><form class="panel plan-form" id="plan-form"><h2>设定计划</h2>
      <label class="field">目标词书<select id="plan-book">${allBooks().map(item => `<option value="${item.id}" ${item.id === book.id ? 'selected' : ''}>${safe(item.name)}</option>`).join('')}</select></label>
      <fieldset class="plan-mode"><legend>安排方式</legend><label><input type="radio" name="plan-mode" value="daily" ${draft.mode === 'daily' ? 'checked' : ''}><span>按每日词量</span></label><label><input type="radio" name="plan-mode" value="deadline" ${draft.mode === 'deadline' ? 'checked' : ''}><span>按完成日期</span></label></fieldset>
      <label class="field">开始日期<input type="date" id="plan-start" value="${safe(draft.start)}" required></label>
      <label class="field" id="plan-daily-field">每日新词量<input type="number" id="plan-daily" value="${safe(draft.daily)}" min="1" max="20000" inputmode="numeric"></label>
      <label class="field" id="plan-deadline-field">目标完成日期<input type="date" id="plan-deadline" value="${safe(draft.deadline)}"></label>
      <div class="plan-form-actions"><button type="submit" class="button primary" id="plan-save">保存计划</button><span id="plan-note" role="status"></span></div></form>
      <div class="plan-overview" id="plan-overview"></div></div>
      <section class="panel plan-calendar" aria-labelledby="calendar-title"><div class="section-heading"><h2 id="calendar-title">日程表</h2></div><div id="plan-calendar-content"></div></section></div>`;
    renderPlanOutput();
  }

  function planDraft() {
    const form = document.querySelector('#plan-form');
    return {mode:form.querySelector('[name="plan-mode"]:checked').value, start:form.querySelector('#plan-start').value,
      daily:form.querySelector('#plan-daily').value, deadline:form.querySelector('#plan-deadline').value};
  }

  function renderPlanOutput() {
    view.date = dateKey();
    const book = getBook(view.id);
    const draft = planDraft();
    const saved = view.planDirty ? null : state.plans[book.id];
    const remaining = remainingNewWords(book);
    const history = planHistory(book.id, saved);
    const plan = studyPlan(book, draft, saved, history);
    const today = planToday(book, saved, plan, history);
    const studyButton = today.left
      ? `<button class="button primary" data-action="plan-start" data-id="${book.id}">开始今日新词</button>`
      : canContinueNewWords(book, today) ? continueNewWordsButton(book) : '';
    const dailyField = document.querySelector('#plan-daily-field');
    const deadlineField = document.querySelector('#plan-deadline-field');
    dailyField.hidden = draft.mode !== 'daily';
    dailyField.querySelector('input').disabled = dailyField.hidden;
    deadlineField.hidden = draft.mode !== 'deadline';
    deadlineField.querySelector('input').disabled = deadlineField.hidden;
    const save = document.querySelector('#plan-save');
    const note = document.querySelector('#plan-note');
    save.disabled = Boolean(saved) || !plan?.days;
    save.textContent = saved ? '计划已保存' : '保存计划';
    note.textContent = !plan ? '请检查日期和词量。' : '';
    document.querySelector('#plan-overview').innerHTML = `<div class="panel plan-summary"><h2>${saved ? '当前计划' : '计划预览'}</h2>
      <dl><div><dt>剩余新词</dt><dd>${number.format(remaining)} <span>词</span></dd></div><div><dt>${draft.mode === 'deadline' ? '单日最多' : '每日新词'}</dt><dd>${plan?.days ? number.format(plan.daily) : '–'} <span>词</span></dd></div><div><dt>计划用时</dt><dd>${plan?.days ? number.format(plan.days) : '–'} <span>天</span></dd></div></dl>
      <p class="plan-finish">预计背完 <strong>${plan?.days ? planDate.format(plan.end * dayMs) : '–'}</strong></p>
      <p class="plan-note">日程按新词计算。已学词的复习会单独安排。</p></div>
      ${saved ? `<div class="panel plan-today"><strong>${safe(today.message)}</strong>${studyButton ? `<div class="practice-actions">${listeningOption()}${studyButton}</div>` : ''}</div>` : ''}`;
    renderPlanCalendar(plan, history, Boolean(saved), today.target);
  }

  function renderPlanCalendar(plan, history, saved, todayTarget) {
    const target = document.querySelector('#plan-calendar-content');
    if (!plan?.days) {
      target.innerHTML = `<p class="loading">${plan ? '这本词书没有剩余新词。' : '有效的日期和词量会生成日程。'}</p>`;
      return;
    }
    const pages = Math.ceil(plan.days / planPageDays);
    view.planPage = Math.min(view.planPage, pages - 1);
    const from = view.planPage * planPageDays;
    const today = dateKey();
    const rows = Array.from({length:Math.min(planPageDays, plan.days - from)}, (_, index) => {
      const offset = from + index;
      const time = (plan.start + offset) * dayMs;
      const key = planner.dayKey(plan.start + offset);
      const quota = saved && key === today ? todayTarget : planner.quota(plan, offset);
      const actual = history.get(key) ?? 0;
      const status = !saved || key > today ? '—' : `${actual} / ${quota} 词`;
      return `<tr class="${key === today ? 'plan-current' : ''}"><th scope="row"><time datetime="${key}">${planDate.format(time)}</time><span class="plan-weekday">${planWeekday.format(time)}</span>${key === today ? '<span class="today-tag">今天</span>' : ''}</th><td>${quota ? `${quota} 词` : '休息'}</td><td>${status}</td></tr>`;
    });
    target.innerHTML = `<table class="plan-table"><thead><tr><th scope="col">日期</th><th scope="col">计划新词</th><th scope="col">已学</th></tr></thead><tbody>${rows.join('')}</tbody></table>
      <div class="pagination"><span>第 ${view.planPage + 1} / ${pages} 页 · ${number.format(plan.days)} 天</span><div><button class="button outline" data-action="plan-prev" ${view.planPage === 0 ? 'disabled' : ''}>前两周</button><button class="button outline" data-action="plan-next" ${view.planPage + 1 >= pages ? 'disabled' : ''}>后两周</button></div></div>`;
  }

  function savePlan() {
    const book = getBook(view.id);
    const draft = planDraft();
    const total = remainingNewWords(book);
    if (!planner.calculate(total, draft)?.days || !view.planDirty) return;
    if (changeState(next => {
      next.plans[book.id] = {...draft, total, createdAt:Date.now()};
      next.planBook = book.id;
    })) { renderPlan(book.id); alertUser('学习计划已保存'); }
  }

  function searchMarkup() {
    return `<label class="search">${icon('search')}<input type="search" id="word-search" placeholder="搜索单词或释义" aria-label="搜索单词或释义"></label>`;
  }

  function renderSaved() {
    view.items = savedItems();
    main.innerHTML = `<div class="subpage"><div class="page-heading"><div><h1>生词本</h1><p>已收藏 ${number.format(view.items.length)} 词</p></div><div class="practice-actions">${view.items.length ? listeningOption() : ''}<button class="button primary" data-action="saved-start" ${view.items.length ? '' : 'disabled'}>${richLabel('layers', '复习生词')}</button></div></div>${view.items.length ? `<section class="panel word-list"><div class="section-heading"><h2>收藏的单词</h2>${searchMarkup()}</div><div id="word-results"></div></section>` : `<div class="panel empty"><span class="deck-badge">${icon('bookmark')}</span><h2>还没有收藏的单词</h2><p>在练习或词书里点收藏，就能在这里集中复习。</p><a class="button secondary" href="#library">打开词书</a></div>`}</div>`;
    if (view.items.length) renderWordResults();
  }

  async function renderBook(bookId) {
    const book = getBook(bookId);
    if (!book) { go('library'); return; }
    const currentView = view;
    const stats = bookStats(bookId);
    const due = todayReviews().pending.filter(item => item.deckId === bookId).length;
    const personal = book.kind === 'personal';
    main.innerHTML = `<div class="subpage"><a class="text-button back-link" href="#library">${richLabel('books', '返回词书')}</a>
      <div class="panel detail-head"><div class="deck-head"><span class="deck-badge ${book.kind}">${icon(book.icon)}</span><div><h1>${safe(book.name)}</h1><p>${number.format(book.count)} 词 · 已学 ${number.format(stats.seen)} 词 · 今日待复习 ${number.format(due)} 词</p></div></div>
      <div class="detail-actions">${canContinueNewWords(book) ? continueNewWordsButton(book) : `<button class="button primary" data-action="start" data-id="${book.id}">${richLabel('layers', '开始背词')}</button>`}<a class="button outline" href="#plan/${book.id}">${richLabel('calendar', '学习计划')}</a>${listeningOption()}</div>
      <div class="practice-actions book-tools">${personal ? `<button class="button outline" data-action="add-words" data-id="${book.id}">${richLabel('plus', '添加新词')}</button>` : ''}<button class="button outline" data-action="download-book" data-id="${book.id}">下载词书</button></div>
      ${personal ? `<div class="practice-links"><button class="text-button" data-action="repair-book" data-id="${book.id}">用文件修复词书</button> <button class="text-button" data-action="remove-book" data-id="${book.id}">删除词书</button>${book.needsRepair ? '<p class="account-feedback" role="status">检测到旧版 Word 导入造成释义错位。请用修正版词书或原 Word 文件修复后再练习。</p>' : book.hiddenLabels ? `<p class="account-feedback">已跳过 ${number.format(book.hiddenLabels)} 个误导入的词性标签。可以用文件重新配对释义。</p>` : ''}</div>` : ''}</div>
      <section class="panel word-list ${personal ? 'note-list' : ''}"><div class="section-heading"><h2>${personal ? '词书笔记' : '词表'}</h2>${searchMarkup()}</div><div id="word-results"><p class="loading" role="status">正在打开词书…</p></div></section></div>`;
    try {
      const words = await bookWords(book);
      if (currentView !== view) return;
      view.items = words.map(word => ({deckId:bookId, word}));
      renderWordResults();
    } catch (error) {
      if (currentView === view) document.querySelector('#word-results').textContent = error.message;
    }
  }

  function renderWordResults() {
    const container = document.querySelector('#word-results');
    if (!view.items || !container) return;
    const query = (document.querySelector('#word-search')?.value ?? '').trim().toLowerCase();
    const filtered = query ? view.items.filter(({word}) => `${word[0]} ${word[1]}`.toLowerCase().includes(query)) : view.items;
    const pages = Math.max(1, Math.ceil(filtered.length / limit));
    view.page = Math.min(view.page, pages - 1);
    view.pageItems = filtered.slice(view.page * limit, (view.page + 1) * limit);
    const notes = view.kind === 'book' && getBook(view.id)?.kind === 'personal';
    const rows = view.pageItems.map(({deckId, word}, index) => {
      const actions = `<div class="row-actions"><button class="icon-button" data-action="row-sound" data-index="${index}" title="发音" aria-label="发音">${icon('sound')}</button>${bookmarkButton(deckId, word, index)}</div>`;
      if (notes) return `<article class="note-word"><h3 lang="en">${safe(word[0])}</h3>${actions}<p class="note-meaning">${safe(word[1] || '暂无释义')}</p>${word[3] ? `<p class="note-example"><span lang="en">${safe(word[3])}</span>${word[4] ? `<br>${safe(word[4])}` : ''}</p>` : ''}</article>`;
      return `<div class="word-row"><div><strong lang="en">${safe(word[0])}</strong>${view.kind === 'saved' ? `<small>${safe(getBook(deckId)?.name)}</small>` : ''}</div><span class="list-meaning" title="${safe(word[1])}">${safe(word[1] || '暂无释义')}</span>${actions}</div>`;
    });
    container.innerHTML = rows.length ? `${rows.join('')}<div class="pagination"><span>第 ${view.page + 1} / ${pages} 页 · ${number.format(filtered.length)} 词</span><div><button class="button outline" data-action="prev" ${view.page === 0 ? 'disabled' : ''}>上一页</button><button class="button outline" data-action="next" ${view.page + 1 === pages ? 'disabled' : ''}>下一页</button></div></div>` : '<p class="loading">没有找到匹配的单词。</p>';
  }

  function go(route) {
    if (location.hash === `#${route}`) renderRoute();
    else location.hash = route;
  }

  function renderRoute() {
    const [section, id] = (location.hash.slice(1) || 'home').split('/');
    const kind = ['library', 'saved', 'book', 'plan', 'review'].includes(section) ? section : 'home';
    view = {kind, id, page:0};
    session = null;
    pendingViewRefresh = false;
    const active = kind === 'book' ? 'library' : kind;
    document.querySelectorAll('[data-nav]').forEach(link => {
      if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (kind === 'home') renderHome();
    if (kind === 'library') renderLibrary();
    if (kind === 'saved') renderSaved();
    if (kind === 'book') renderBook(id);
    if (kind === 'plan') renderPlan(id);
    if (kind === 'review') renderReview();
    window.scrollTo(0, 0);
  }

  function bookmarkButton(deckId, word, index) {
    const marked = Boolean(state.bookmarks[itemKey(deckId, word)]);
    const action = index == null ? 'study-mark' : 'row-mark';
    const label = marked ? '取消收藏' : '收藏生词';
    return `<button class="icon-button" type="button" data-action="${action}" ${index == null ? '' : `data-index="${index}"`} aria-pressed="${marked}" aria-label="${label}" title="${label}">${icon('bookmark')}</button>`;
  }

  function showBookmarkState(button, marked) {
    const label = marked ? '取消收藏' : '收藏生词';
    button.setAttribute('aria-pressed', marked);
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function toggleBookmark(item, button) {
    if (!item || !isCurrentBookWord(item)) return;
    const key = itemKey(item.deckId, item.word);
    const marked = button.getAttribute('aria-pressed') !== 'true';
    const saved = changeState(next => {
      if (marked) next.bookmarks[key] ??= {deckId:item.deckId, word:item.word, added:Date.now()};
      else delete next.bookmarks[key];
    });
    if (!saved) return;
    showBookmarkState(button, marked);
    if (view.kind === 'saved' && !session) {
      refreshStoredView();
      main.querySelector('#word-search')?.focus({preventScroll:true});
    }
    alertUser(marked ? '已加入生词本' : '已取消收藏');
  }

  function speak(word) {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { alertUser('当前浏览器没有提供英语语音。'); return; }
    const speech = new SpeechSynthesisUtterance(word[0]);
    speech.lang = 'en-US';
    speech.rate = 0.88;
    const voices = speechSynthesis.getVoices();
    speech.voice = voices.find(voice => voice.localService && /^en-US$/i.test(voice.lang)) ?? voices.find(voice => /^en-US$/i.test(voice.lang)) ?? null;
    speech.onerror = event => { if (!['canceled', 'interrupted'].includes(event.error)) alertUser('发音暂不可用，请检查设备上的英语语音。'); };
    speechSynthesis.cancel();
    speechSynthesis.speak(speech);
  }

  function currentTask() { return session?.correcting ? session.retries[0] : session?.tasks[session.index]; }

  function currentCard() { return currentTask()?.card; }

  const practiceLabels = {meaning:'英语选中文', word:'中文选英语', audio:'听音选中文', spell:'看中文，拼写英文'};

  function phoneticFor(word) {
    const field = (word[2] || '').trim().replace(/^[/\[]|[/\]]$/gu, '').trim();
    if (field) return field;
    for (const line of (word[1] || '').split('\n')) {
      const {phonetic} = practice.splitPronunciation(line);
      if (phonetic) return phonetic;
    }
    return '';
  }

  function withAnswerDetails(word, reference) {
    const example = word[3]?.trim() ? word : reference;
    return [word[0], word[1], phoneticFor(word) || phoneticFor(reference), example[3], example[4]];
  }

  async function referenceWords() {
    const references = new Map();
    for (const result of await Promise.allSettled(decks.map(bookWords))) {
      if (result.status !== 'fulfilled') continue;
      for (const word of result.value) {
        const key = word[0].toLowerCase();
        if (!practice.definition(word)) continue;
        const existing = references.get(key);
        if (!existing) references.set(key, word);
        else if (!practice.hasCommonMeaning(existing) && practice.hasCommonMeaning(word)) references.set(key, withAnswerDetails(word, existing));
        else if (!existing[2] || !existing[3]) references.set(key, withAnswerDetails(existing, word));
      }
    }
    return references;
  }

  async function studyMaterial(words, spelling) {
    const entries = new Map([...new Set(words)].map(word => [word, practice.definition(word) ? word : null]));
    const incomplete = [...entries].filter(([word, entry]) => !entry ||
      (referenceKeys.has(word[0].toLowerCase()) && !practice.hasCommonMeaning(word, 2)));
    let references;
    if (incomplete.length) {
      references = await referenceWords();
      for (const [word, existing] of incomplete) {
        const found = references.get(word[0].toLowerCase());
        if (found && (!existing || practice.hasCommonMeaning(found))) {
          const entry = withAnswerDetails(word, found);
          const definitions = practice.hasCommonMeaning(word) ? [word[1], found[1]] : [found[1], word[1]];
          entry[1] = [...new Set(definitions.filter(Boolean))].join('\n');
          entries.set(word, entry);
        }
      }
    }
    const pool = spelling ? [] : practice.optionsPool([...entries.values()].filter(Boolean));
    return {entries, pool, references};
  }

  function beginPractice({mode, id, title, pool}, queue) {
    const tasks = practice.tasks(queue, mode === 'spell', includeListening());
    const remaining = new Map();
    for (const {card} of tasks) remaining.set(card, (remaining.get(card) ?? 0) + 1);
    session = {mode, id, title, queue, pool, tasks, groups:tasks.at(-1).groupNumber,
      index:0, feedback:null, remaining, retries:[], correcting:false, wrong:new Set()};
    renderStudy();
    window.scrollTo(0, 0);
  }

  async function start(mode, id, button, selectedWords) {
    if (button) button.disabled = true;
    const currentView = view;
    const previousSession = session;
    try {
      state = readState();
      const book = getBook(id);
      if (book?.needsRepair && (mode === 'smart' || mode === 'plan' || mode === 'added')) {
        go(`book/${book.id}`);
        openImport(book.id);
        return;
      }
      if (mode === 'smart' || mode === 'plan') {
        const today = savedPlanToday(book);
        if (canContinueNewWords(book, today)) mode = 'extra';
        else if (today) {
          if (!today.left) {
            alertUser(today.target ? '今天的计划已完成。' : today.message);
            return;
          }
          mode = 'plan';
        }
      }
      const spelling = mode === 'spell';
      let queue = [], title = '', material;
      if (mode === 'review' || mode === 'saved' || spelling) {
        let items;
        if (spelling) {
          if (!spellingReady(book ?? activeBook())) {
            alertUser('完成今天的学习与复习后，就可以练习拼写。');
            return;
          }
          title = '今日拼写';
          items = todayCards().filter(card => canReview(card, getBook(card.deckId)));
        } else if (mode === 'review') {
          title = '每日复习';
          items = todayReviews().pending;
        } else {
          title = '生词复习';
          const saved = savedItems();
          items = saved.filter(item => !getBook(item.deckId)?.needsRepair);
          if (saved.length && !items.length) {
            alertUser('请先修复收藏单词的词书，再开始复习。');
            return;
          }
        }
        const pending = await resolveReviewWords(items);
        material = await studyMaterial(pending.map(card => card.word), spelling);
        queue = pending.flatMap(card => {
          const word = material.entries.get(card.word);
          return word ? [{...card, word}] : [];
        });
        if (mode === 'saved') queue = queue.slice(0, 50);
        if (spelling) {
          const seen = new Set();
          queue = queue.filter(({word}) => {
            const key = word[0].toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        }
      } else if (book) {
        const words = await bookWords(book);
        const weak = mode === 'smart' ? await resolveReviewWords(spacedReviewItems().filter(item => belongsToBook(item, id))) : [];
        material = await studyMaterial([...words, ...weak.map(card => card.word)]);
        if (view !== currentView || session !== previousSession) return;
        changeState(next => { next.active = id; });
        const canPractice = studyFilter(id, mode === 'smart' ? todayReviews().pending : []);
        const eligible = words.map(word => material.entries.get(word)).filter(canPractice);
        const unseen = eligible.filter(word => !state.records[itemKey(id, word)]).map(word => ({deckId:id, word}));
        if (mode === 'added') {
          queue = words.filter(word => selectedWords.has(word[0].toLowerCase()))
            .map(word => material.entries.get(word)).filter(canShowQuestion).map(word => ({deckId:id, word}));
        } else if (mode === 'plan') {
          const today = savedPlanToday(book);
          queue = unseen.slice(0, Math.min(today?.left ?? 0, 50));
        } else if (mode === 'extra') {
          queue = unseen.slice(0, practice.groupSize);
        } else {
          const due = weak.flatMap(card => {
            const word = material.entries.get(card.word);
            return canPractice(word) ? [{...card, word}] : [];
          });
          const remainder = state.goal - dailyCount();
          const batchSize = remainder > 0 ? remainder : state.goal;
          queue = [...due, ...unseen].slice(0, batchSize);
          if (!queue.length) {
            queue = eligible.map(word => ({deckId:id, word}))
              .sort((a,b) => (state.records[itemKey(id, a.word)]?.last ?? 0) - (state.records[itemKey(id, b.word)]?.last ?? 0)).slice(0, batchSize);
          }
        }
        title = book.name;
      }
      if (view !== currentView || session !== previousSession) return;
      const missing = material ? [...material.entries.values()].filter(word => !word).length : 0;
      if (!queue.length) {
        if (mode === 'review') renderReview();
        if (mode === 'added') alertUser('已保存。补充中文释义后就能练习这些词。');
        else if (missing) alertUser('待练词条缺少中文释义，暂时无法出题。');
        else if (mode === 'smart' && todayReviews().pending.some(card => card.deckId === id)) go('review');
        else if (mode !== 'review') alertUser('这本词书今天暂无可练的词。可以切换词书继续学习。');
        return;
      }
      if (!spelling && queue.some(({word}) => practice.question(word, material.pool, 'meaning').choices.length < 4)) {
        material.references ??= await referenceWords();
        if (view !== currentView || session !== previousSession) return;
        material.pool.push(...practice.optionsPool([...material.references.values()]));
      }
      if (!spelling && new Set(material.pool.map(option => option.signature)).size < 2) {
        alertUser('暂时无法加载中文选项，请稍后重试。');
        return;
      }
      if (queue.some(({word}) => !phoneticFor(word) || !word[3]?.trim())) {
        const references = material.references ?? await referenceWords();
        if (view !== currentView || session !== previousSession) return;
        queue = queue.map(card => {
          const {word} = card;
          const reference = references.get(word[0].toLowerCase());
          return reference ? {...card, word:withAnswerDetails(word, reference)} : card;
        });
      }
      beginPractice({mode, id, title, pool:material.pool}, queue);
      const skipped = mode === 'added' ? selectedWords.size - queue.length : missing;
      if (skipped) alertUser(`${skipped} 个词条缺少中文释义，已跳过。`);
    } catch (error) { alertUser(error.message); }
    finally { if (button?.isConnected) button.disabled = false; }
  }

  function scheduleFor(item, records) {
    const previous = records[itemKey(item.deckId, item.word)]?.stage ?? -1;
    const stage = Math.min(stages.length - 1, previous + 1);
    return {stage, days:stages[stage]};
  }

  function answerDetail(word) {
    const phonetic = phoneticFor(word).replace(/'(?=\p{L})/gu, 'ˈ');
    return `<div class="answer-detail" id="card-answer">
      ${phonetic ? `<p class="answer-phonetic"><span class="answer-meta-label">音标</span><span lang="en-fonipa">/${safe(phonetic)}/</span></p>` : ''}
      <p>${safe(practice.definition(word))}</p>
      ${word[3]?.trim() ? `<div class="answer-example"><span class="answer-meta-label">例句</span><p lang="en">${safe(word[3])}</p>${word[4]?.trim() ? `<p class="example-translation">${safe(word[4])}</p>` : ''}</div>` : ''}
    </div>`;
  }

  function studyFrame(card, label, body, footer, options = {}) {
    const {word, deckId} = card;
    const {groupNumber, step, groupTotal} = session.tasks[session.index];
    const answered = session.correcting || session.feedback ? step : step - 1;
    const progress = session.correcting
      ? `错题重练 · 第 ${groupNumber} / ${session.groups} 组 · 剩余 ${session.retries.length - Number(Boolean(session.feedback?.correct))} 题`
      : `${label} · 第 ${groupNumber} / ${session.groups} 组 · 本组第 ${step} / ${groupTotal} 题`;
    const pronunciation = options.hideSound ? '' : `<button class="icon-button" data-action="study-sound" aria-label="发音" title="发音">${icon('sound')}</button>`;
    main.innerHTML = `<div class="study"><div class="study-head"><button class="button outline" data-action="exit">退出练习</button><div><h1>${safe(session.title)}</h1><p>${progress}</p></div></div>
      <div class="progress-track study-progress" role="progressbar" aria-label="本组答题进度" aria-valuenow="${answered}" aria-valuemin="0" aria-valuemax="${groupTotal}"><span class="progress-fill" style="width:${answered / groupTotal * 100}%"></span></div>
      <section class="panel flashcard ${options.extraClass ?? ''}" aria-label="单词卡片"><div class="card-tools">${pronunciation}${bookmarkButton(deckId, word)}</div>${body}</section><div class="study-footer">${footer}</div></div>`;
  }

  function nextQuestionButton() {
    let label = '下一题';
    if (session.correcting) {
      if (session.feedback.correct && session.retries.length === 1) {
        label = session.index + 1 === session.tasks.length ? '查看结果' : '下一组';
      }
    } else if (currentTask().lastInGroup) {
      if (session.retries.length) label = '重练本组错题';
      else label = session.index + 1 === session.tasks.length ? '查看结果' : '下一组';
    }
    return `<button class="button primary reveal" data-action="advance">${label}</button>`;
  }

  function studyChoice(option, index, question, feedback) {
    const result = feedback ? option.correct ? ' is-correct' : feedback.choice === index ? ' is-wrong' : '' : '';
    const language = question.type === 'word' ? 'en' : 'zh-CN';
    return `<button class="choice-button${result}" data-action="choice" data-index="${index}" ${feedback ? 'disabled' : ''}><span class="choice-number">${index + 1}</span><span lang="${language}">${safe(option.label)}</span>${feedback && option.correct ? '<span class="choice-feedback">正确答案</span>' : ''}</button>`;
  }

  function renderQuiz(card, question) {
    const {word} = card;
    const feedback = session.feedback;
    const audio = question.type === 'audio';
    const review = session.mode === 'review';
    const wordPrompt = `<div class="flash-word" lang="en">${safe(word[0])}</div>`;
    let prompt = wordPrompt;
    if (question.type === 'word' && !feedback) prompt = `<p class="study-prompt">${safe(question.clue)}</p>`;
    if (audio && !feedback) prompt = `<div class="listen-prompt"><button class="button primary" data-action="study-sound">${richLabel('sound', '播放发音')}</button></div>`;
    const body = `<span class="card-kind">${practiceLabels[question.type]}</span>${prompt}<div class="choice-grid">${question.choices.map((option, index) => studyChoice(option, index, question, feedback)).join('')}</div>
      ${feedback ? `<p class="study-feedback ${feedback.correct ? 'correct' : ''}" role="status">${feedback.correct ? '答对了' : '这次没答对，本组再练'}</p>${answerDetail(word)}` : ''}`;
    const skipListening = audio && !session.correcting ? '<button class="button outline" data-action="listening-skip">跳过听力题</button>' : '';
    const footer = feedback ? nextQuestionButton() : `<div class="quiz-actions">${skipListening}<button class="text-button" data-action="choice-skip">不认识，查看答案</button></div><p class="keys">可用数字键选择</p>`;
    studyFrame(card, review ? reviewReasons[card.reason] : '选择练习', body, footer, {hideSound:!feedback && question.type !== 'meaning', extraClass:'quiz-card'});
    const focus = feedback ? '[data-action="advance"]' : audio ? '.listen-prompt button' : '.choice-button';
    main.querySelector(focus)?.focus({preventScroll:true});
  }

  function renderStudy() {
    const task = currentTask();
    if (!task) { renderSummary(); return; }
    const {card, type} = task;
    const {word} = card;
    const feedback = session.feedback;
    if (type !== 'spell') {
      session.question ??= practice.question(word, session.pool, type);
      renderQuiz(card, session.question);
      return;
    }
    const answer = feedback
      ? `<p class="study-feedback ${feedback.correct ? 'correct' : ''}" role="status">${feedback.correct ? '拼写正确' : '本组再练，正确拼写是'} <span lang="en">${safe(word[0])}</span></p>`
      : '<form class="spell-form" id="spell-form"><input id="spell-input" aria-label="输入英文单词" placeholder="输入英文单词" autocapitalize="none" autocomplete="off" spellcheck="false" lang="en" required><button class="button primary" type="submit">检查拼写</button></form>';
    const body = `<span class="card-kind">${practiceLabels.spell}</span><p class="study-prompt">${safe(practice.meaning(word))}</p>${answer}${feedback ? answerDetail(word) : ''}`;
    const footer = feedback ? nextQuestionButton() : '<button class="text-button" data-action="spell-skip">想不起来，查看答案</button>';
    studyFrame(card, session.mode === 'review' ? reviewReasons[card.reason] : '拼写练习', body, footer, {hideSound:!feedback});
    main.querySelector(feedback ? '[data-action="advance"]' : '#spell-input')?.focus({preventScroll:true});
  }

  function recordCompletedWord(card) {
    if (!isCurrentBookWord(card)) {
      go('library');
      alertUser('当前练习的词书已删除。');
      return false;
    }
    const now = Date.now();
    const day = dateKey(new Date(now));
    const key = itemKey(card.deckId, card.word);
    const review = session.mode === 'review';
    let alreadyReviewed = false;
    if (!changeState(next => {
      if (review && next.reviews[key]?.day >= day) { alreadyReviewed = true; return; }
      if (['smart', 'plan', 'extra', 'added'].includes(session.mode) && (next.daily[day]?.[key] & dailyReview.STUDY)) return;
      const interval = scheduleFor(card, next.records);
      const first = next.records[key]?.first ?? next.records[key]?.last ?? now;
      const word = belongsToBook(card, card.deckId) ? [card.word[0]] : card.word;
      const due = now + (interval.days ? interval.days * dayMs : 300000);
      next.records[key] = {deckId:card.deckId, word, stage:interval.stage, first, last:now, due};
      const log = next.daily[day] ??= {};
      log[key] = (log[key] || 0) | (review ? dailyReview.REVIEW : dailyReview.STUDY);
      if (review) next.reviews[key] = {day, failed:false, reason:card.reason};
    })) return false;
    if (alreadyReviewed) alertUser('这条单词今天已经复习过。');
    return true;
  }

  function answerSpelling(value) {
    const card = currentCard();
    if (!card || session.feedback) return;
    const canonical = input => input.trim().toLowerCase().replace(/\s+/gu, ' ').replace(/’/gu, "'");
    const correct = canonical(value) === canonical(card.word[0]);
    answer({correct});
  }

  function answerChoice(choice) {
    if (!session?.question || session.feedback) return;
    const correct = Boolean(session.question.choices[choice]?.correct);
    answer({choice, correct});
  }

  function answer(feedback) {
    const task = currentTask();
    if (feedback.correct) {
      if (!finishTask(task.card)) return;
    } else {
      session.wrong.add(task.card);
      if (!session.correcting) session.retries.push(task);
    }
    session.feedback = feedback;
    renderStudy();
  }

  function finishTask(card) {
    const remaining = session.remaining.get(card) - 1;
    if (remaining === 0 && session.mode !== 'spell' && !recordCompletedWord(card)) return false;
    session.remaining.set(card, remaining);
    return true;
  }

  function skipListening() {
    const task = currentTask();
    if (task?.type !== 'audio' || session.correcting || session.feedback) return;
    if (!finishTask(task.card)) return;
    window.speechSynthesis?.cancel();
    advance();
  }

  function advance() {
    const current = currentTask();
    if (!current) return;
    if (session.correcting) {
      const task = session.retries.shift();
      if (!session.feedback.correct) session.retries.push(task);
      session.correcting = session.retries.length > 0;
      if (!session.correcting) session.index++;
    } else if (current.lastInGroup && session.retries.length) {
      session.correcting = true;
    } else {
      session.index++;
    }
    session.feedback = null;
    session.question = undefined;
    renderStudy();
  }

  function renderSummary() {
    const {mode, id, queue, wrong} = session;
    const corrections = wrong.size ? ` · 重练答对 ${number.format(wrong.size)} 词` : '';
    state = readState();
    const book = getBook(id) ?? activeBook();
    const nextNewWords = canContinueNewWords(book) ? continueNewWordsButton(book) : '';
    if (mode === 'spell') {
      main.innerHTML = `<div class="study"><div class="panel empty"><span class="deck-badge">${icon('check')}</span><h1>拼写练习完成</h1><p>首轮拼对 ${queue.length - wrong.size} 词${corrections}</p><div class="result-actions">${nextNewWords}<button class="button ${nextNewWords ? 'outline' : 'primary'}" data-action="exit">结束拼写</button></div></div></div>`;
      main.querySelector('.result-actions .primary')?.focus({preventScroll:true});
      return;
    }
    const {pending, missing, done} = todayReviews();
    const prompt = spellingPrompt(book, pending, nextNewWords);
    let heading, result, actions;
    if (mode === 'review') {
      const failures = done.filter(item => item.failed).length;
      heading = pending.length ? '完成本次复习' : '今日复习完成';
      result = `今天已复习 ${number.format(done.length)} 词，答对 ${number.format(done.length - failures)} 词。${wrong.size ? ` 本次重练答对 ${number.format(wrong.size)} 词。` : ''}${failures ? ` ${number.format(failures)} 个错词明天继续。` : ''}${missing.length ? `另有 ${number.format(missing.length)} 词待补中文释义。` : ''}`;
      actions = `<a class="button outline" href="#review">返回每日复习</a>
        ${pending.length ? '<button class="button primary" data-action="review">继续复习</button>' : '<a class="button primary" href="#home">返回今日学习</a>'}`;
    } else {
      const nextAction = mode === 'plan' ? 'plan-start' : 'start';
      const needsMoreStudy = id && !dailyLearningDone(book);
      const studyWords = book.words ?? window.wordLabDecks[book.id] ?? [];
      const nextStudy = !needsMoreStudy ? '' : studyWords.some(studyFilter(book.id, pending))
        ? `<button class="button primary" data-action="${nextAction}" data-id="${id}">继续今日学习</button>`
        : '<a class="button primary" href="#library">选择词书继续学习</a>';
      heading = '完成本次练习';
      result = `本次 ${queue.length} 词 · ${wrong.size ? '首轮全对' : '全部答对'} ${queue.length - wrong.size} 词${corrections}`;
      actions = `${mode === 'plan' ? `<a class="button outline" href="#plan/${id}">返回学习计划</a>` : '<button class="button outline" data-action="exit">结束练习</button>'}
        ${nextStudy}
        ${pending.length ? '<a class="button secondary" href="#review">去每日复习</a>' : ''}`;
    }
    main.innerHTML = `<div class="study"><div class="panel empty"><span class="deck-badge">${icon('check')}</span><h1>${heading}</h1><p>${result}</p>${prompt || `<div class="result-actions">${actions}${nextNewWords}</div>`}</div></div>`;
    main.querySelector('.result-actions .primary, .result-actions .outline')?.focus({preventScroll:true});
  }

  function openDialog(title, body) {
    dialog.innerHTML = `<div class="dialog-body"><div class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close" aria-label="关闭">${icon('cross')}</button></div>${body}</div>`;
    if (!dialog.open) {
      dialog.showModal();
    } else {
      const focus = dialog.querySelector('[autofocus], input:not([hidden]), textarea') ?? dialog.querySelector('.dialog-head button');
      focus?.focus({preventScroll:true});
    }
  }

  async function snapshot() {
    return backup.create(readState(), await bookStorage('getAll'));
  }

  async function mergeSnapshot(incoming) {
    const local = await snapshot();
    const result = backup.merge(local, incoming);
    const oldBooks = new Map(local.books.map(book => [book.id, JSON.stringify(book)]));
    const changedBooks = result.books.filter(book => oldBooks.get(book.id) !== JSON.stringify(book));
    await bookStorage('mergeMany', changedBooks);
    customBooks = (await bookStorage('getAll')).map(visibleBook);
    const saved = changeState(next => Object.assign(next, backup.merge({state:next, books:local.books}, incoming).state));
    if (changedBooks.length) announceBookChange();
    if (!saved) throw new Error('词书已保存，但浏览器空间不足，部分进度待恢复。请保留备份文件。');
  }

  function openBackup() {
    openDialog('备份与恢复', `<p class="dialog-copy">把自定义词书、学习进度、复习记录、生词本和计划一起保存成文件。恢复时会合并到当前浏览器。</p>
      <div class="backup-actions"><button class="button primary" data-action="backup-download">下载备份</button><button class="button outline" data-action="backup-select">选择备份文件</button></div>
      <input id="backup-file" type="file" accept="application/json,.json" hidden>
      <p id="backup-result" class="dialog-copy backup-status" role="status" hidden></p>
      <div id="backup-apply" class="dialog-actions" hidden><button type="button" class="button primary">合并到本机</button></div>`);
    const file = dialog.querySelector('#backup-file');
    const status = dialog.querySelector('#backup-result');
    const actions = dialog.querySelector('#backup-apply');
    const apply = actions.querySelector('button');
    let incoming = null;
    let request = 0;
    file.addEventListener('change', async () => {
      const selected = file.files[0];
      if (!selected) return;
      const selection = ++request;
      file.value = '';
      incoming = null;
      actions.hidden = true;
      status.hidden = false;
      status.textContent = '正在检查备份文件…';
      try {
        const parsed = backup.parse(JSON.parse(await selected.text()));
        if (!status.isConnected || selection !== request) return;
        incoming = parsed;
        status.textContent = `可恢复 ${number.format(parsed.books.length)} 本词书、${number.format(Object.keys(parsed.state.records).length)} 条学习记录和 ${number.format(Object.keys(parsed.state.plans).length)} 个计划。`;
        actions.hidden = false;
      } catch (error) {
        if (status.isConnected && selection === request) status.textContent = error instanceof SyntaxError ? '请选用词屿导出的 JSON 备份。' : error.message;
      }
    });
    apply.addEventListener('click', async () => {
      if (!incoming) return;
      apply.disabled = true;
      try {
        await mergeSnapshot(incoming);
        if (apply.isConnected && dialog.open) dialog.close();
        renderRoute();
        alertUser('已合并词书和学习记录');
      } catch (error) { status.textContent = error.message; apply.disabled = false; }
    });
  }

  async function downloadBackup(button) {
    button.disabled = true;
    try {
      const data = await snapshot();
      downloadJson(data, `词屿学习备份-${dateKey()}.json`);
      alertUser('学习备份已生成');
    } catch { alertUser('暂时无法读取本机学习记录。'); }
    finally { button.disabled = false; }
  }

  function downloadJson(data, filename, indent) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, indent)], {type:'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function downloadBook(id, button) {
    const book = getBook(id);
    if (!book) return;
    button.disabled = true;
    try {
      const personal = book.kind === 'personal';
      const stored = personal ? await bookStorage('get', id) : book;
      if (!stored) { alertUser('这本词书已删除。'); return; }
      const words = await bookWords(personal ? visibleBook(stored) : stored);
      const data = {name:stored.name, words};
      if (!personal) {
        const licenses = ['VOCABULARY-LICENSE.txt', 'ECDICT-LICENSE.txt'];
        data.licenses = await Promise.all(licenses.map(async file => {
          const response = await fetch(`data/${file}`);
          if (!response.ok) throw new Error('无法读取词书来源信息。');
          return response.text();
        }));
      }
      const filename = stored.name.replace(/[<>:"/\\|?*]/gu, '_').replace(/[. ]+$/u, '').slice(0, 110) || '词屿词书';
      downloadJson(data, `${filename}.json`, 2);
      alertUser('词书已生成，可用「导入词书」重新导入。');
    } catch { alertUser('暂时无法下载这本词书，请稍后再试。'); }
    finally { button.disabled = false; }
  }

  async function loadAccountService() {
    const configPath = 'firebase-config.js?v=6';
    const accountPath = 'account.js?v=18';
    await Promise.all([
      window.wordLabFirebaseConfig || loadScript(configPath),
      window.wordLabAccount || loadScript(accountPath)
    ]);
    if (!window.wordLabFirebaseConfig) scripts.delete(configPath);
    if (!window.wordLabAccount) scripts.delete(accountPath);
    if (!window.wordLabFirebaseConfig || !window.wordLabAccount) throw new Error('账号服务暂时无法连接。');
    return window.wordLabAccount;
  }

  async function openAccount(mode = 'login', notice = '', email = '') {
    openDialog('邮箱账号', '<p class="dialog-copy" id="account-loading" role="status">正在连接账号服务…</p>');
    const loading = dialog.querySelector('#account-loading');
    try {
      const account = await loadAccountService();
      const user = await account.user();
      if (!dialog.open || !loading.isConnected) return;
      accountButton.textContent = user ? '我的账号' : '邮箱登录';
      if (!user) {
        const title = {login:'邮箱登录', register:'注册账号', reset:'重置密码'}[mode];
        const password = mode === 'reset' ? '' : `<label class="field">密码<input name="password" type="password" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}" ${mode === 'register' ? 'minlength="6"' : ''} required></label>`;
        openDialog(title, `<p class="dialog-copy">用邮箱跨设备访问词书与进度。也可以继续在本机背词。</p>
          <form id="account-form" data-mode="${mode}"><label class="field">邮箱<input name="email" type="email" autocomplete="email" value="${safe(email)}" required></label>${password}
          <div class="account-actions"><button class="button primary" type="submit">${mode === 'reset' ? '发送重置邮件' : title}</button>
          ${mode === 'login' ? '<button class="text-button" type="button" data-action="account-register">注册账号</button><button class="text-button" type="button" data-action="account-reset">忘记密码</button>' : '<button class="text-button" type="button" data-action="account">返回登录</button>'}</div></form>
          <p id="account-feedback" class="account-feedback" role="status">${safe(notice)}</p>
          <a class="account-email-link" href="email-action.html">邮件链接打不开？</a>`);
        return;
      }
      openDialog('我的账号', `<p class="account-email">${safe(user.email)}</p><p class="dialog-copy">${user.emailVerified ? '已验证邮箱。点击同步，将本机词书和进度与你账号里的记录合并。' : '请先打开验证邮件。完成后回来查看验证状态。'}</p>
        <div class="account-actions">${user.emailVerified ? '<button class="button primary" data-action="account-sync">合并并同步</button>' : '<button class="button primary" data-action="account-refresh">查看验证状态</button><button class="text-button" data-action="account-resend">重发验证邮件</button>'}
        <button class="button outline" data-action="account-logout">退出登录</button></div><p id="account-feedback" class="account-feedback" role="status">${safe(notice)}</p>
        ${user.emailVerified ? '<div class="backup-actions" id="account-backup" hidden><button class="button outline" type="button" data-action="backup-download">下载本机备份</button></div>' : ''}
        ${user.emailVerified ? '' : '<a class="account-email-link" href="email-action.html">邮件链接打不开？</a>'}`);
    } catch (error) {
      if (!dialog.open || !loading.isConnected) return;
      const message = window.wordLabAccount?.message(error) || '账号服务暂时无法连接。';
      openDialog('邮箱账号', `<p class="dialog-copy" role="status">${safe(message)}</p><button class="button primary" id="account-retry">重试连接</button>`);
      const retry = dialog.querySelector('#account-retry');
      retry.addEventListener('click', () => openAccount(mode, notice, email), {once:true});
      retry.focus();
    }
  }

  async function accountOperation(action, controls, email = '', password = '') {
    const account = window.wordLabAccount;
    const feedback = dialog.querySelector('#account-feedback');
    if (!feedback || feedback.getAttribute('aria-busy') === 'true') return;
    const backupButton = dialog.querySelector('#account-backup');
    if (backupButton) backupButton.hidden = action !== 'sync';
    for (const control of controls) control.disabled = true;
    feedback.setAttribute('aria-busy', 'true');
    feedback.textContent = action === 'sync' ? '正在合并并同步记录…' : '正在处理…';
    let notice = '';
    try {
      switch (action) {
        case 'login': await account.logIn(email, password); break;
        case 'register': await account.register(email, password); notice = '验证邮件已发送。'; break;
        case 'reset': await account.reset(email); notice = '如果邮箱已注册，你会收到重置邮件。'; break;
        case 'resend': await account.resend(); notice = '已重新发送验证邮件。'; break;
        case 'refresh': await account.refresh(); break;
        case 'logout': await account.logOut(); notice = '已退出登录。'; break;
        case 'sync': {
          const user = await account.user();
          const merged = await account.sync(backup.parse(await snapshot()), user?.uid);
          if ((await account.user())?.uid !== user.uid) throw new Error('账号已切换，本机记录仍可继续使用。');
          await mergeSnapshot(merged);
          if (!session) renderRoute();
          notice = '词书和学习进度已同步。';
          break;
        }
      }
      if (dialog.open && feedback.isConnected) await openAccount(action === 'reset' ? 'reset' : 'login', notice, email);
    } catch (error) {
      if (feedback.isConnected) {
        const message = account.message(error, action);
        if (action === 'register' && (await account.user().catch(() => null))) await openAccount('login', message);
        else feedback.textContent = message;
      }
    } finally {
      if (feedback.isConnected) feedback.removeAttribute('aria-busy');
      for (const control of controls) if (control.isConnected) control.disabled = false;
    }
  }

  function openImport(repairId) {
    const repairing = getBook(repairId);
    if (repairId && repairing?.kind !== 'personal') return;
    imported = null;
    importRequest++;
    const instructions = repairing ? `选择「${safe(repairing.name)}」的修正版词书或原 Word 文件。预览后可更新这本词书，保留相同单词的学习记录、收藏和计划。`
      : '像在 Word 里记笔记一样写。单词、词性和释义可以写在同一行，也可以分开写。只写英文也行。';
    openDialog(repairing ? '修复这本词书' : '导入自己的词书', `<form id="import-form" data-repair-id="${safe(repairId ?? '')}"><p class="dialog-copy">${instructions}</p>
      <input id="book-file" type="file" accept=".docx,.doc,.txt,.xlsx,.csv,.tsv,.json,.jsonl" hidden>
      <button type="button" class="dropzone" id="dropzone" data-action="choose-file">${icon('upload')}<strong id="file-label">上传 Word 或 TXT</strong><small>选择文件，或直接拖进来</small></button>
      <label class="field">或直接粘贴笔记<textarea id="book-paste" rows="4" maxlength="200000" spellcheck="false" placeholder="agenda n. 议程；日程表&#10;seek to&#10;追求；试图&#10;thoughtful"></textarea></label>
      ${repairing ? '' : '<label class="field">词书名称（选填）<input id="book-name" maxlength="60" placeholder="我的词书"></label>'}
      <div class="error" id="import-error" role="status" hidden></div><div class="import-preview" id="import-preview" aria-live="polite" hidden></div>
      <div class="dialog-actions"><button type="button" class="button outline" data-action="close">取消</button><button id="save-book" type="submit" class="button primary" disabled>${repairing ? '修复这本词书' : '导入词书'}</button></div></form>`);
    const dropzone = document.querySelector('#dropzone');
    dropzone.addEventListener('dragover', event => { event.preventDefault(); dropzone.classList.add('dragging'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragging'));
    dropzone.addEventListener('drop', event => {
      event.preventDefault();
      dropzone.classList.remove('dragging');
      if (event.dataTransfer.files[0]) previewImport(event.dataTransfer.files[0]);
    });
    document.querySelector('#book-file').addEventListener('change', event => {
      if (event.target.files[0]) previewImport(event.target.files[0]);
      event.target.value = '';
    });
    document.querySelector('#book-paste').addEventListener('input', event => {
      clearTimeout(pasteTimeout);
      importRequest++;
      imported = null;
      document.querySelector('#save-book').disabled = true;
      document.querySelector('#import-error').hidden = true;
      document.querySelector('#import-preview').hidden = true;
      document.querySelector('#file-label').textContent = '上传 Word 或 TXT';
      const pasted = event.target.value.trim();
      if (!pasted) return;
      pasteTimeout = setTimeout(() => showImport(() => window.wordLabImport.readText(pasted)), 180);
    });
  }

  function openAddWords(id) {
    const book = getBook(id);
    if (book?.kind !== 'personal') return;
    openDialog('添加新词', `<form id="add-words-form"><p class="dialog-copy">添加到「${safe(book.name)}」。可以写一个词，也可以粘贴多行。只写英文时会尝试补充中文释义。</p>
      <label class="field">单词和释义<textarea name="words" rows="4" maxlength="200000" spellcheck="false" required autofocus placeholder="resilient 有韧性的&#10;in hindsight 事后看来"></textarea></label>
      <div class="error" id="add-words-error" role="status" hidden></div>
      <div class="dialog-actions"><button type="button" class="button outline" data-action="close">取消</button><button type="submit" class="button outline">添加</button><button type="submit" value="practice" class="button primary">添加并练习</button></div></form>`);
    const form = dialog.querySelector('#add-words-form');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const input = form.elements.words;
      const status = form.querySelector('#add-words-error');
      const buttons = [...form.querySelectorAll('[type="submit"]')];
      if (input.readOnly) return;
      input.readOnly = true;
      status.hidden = true;
      buttons.forEach(button => { button.disabled = true; });
      try {
        const result = window.wordLabImport.readText(input.value);
        await fillMeanings(result.words);
        if (!form.isConnected || !dialog.open) return;
        const saved = await bookStorage('appendWords', {id, entries:result.words});
        customBooks = customBooks.map(item => item.id === id ? visibleBook(saved.book) : item);
        announceBookChange();
        const message = saved.added ? `已添加 ${number.format(saved.added)} 个新词。` : '已合并到词书中的现有词条。';
        alertUser(message + (result.rejected ? `有 ${result.rejected} 条未能识别。` : ''));
        if (!form.isConnected || !dialog.open) return;
        dialog.close();
        if (view.kind === 'book' && view.id === id) renderBook(id);
        if (event.submitter?.value === 'practice') {
          start('added', id, null, new Set(result.words.map(word => word[0].toLowerCase())));
        }
      } catch (error) {
        status.textContent = error.message || '暂时无法添加单词，请稍后再试。';
        status.hidden = false;
      } finally {
        input.readOnly = false;
        buttons.forEach(button => { button.disabled = false; });
      }
    });
  }

  async function fillMeanings(words) {
    if (!words.some(word => !word[1])) return 0;
    const references = await referenceWords();
    let filled = 0;
    for (const word of words) {
      const reference = references.get(word[0].toLowerCase());
      if (!word[1] && reference?.[1]) {
        filled++;
        const details = withAnswerDetails(word, reference);
        word[1] = reference[1];
        for (let field = 2; field < word.length; field++) word[field] = details[field] ?? '';
      }
    }
    return filled;
  }

  function previewImport(file) {
    clearTimeout(pasteTimeout);
    document.querySelector('#book-paste').value = '';
    const name = document.querySelector('#book-name');
    if (name) name.value = file.name.replace(/\.[^.]+$/u, '').slice(0, 60);
    document.querySelector('#file-label').textContent = file.name;
    return showImport(() => window.wordLabImport.read(file, loadScript));
  }

  async function showImport(read) {
    const request = ++importRequest;
    imported = null;
    const preview = document.querySelector('#import-preview');
    const errorBox = document.querySelector('#import-error');
    const saveButton = document.querySelector('#save-book');
    preview.hidden = false;
    preview.textContent = '正在读取词书…';
    errorBox.hidden = true;
    saveButton.disabled = true;
    try {
      const result = await read();
      const filled = await fillMeanings(result.words);
      if (request !== importRequest || !dialog.open) return;
      imported = result.words;
      const missing = result.words.filter(word => !practice.definition(word)).length;
      const details = [`${number.format(imported.length)} 词可导入`, result.duplicates ? `合并 ${result.duplicates} 个重复词` : '', result.rejected ? `跳过 ${result.rejected} 条无法识别的记录` : '', filled ? `补全 ${filled} 条释义` : '', missing ? `${missing} 词暂无中文释义` : ''].filter(Boolean);
      preview.innerHTML = `<p>${details.join(' · ')}</p>${imported.slice(0, 3).map(word => `<div class="preview-note"><strong lang="en">${safe(word[0])}</strong>${word[1] ? `<div>${safe(word[1])}</div>` : ''}</div>`).join('')}`;
      saveButton.disabled = false;
    } catch (error) {
      if (request !== importRequest || !dialog.open) return;
      preview.hidden = true;
      errorBox.textContent = error instanceof SyntaxError ? '文件格式有误，可以直接粘贴其中的笔记。' : error.message || '无法读取该文件，可以直接粘贴其中的笔记。';
      errorBox.hidden = false;
    }
  }

  async function saveImportedBook() {
    if (!imported) return;
    const repairId = document.querySelector('#import-form').dataset.repairId;
    const repairing = getBook(repairId);
    const name = repairing?.name ?? (document.querySelector('#book-name')?.value.trim() || '我的词书');
    const errorBox = document.querySelector('#import-error');
    const button = document.querySelector('#save-book');
    if (button.disabled) return;
    if (repairId && !repairing) {
      errorBox.textContent = '这本词书已删除，请返回词书列表。';
      errorBox.hidden = false;
      return;
    }
    const id = repairing?.id ?? `custom-${crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
    const book = {id, name, icon:'book', category:'自定义词书', kind:'personal', count:imported.length, words:imported};
    if (repairing) book.repairedAt = Math.max(Date.now(), (repairing.repairedAt ?? 0) + 1);
    button.disabled = true;
    try {
      await bookStorage('put', book);
      if (repairing) customBooks = customBooks.map(item => item.id === id ? book : item);
      else customBooks.push(book);
      changeState(next => { next.active = id; });
      announceBookChange();
      if (button.isConnected && dialog.open) dialog.close();
      go(`book/${id}`);
      alertUser(repairing ? `已修复原词书，共 ${number.format(book.count)} 词` : `已导入 ${number.format(book.count)} 个单词`);
    } catch {
      errorBox.textContent = '保存失败。请检查浏览器存储空间或退出隐私浏览。';
      errorBox.hidden = false;
      button.disabled = false;
    }
  }

  function openHelp() {
    openDialog('词库来源与使用帮助', `<ul class="help-list"><li>每组最多 5 词，英语选中文和中文选英语各答一次，听力选做。可以在练习前关闭听力，或在遇到听力题时跳过。跳过的听力题不计入错词。答错的题在本组末尾重练，直到答对。发音由浏览器提供。</li><li>完成当天的学习和每日复习后，可以选择看中文拼写当天练过的词。</li><li>每日复习按本地日期安排。昨天背过的词进入今天的复习。未完成的复习会保留在待办。</li><li>上传 Word（.docx）、TXT 或直接粘贴单词笔记。词书、收藏、进度和计划保存在当前浏览器。</li><li>托福和 SAT 开源备考词表与例句来自 <a href="https://github.com/KyleBing/english-vocabulary/tree/731240a848dca14e2cf17510f384312b788863c1" target="_blank" rel="noopener">KyleBing/english-vocabulary</a>（<a href="data/VOCABULARY-LICENSE.txt" target="_blank" rel="noopener">BSD 许可</a>），释义结合 <a href="https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a" target="_blank" rel="noopener">ECDICT</a>（<a href="data/ECDICT-LICENSE.txt" target="_blank" rel="noopener">MIT 许可</a>）。</li><li>导入功能使用 <a href="vendor/fflate-LICENSE.txt" target="_blank" rel="noopener">fflate</a> 和 <a href="vendor/SheetJS-LICENSE.txt" target="_blank" rel="noopener">SheetJS Community Edition</a>。</li></ul>`);
  }

  function openGoal() {
    openDialog('设定每日目标', `<form id="goal-form"><p class="dialog-copy">按当天完成背词的不同词条计数。每日复习单独统计。</p><label class="field">每天练习多少词<select id="goal-value">${goalValues.map(value => `<option value="${value}"${state.goal === value ? ' selected' : ''}>${value} 词</option>`).join('')}</select></label><div class="dialog-actions"><button type="button" class="button outline" data-action="close">取消</button><button class="button primary" type="submit">保存目标</button></div></form>`);
  }

  function askDelete(id) {
    const book = getBook(id);
    if (book?.kind !== 'personal') return;
    openDialog('删除词书', `<p class="dialog-copy">删除「${safe(book.name)}」会同时移除它的学习记录和收藏。原文件仍在你的设备上。</p><div class="dialog-actions"><button class="button outline" data-action="close" autofocus>取消</button><button class="button primary" data-action="confirm-delete" data-id="${id}">删除词书</button></div>`);
  }

  async function deleteBook(id, button) {
    if (getBook(id)?.kind !== 'personal') return;
    button.disabled = true;
    try {
      await bookStorage('delete', id);
      customBooks = customBooks.filter(book => book.id !== id);
      changeState(next => {
        for (const collection of [next.records, next.bookmarks]) {
          for (const [key, item] of Object.entries(collection)) if (item.deckId === id) delete collection[key];
        }
        for (const key of Object.keys(next.reviews)) if (key.startsWith(`${id}:`)) delete next.reviews[key];
        for (const day of Object.values(next.daily)) {
          for (const key of Object.keys(day)) if (key.startsWith(`${id}:`)) delete day[key];
        }
        delete next.plans[id];
        if (next.planBook === id) next.planBook = null;
        if (next.active === id) next.active = 'toefl';
      });
      announceBookChange();
      if (dialog.open) dialog.close();
      go('library');
      alertUser('词书已删除');
    } catch { alertUser('暂时无法删除这本词书。'); button.disabled = false; }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (session && link?.hash && link.hash === location.hash) {
      event.preventDefault();
      renderRoute();
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    const {action, id, index} = button.dataset;
    switch (action) {
      case 'import': openImport(); break;
      case 'add-words': openAddWords(id); break;
      case 'download-book': downloadBook(id, button); break;
      case 'repair-book': openImport(id); break;
      case 'about': openHelp(); break;
      case 'backup': openBackup(); break;
      case 'backup-download': downloadBackup(button); break;
      case 'backup-select': dialog.querySelector('#backup-file')?.click(); break;
      case 'account': openAccount(); break;
      case 'account-register': openAccount('register'); break;
      case 'account-reset': openAccount('reset'); break;
      case 'account-resend': case 'account-refresh': case 'account-sync': case 'account-logout':
        accountOperation(action.slice(8), dialog.querySelectorAll('.account-actions button'));
        break;
      case 'goal': openGoal(); break;
      case 'close': dialog.close(); break;
      case 'choose-file': document.querySelector('#book-file').click(); break;
      case 'start': start('smart', id, button); break;
      case 'review': start('review', null, button); break;
      case 'spell-start': start('spell', id, button); break;
      case 'saved-start': start('saved', null, button); break;
      case 'exit': renderRoute(); break;
      case 'row-sound': if (view.pageItems?.[index]) speak(view.pageItems[index].word); break;
      case 'row-mark': toggleBookmark(view.pageItems?.[index], button); break;
      case 'study-sound': if (currentCard()) speak(currentCard().word); break;
      case 'study-mark': toggleBookmark(currentCard(), button); break;
      case 'prev': view.page--; renderWordResults(); break;
      case 'next': view.page++; renderWordResults(); break;
      case 'review-prev': view.page--; renderReview(); break;
      case 'review-next': view.page++; renderReview(); break;
      case 'plan-prev': view.planPage--; renderPlanOutput(); break;
      case 'plan-next': view.planPage++; renderPlanOutput(); break;
      case 'plan-start': start('plan', id, button); break;
      case 'choice': answerChoice(Number(index)); break;
      case 'choice-skip': answerChoice(-1); break;
      case 'listening-skip': skipListening(); break;
      case 'spell-skip': answerSpelling(''); break;
      case 'advance': advance(); break;
      case 'remove-book': askDelete(id); break;
      case 'confirm-delete': deleteBook(id, button); break;
    }
  });

  document.addEventListener('submit', event => {
    if (event.target.id === 'account-form') {
      event.preventDefault();
      const input = new FormData(event.target);
      accountOperation(event.target.dataset.mode, event.target.querySelectorAll('button'), String(input.get('email')).trim(), String(input.get('password') ?? ''));
    }
    if (event.target.id === 'import-form') { event.preventDefault(); saveImportedBook(); }
    if (event.target.id === 'spell-form') { event.preventDefault(); answerSpelling(document.querySelector('#spell-input').value); }
    if (event.target.id === 'plan-form') { event.preventDefault(); savePlan(); }
    if (event.target.id === 'goal-form') {
      event.preventDefault();
      const goal = Number(document.querySelector('#goal-value').value);
      if (goalValues.includes(goal) && changeState(next => { next.goal = goal; })) { dialog.close(); renderRoute(); }
    }
  });

  document.addEventListener('input', event => {
    if (event.target.id === 'word-search') { view.page = 0; renderWordResults(); }
    if (event.target.form?.id === 'plan-form' && event.target.id !== 'plan-book') {
      view.planDirty = true;
      view.planPage = 0;
      renderPlanOutput();
    }
  });

  document.addEventListener('change', event => {
    if (event.target.id === 'plan-book') go(`plan/${event.target.value}`);
    const input = event.target;
    if (input.matches('[data-listening]')) {
      try { localStorage.setItem(listeningKey, input.checked ? 'on' : 'off'); }
      catch {
        input.checked = includeListening();
        alertUser('无法保存听力设置。');
      }
    }
  });

  document.addEventListener('keydown', event => {
    if (!currentCard() || dialog.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest?.('input,textarea,select,[contenteditable],a')) return;
    if (session.question && !session.feedback && /^[1-4]$/u.test(event.key)) {
      event.preventDefault();
      main.querySelector(`[data-action="choice"][data-index="${Number(event.key) - 1}"]`)?.click();
      return;
    }
  });

  function refreshStoredView() {
    if (!view.kind) return;
    if (session) {
      const card = currentCard();
      const bookmark = main.querySelector('[data-action="study-mark"]');
      if (card && bookmark) showBookmarkState(bookmark, Boolean(state.bookmarks[itemKey(card.deckId, card.word)]));
      return;
    }
    if (dialog.open) { pendingViewRefresh = true; return; }
    pendingViewRefresh = false;
    if (view.kind === 'saved' || view.kind === 'book') {
      const currentSearch = main.querySelector('#word-search');
      const focused = currentSearch && document.activeElement === currentSearch;
      if (view.kind === 'saved') renderSaved();
      else renderBook(view.id);
      const search = main.querySelector('#word-search');
      if (!currentSearch || !search) return;
      search.value = currentSearch.value;
      if (view.kind === 'saved') renderWordResults();
      if (focused) {
        search.focus({preventScroll:true});
        search.setSelectionRange(currentSearch.selectionStart, currentSearch.selectionEnd);
      }
    } else if (view.kind === 'plan' && view.planDirty && getBook(view.id)) {
      const selector = main.querySelector('#plan-book');
      selector.innerHTML = allBooks().map(book => `<option value="${safe(book.id)}">${safe(book.name)}</option>`).join('');
      selector.value = view.id;
      renderPlanOutput();
    } else if (view.kind === 'review') {
      renderReview();
    } else {
      renderRoute();
    }
  }

  async function refreshBookStorage() {
    const request = ++booksRefresh;
    try {
      const books = await bookStorage('getAll');
      if (request !== booksRefresh) return;
      const previousBooks = new Map(customBooks.map(book => [book.id, book]));
      customBooks = books.map(visibleBook);
      state = readState();
      if (session && [...session.tasks.slice(session.index), ...session.retries].some(({card}) => {
        const book = getBook(card.deckId);
        return !isCurrentBookWord(card, book) || book.repairedAt !== previousBooks.get(card.deckId)?.repairedAt;
      })) {
        go('library');
        alertUser('当前练习的词书已在其他标签页更改，请重新开始。');
      } else {
        refreshStoredView();
      }
    } catch {}
  }

  dialog.addEventListener('close', () => {
    clearTimeout(pasteTimeout);
    importRequest++;
    imported = null;
    if (pendingViewRefresh) refreshStoredView();
  });
  window.addEventListener('hashchange', renderRoute);
  window.addEventListener('storage', event => {
    if (event.key === bookChangeKey) refreshBookStorage();
    if (event.key === listeningKey) {
      for (const input of main.querySelectorAll('[data-listening]')) input.checked = includeListening();
    }
    if (event.key === storageKey) {
      state = readState();
      refreshStoredView();
    }
  });
  function refreshDatedView() {
    if (session || dialog.open) return;
    if (view.date !== dateKey()) {
      if (view.kind === 'review') { state = readState(); renderReview(); }
      if (view.kind === 'plan') { state = readState(); renderPlanOutput(); }
    }
    if (view.kind === 'home' && !main.contains(document.activeElement)) { state = readState(); renderHome(); }
  }
  setInterval(refreshDatedView, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDatedView(); });

  document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
  (async () => {
    try { customBooks = (await bookStorage('getAll')).map(visibleBook); }
    catch { alertUser('暂时无法读取个人词书。'); }
    if (!state.reviewStarted) changeState(next => { next.reviewStarted ??= dateKey(); });
    renderRoute();
  })();
})();
