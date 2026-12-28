# AI Slop Detector

Underlines AI-sounding words and patterns while you write a post on LinkedIn or X, gives the draft a 0–100 "slop score", and explains why each bit was flagged. The rules are based on Wikipedia's "Signs of AI writing" guide, plus a few checks on how the post is built (stock hooks, engagement-question endings, one sentence per line).

It also marks vague spots in blue and asks for the missing detail ("a mentor" → who?). Those don't affect the score.

**Your voice** (optional): paste a few older posts in the popup or on the website and new drafts get compared with how you normally write. Only numbers such as average sentence length are saved, on your device. The posts aren't kept.

Everything runs locally. There are no network requests and no analytics, and the only permission it asks for is `storage` (for the on/off toggle and your saved writing-style numbers).

[Watch the 30-second demo](demo/ai-slop-detector-demo.mp4)

**Try it in your browser (no install, works on phone):** https://slop.ranuvo.tech

**Install the Chrome extension:** https://chromewebstore.google.com/detail/cmamdmeceljfpbbhieblccfgccchnpog

## Develop locally

1. Open `chrome://extensions` and turn on **Developer mode**
2. Click **Load unpacked** and pick this folder
3. Start a post on linkedin.com or x.com

The toolbar popup also has a box where you can paste any text (cover letters, emails, bios) to check it.

## Files

| File | What it does |
|---|---|
| `detector.js` | The rules and the scoring. Edit this to add or tune patterns. |
| `content.js` | Finds the editor you're typing in, highlights matches with the CSS Custom Highlight API (it never touches the site's DOM), and shows the floating score panel |
| `popup.html/js` | On/off toggle and the paste-anywhere checker |
| `styles.css` | Highlight colours |
| `index.html` | The web version / landing page at slop.ranuvo.tech (GitHub Pages). Uses the same `detector.js`. |
| `test/` | Sample posts and a runner. `node test/run.js` after changing any rule; drop new `.txt` samples into `test/samples/ai` or `human`. |
| `CNAME`, `og.png` | Custom domain for GitHub Pages, and the link-preview image |

## Publish to the Chrome Web Store

1. Bump `version` in `manifest.json`, then rebuild `dist/ai-slop-detector.zip` (it holds manifest.json, detector.js, content.js, styles.css, popup.html, popup.js and icons/). Don't use Windows PowerShell's `Compress-Archive` for this: it writes `icons\icon128.png` with backslashes and the Web Store rejects that. Use 7-Zip or the .NET `ZipFile` API instead.
2. Go to https://chrome.google.com/webstore/devconsole (one-time $5 developer fee) and choose **New item**, then upload the zip
3. Fill in the listing with the text below. For screenshots, use 1280×800 shots of a highlighted post with the panel open
4. Privacy tab:
   - Single purpose: "Highlights AI-sounding phrases in text the user is writing."
   - Permission justification for `storage`: "Remembers whether highlighting is on or off, and the user's optional writing-style numbers (no post text)."
   - Host access: content scripts on linkedin.com / x.com / twitter.com so it can read the post the user is writing
   - Data usage: tick nothing (no data is collected or transmitted)

### Store listing text

**Short description:**
See which parts of your LinkedIn or X post sound like ChatGPT, as you type. Free, private, runs on your device.

**Description:**
Wrote a post and it feels a little… generated? AI Slop Detector underlines the words and patterns that make writing sound like a chatbot, right inside the LinkedIn and X post editors.

What it catches:
• AI vocabulary: delve, tapestry, testament, pivotal, leverage, seamless, ever-evolving landscape…
• "It's not X, it's Y" and "not just X, but Y"
• Em dash overload
• "No fluff. No jargon. Just results."
• Essay wrap-ups: "In conclusion", "Ultimately", "Key takeaways"
• Filler: "It's important to note", "plays a pivotal role", "Let's dive in", "Here's the thing"
• ✅ 🚀 emoji bullet lists
• Chatbot leftovers: "I hope this helps", "[Your Name]"

Each flag tells you why it reads as AI, so you can fix it in your own voice. You also get a 0–100 slop score for the draft. The popup has a box to check any other text, like cover letters, emails or bios.

100% local: your text never leaves your browser. No account, no tracking.
