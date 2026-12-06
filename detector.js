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

  function analyze(text) {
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
        while (start < end && /[\s,]/.test(text[start])) start++;
        if (end > start) hits.push({ start, end, rule: rule.id, text: text.slice(start, end) });
      }
      if (rule.minCount && hits.length < rule.minCount) continue;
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

  root.SlopDetector = { analyze, RULES, RULE_BY_ID };
})(typeof window !== 'undefined' ? window : globalThis);
