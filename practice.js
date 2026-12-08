(() => {
  'use strict';

  const illustrations = new Map([
    ['glacier','群山间的冰川'], ['volcano','喷出熔岩的火山'], ['telescope','夜空下的望远镜'], ['microscope','实验室里的显微镜'],
    ['compass','地图上的指南针'], ['pyramid','沙漠中的金字塔'], ['drought','干旱开裂的土地'], ['fossil','岩石中的化石'],
    ['hurricane','海洋上的飓风'], ['mammoth','长着弯曲象牙的猛犸象'], ['avalanche','从山坡涌下的雪崩'], ['comet','拖着亮尾的彗星'],
    ['coral','海中的珊瑚'], ['mushroom','林地里的蘑菇'], ['butterfly','叶子上的蝴蝶'], ['planet','带光环的行星']
  ].map(([word, description], index) => [word, {index, description}]));

  function shuffle(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
    }
    return shuffled;
  }

  function forWord(word) { return illustrations.get(word[0].toLowerCase()); }

  function meaning(word) {
    const line = (word[1] || '').split('\n').find(text => /\p{L}/u.test(text));
    if (!line) return '';
    const clean = line.trim().replace(/^(?:adj|adv|prep|pron|conj|vt|vi|v|n|a)\.\s*/iu, '');
    return clean.length > 126 ? `${clean.slice(0, 125)}…` : clean;
  }

  function optionsFor(word, pool, type) {
    const clue = type === 'meaning' ? meaning : item => item[0];
    const shown = clue(word);
    if (!shown) return null;
    const key = text => text.toLowerCase().replace(/[\p{P}\s]/gu, '');
    const choices = [{label:shown, correct:true}];
    const used = new Set([key(shown)]);
    const seenMeanings = new Set([key(meaning(word))]);
    for (const item of shuffle(pool)) {
      const label = clue(item);
      const signature = key(meaning(item));
      if (!label || !signature || used.has(key(label)) || seenMeanings.has(signature) || item[0].toLowerCase() === word[0].toLowerCase()) continue;
      choices.push({label, correct:false});
      used.add(key(label));
      seenMeanings.add(signature);
      if (choices.length === 4) break;
    }
    return choices.length > 1 ? {type, choices:shuffle(choices)} : null;
  }

  function question(word, pool, index, mode) {
    const picture = forWord(word);
    if (picture && mode !== 'listen') {
      const other = shuffle([...illustrations.values()].filter(photo => photo !== picture)).slice(0, 3);
      return {type:'image', choices:shuffle([picture,...other].map(photo => ({photo, correct:photo === picture})))};
    }
    if (!meaning(word) && mode !== 'listen') return null;
    return optionsFor(word, pool, mode === 'listen' ? 'audio' : ['meaning', 'word', 'audio'][index % 3]);
  }

  window.wordLabPractice = {forWord, question, shuffle};
})();
