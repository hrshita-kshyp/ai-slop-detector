const { analyze, learnVoice, VOICE_MIN_WORDS, suggestFix, fixAll } = window.SlopDetector;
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

// "Your voice": learn habits from older posts. Only the numbers are saved.
let voice = null;
function showVoice(msg) {
  $('voice-state').textContent = msg || (voice ? `On. Learned from ${voice.words} words.` : 'Off');
  $('voice-clear').style.display = voice ? '' : 'none';
}
chrome.storage.local.get({ aiSlopVoice: null }, (items) => { voice = items.aiSlopVoice; showVoice(); });
$('voice-save').addEventListener('click', () => {
  const learned = learnVoice($('voice-input').value);
  if (!learned) { showVoice(`Paste a bit more: at least ${VOICE_MIN_WORDS} words, 8 sentences.`); return; }
  voice = learned;
  chrome.storage.local.set({ aiSlopVoice: voice });
  $('voice-input').value = '';
  showVoice();
  check();
});
$('voice-clear').addEventListener('click', () => {
  voice = null;
  chrome.storage.local.remove('aiSlopVoice');
  showVoice();
  check();
});

// Paste-anywhere checker
let t;
$('input').addEventListener('input', () => { clearTimeout(t); t = setTimeout(check, 150); });

function check() {
  const text = $('input').value;
  if (!text.trim()) { $('result').style.display = 'none'; return; }
  const r = analyze(text, { voice });
  $('result').style.display = 'block';
  $('score').textContent = r.score;
  $('score').className = 'score ' + r.verdict.tone;
  $('verdict').textContent = r.verdict.label;
  $('sub').textContent = r.tells
    ? `${r.tells} AI tell${r.tells === 1 ? '' : 's'} in ${r.wordCount} words`
    : `${r.wordCount} words, nothing flagged`;

  let html = '', pos = 0;
  for (const m of r.marks) {
    html += esc(text.slice(pos, m.start)) + `<mark class="${m.cls}">${esc(text.slice(m.start, m.end))}</mark>`;
    pos = m.end;
  }
  $('preview').innerHTML = html + esc(text.slice(pos));

  const nFix = r.matches.filter((m) => suggestFix(text, m).replacement !== undefined).length;
  $('fixall').style.display = nFix ? 'block' : 'none';
  $('fixall').textContent = `Fix all (${nFix})`;

  $('groups').innerHTML = r.groups.map(({ rule, hits }) =>
    `<div class="group"><div class="gl">${esc(rule.label)}${hits.length ? ` · ${hits.length}` : ''}</div><div class="why">${esc(rule.why)}</div></div>`
  ).join('') + (r.voice ? `
    <div class="group"><div class="gl">${esc(r.voice.label)}</div><div class="why">${esc(r.voice.why)}</div>
    ${r.voice.diffs.map((d) => `<div class="ask">${esc(d)}</div>`).join('')}</div>` : '') + (r.personal ? `
    <div class="group"><div class="gl">${esc(r.personal.label)}</div><div class="why">${esc(r.personal.why)}</div>
    ${r.personal.asks.map((q) => `<div class="ask"><b>${esc(q.text)}</b>: ${esc(q.ask)}</div>`).join('')}</div>` : '');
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
