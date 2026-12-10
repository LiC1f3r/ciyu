(() => {
  'use strict';

  const hasChinese = /\p{Script=Han}/u;
  const chinesePronunciationLabel = '[英美](?:式)?(?:音标|音)?';
  const englishPronunciationLabel = '(?:UK|US)';
  const pronunciationPattern = new RegExp(`^(?:(?:${chinesePronunciationLabel}|${englishPronunciationLabel})\\s*[:：]?\\s*)?(?:\\[([^\\]\\n]+)\\]|/([^/\\n]+)/)\\s*`, 'iu');
  // Inside a headword line, recognize uppercase UK/US so “ask us” remains a phrase.
  const pronunciationOpening = new RegExp(`(?:\\s+${englishPronunciationLabel}|${chinesePronunciationLabel})\\s*[:：]?\\s*(?=[\\[/])|[\\[/]`, 'u');
  const partNames = 'aadj|adj|adv|ad|prep|pron|conj|interj|int|det|num|aux|phr|art|abbr|v[.．]?[ti]|v|n|a|an|noun|verb|adjective|adverb|pronoun|preposition|conjunction|interjection|determiner|numeral';
  const writtenPart = `(?:${partNames}|article)[.．,，:：]`;
  const part = new RegExp(`^(?:${writtenPart}\\s*[/&]\\s*)*${writtenPart}\\s*(?:\\d+(?:[.．、，,:：)）]|\\s)\\s*)?`, 'iu');
  const choiceTypes = ['meaning', 'word', 'audio'];
  const groupSize = 5;

  function splitPronunciation(line) {
    let text = line.trim();
    let phonetic = '';
    for (let match = pronunciationPattern.exec(text); match; match = pronunciationPattern.exec(text)) {
      const sound = (match[1] ?? match[2]).trim();
      if (hasChinese.test(sound)) break;
      phonetic ||= sound;
      text = text.slice(match[0].length).replace(/^[:：]\s*/u, '');
    }
    return {text, phonetic};
  }

  function splitPhoneticEntry(line) {
    const start = line.search(pronunciationOpening);
    if (start <= 0) return null;
    const word = line.slice(0, start).trim();
    if (!/^[a-zà-ž][a-zà-ž\d\s’'-]*$/iu.test(word)) return null;
    const {text, phonetic} = splitPronunciation(line.slice(start));
    return phonetic ? {word, text, phonetic} : null;
  }

  function definition(word) {
    return (word[1] || '').split('\n')
      .map(line => splitPronunciation(line).text)
      .filter(line => hasChinese.test(line))
      .join('\n');
  }

  function meaning(word) {
    const line = definition(word).split('\n')[0].replace(part, '');
    return line.length > 126 ? `${line.slice(0, 125)}…` : line;
  }

  function key(text) {
    return text.toLowerCase().replace(/[\p{P}\s]/gu, '');
  }

  function senses(text) {
    return text.replace(/[（(][^）)]*[）)]|\[[^\]]*\]/gu, '')
      .split(/[、，,；;。\n]|\d+[.．、]/u)
      .map(fragment => key(fragment.replace(part, '')))
      .filter(fragment => hasChinese.test(fragment));
  }

  function optionsPool(words) {
    return words.flatMap(word => {
      const clue = meaning(word);
      return clue ? [{word:word[0], clue, signature:key(clue), senses:senses(definition(word))}] : [];
    });
  }

  function shuffle(items) {
    const mixed = [...items];
    for (let index = mixed.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [mixed[index], mixed[swap]] = [mixed[swap], mixed[index]];
    }
    return mixed;
  }

  function question(word, pool, type) {
    const clue = meaning(word);
    const target = type === 'word' ? word[0] : clue;
    const choices = [{label:target, correct:true}];
    const labels = new Set([key(target)]);
    const meanings = new Set([key(clue)]);
    const correctSenses = new Set(senses(definition(word)));
    const start = Math.floor(Math.random() * pool.length);
    for (let offset = 0; offset < pool.length && choices.length < 4; offset++) {
      const item = pool[(start + offset) % pool.length];
      const label = type === 'word' ? item.word : item.clue;
      const signature = key(label);
      if (item.word.toLowerCase() === word[0].toLowerCase() || labels.has(signature) || meanings.has(item.signature) ||
          item.senses.some(sense => correctSenses.has(sense))) continue;
      choices.push({label, correct:false});
      labels.add(signature);
      meanings.add(item.signature);
    }
    return {type, clue, choices:shuffle(choices)};
  }

  function tasks(cards, spelling = false) {
    const types = spelling ? ['spell'] : choiceTypes;
    const result = [];
    for (let start = 0; start < cards.length; start += groupSize) {
      const group = cards.slice(start, start + groupSize);
      const questions = group.flatMap(card => types.map(type => ({card, type})));
      const ordered = spelling ? questions : shuffle(questions);
      const remaining = new Map(group.map(card => [card, types.length]));
      ordered.forEach((question, index) => {
        const left = remaining.get(question.card) - 1;
        remaining.set(question.card, left);
        const step = index + 1;
        result.push({...question, groupNumber:Math.floor(start / groupSize) + 1,
          step, groupTotal:ordered.length, last:left === 0, lastInGroup:step === ordered.length});
      });
    }
    return result;
  }

  window.wordLabPractice = {splitPronunciation, splitPhoneticEntry, definition, meaning, optionsPool, question, tasks, partNames, writtenPart};
})();
