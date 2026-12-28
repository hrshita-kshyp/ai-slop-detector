// Scores every sample and fails if an AI one scores too low or a human one too high.
// Run: node test/run.js
// To add a case, drop a .txt file into test/samples/ai or test/samples/human.
const fs = require('fs');
const path = require('path');
require('../detector.js');
const { analyze, fixAll, learnVoice } = globalThis.SlopDetector;

const AI_MIN = 25;    // below this the verdict is "Few AI tells"
const HUMAN_MAX = 24;
let failed = 0;

for (const kind of ['ai', 'human']) {
  const dir = path.join(__dirname, 'samples', kind);
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.txt'))) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    const r = analyze(text);
    let ok = kind === 'ai' ? r.score >= AI_MIN : r.score <= HUMAN_MAX;
    // Underlines must be in order and never overlap, or the page renders wrong text.
    if (r.marks.some((m, i) => m.start >= m.end || (i && m.start < r.marks[i - 1].end))) ok = false;
    if (analyze(fixAll(text)).score > r.score) ok = false;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${(kind + '/' + file).padEnd(28)} ${String(r.score).padStart(3)}  ${r.verdict.label}` +
      `  [${r.groups.map((g) => g.rule.id).join(' ')}]${r.personal ? '  asks: ' + r.personal.asks.map((a) => a.text).join(', ') : ''}`);
  }
}

// Your voice: a casual writer's habits should clash with an AI draft, not with another post of theirs.
const read = (f) => fs.readFileSync(path.join(__dirname, 'samples', f), 'utf8');
const casual = `${read('human/oncall.txt')}\n${read('human/job.txt')}\n${read('human/bakery.txt')}\n${read('human/repair.txt')}`;
const voice = learnVoice(casual);
const own = voice && analyze(read('human/opinion.txt'), { voice }).voice;
const formal = voice && analyze('I am delighted to share that our organisation has completed a comprehensive transformation initiative. It is not simply a technological accomplishment — it represents extraordinary collaboration across departments. We are establishing sustainable foundations for international expansion. We have demonstrated considerable determination throughout, and we will continue delivering exceptional experiences.', { voice }).voice;
const voiceOk = own && own.diffs.length === 0 && formal && formal.diffs.length >= 2 && learnVoice('too short') === null;
if (!voiceOk) failed++;
console.log(voiceOk ? 'ok  ' : 'FAIL', 'your voice', own && own.diffs, formal && formal.diffs);

// Finding nothing must never be presented as proof of a human writer.
const none = analyze('Please send the final designs by Friday.').verdict;
if (/human|you/i.test(none.label) || none.tone === 'good') { failed++; console.log('FAIL empty verdict:', none); }

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
