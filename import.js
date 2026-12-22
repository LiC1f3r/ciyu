(() => {
  'use strict';

  const aliases = [
    ['word', 'term', 'english', 'headword', '单词', '词汇', '英文', '英语', '词条', '英文单词'],
    ['meaning', 'definition', 'translation', 'translations', 'chinese', '释义', '中文', '意思', '词义', '翻译', '中文释义'],
    ['phonetic', 'pronunciation', 'ipa', 'us', '音标', '美式音标'],
    ['example', 'sentence', '例句', '英文例句'],
    ['exampletranslation', 'sentencetranslation', '例句翻译', '例句译文', '中文例句']
  ];
  const {splitPronunciation, splitPhoneticEntry, partNames, writtenPart} = window.wordLabPractice;
  const partOfSpeech = writtenPart;
  const startsWithPart = new RegExp(`^(?:${partOfSpeech}(?=[\\s\\d<\\p{Script=Han}：:，,、（(\\[\\/]|$)|(?!(?:ad|art|prep)\\b)(?:${partNames})\\s*(?=[\\p{Script=Han}：:]))`, 'iu');
  const partLabel = `(?:${partNames})[.:,]?(?:\\s*\\d+[.,、)]?)?`;
  const grammarHead = new RegExp(`^${partLabel}(?:(?:\\s*[/&,;+·、|]\\s*|\\s+)${partLabel})*$`, 'iu');
  const headAndPart = new RegExp(`^(.+?)\\s+(${partOfSpeech}.*)$`, 'iu');
  const joinedParts = new RegExp(`([\\p{Script=Han}；，。？！）】])\\s*(${partOfSpeech})`, 'gu');
  const hasChinese = /\p{Script=Han}/u;

  function isGrammarLabel(value, meaning = '') {
    const label = String(value ?? '').normalize('NFKC').trim().replace(/^[([【]\s*|\s*[)\]】]$/gu, '');
    if (/^(?:task|list)\s+\d+$/iu.test(label) && /(?:^|\n)序号\s*$/u.test(meaning)) return true;
    if (/^ad$/iu.test(label)) return !/(?:广告|公元|advertis)/iu.test(meaning);
    // The TOEFL entry also means a combination, independently of the grammar label.
    if (/^conjunction$/iu.test(label) && /联合|结合|同时发生/u.test(meaning)) return false;
    // Both “art” and “prep” are also English words in their own right.
    if (/^(?:art|prep)$/iu.test(label)) return /^(?:冠词|介词|article|preposition)[.。]?$/iu.test(meaning.trim());
    return grammarHead.test(label);
  }

  function textMeaning(value) {
    return value.trim().replace(joinedParts, '$1\n$2').replace(/^\.\s*/u, '');
  }

  function headerKey(value) {
    return String(value ?? '').trim().toLowerCase().replace(/[\s_\-()（）]/g, '');
  }

  function headerColumns(row) {
    const header = row.map(headerKey);
    const columns = aliases.map(names => header.findIndex(value => names.includes(value)));
    const headword = columns[0];
    if (headword < 0) return null;
    // A lone English label such as “word” can also be the first vocabulary entry.
    return hasChinese.test(header[headword]) || columns.slice(1).some(index => index >= 0) ? columns : null;
  }

  function rowsToEntries(rows) {
    const first = rows.findIndex(row => row.some(value => String(value ?? '').trim()));
    if (first < 0) return [];
    const columns = headerColumns(rows[first]);
    if (!columns) return rows.slice(first);
    return rows.slice(first + 1).map(row => columns.map(index => row[index]));
  }

  function parseDelimited(text, separator) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let index = 0; index < text.length; index++) {
      const character = text[index];
      if (character === '"' && (quoted || !field.trim())) {
        if (quoted && text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          if (!quoted) field = '';
          quoted = !quoted;
        }
      } else if (!quoted && character === separator) {
        row.push(field);
        field = '';
      } else if (!quoted && (character === '\r' || character === '\n')) {
        if (character === '\r' && text[index + 1] === '\n') index++;
        rows.push([...row, field]);
        row = [];
        field = '';
      } else {
        field += character;
      }
    }
    if (quoted) throw new Error('表格里有未闭合的英文双引号，请检查文件。');
    if (row.length || field) rows.push([...row, field]);
    return rows;
  }

  function lineEntry(line) {
    const value = line.trim();
    const phoneticEntry = splitPhoneticEntry(value);
    if (phoneticEntry) return [phoneticEntry.word, textMeaning(phoneticEntry.text), phoneticEntry.phonetic];
    const chineseAt = value.search(hasChinese);
    const head = chineseAt < 0 ? value : value.slice(0, chineseAt);
    const labelled = /(?:\t+|\s+[-–]\s+|\s*[：:｜|＝=—]\s*|[,，]\s*(?=(?:[\p{Script=Han}（(\[]|$)))/u.exec(head);
    const part = value.match(headAndPart);
    const partAt = part?.[1].length ?? Infinity;
    if (labelled && labelled.index <= partAt) return [value.slice(0, labelled.index), textMeaning(value.slice(labelled.index + labelled[0].length))];
    if (part && (chineseAt < 0 || partAt < chineseAt)) return [part[1], textMeaning(part[2])];
    const spaced = value.match(/^(.+?) {2,}(\S.*)$/u);
    if (spaced && (chineseAt < 0 || !hasChinese.test(spaced[1]))) return [spaced[1], textMeaning(spaced[2])];
    if (chineseAt > 0) {
      const start = value.match(/^([a-zà-ž][a-zà-ž0-9\s'’\-]*)(.*)$/iu);
      if (start) return [start[1].trim(), textMeaning(start[2])];
    }
    return [value];
  }

  function looseEntries(lines) {
    const entries = [];
    let current;
    for (const line of lines) {
      const text = line.trim()
        .replace(/^(?:[•●▪◦*]\s*|[-–]\s+|[（(]\s*\d+\s*[）)]\s*|\d+[.、)）．]\s*)/u, '')
        .replace(/^\*\*(.+?)\*\*/u, '$1').trim();
      if (!text) continue;
      if (/^(?:单词(?:表|本)?|词[汇书](?:表)?|生词(?:本|表)?|(?:unit|lesson|chapter|task|list)\s+\d+(?:\s*[-–—]\s*\d+)?(?:\s+.*)?)\s*[:：]?$/iu.test(text)) {
        current = undefined;
        continue;
      }
      if (/^\d+$/u.test(text)) { current = undefined; continue; }
      if (isGrammarLabel(text)) continue;
      const example = text.match(/^(?:英文例句|例句|example)\s*[:：]\s*(.+)$/iu);
      if (current && example) {
        current[3] = [current[3], example[1]].filter(Boolean).join('\n');
        continue;
      }
      const translation = text.match(/^(例句翻译|例句译文|中文例句|(?:example|sentence)\s*translation|译文)\s*[:：]\s*(.+)$/iu);
      if (current && translation && (translation[1] !== '译文' || current[3])) {
        current[4] = [current[4], translation[2]].filter(Boolean).join('\n');
        continue;
      }
      if (current) {
        const {text:meaning, phonetic} = splitPronunciation(text);
        if (phonetic) {
          current[2] ||= phonetic;
          if (meaning) current[1] = [current[1], textMeaning(meaning)].filter(Boolean).join('\n');
          continue;
        }
      }
      if (startsWithPart.test(text) || /^[\p{Script=Han}（(【\[]/u.test(text)) {
        if (current) current[1] = [current[1], textMeaning(text)].filter(Boolean).join('\n');
        continue;
      }
      const bareWords = text.split(/\s*[,，、;；]\s*/u);
      if (bareWords.length > 1 && bareWords.every(word => /^[a-zà-ž][a-zà-ž'’\- ]*$/iu.test(word))) {
        const listed = bareWords.filter(word => !isGrammarLabel(word)).map(word => [word]);
        entries.push(...listed);
        current = listed.at(-1) ?? current;
        continue;
      }
      const entry = lineEntry(text);
      if (isGrammarLabel(entry[0], entry[1])) continue;
      if (entry.length === 1 && /[!?。！？]/u.test(text)) {
        entries.push(null);
        current = undefined;
        continue;
      }
      current = entry[0] && /^[a-zà-ž]/iu.test(entry[0]) ? entry : undefined;
      entries.push(entry);
    }
    return entries;
  }

  function parseText(text, extension) {
    if (extension === 'tsv') return rowsToEntries(parseDelimited(text, '\t'));
    if (extension === 'csv') return rowsToEntries(parseDelimited(text, ','));
    const lines = text.split(/\r\n?|\n/u);
    const first = lines.find(value => value.trim()) ?? '';
    const separator = first.includes('\t') ? '\t' : ',';
    const firstField = first.split(separator)[0].replace(/^"|"$/gu, '');
    if (first.includes(separator) && aliases[0].includes(headerKey(firstField)) &&
        headerColumns(parseDelimited(first, separator)[0] ?? [])) {
      return rowsToEntries(parseDelimited(text, separator));
    }
    return looseEntries(lines);
  }

  async function readDocx(bytes, loadScript) {
    if (!window.fflate) await loadScript('vendor/fflate-0.8.3.js');
    const part = 'word/document.xml';
    const limit = 12 * 1024 * 1024;
    let contents;
    try {
      const entries = window.fflate.unzipSync(new Uint8Array(bytes), {
        filter: file => file.name === part && file.originalSize <= limit
      });
      contents = entries[part];
    } catch {
      throw new Error('无法读取 Word 文档。请确认文件可以打开，并保存为 .docx。');
    }
    if (!contents?.length || contents.length > limit) throw new Error('Word 文档没有可读取的正文，或正文过长。');
    const xml = decode(contents);
    if (/<!DOCTYPE/iu.test(xml)) throw new Error('无法读取此 Word 文档的正文格式。');
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    const namespace = document.documentElement.namespaceURI;
    const body = document.getElementsByTagNameNS(namespace, 'body')[0];
    if (!body || document.getElementsByTagName('parsererror').length) throw new Error('无法读取此 Word 文档的正文格式。');

    function paragraphText(paragraph) {
      const container = document.createTreeWalker(paragraph, 1, {
        acceptNode: node => node.namespaceURI === namespace && ['del', 'moveFrom', 'p'].includes(node.localName) ? 2 : 1
      });
      const fragments = [];
      while (container.nextNode()) {
        const node = container.currentNode;
        if (node.namespaceURI !== namespace) continue;
        if (node.localName === 't') fragments.push(node.textContent);
        if (['br', 'cr'].includes(node.localName)) fragments.push('\n');
        if (node.localName === 'tab') fragments.push('\t');
        if (node.localName === 'noBreakHyphen') fragments.push('-');
      }
      return fragments.join('');
    }

    function children(parent, name) {
      return Array.from(parent.children).filter(child => child.namespaceURI === namespace && (!name || child.localName === name));
    }

    function readTable(table) {
      const rows = children(table, 'tr').map(row => children(row, 'tc').map(cell =>
        children(cell, 'p').map(paragraphText).filter(text => text.trim()).join('\n')));
      const first = rows.findIndex(row => row.some(value => value.trim()));
      if (first < 0 || !headerColumns(rows[first])) return null;
      const header = rows[first].map(headerKey);
      const heads = header.flatMap((value, index) => aliases[0].includes(value) ? [index] : []);
      if (heads.length === 1) return rowsToEntries(rows);
      return rows.slice(first + 1).flatMap(row => heads.map((head, index) => {
        const end = heads[index + 1] ?? header.length;
        return [row[head], ...aliases.slice(1).map(names => row[header.findIndex((value, column) =>
          column > head && column < end && names.includes(value))])];
      }));
    }

    const entries = [], lines = [];
    function flush() {
      entries.push(...looseEntries(lines));
      lines.length = 0;
    }
    function readBlocks(parent) {
      for (const node of children(parent)) {
        if (node.localName === 'p') {
          const properties = children(node, 'pPr')[0];
          const style = properties?.getElementsByTagNameNS(namespace, 'pStyle')[0]?.getAttributeNS(namespace, 'val') ?? '';
          const outline = properties?.getElementsByTagNameNS(namespace, 'outlineLvl')[0];
          if (/^(?:heading\d*|title|subtitle)$/iu.test(style) || (outline && Number(outline.getAttributeNS(namespace, 'val')) < 9)) {
            flush();
          } else {
            lines.push(...paragraphText(node).split(/\r\n?|\n/u));
          }
        } else {
          const tableEntries = node.localName === 'tbl' ? readTable(node) : null;
          if (tableEntries) {
            flush();
            entries.push(...tableEntries);
          } else {
            readBlocks(node);
          }
        }
      }
    }
    readBlocks(body);
    flush();
    return entries;
  }

  function unpackJson(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return [];
    if (data.format === 'ciyu-study-backup') throw new Error('这是词屿的备份文件，请在「备份与恢复」中打开。');
    for (const key of ['words', 'entries', 'vocabulary', 'items', 'data']) {
      if (Array.isArray(data[key])) return data[key];
    }
    if (normalize(data)) return [data];
    return Object.entries(data).map(([word, definition]) => [word, typeof definition === 'string' ? definition : '']);
  }

  function flatten(value) {
    if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
    if (Array.isArray(value)) return value.map(flatten).filter(Boolean).join('\n');
    if (value && typeof value === 'object') {
      const definition = flatten(value.translation ?? value.definition ?? value.meaning ?? value.sentence);
      return definition && value.type ? `${String(value.type).replace(/\.$/u, '')}. ${definition}` : definition;
    }
    return '';
  }

  function normalize(entry) {
    let columns = entry;
    if (typeof entry === 'string') columns = lineEntry(entry);
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const fields = Object.fromEntries(Object.entries(entry).map(([key, value]) => [headerKey(key), value]));
      columns = aliases.map(names => names.map(key => fields[key]).find(value => value != null));
      const sample = entry.sentences?.[0];
      if (!columns[3] && sample?.sentence) {
        columns[3] = sample.sentence;
        columns[4] = sample.translation;
      }
    }
    if (!Array.isArray(columns)) return null;
    const word = flatten(columns[0]).replace(/\s+/gu, ' ');
    const meaning = flatten(columns[1]);
    if (isGrammarLabel(word, meaning) || word.length > 110 || !/^[a-zà-ž][a-zà-ž0-9\s'’.,/()&+\-–]+$|^[a-zà-ž]$/iu.test(word)) return null;
    const sound = flatten(columns[2]);
    let phonetic = splitPronunciation(sound).phonetic || sound.replace(/^[/\[]|[/\]]$/gu, '');
    const definition = meaning.split('\n').map(line => {
      const info = splitPronunciation(line);
      phonetic ||= info.phonetic;
      return info.text;
    }).filter(Boolean).join('\n');
    return [word, definition.slice(0, 2600), phonetic.slice(0, 150),
      flatten(columns[3]).slice(0, 1000), flatten(columns[4]).slice(0, 1000)];
  }

  function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch { return new TextDecoder('gb18030').decode(bytes); }
  }

  async function fileEntries(file, extension, loadScript) {
    if (extension === 'doc') throw new Error('请将 Word 文件另存为 .docx，再导入。');
    if (!['docx', 'xlsx', 'csv', 'tsv', 'txt', 'json', 'jsonl'].includes(extension)) {
      throw new Error('请选择 Word（.docx）、TXT、XLSX、CSV、TSV、JSON 或 JSONL 文件。');
    }
    if (file.size > 10 * 1024 * 1024) throw new Error('单个词书文件最多 10 MB，请先按章节拆分。');
    const bytes = await file.arrayBuffer();
    if (extension === 'docx') return readDocx(bytes, loadScript);
    if (extension === 'xlsx') {
      if (!window.XLSX) await loadScript('vendor/xlsx.mini.min.js');
      const book = window.XLSX.read(bytes, {sheetRows:20002});
      return book.SheetNames.flatMap(name => rowsToEntries(window.XLSX.utils.sheet_to_json(book.Sheets[name], {header:1, raw:false})));
    }
    const text = decode(new Uint8Array(bytes));
    if (extension === 'json') return unpackJson(JSON.parse(text));
    if (extension === 'jsonl') return text.split(/\r?\n/u).filter(line => line.trim()).flatMap(line => unpackJson(JSON.parse(line)));
    return parseText(text, extension);
  }

  function prepareEntries(rows) {
    const unique = new Map();
    let rejected = 0, duplicates = 0;
    for (const entry of rows) {
      if (Array.isArray(entry) && !entry.some(value => flatten(value))) continue;
      const word = normalize(entry);
      if (!word) { rejected++; continue; }
      const key = word[0].toLowerCase();
      if (unique.has(key)) {
        duplicates++;
        const previous = unique.get(key);
        const merged = previous.map((value, index) => value || word[index]);
        if (previous[1] && word[1]) {
          merged[1] = [...new Set(`${previous[1]}\n${word[1]}`.split('\n'))].join('\n').slice(0, 2600);
        }
        if (previous[3] !== word[3]) merged[4] = (previous[3] ? previous : word)[4];
        unique.set(key, merged);
      } else {
        unique.set(key, word);
      }
    }
    if (!unique.size) throw new Error('没有识别到英文词条。可以尝试分行写，例如「agenda n. 议程」。');
    if (unique.size > 20000) throw new Error('每本词书最多 20,000 个词条，请先分成几本。');
    return {words:[...unique.values()], rejected, duplicates};
  }

  async function read(file, loadScript) {
    const extension = file.name.split('.').pop().toLowerCase();
    return prepareEntries(await fileEntries(file, extension, loadScript));
  }

  function readText(text) {
    return prepareEntries(looseEntries(text.split(/\r\n?|\n/u)));
  }

  window.wordLabImport = {read, readText, isGrammarLabel};
})();
