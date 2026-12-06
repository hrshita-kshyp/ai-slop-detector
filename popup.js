const { analyze, suggestFix, fixAll } = window.SlopDetector;
const $ = (id) => document.getElementById(id);

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Toggle (stored once, picked up by every open LinkedIn / X tab)
chrome.storage.local.get({ aiSlopEnabled: true }, (items) => { $('enabled').checked = items.aiSlopEnabled; });
$('enabled').addEventListener('change', (e) => chrome.storage.local.set({ aiSlopEnabled: e.target.checked }));

// Status of the editor in the current tab, if any
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: 'GET_STATUS' }, (res) => {
    if (chrome.runtime.lastError || !res) return;
    $('status').textContent = `Current draft: ${res.score}/100, ${res.verdict} (${res.count} tell${res.count === 1 ? '' : 's'})`;
  });
});

// Paste-anywhere checker
let t;
$('input').addEventListener('input', () => { clearTimeout(t); t = setTimeout(check, 150); });

function check() {
  const text = $('input').value;
  if (!text.trim()) { $('result').style.display = 'none'; return; }
  const r = analyze(text);
  $('result').style.display = 'block';
  $('score').textContent = r.score;
  $('score').className = 'score ' + r.verdict.tone;
  $('verdict').textContent = r.verdict.label;
  $('sub').textContent = r.matches.length
    ? `${r.matches.length} AI tell${r.matches.length === 1 ? '' : 's'} in ${r.wordCount} words`
    : `${r.wordCount} words, nothing flagged`;

  let html = '', pos = 0;
  for (const m of r.matches) {
    const strong = window.SlopDetector.RULE_BY_ID[m.rule].weight >= 3;
    html += esc(text.slice(pos, m.start)) + `<mark class="${strong ? 'strong' : ''}">${esc(text.slice(m.start, m.end))}</mark>`;
    pos = m.end;
  }
  $('preview').innerHTML = html + esc(text.slice(pos));

  const nFix = r.matches.filter((m) => suggestFix(text, m).replacement !== undefined).length;
  $('fixall').style.display = nFix ? 'block' : 'none';
  $('fixall').textContent = `Fix all (${nFix})`;

  $('groups').innerHTML = r.groups.map(({ rule, hits }) =>
    `<div class="group"><div class="gl">${esc(rule.label)} · ${hits.length}</div><div class="why">${esc(rule.why)}</div></div>`
  ).join('');
}

// One-click fix: plain word swaps and cuts, no AI. Selecting + insertText keeps Ctrl+Z working.
$('fixall').addEventListener('click', () => {
  const ta = $('input');
  const fixed = fixAll(ta.value);
  ta.focus();
  ta.select();
  if (!document.execCommand('insertText', false, fixed)) ta.value = fixed;
  check();
});
