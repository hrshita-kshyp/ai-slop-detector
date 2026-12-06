// AI Slop Detector: content script.
// Highlights AI-sounding patterns in whatever editor you are typing in on LinkedIn / X,
// using the CSS Custom Highlight API so the site's editor DOM is never modified.

(() => {
  const { analyze, RULE_BY_ID } = window.SlopDetector;
  const supportsHighlights = !!(window.CSS && CSS.highlights && window.Highlight);

  let enabled = true;
  let activeEditor = null;
  let lastResult = null;
  let lastRanges = [];
  let timer = null;
  let dismissedFor = null;

  // ---------- Highlights ----------
  const hlStrong = supportsHighlights ? new Highlight() : null;
  const hlSoft = supportsHighlights ? new Highlight() : null;
  if (supportsHighlights) {
    CSS.highlights.set('slop-strong', hlStrong);
    CSS.highlights.set('slop-soft', hlSoft);
  }

  function clearHighlights() {
    if (!supportsHighlights) return;
    hlStrong.clear();
    hlSoft.clear();
    lastRanges = [];
  }

  // ---------- Editor discovery ----------
  function editorFrom(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.tagName === 'TEXTAREA') return el;
    if (!el.isContentEditable) return null;
    let root = el;
    while (root.parentElement && root.parentElement.isContentEditable) root = root.parentElement;
    return root;
  }

  // Build plain text from the editor plus a map back to DOM text nodes.
  // Block elements become "\n" so patterns don't leak across paragraphs.
  const BLOCK = /^(P|DIV|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|BR)$/;

  function readEditor(editor) {
    if (editor.tagName === 'TEXTAREA') return { text: editor.value, segs: null };
    let text = '';
    const segs = [];
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 3) {
        if (!node.data) continue;
        segs.push({ node, start: text.length, end: text.length + node.data.length });
        text += node.data;
      } else if (BLOCK.test(node.tagName) && text && !text.endsWith('\n')) {
        text += '\n';
      }
    }
    return { text, segs };
  }

  function locate(segs, pos, isEnd) {
    // Binary search for the segment that holds pos.
    let lo = 0, hi = segs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const s = segs[mid];
      if (pos < s.start) hi = mid - 1;
      else if (pos > s.end || (pos === s.end && !isEnd)) lo = mid + 1;
      else return { node: s.node, offset: pos - s.start };
    }
    // pos is on a virtual "\n": snap to the nearest real text.
    if (isEnd) {
      const s = segs[Math.max(0, lo - 1)];
      return s ? { node: s.node, offset: s.node.data.length } : null;
    }
    const s = segs[Math.min(segs.length - 1, lo)];
    return s ? { node: s.node, offset: 0 } : null;
  }

  // ---------- Analysis ----------
  function run() {
    timer = null;
    if (!activeEditor || !activeEditor.isConnected) { hidePanel(); clearHighlights(); return; }
    clearHighlights();
    if (!enabled) { hidePanel(); return; }

    const { text, segs } = readEditor(activeEditor);
    if (!text.trim()) { hidePanel(); return; }

    const result = analyze(text);
    lastResult = result;

    if (segs && segs.length && supportsHighlights) {
      for (const m of result.matches) {
        const a = locate(segs, m.start, false);
        const b = locate(segs, m.end, true);
        let range = null;
        if (a && b) {
          try {
            range = document.createRange();
            range.setStart(a.node, a.offset);
            range.setEnd(b.node, b.offset);
            (RULE_BY_ID[m.rule].weight >= 3 ? hlStrong : hlSoft).add(range);
          } catch (_) { range = null; }
        }
        lastRanges.push(range);
      }
    }
    renderPanel(result);
  }

  // Throttle (not debounce) so highlights keep up while you're still typing.
  function schedule(delay = 150) {
    if (timer && delay > 0) return;
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  }

  // ---------- Floating panel (Shadow DOM so site CSS can't touch it) ----------
  let host = null, shadow = null;

  function ensurePanel() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'ai-slop-detector-root';
    host.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", Roboto, sans-serif; }
        .card { width: 300px; background: #fff; color: #1d1d1f; border-radius: 14px;
          box-shadow: 0 8px 30px rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.06); overflow: hidden; }
        .head { display: flex; align-items: center; gap: 12px; padding: 12px 14px; cursor: pointer; user-select: none; }
        .score { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center;
          font-weight: 700; font-size: 15px; color: #fff; flex: none; }
        .good { background: #1a9e5a; } .warn { background: #e08a00; } .bad { background: #d93025; }
        .meta { flex: 1; min-width: 0; }
        .verdict { font-weight: 650; font-size: 14px; }
        .sub { font-size: 12px; color: #6e6e73; margin-top: 2px; }
        .x { border: 0; background: none; font-size: 18px; line-height: 1; color: #8e8e93; cursor: pointer; padding: 4px; }
        .x:hover { color: #1d1d1f; }
        .list { max-height: 320px; overflow: auto; border-top: 1px solid #eee; display: none; }
        .open .list { display: block; }
        .group { padding: 10px 14px; border-bottom: 1px solid #f3f3f3; }
        .gl { font-size: 13px; font-weight: 650; display: flex; justify-content: space-between; }
        .why { font-size: 12px; color: #6e6e73; margin: 3px 0 6px; line-height: 1.35; }
        .chip { display: inline-block; font-size: 12px; margin: 0 4px 4px 0; padding: 2px 7px; border-radius: 6px;
          background: #fde8e7; color: #a1261c; cursor: pointer; border: 0; max-width: 100%;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .chip.soft { background: #fdf0ef; color: #b3261e; }
        .chip:hover { filter: brightness(.95); }
        .foot { font-size: 11px; color: #8e8e93; padding: 8px 14px; }
      </style>
      <div class="card">
        <div class="head" part="head">
          <div class="score good">0</div>
          <div class="meta"><div class="verdict"></div><div class="sub"></div></div>
          <button class="x" title="Hide for this post">×</button>
        </div>
        <div class="list"></div>
      </div>`;
    // Keep focus (and the caret) inside the editor while using the panel.
    shadow.addEventListener('mousedown', (e) => e.preventDefault());
    shadow.querySelector('.head').addEventListener('click', (e) => {
      if (e.target.closest('.x')) return;
      shadow.querySelector('.card').classList.toggle('open');
    });
    shadow.querySelector('.x').addEventListener('click', () => {
      dismissedFor = activeEditor;
      hidePanel();
    });
    shadow.querySelector('.list').addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (chip) jumpTo(+chip.dataset.i);
    });
    document.documentElement.appendChild(host);
  }

  function esc(s) {
    return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function renderPanel(r) {
    if (dismissedFor && dismissedFor === activeEditor) return;
    ensurePanel();
    host.style.display = '';
    const scoreEl = shadow.querySelector('.score');
    scoreEl.textContent = r.score;
    scoreEl.className = 'score ' + r.verdict.tone;
    shadow.querySelector('.verdict').textContent = r.verdict.label;
    const n = r.matches.length;
    shadow.querySelector('.sub').textContent = n
      ? `${n} AI tell${n === 1 ? '' : 's'} · click to see why`
      : `${r.wordCount} words · nothing flagged`;

    const idx = new Map(r.matches.map((m, i) => [m, i]));
    shadow.querySelector('.list').innerHTML = r.groups.map(({ rule, hits }) => `
      <div class="group">
        <div class="gl"><span>${esc(rule.label)}</span><span>${hits.length}</span></div>
        <div class="why">${esc(rule.why)}</div>
        ${hits.map((h) => `<button class="chip ${rule.weight >= 3 ? '' : 'soft'}" data-i="${idx.get(h)}">${esc(h.text.length > 40 ? h.text.slice(0, 38) + '…' : h.text)}</button>`).join('')}
      </div>`).join('') + '<div class="foot">Runs 100% on your device. Nothing is sent anywhere.</div>';
  }

  function hidePanel() {
    if (host) host.style.display = 'none';
  }

  function jumpTo(i) {
    const range = lastRanges[i];
    if (!range) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range.cloneRange());
    const rect = range.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight) {
      range.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  // ---------- Events ----------
  function onActivity(e) {
    const ed = editorFrom(e.target);
    if (!ed) return;
    if (ed !== activeEditor) {
      activeEditor = ed;
      dismissedFor = null;
    }
    schedule(e.type === 'input' ? 200 : 0);
  }

  document.addEventListener('input', onActivity, true);
  document.addEventListener('focusin', onActivity, true);
  document.addEventListener('paste', (e) => onActivity(e), true);

  // Editors get torn down when a post is published or a modal closes.
  setInterval(() => {
    if (activeEditor && !activeEditor.isConnected) {
      activeEditor = null;
      clearHighlights();
      hidePanel();
    }
  }, 1000);

  chrome.storage.local.get({ aiSlopEnabled: true }, (items) => {
    enabled = items.aiSlopEnabled;
    if (activeEditor) schedule(0);
  });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.aiSlopEnabled) {
      enabled = changes.aiSlopEnabled.newValue;
      dismissedFor = null;
      schedule(0);
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'GET_STATUS') {
      sendResponse(lastResult && activeEditor
        ? { score: lastResult.score, verdict: lastResult.verdict.label, count: lastResult.matches.length }
        : null);
    }
  });
})();
