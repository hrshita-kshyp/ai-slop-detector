// Slop detection engine. Shared by the content script and the popup.
// Rules are based on Wikipedia's "Signs of AI writing" field guide.
// Each rule says *why* it is flagged, so the user learns instead of just seeing red.

(function (root) {
  const A = "['’]"; // straight or curly apostrophe

  const words = (list) => new RegExp(`\\b(?:${list.join('|')})\\b`, 'gi');

  // Sentences (or line fragments) with their offsets.
  function sentences(text) {
    const out = [];
    const re = /[^.!?\n]+[.!?]*["”’]?/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const s = m[0].trim();
      const start = m.index + m[0].indexOf(s);
      if (/[A-Za-z]/.test(s)) out.push({ start, end: start + s.length, text: s });
    }
    return out;
  }

  // The closing sentence of every line.
  function lastSentences(text) {
    const list = sentences(text);
    return list.filter((s, i) => !list[i + 1] || text.slice(s.end, list[i + 1].start).includes('\n'));
  }

  const QUOTABLE = new RegExp(
    [
      `^(?:and )?sometimes,? (?:the|you|it|that|all|what|a)\\b.{8,}\\.$`,
      `^(?:and |but )?the (?:best|hardest|smallest|biggest|real|right|strongest|quietest|most [a-z]+) [^.]{1,50}\\b(?:is|are|isn['’]t|aren['’]t|tells?|teach(?:es)?|happens?|comes?|starts?|begins?|wins?)\\b.*\\.$`,
      `^(?:and |but )?(?:maybe|perhaps) that['’]s (?:the point|enough|what|how|why|all|okay)\\b.*\\.$`,
      `^(?:and |because |but )?that['’]s (?:where|when|how|what|the part)\\b.*\\b(?:happens?|begins?|starts?|matters?|looks like|means|lives?|counts?|grows?)\\b.*\\.$`,
      `^(?:growth|trust|success|leadership|progress|confidence|clarity|failure|consistency|curiosity) (?:is|isn['’]t|comes|starts|happens|looks)\\b.*\\.$`,
    ].join('|'),
    'i'
  );

  // A rule has either `re` (regex) or `find` (function returning [{start, end}]).
  // `shape: true` marks structural tells: weak alone, so they mostly count when
  // several different ones show up together (see SHAPE_POINTS).
  // `note: true` rules judge the whole draft and have nothing to underline.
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
      shape: true,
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
    {
      id: 'hook',
      label: 'Stock story hook',
      why: '"I used to think X. I was wrong." and "one simple question" are the story templates chatbots reach for first.',
      weight: 1,
      shape: true,
      re: new RegExp(
        [
          `\\bI used to (?:think|believe) [^.!?\\n]{1,90}[.!?]\\s+(?:But |Then |And )?I was (?:so |completely |dead |totally )?wrong\\b`,
          `(?<=^|\\n\\s*)I was (?:so |completely |dead |totally )?wrong(?=[.!])`,
          `\\b(?:asked|told) me (?:one|a) simple (?:question|thing)\\b`,
          `\\bthat (?:one |single )?(?:question|conversation|moment|advice|day|decision|sentence) changed (?:how|the way|everything|my)\\b`,
          `\\b(?:then|until) everything changed\\b`,
          `\\bunpopular opinion\\b`,
        ].join('|'),
        'gi'
      ),
    },
    {
      id: 'listicle',
      label: '"Here are 3 things..."',
      why: 'Announcing a numbered list of lessons is the default shape of a generated post.',
      weight: 1,
      shape: true,
      re: /\bhere are (?:the |my )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten|a few|some) (?:[a-z]+ )?(?:things|lessons|ways|tips|habits|steps|reasons|mistakes|rules|signs|takeaways|truths|insights|ideas|strategies|principles)\b/gi,
    },
    {
      id: 'closer',
      label: 'Engagement question ending',
      why: 'Ending on "What’s one habit that...?" is how chatbots close almost every social post.',
      weight: 1,
      shape: true,
      find(text) {
        if (countWords(text) < 40) return []; // a short post can just be a question
        // Ignore trailing hashtags when looking for the last sentence.
        const last = sentences(text.replace(/(?:\s*#[\w-]+)+\s*$/, '')).pop();
        if (!last || !/\?["”’]?$/.test(last.text)) return [];
        return /^(?:what|how|which|who|when|have|do|are|agree|thoughts|so,? what)\b/i.test(last.text) &&
          /\b(?:you|your|agree|thoughts)\b/i.test(last.text) ? [last] : [];
      },
    },
    {
      id: 'safe',
      label: 'Safe, empty phrase',
      why: 'True of almost anything, so it tells the reader nothing. Chatbots fill space with these.',
      weight: 1,
      shape: true,
      re: new RegExp(
        [
          `\\b(?:offer|provide|bring)(?:s|ing)? (?:significant|numerous|many|several|various|countless) (?:benefits|advantages|opportunities)\\b`,
          `\\bcomes? with (?:its own |a |some )?(?:set of )?(?:unique )?challenges\\b`,
          `\\ba (?:wide|wider|broad|broader|diverse) (?:range|variety|array) of\\b`,
          `\\b(?:thoughtful|careful|strategic) planning\\b`,
          `\\b(?:strong|clear|open|effective) communication\\b`,
          `\\bset clear expectations\\b`,
          `\\bto address these (?:issues|challenges|concerns)\\b`,
          `\\bcreate opportunities for\\b`,
          `\\bahead of the curve\\b`,
          `\\bdriv(?:e|es|ing) (?:growth|innovation|results|impact|success)\\b`,
          `\\b(?:has|have) (?:changed|transformed|revolutioni[sz]ed) the way\\b`,
          `\\bcontinues? to (?:evolve|shape)\\b`,
          `\\bvaluable (?:insights|lessons)\\b`,
          `\\bmeaningful (?:impact|change|connections|results)\\b`,
          `\\binformed decisions\\b`,
        ].join('|'),
        'gi'
      ),
    },
    {
      id: 'quotable',
      label: 'Quote-poster ending',
      why: 'The paragraph closes on a neat life lesson. AI does this even when the facts are real, because it wraps everything up.',
      weight: 1,
      shape: true,
      find(text) {
        // Only the last sentence of a line: that's where the tidy moral goes.
        return lastSentences(text).filter(({ text: s }) => countWords(s) <= 22 && !/\d|\?/.test(s) && QUOTABLE.test(s));
      },
    },
    {
      id: 'mirror',
      label: 'Balanced pair',
      why: 'Two short matching sentences set against each other ("I built a mirror. They used it as a window."). It sounds written, not said.',
      weight: 1,
      shape: true,
      find(text) {
        const out = [];
        const list = sentences(text);
        for (let i = 1; i < list.length; i++) {
          const a = list[i - 1], b = list[i];
          if (/\n/.test(text.slice(a.end, b.start)) || !/\.$/.test(a.text) || !/\.$/.test(b.text)) continue;
          const wa = a.text.toLowerCase().split(/\s+/), wb = b.text.toLowerCase().split(/\s+/);
          if (wa.length < 3 || wb.length < 3 || wa.length > 14 || wb.length > 14 || Math.abs(wa.length - wb.length) > 5) continue;
          const sameOpening = wa[0] === wb[0] && wa[1] === wb[1] && !/^(?:i|we|he|she|they|it|you|there|this|that)\b/.test(wa[0]);
          const turned = /^(?:i|we) (?:had |'d |’d )?(?:built|made|wanted|expected|thought|sold|asked for|came for)\b/i.test(a.text) &&
            /^(?:they|he|she|it|users|people|customers) (?:were|was|wanted|needed|used|saw|heard|got|gave|bought)\b/i.test(b.text);
          if (sameOpening || turned) out.push({ start: a.start, end: b.end });
        }
        // "You don't need more time. You need fewer meetings."
        const re = /\b(I|you|we|they|he|she|people|customers|users) (?:don|didn|doesn)['’]t (need|want|buy|lack|remember)\b[^.!?\n]{1,60}[.,;]\s+(?:\1|they) (?:just )?\2(?:s|ed)?\b/gi;
        let m;
        while ((m = re.exec(text)) !== null) out.push({ start: m.index, end: m.index + m[0].length });
        return out;
      },
    },
    {
      id: 'beat',
      label: 'Dramatic pause',
      why: 'A tiny sentence placed for effect ("Fourteen." or "That was the moment I knew."). Fine once in a while, but AI does it on cue.',
      weight: 1,
      shape: true,
      re: new RegExp(
        [
          `\\bthat was the moment\\b[^.!?\\n]{0,40}`,
          `\\b(?:and )?(?:then|that['’]s when) it (?:hit me|clicked)\\b`,
          `(?<=^|[.!?]\\s+|\\n\\s*)(?:something shifted|that stopped me|I (?:paused|froze)|it hit me|let me explain)(?=[.:])`,
          `(?<=[.!?]\\s+|\\n\\s*)(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|nothing|silence|crickets|exactly|everything|every single (?:one|time|day))(?=\\.(?:\\s|$))`,
        ].join('|'),
        'gi'
      ),
    },
    {
      id: 'uniform',
      label: 'Every sentence the same length',
      why: 'People mix long and short sentences without thinking about it. Generated text tends to keep one even pace.',
      weight: 1,
      shape: true,
      note: true,
      find(text) {
        const lens = sentences(text).map((s) => countWords(s.text)).filter((n) => n > 2);
        if (lens.length < 6) return [];
        const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
        const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
        return mean >= 8 && sd / mean < 0.3 ? [{ start: 0, end: 0 }] : [];
      },
    },
    {
      id: 'oneliners',
      label: 'One sentence per line',
      why: 'A line break after every sentence is the standard layout of a generated LinkedIn post.',
      weight: 1,
      shape: true,
      note: true,
      find(text) {
        // Only finished lines, so list items and hard-wrapped text don't count.
        const lines = text.split('\n').map((l) => l.trim())
          .filter((l) => /[.!?:]["”’]?$/.test(l) && !/^(?:\d+[.)]|[-*•])/.test(l));
        if (lines.length < 6) return [];
        const single = lines.filter((l) => sentences(l).length === 1).length;
        return single / lines.length >= 0.6 ? [{ start: 0, end: 0 }] : [];
      },
    },
  ];

  // Extra score for how many *different* structural tells appear together.
  const SHAPE_POINTS = [0, 0, 8, 20, 30, 40, 48]; // more than 6 counts as 6

  const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

  function countWords(text) {
    const m = text.match(/[A-Za-z0-9À-ɏ'’]+/g);
    return m ? m.length : 0;
  }

  // ---------------------------------------------------------------------------
  // "Could anyone have posted this?" Finds vague spots and asks for the detail
  // only the writer knows. Vague isn't the same as AI, so none of this touches
  // the score.
  // ---------------------------------------------------------------------------

  const ASKS = [
    { re: /\b(?:a|an|my|one) (?:old |former |close |good )?(?:mentor|friend|colleague|coworker|client|customer|founder|manager|boss|stranger|recruiter|investor)\b/i,
      ask: 'Who? A name, or what they do, makes them real.' },
    { re: /\b(?:studies|research|experts|statistics|surveys) (?:show|shows|say|suggest|suggests|agree|have shown|has shown)\b/i,
      ask: 'Which one? Name it or link it.' },
    { re: /\b(?:many|most|some|countless) (?:companies|businesses|people|teams|leaders|founders|employees|employers|professionals|organi[sz]ations|startups)\b/i,
      ask: 'Like who? Name one you’ve seen yourself.' },
    { re: /\b(?:(?:fewer|less|more) (?:hours|time|sales|clients|customers|users|revenue|money)|(?:get|got|getting) more done|sav(?:e|es|ed|ing) (?:me |us |you )?(?:so much |a lot of |a ton of |countless )?(?:time|hours|money))\b/i,
      ask: 'How much? Give the before and after.' },
    { re: /\b(?:significant(?:ly)?|dramatic(?:ally)?|massive(?:ly)?|tremendous(?:ly)?|incredible|exponential(?:ly)?|amazing|huge) (?:growth|results?|improvements?|improved?|increased?|impact|difference|progress|success|grew)\b/i,
      ask: 'By how much? One number beats the adjective.' },
    { re: /\b(?:a few (?:years|months|weeks|days) ago|some time ago|one day|the other day|over the years|at some point|recently)\b/i,
      ask: 'When, and where were you? A date or place sets the scene.' },
    { re: /\b(?:learned (?:a lot|so much)|taught me (?:a lot|so much)|changed (?:my life|everything|how I|the way I))\b/i,
      ask: 'What did you do differently the next day?' },
    { re: /\b(?:reliable|right|various|different|better) (?:tools|strategies|people|mindset|skills|systems|processes|approach)\b/i,
      ask: 'Which one? Name the thing you actually used.' },
    { re: /\b(?:faced|overcame|overcome|many|several|numerous) (?:challenges|obstacles|setbacks|difficulties)\b/i,
      ask: 'What went wrong? Pick the worst one and describe it.' },
  ];

  // Capitalised words that don't count as a real name or place.
  const NOT_A_NAME = /^(?:I|AI|CEOs?|CTO|HR|ChatGPT|GPT|LinkedIn|Twitter|SaaS|KPIs?|ROI|English|Internet)$/;

  // Does this text hold a detail someone else couldn't have written:
  // a number, a name or a place?
  function hasSpecific(s) {
    const t = s.replace(/^[ \t]*\d+[.)]\s/gm, '').replace(/\bhere are (?:the |my )?\d+/gi, '');
    if (/\d/.test(t)) return true;
    if (/\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred) (?:minutes?|hours?|days?|weeks?|months?|years?|people|times|percent|dollars|rupees)\b/i.test(t)) return true;
    // Capitalised word that isn't opening a sentence, line or quote.
    const caps = t.match(/(?<=[A-Za-z0-9,;)'’] )[A-Z][A-Za-z]+/g) || [];
    return caps.some((w) => !NOT_A_NAME.test(w));
  }

  function findPersonal(text, wordCount, matches) {
    if (wordCount < 25) return null; // too short to ask for more
    const asks = [];
    for (const s of sentences(text)) {
      if (asks.length === 5) break;
      if (hasSpecific(s.text)) continue;
      for (const a of ASKS) {
        const m = s.text.match(a.re);
        if (!m) continue;
        const start = s.start + m.index, end = start + m[0].length;
        if (matches.some((x) => start < x.end && end > x.start)) continue; // already flagged red
        asks.push({ start, end, text: m[0], ask: a.ask });
        break;
      }
    }
    const generic = wordCount >= 40 && !hasSpecific(text);
    if (!asks.length && !generic) return null;
    return {
      asks,
      label: generic ? 'Could anyone have posted this?' : 'Add a real detail',
      why: (generic
        ? 'There’s no name, number or place in here. Add one thing only you could know.'
        : 'These bits are vague. One real detail makes them yours.') + ' This doesn’t affect the score.',
    };
  }

  // ---------------------------------------------------------------------------
  // "Your voice": compares a draft with habits measured from the writer's own
  // older posts. Only the numbers below are kept, never the posts themselves.
  // Like the detail questions, this doesn't touch the score.
  // ---------------------------------------------------------------------------

  const VOICE_MIN_WORDS = 150;
  const count = (text, re) => (text.match(re) || []).length;

  function habits(text) {
    const list = sentences(text).filter((s) => countWords(s.text) > 1);
    const words = countWords(text) || 1;
    const n = list.length || 1;
    const short = count(text, /\b(?:[a-z]+n['’]t|(?:i|you|we|they|he|she|it|that|there|what)['’](?:m|re|ve|ll|d|s))\b/gi);
    const full = count(text, /\b(?:(?:do|does|did|is|are|was|were|has|have|had|could|would|should) not|cannot|i am|i have|i will|you are|we are|we have|they are|it is|that is)\b/gi);
    return {
      words,
      sentences: list.length,
      sentenceLength: words / n,
      contractions: short + full ? short / (short + full) : 0,
      contractionChances: short + full,
      lowercase: list.filter((s) => /^[a-z]/.test(s.text)).length / n,
      dashes: (count(text, /—|\s--\s/g) / words) * 100,
      exclaims: count(text, /!+/g) / n,
      emoji: (count(text, /\p{Extended_Pictographic}/gu) / words) * 100,
      longWords: count(text, /\b[a-z]{9,}\b/gi) / words,
      self: (count(text, /\b(?:i|me|my|mine)\b/gi) / words) * 100,
      casual: (count(text, /\b(?:lol|haha+|btw|tbh|kinda|gonna|wanna|yeah|yep|nope|pls|idk|ngl|honestly|anyway)\b/gi) / words) * 100,
    };
  }

  // Returns null when there isn't enough writing to learn from.
  function learnVoice(text) {
    const h = habits(text);
    return h.words >= VOICE_MIN_WORDS && h.sentences >= 8 ? h : null;
  }

  function compareVoice(text, you) {
    const d = habits(text);
    if (!you || d.words < 40 || d.sentences < 4) return null;
    const diffs = [];
    const gap = d.sentenceLength - you.sentenceLength;
    if (Math.abs(gap) >= 4 && (d.sentenceLength > you.sentenceLength * 1.4 || d.sentenceLength < you.sentenceLength * 0.65)) {
      diffs.push(`Your sentences usually run about ${Math.round(you.sentenceLength)} words. These average ${Math.round(d.sentenceLength)}.`);
    }
    if (you.contractionChances >= 5 && d.contractionChances >= 3) {
      if (you.contractions - d.contractions >= 0.5) diffs.push('You usually write "don’t" and "I’m". This draft spells them out.');
      if (d.contractions - you.contractions >= 0.5) diffs.push('You usually spell out "do not" and "I am". This draft shortens them.');
    }
    if (you.lowercase >= 0.5 && d.lowercase <= 0.1) diffs.push('You usually start sentences in lowercase. This draft is neatly capitalised.');
    if (you.dashes < 0.1 && d.dashes > 0) diffs.push('You almost never use em dashes. This draft does.');
    if (you.exclaims >= 0.2 && !d.exclaims && d.sentences >= 5) diffs.push('You usually use exclamation marks. There are none here.');
    if (you.exclaims < 0.03 && d.exclaims >= 0.2) diffs.push('You rarely use exclamation marks. This draft has several.');
    if (you.emoji < 0.1 && d.emoji * d.words >= 200) diffs.push('You rarely use emoji. This draft has several.');
    if (d.longWords - you.longWords >= 0.07) diffs.push('This draft uses more long, formal words than you do.');
    if (you.self >= 4 && d.self < 1) diffs.push('You usually talk about yourself ("I", "my"). This draft barely does.');
    if (you.casual >= 0.7 && !d.casual && d.words >= 60) diffs.push('You usually drop in casual words like "btw" or "honestly". There are none here.');
    return {
      diffs,
      label: diffs.length ? 'Doesn’t sound like your usual posts' : 'Close to your usual style',
      why: (diffs.length ? 'Compared with the older posts you saved.' : 'Sentence length, punctuation and wording are in your normal range.') + ' This doesn’t affect the score.',
    };
  }

  // opts.voice: the writer's saved habits from learnVoice(), if any.
  // opts.force: rule ids whose minCount is ignored (used while fixing, so the
  // last emoji bullet or em dash still gets fixed once the others are gone).
  function analyze(text, opts = {}) {
    const force = opts.force || new Set();
    let found = [];
    const notes = new Set();
    for (const rule of RULES) {
      if (rule.find) {
        const spans = rule.find(text);
        if (rule.note) { if (spans.length) notes.add(rule.id); continue; }
        found = found.concat(spans.map(({ start, end }) => ({ start, end, rule: rule.id, text: text.slice(start, end) })));
        continue;
      }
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
    const raw = [...matches.map((m) => m.rule), ...notes].reduce((s, id) => s + RULE_BY_ID[id].weight, 0);
    // Density per 100 words, floor of 40 words so short posts aren't over-punished.
    const density = (raw / Math.max(wordCount, 40)) * 100;

    // Whole-draft notes become groups with no hits.
    const groups = [];
    for (const rule of RULES) {
      const hits = matches.filter((m) => m.rule === rule.id);
      if (hits.length || notes.has(rule.id)) groups.push({ rule, hits });
    }

    const shapes = groups.filter((g) => g.rule.shape).length;
    const score = Math.min(100, Math.round(density * 3) + SHAPE_POINTS[Math.min(shapes, SHAPE_POINTS.length - 1)]);
    const tells = matches.length + notes.size;
    const personal = findPersonal(text, wordCount, matches);

    const voice = compareVoice(text, opts.voice);

    // Everything to underline, in order and without overlaps.
    const marks = matches
      .map((m) => ({ start: m.start, end: m.end, cls: RULE_BY_ID[m.rule].weight >= 3 ? 'strong' : '' }))
      .concat(personal ? personal.asks.map((a) => ({ start: a.start, end: a.end, cls: 'ask' })) : [])
      .sort((a, b) => a.start - b.start);

    return { matches, groups, marks, personal, voice, tells, score, verdict: verdict(score, tells), wordCount };
  }

  function verdict(score, n) {
    // Finding nothing doesn't prove a person wrote it, so don't claim that.
    if (n === 0) return { label: 'No obvious AI phrases', tone: 'none' };
    if (score < 25) return { label: 'Few AI tells', tone: 'good' };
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
    hook: 'Open with what happened: who, where, when.',
    listicle: 'Skip the announcement and start with the best one.',
    closer: 'End on your last real point, or ask something you actually want to know.',
    safe: 'Cut it, or say what it looked like in your case.',
    quotable: 'Delete the line. The paragraph usually ends better on the fact before it.',
    mirror: 'Keep one of the two, or say it the way you’d tell a friend.',
    beat: 'Join it to the sentence next to it, or cut it.',
    uniform: 'Cut one sentence down to a few words and let another run long.',
    oneliners: 'Join lines that belong together into a paragraph.',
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

  root.SlopDetector = { analyze, learnVoice, VOICE_MIN_WORDS, RULES, RULE_BY_ID, TIPS, suggestFix, applyFixes, fixAll };
})(typeof window !== 'undefined' ? window : globalThis);
