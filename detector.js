// Slop detection engine. Shared by the content script and the popup.
// Rules are based on Wikipedia's "Signs of AI writing" field guide.
// Each rule says *why* it is flagged, so the user learns instead of just seeing red.

(function (root) {
  const A = "['’]"; // straight or curly apostrophe

  const words = (list) => new RegExp(`\\b(?:${list.join('|')})\\b`, 'gi');

  const RULES = [
    {
      id: 'vocab',
      label: 'AI vocabulary',
      why: 'Words chatbots use far more often than people do. Swap for something plainer.',
      weight: 2,
      re: words([
        'delv(?:e|es|ed|ing)', 'tapestry', 'testament', 'underscor(?:e|es|ed|ing)', 'pivotal',
        'realms?', 'intricate', 'intricacies', 'meticulous(?:ly)?', 'showcas(?:e|es|ed|ing)',
        'foster(?:s|ed|ing)?', 'garner(?:s|ed|ing)?', 'boasts?', 'vibrant', 'enduring', 'interplay',
        'bolster(?:s|ed|ing)?', 'embark(?:s|ed|ing)?', 'unwavering', 'commendable', 'multifaceted',
        'paramount', 'plethora', 'myriad', 'seamless(?:ly)?', 'elevat(?:e|es|ed|ing)',
        'unlock(?:s|ed|ing)?', 'unleash(?:es|ed|ing)?', 'harness(?:es|ed|ing)?', 'game[- ]?changer',
        'ever[- ](?:evolving|changing)', 'fast[- ]paced', 'cutting[- ]edge', 'groundbreaking',
        'transformative', 'holistic', 'synerg(?:y|ies)', 'resonat(?:e|es|ed|ing)',
        'leverag(?:e|es|ed|ing)', 'landscape', 'crucial', 'invaluable', 'nestled', 'beacon',
        'empower(?:s|ed|ing|ment)?', 'spearhead(?:s|ed|ing)?', 'streamlin(?:e|es|ed|ing)',
        'robust', 'navigat(?:e|es|ing)', 'journey', 'thrilled', 'humbled',
      ]),
    },
    {
      id: 'parallel',
      label: '"Not X, it’s Y"',
      why: 'Negative parallelism. The single most recognisable AI rhythm. Just say the Y part.',
      weight: 4,
      re: new RegExp(
        [
          // "It's not X. It's Y" / "This isn't X, it's Y"
          `(?:\\b(?:it${A}s|that${A}s|this${A}s|is|are|was|were|it|this|that)\\s+not|\\b(?:isn|aren|wasn|weren)${A}t)\\s+(?:just\\s+|only\\s+|merely\\s+|about\\s+)*[^.!?\\n]{1,60}?[.,;:—–-]+\\s*(?:(?:it|this|that|they|we|you)(?:${A}s| is| was|${A}re| are)|but)\\b`,
          // "not just X, but Y" / "not only X but also Y"
          `\\bnot (?:just|only|merely) [^.!?\\n]{1,60}?\\bbut(?: also)?\\b`,
          // "more than just"
          `\\bmore than just\\b`,
        ].join('|'),
        'gi'
      ),
    },
    {
      id: 'nonono',
      label: '"No X. No Y. Just Z."',
      why: 'Staccato fragment lists read as generated hype copy.',
      weight: 3,
      re: /\bNo [^.!?\n]{1,30}[.,] No [^.!?\n]{1,30}[.,]\s*(?:Just|Only|Pure)\b[^.!?\n]{0,30}/gi,
    },
    {
      id: 'reveal',
      label: 'Question → punchline',
      why: 'Asking a rhetorical question and answering it straight away ("...? That’s the real X") is a stock AI hook. Just state the point.',
      weight: 3,
      re: new RegExp(
        [
          // "...come back? that's the real challenge"
          `\\?\\s*(?:that|this|it|here|which)(?:${A}s| is)\\b[^.!?\\n]{0,50}`,
          // "The result? / The truth? / The catch?"
          `(?<=^|[.!?]\\s+|\\n\\s*)(?:the|and the|my) (?:result|truth|catch|kicker|lesson|answer|secret|best part|problem|twist|reason|difference|outcome)\\?`,
          // "that's the real/true/actual X"
          `\\b(?:that|this|it)${A}s the (?:real|true|actual|hidden|secret) [a-z]+(?: [a-z]+)?`,
          // "Here's what nobody tells you"
          `\\b(?:here${A}s )?what (?:nobody|no one) (?:tells you|talks about)\\b`,
        ].join('|'),
        'gim'
      ),
    },
    {
      id: 'themore',
      label: '"The more X, the more Y"',
      why: 'A neat symmetrical sentence shape that generated text reaches for constantly.',
      weight: 2,
      re: /\bthe (?:more|less|better|harder|longer|bigger|deeper|faster)\b[^.!?\n]{1,60}?,\s*the (?:more|less|better|harder|longer|bigger|deeper|faster)\b/gi,
    },
    {
      id: 'triple',
      label: 'Rule of three',
      why: 'Three parallel "-ing" phrases in a row ("figuring out..., getting..., and convincing...") is a rhythm AI overuses. Pick the one that matters.',
      weight: 2.5,
      re: /\b[a-z]+ing\b[^,.!?\n]{0,45},\s*(?:and\s+)?[a-z]+ing\b[^,.!?\n]{0,45},?\s*(?:and|or)\s+[a-z]+ing\b[^,.!?\n]{0,45}/gi,
    },
    {
      id: 'emdash',
      label: 'Em dash overload',
      why: 'One em dash is fine. Several in one post is a classic ChatGPT tell. Use commas, full stops or brackets.',
      weight: 1.5,
      minCount: 2,
      re: /—|\s--\s/g,
    },
    {
      id: 'wrapup',
      label: 'Essay-style wrap-up',
      why: 'Social posts don’t need a school-essay conclusion. End on your actual point.',
      weight: 3,
      re: new RegExp(
        `(?<=^|[.!?]\\s+|\\n\\s*)(?:Overall|Ultimately|In essence|All in all|To sum (?:it )?up|In short)\\b|\\b(?:In conclusion|In summary|At the end of the day|The bottom line(?: is)?|Key takeaways?)\\b`,
        'gim'
      ),
    },
    {
      id: 'signpost',
      label: 'Filler signposting',
      why: 'Announces a point instead of making it. Delete the phrase and the sentence usually gets better.',
      weight: 2.5,
      re: new RegExp(
        [
          `\\bit${A}?s (?:important|worth|crucial|essential) to (?:note|remember|mention|understand)\\b`,
          `\\bit is (?:important|worth|crucial|essential) to (?:note|remember|mention|understand)\\b`,
          `\\b(?:it${A}s|it is) worth noting\\b`,
          `\\bplays? an? (?:crucial|pivotal|vital|key|significant|important) role\\b`,
          `\\b(?:serves|stands) as an? (?:testament|reminder|beacon|example)\\b`,
          `\\bin today${A}s (?:fast[- ]paced |digital |ever[- ]changing |modern |rapidly evolving )*(?:world|landscape|age|era)\\b`,
          `\\bin an (?:era|age) (?:of|where)\\b`,
          `\\bin a world where\\b`,
          `\\blet${A}s (?:dive|delve|unpack|break (?:it|this) down)\\b`,
          `\\bhere${A}s (?:the thing|the kicker|the truth|why|what|how)\\b`,
          `\\blet that sink in\\b`,
          `\\bread that again\\b`,
          `\\b(?:unlock|unleash) (?:the|your|their) (?:full )?potential\\b`,
          `\\bnavigat(?:e|ing) the (?:complexities|challenges|intricacies)\\b`,
          `\\bdeep dive\\b`,
          `\\bthe power of\\b`,
          `\\bin the realm of\\b`,
          `\\ba (?:delicate|fine) balance\\b`,
          `\\bnothing short of\\b`,
          `\\bneedless to say\\b`,
          `\\bit goes without saying\\b`,
        ].join('|'),
        'gi'
      ),
    },
    {
      id: 'ingtail',
      label: 'Fake-depth "-ing" tail',
      why: 'Tacking ", highlighting/underscoring..." onto a sentence adds importance without adding information.',
      weight: 2,
      re: /,\s(?:highlighting|underscoring|emphasi[sz]ing|showcasing|reflecting|symboli[sz]ing|cementing|solidifying|reinforcing|fostering|ensuring) /gi,
    },
    {
      id: 'transition',
      label: 'Stiff transition',
      why: 'Formal connectors nobody uses in a social post. Usually you can just delete them.',
      weight: 1.5,
      re: new RegExp(
        `(?<=^|[.!?]\\s+|\\n\\s*)(?:Moreover|Furthermore|Additionally|Notably|Consequently|Thus|Hence|Indeed|Importantly)\\b,?`,
        'gim'
      ),
    },
    {
      id: 'emoji',
      label: 'Emoji bullet list',
      why: '✅/🚀/👉 bullet lists are the house style of generated LinkedIn posts.',
      weight: 2,
      minCount: 2,
      re: /^[ \t]*(?:✅|🚀|👉|🔹|🔸|💡|📌|✨|🔥|🎯|⚡️?|📈|🌟|👇|➡️?|✔️?|🔑|💪|🧠|📊|→|•)/gmu,
    },
    {
      id: 'chatbot',
      label: 'Chatbot leftovers',
      why: 'Text copied straight out of a chatbot reply. Definitely delete.',
      weight: 6,
      re: new RegExp(
        [
          `\\bI hope this helps\\b`,
          `\\bgreat question\\b`,
          `\\bas an AI\\b`,
          `\\bI${A}d be happy to\\b`,
          `\\bcertainly!`,
          `\\babsolutely!`,
          `\\bhere is (?:a|an|the) (?:revised|rewritten|polished|draft)\\b`,
          `\\bhere${A}s (?:a|an) (?:revised|rewritten|polished|draft)\\b`,
          `\\[(?:your|company|name|insert|recipient|industry|topic)[^\\]]{0,30}\\]`,
          `\\bknowledge cutoff\\b`,
        ].join('|'),
        'gi'
      ),
    },
  ];

  const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

  function countWords(text) {
    const m = text.match(/[A-Za-z0-9À-ɏ'’]+/g);
    return m ? m.length : 0;
  }

  // opts.force: rule ids whose minCount is ignored (used while fixing, so the
  // last emoji bullet or em dash still gets fixed once the others are gone).
  function analyze(text, opts = {}) {
    const force = opts.force || new Set();
    let found = [];
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      const hits = [];
      let m;
      while ((m = rule.re.exec(text)) !== null) {
        if (m[0].length === 0) { rule.re.lastIndex++; continue; }
        let start = m.index;
        let end = m.index + m[0].length;
        // Trim whitespace/punctuation edges so highlights look tidy.
        while (end > start && /[\s,]/.test(text[end - 1])) end--;
        while (start < end && /[\s,?]/.test(text[start])) start++;
        if (end > start) hits.push({ start, end, rule: rule.id, text: text.slice(start, end) });
      }
      if (rule.minCount && hits.length < rule.minCount && !force.has(rule.id)) continue;
      found = found.concat(hits);
    }

    // Drop overlaps: keep the heavier / longer match.
    found.sort((a, b) =>
      a.start - b.start ||
      RULE_BY_ID[b.rule].weight - RULE_BY_ID[a.rule].weight ||
      b.end - a.end
    );
    const matches = [];
    for (const f of found) {
      const prev = matches[matches.length - 1];
      if (prev && f.start < prev.end) {
        if (RULE_BY_ID[f.rule].weight > RULE_BY_ID[prev.rule].weight) matches[matches.length - 1] = f;
        continue;
      }
      matches.push(f);
    }

    const wordCount = countWords(text);
    const raw = matches.reduce((s, m) => s + RULE_BY_ID[m.rule].weight, 0);
    // Density per 100 words, floor of 40 words so short posts aren't over-punished.
    const density = (raw / Math.max(wordCount, 40)) * 100;
    const score = Math.min(100, Math.round(density * 3));

    const groups = [];
    for (const rule of RULES) {
      const hits = matches.filter((m) => m.rule === rule.id);
      if (hits.length) groups.push({ rule, hits });
    }

    return { matches, groups, score, verdict: verdict(score, matches.length), wordCount };
  }

  function verdict(score, n) {
    if (n === 0) return { label: 'Sounds like you', tone: 'good' };
    if (score < 25) return { label: 'Mostly human', tone: 'good' };
    if (score < 50) return { label: 'A bit polished', tone: 'warn' };
    if (score < 80) return { label: 'Getting sloppy', tone: 'bad' };
    return { label: 'Smells like ChatGPT', tone: 'bad' };
  }

  // ---------------------------------------------------------------------------
  // Fixes. Plain, fixed word swaps and deletions: no AI rewriting, so the
  // result still sounds like the person who wrote it. Structural tells that
  // can't be fixed without changing meaning get a tip instead.
  // ---------------------------------------------------------------------------

  const VOCAB_FIX = {
    delve: 'look', delves: 'looks', delved: 'looked', delving: 'looking',
    tapestry: 'mix', testament: 'proof',
    underscore: 'show', underscores: 'shows', underscored: 'showed', underscoring: 'showing',
    pivotal: 'key', realm: 'area', realms: 'areas', intricate: 'complex', intricacies: 'details',
    meticulous: 'careful', meticulously: 'carefully',
    showcase: 'show', showcases: 'shows', showcased: 'showed', showcasing: 'showing',
    foster: 'build', fosters: 'builds', fostered: 'built', fostering: 'building',
    garner: 'get', garners: 'gets', garnered: 'got', garnering: 'getting',
    boast: 'have', boasts: 'has', vibrant: 'lively', enduring: 'lasting', interplay: 'mix',
    bolster: 'strengthen', bolsters: 'strengthens', bolstered: 'strengthened', bolstering: 'strengthening',
    embark: 'start', embarks: 'starts', embarked: 'started', embarking: 'starting',
    unwavering: 'steady', commendable: 'good', multifaceted: 'complex', paramount: 'key',
    plethora: 'lot', myriad: 'many', seamless: 'smooth', seamlessly: 'smoothly',
    elevate: 'improve', elevates: 'improves', elevated: 'improved', elevating: 'improving',
    unlock: 'open', unlocks: 'opens', unlocked: 'opened', unlocking: 'opening',
    unleash: 'release', unleashes: 'releases', unleashed: 'released', unleashing: 'releasing',
    harness: 'use', harnesses: 'uses', harnessed: 'used', harnessing: 'using',
    'game-changer': 'big deal', 'game changer': 'big deal', gamechanger: 'big deal',
    'ever-evolving': 'changing', 'ever evolving': 'changing', 'ever-changing': 'changing', 'ever changing': 'changing',
    'fast-paced': 'busy', 'fast paced': 'busy', 'cutting-edge': 'new', 'cutting edge': 'new',
    groundbreaking: 'new', transformative: 'big', holistic: 'whole', synergy: 'teamwork', synergies: 'overlaps',
    resonate: 'land', resonates: 'lands', resonated: 'landed', resonating: 'landing',
    leverage: 'use', leverages: 'uses', leveraged: 'used', leveraging: 'using',
    landscape: 'space', crucial: 'important', invaluable: 'very useful', nestled: 'tucked', beacon: 'example',
    empower: 'help', empowers: 'helps', empowered: 'helped', empowering: 'helping', empowerment: 'support',
    spearhead: 'lead', spearheads: 'leads', spearheaded: 'led', spearheading: 'leading',
    streamline: 'simplify', streamlines: 'simplifies', streamlined: 'simplified', streamlining: 'simplifying',
    robust: 'solid', navigate: 'handle', navigates: 'handles', navigating: 'handling',
    thrilled: 'happy', humbled: 'grateful',
  };

  const TIPS = {
    vocab: 'Say what actually happened instead.',
    parallel: 'Drop the "not X" half and just say the Y.',
    nonono: 'Replace the fragments with one real sentence.',
    reveal: 'Skip the question and say the answer straight.',
    themore: 'Say the second half on its own. It’s stronger without the setup.',
    triple: 'Keep the one item that matters most.',
    ingtail: 'Cut the ", highlighting..." tail, or make it its own sentence with a concrete detail.',
    wrapup: 'End on your actual point.',
    signpost: 'Cut it, or replace it with the specific thing you mean.',
    chatbot: 'Fill this in or delete it.',
  };

  const isUpper = (c) => !!c && c !== c.toLowerCase();
  const matchCase = (orig, rep) => (rep && isUpper(orig[0]) ? rep[0].toUpperCase() + rep.slice(1) : rep);
  const atSentenceStart = (text, i) => /(^|[.!?]\s+|\n\s*)$/.test(text.slice(0, i));

  // Delete text[start, end) plus trailing comma/colon and spaces; re-capitalise
  // the next word if the deleted phrase opened a sentence.
  function del(text, start, end, eatAfter = /^[,:;!.]?[ \t]*/) {
    const tail = text.slice(end).match(eatAfter);
    end += tail ? tail[0].length : 0;
    if (atSentenceStart(text, start) && /[a-z]/.test(text[end] || '')) {
      return { start, end: end + 1, replacement: text[end].toUpperCase(), kind: 'delete' };
    }
    // Avoid leaving a double space (or a trailing one) when deleting mid-sentence.
    if (text[start - 1] === ' ' && (text[end] === undefined || /[ \n.,!?]/.test(text[end]))) start--;
    return { start, end, replacement: '', kind: 'delete' };
  }

  // Fix "a"/"an" in front of a replaced word.
  function withArticle(text, start, end, rep) {
    const before = text.slice(0, start).match(/\b(an?|An?) $/);
    if (before) {
      const want = /^[aeiou]/i.test(rep) ? 'an' : 'a';
      if (before[1].toLowerCase() !== want) {
        const art = isUpper(before[1][0]) ? want[0].toUpperCase() + want.slice(1) : want;
        return { start: start - before[0].length, end, replacement: art + ' ' + rep, kind: 'swap' };
      }
    }
    return { start, end, replacement: rep, kind: 'swap' };
  }

  function suggestFix(text, m) {
    const s = m.text, low = s.toLowerCase().replace(/’/g, "'");
    const tip = TIPS[m.rule];
    switch (m.rule) {
      case 'vocab': {
        const rep = VOCAB_FIX[low];
        return rep ? withArticle(text, m.start, m.end, matchCase(s, rep)) : { tip };
      }
      case 'emdash': {
        let a = m.start, b = m.end;
        while (text[a - 1] === ' ') a--;
        while (text[b] === ' ') b++;
        return { start: a, end: b, replacement: ', ', kind: 'swap' };
      }
      case 'emoji': {
        let b = m.end;
        while (text[b] === ' ' || text[b] === '\t') b++;
        return { start: m.start, end: b, replacement: '- ', kind: 'swap' };
      }
      case 'transition':
        return del(text, m.start, m.end);
      case 'wrapup':
        if (/^key takeaways?$/.test(low)) return { tip };
        return del(text, m.start, m.end);
      case 'chatbot':
        if (s.startsWith('[')) return { tip };
        return del(text, m.start, m.end, /^[!.,]*[ \t]*/);
      case 'reveal': {
        // "The result? ..." -> "..."
        if (/^(?:the|and the|my) [a-z ]+\?$/.test(low)) return del(text, m.start, m.end, /^[ \t]*/);
        // "Q? that's the real X." -> "the real X is Q."
        const ans = s.match(/^(?:that|this|it)(?:['’]s| is) (the (?:real|true|actual|hidden|secret) .+)$/i);
        const before = text.slice(0, m.start);
        const qm = before.match(/\?\s*$/);
        if (ans && qm) {
          const qEnd = before.length - qm[0].length;
          let qStart = Math.max(before.lastIndexOf('\n', qEnd - 1), ...['.', '!', '?'].map((c) => before.lastIndexOf(c, qEnd - 1))) + 1;
          while (/\s/.test(text[qStart] || '')) qStart++;
          let q = text.slice(qStart, qEnd);
          // Only "noun-phrase" questions read right after "is": skip yes/no
          // questions and inverted ones like "why do most startups fail".
          const AUX = '(?:do|does|did|is|are|was|were|am|can|could|should|would|will|have|has|had)';
          const inverted = new RegExp(`^(?:${AUX}|(?:why|how|what|when|where|who|which)\\s+${AUX})\\b`, 'i').test(q);
          if (q.split(/\s+/).length >= 3 && !inverted) {
            const first = q[0];
            if (/^[A-Z][a-z]/.test(q) && !/^I\b/.test(q)) q = first.toLowerCase() + q.slice(1);
            return { start: qStart, end: m.end, replacement: matchCase(first, ans[1]) + ' is ' + q, kind: 'swap' };
          }
        }
        return { tip };
      }
      case 'themore': {
        // "the more A, the more B" -> "as A, B"
        // Only when a clause follows ("the more I realise"), not an adjective
        // ("the more natural it feels"), which would need reordering.
        const next = text.slice(m.end).match(/^\s+(\w+)/);
        if (/^the more\b/i.test(s) && /,\s*the more$/i.test(s) &&
            next && /^(?:i|you|we|they|he|she|it|people|everyone|everybody|my|our|your|their|his|her)$/i.test(next[1])) {
          const rep = s.replace(/^the more\b/i, 'as').replace(/,\s*the more$/i, ',');
          return { start: m.start, end: m.end + (text[m.end] === ' ' ? 1 : 0), replacement: matchCase(s, rep) + ' ', kind: 'swap' };
        }
        return { tip };
      }
      case 'triple': {
        // "A, B, and C" -> "A and C": drop the middle item.
        const t = s.match(/^([^,]*?),(\s*(?:and\s+)?[^,]*?)(,?)\s*(?:and|or)\s/i);
        if (t) {
          const a = m.start + t[1].length;
          return { start: a, end: a + 1 + t[2].length + t[3].length, replacement: '', kind: 'delete', what: t[2].trim() };
        }
        return { tip };
      }
      case 'parallel': {
        // "X isn't just A, it's B" -> "X is B"
        const neg = low.match(/^(isn't|aren't|wasn't|weren't|is not|are not|was not|were not)\b/);
        if (neg && /(it's|it is|they're|they are|we're|we are|you're|you are|that's|this is)$/.test(low)) {
          const pos = { "isn't": 'is', "aren't": 'are', "wasn't": 'was', "weren't": 'were', 'is not': 'is', 'are not': 'are', 'was not': 'was', 'were not': 'were' }[neg[1]];
          return { start: m.start, end: m.end, replacement: pos, kind: 'swap' };
        }
        // "It's not about A. It's about B" -> "It's about B"
        const tailM = s.match(/(?:it|this|that|they|we|you)(?:['’]s| is| was|['’]re| are)$/i);
        if (/^(?:it|this|that)(?:['’]s| is| was)?\s*not\b/i.test(s) && tailM) {
          return { start: m.start, end: m.end, replacement: matchCase(s, tailM[0]), kind: 'swap' };
        }
        if (low === 'more than just') return { start: m.start, end: m.end, replacement: matchCase(s, 'more than'), kind: 'swap' };
        return { tip };
      }
      case 'signpost': {
        if (/^(?:it'?s|it is) (?:important|worth|crucial|essential) to (?:note|remember|mention|understand)$|^(?:it'?s|it is) worth noting$/.test(low))
          return del(text, m.start, m.end, /^(?: that)?[,:]?[ \t]*/);
        if (/^in today's /.test(low) || /^(?:needless to say|it goes without saying|nothing short of)$/.test(low))
          return del(text, m.start, m.end);
        if (/^here's (?:the thing|the kicker|the truth)$/.test(low)) return del(text, m.start, m.end, /^[:.,]?[ \t]*/);
        if (/^(?:let that sink in|read that again)$/.test(low)) return del(text, m.start, m.end, /^[.!]*[ \t]*/);
        if (low === 'the power of') return del(text, m.start, m.end, /^[ \t]*/);
        if (/^let's (?:dive|delve|unpack)$/.test(low)) {
          const into = text.slice(m.end).match(/^ (?:into|in)\b/);
          return { start: m.start, end: m.end + (into ? into[0].length : 0), replacement: matchCase(s, "let's look at"), kind: 'swap' };
        }
        if (/^play/.test(low)) return { start: m.start, end: m.end, replacement: matchCase(s, low.startsWith('plays') ? 'matters' : 'matter'), kind: 'swap' };
        if (/^(?:serves|stands) as/.test(low)) return { start: m.start, end: m.end, replacement: matchCase(s, 'shows'), kind: 'swap' };
        if (/^(?:unlock|unleash) /.test(low)) return { start: m.start, end: m.end, replacement: matchCase(s, 'get better'), kind: 'swap' };
        if (/^navigat/.test(low)) return { start: m.start, end: m.end, replacement: matchCase(s, low.startsWith('navigating') ? 'handling the hard parts' : 'handle the hard parts'), kind: 'swap' };
        if (low === 'deep dive') return withArticle(text, m.start, m.end, matchCase(s, 'close look'));
        if (low === 'in the realm of') return { start: m.start, end: m.end, replacement: matchCase(s, 'in'), kind: 'swap' };
        if (/^a (?:delicate|fine) balance$/.test(low)) return { start: m.start, end: m.end, replacement: matchCase(s, 'a balance'), kind: 'swap' };
        return { tip };
      }
      default:
        return { tip };
    }
  }

  // Apply a set of fixes to plain text, last to first so offsets stay valid.
  function applyFixes(text, fixes) {
    const list = fixes.filter((f) => f && f.replacement !== undefined).sort((a, b) => b.start - a.start);
    let out = text, floor = Infinity;
    for (const f of list) {
      if (f.end > floor) continue; // overlaps a fix already applied
      out = out.slice(0, f.start) + f.replacement + out.slice(f.end);
      floor = f.start;
    }
    return out;
  }

  // A few passes, because fixes next to each other can overlap and only one
  // of them is applied per pass.
  function fixAll(text) {
    const force = new Set(analyze(text).matches.map((m) => m.rule));
    for (let i = 0; i < 5; i++) {
      const r = analyze(text, { force });
      const next = applyFixes(text, r.matches.map((m) => suggestFix(text, m)));
      if (next === text) break;
      text = next;
    }
    return text;
  }

  root.SlopDetector = { analyze, RULES, RULE_BY_ID, suggestFix, applyFixes, fixAll };
})(typeof window !== 'undefined' ? window : globalThis);
