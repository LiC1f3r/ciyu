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
  const inlinePart = new RegExp(`(?<=[\\p{Script=Han}）)】；;])\\s*(?=${writtenPart}[\\s\\d\\p{Script=Han}【（(\\[])`, 'giu');
  const usageLabel = /^[（(【\[〈<〔]\s*(?:非正式|口(?:语)?|俚(?:语)?|俗语?|方言?|古(?:语|旧)?|旧(?:用法)?|罕见?|书面语?|诗|计(?:算机)?|数(?:学)?|法(?:律)?|医(?:学)?|生(?:物)?|化(?:学)?|物(?:理)?|经(?:济)?|音(?:乐)?|体(?:育)?|军(?:事)?|商(?:业)?|专(?:业)?)[）)】\]〉>〕]/u;
  const alternateUsage = /^用法[：:]|^搭配[：:]/u;
  const numberedSense = /(?:^|(?<=[\s\p{Script=Han})）]))\d{1,2}[.．、，)]\s*(?!\d)/gu;
  const senseToken = /(?:[（(][^（）()\n]*[）)]|\[[^\]\n]*\]|【[^】\n]*】|[^,;；\n])+/gu;
  const commonMeanings = window.wordLabCommonMeanings ?? new Map();
  const usageNotes = window.wordLabUsageNotes ?? new Map();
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

  function definitionLines(word) {
    return (word[1] || '').split('\n')
      .map(line => splitPronunciation(line).text)
      .flatMap(line => line.split(inlinePart))
      .filter(line => hasChinese.test(line) && !/^序号$/u.test(line));
  }

  function glosses(line) {
    return (line.replace(part, '').replace(numberedSense, '；').match(senseToken) ?? [])
      .map(text => text.replace(/^[：:，、。\s]+|[。\s]+$/gu, '')
        .replace(/[（(][^）)]*[）)]/gu, note => hasChinese.test(note) ? note : '').trim())
      .filter(text => hasChinese.test(text));
  }

  function key(text) {
    return text.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu, '');
  }

  function isUsageNote(text) { return usageLabel.test(text) || alternateUsage.test(text); }

  function definition(word) {
    const head = word[0].toLowerCase();
    const standard = commonMeanings.get(head);
    const notes = usageNotes.get(head) ?? '';
    const lines = definitionLines(word);
    const earlier = key([standard, notes].filter(Boolean).join(''));
    const basic = [], specialized = [];
    for (const line of lines) {
      const options = glosses(line);
      if (!options.length || options.every(option => earlier.includes(key(option.replace(usageLabel, ''))))) continue;
      (options.some(option => !isUsageNote(option)) ? basic : specialized).push(line);
    }
    return [...new Set([standard, ...basic, notes, ...specialized].filter(Boolean))].join('\n');
  }

  function hasCommonMeaning(word, minimum = 1) {
    if (commonMeanings.has(word[0].toLowerCase())) return true;
    const options = definitionLines(word).flatMap(glosses).filter(text => !isUsageNote(text));
    return new Set(options.map(key)).size >= minimum;
  }

  function meaning(word) {
    const preferred = commonMeanings.get(word[0].toLowerCase()) ?? '';
    const groups = definitionLines(word).map(glosses);
    const rows = groups.map(group => group.filter(text => !isUsageNote(text))).filter(group => group.length);
    // Include the first meaning from each part of speech before adding more from the same line.
    const candidates = [...glosses(preferred), ...rows.map(row => row[0]), ...rows.flatMap(row => row.slice(1))];
    const options = candidates.length ? candidates : groups.flat();
    const chosen = new Map();
    let length = 0;
    for (const option of options) {
      const signature = key(option);
      if (!signature || chosen.has(signature) || (chosen.size && length + option.length > 114)) continue;
      chosen.set(signature, option);
      length += option.length + 1;
      if (chosen.size === 6) break;
    }
    return [...chosen.values()].join('；');
  }

  function senses(word) {
    return definition(word).split('\n').flatMap(glosses)
      .flatMap(text => text.replace(/[（(][^）)]*[）)]|\[[^\]]*\]|【[^】]*】/gu, '').split(/[、，。]/u))
      .map(key).filter(fragment => hasChinese.test(fragment));
  }

  function optionsPool(words) {
    return words.flatMap(word => {
      const clue = meaning(word);
      return clue ? [{word:word[0], clue, signature:key(clue), senses:senses(word)}] : [];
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
    const correctSenses = new Set(senses(word));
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

  function tasks(cards, spelling = false, includeListening = true) {
    const types = spelling ? ['spell'] : choiceTypes.filter(type => includeListening || type !== 'audio');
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

  window.wordLabPractice = {splitPronunciation, splitPhoneticEntry, definition, hasCommonMeaning, meaning, optionsPool, question, tasks, groupSize, partNames, writtenPart};
})();
