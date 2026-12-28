# Chrome Web Store submission: copy-paste sheet

Upload: `dist/ai-slop-detector.zip` (version 1.3.1)

---

## Tab 1: Store listing

**Item name** (comes from manifest)
```
AI Slop Detector
```

**Summary** (comes from the manifest description, 116/132 chars)
```
Highlights the parts of your LinkedIn and X posts that sound like AI, explains why, and fixes them in one click.
```

**Description**
```
Wrote a post with AI's help (ChatGPT, Claude, Gemini, any of them)? People can tell. "In today's fast-paced world", "delve", "it's not just X, it's Y", em dashes everywhere, emoji bullets, "Key takeaways". Readers scroll past.

AI Slop Detector underlines those parts while you write on LinkedIn and X, tells you why each one sounds like AI, and fixes most of them in one click.

WHAT IT DOES
• Highlights AI-sounding words and patterns live, as you type, in the LinkedIn and X post boxes
• Shows a 0–100 score and a short verdict ("Few AI tells" → "Sounds like AI")
• Explains each flag in plain English, so you learn what to avoid
• Fix all: swaps and cuts the obvious tells in one click ("leverage" → "use", "delve into" → "look at", drops "In conclusion,"). Ctrl+Z undoes it
• Marks vague spots in blue and asks for the detail only you know ("a mentor" → who? "more hours" → how many?), so the post couldn't have been written by anyone
• Your voice (optional): paste a few of your older posts and it tells you when a draft doesn't sound like you. Only numbers like your average sentence length are saved, on your device
• Tips for the things only you can rewrite, like "It's not A, it's B" or a triple list
• Popup checker: paste any text (cover letter, email, bio) and check it there

WHAT IT CATCHES
Overused AI words (delve, leverage, tapestry, landscape, game-changer…), "not just X, it's Y", "No fluff. No hype." lists, "The result?" reveals, triple -ing lists, em dash overuse, "In conclusion" wrap-ups, "it's important to note", -ing tails ("…, highlighting the importance of"), stiff transitions (Moreover, Furthermore), emoji bullets, chatbot leftovers ("Certainly! Here's…"), "I used to think X. I was wrong." hooks, "Here are 3 lessons" lists, engagement-question endings, quote-poster last lines, dramatic one-word pauses and empty phrases like "offers significant benefits". Based on Wikipedia's "Signs of AI writing" guide.

NO AI, NO TRACKING
• The fixes are plain word swaps and cuts, not an AI rewrite. Your voice stays yours
• Everything runs on your device. Your text is never sent anywhere
• No account, no analytics, free and open source

It flags patterns. It can't prove who wrote something, and a human can use these phrases too. Treat it as a second pair of eyes before you hit Post.

Try it without installing: https://slop.ranuvo.tech
Source: https://github.com/hrshita-kshyp/ai-slop-detector
```

**Category:** Productivity → Tools (or "Workflow & Planning" if Tools isn't offered)

**Language:** English

**Graphic assets**
| Field | File |
|---|---|
| Store icon (128×128) | `icons/icon128.png` |
| Screenshots (1280×800, upload in this order) | `store/screenshot-1-highlights.png`, `store/screenshot-2-reasons.png`, `store/screenshot-3-fixed.png`, `store/screenshot-4-popup.png` |
| Small promo tile (440×280) | `store/promo-small-440x280.png` |
| Marquee promo tile (1400×560) | `store/promo-marquee-1400x560.png` (optional) |
| Promo video | leave empty, or a YouTube link to `demo/ai-slop-detector-demo.mp4` if you upload it |

**Official URL:** leave as None (only needed for a verified domain)

**Homepage URL**
```
https://slop.ranuvo.tech
```

**Support URL**
```
https://github.com/hrshita-kshyp/ai-slop-detector/issues
```

**Mature content:** No

---

## Tab 2: Privacy practices

**Single purpose description**
```
Highlights AI-sounding words and phrases in posts the user is writing on LinkedIn and X, explains why each one was flagged, points out vague spots that need a detail, and offers simple word-swap fixes. All analysis runs locally in the page.
```

**Permission justification: storage**
```
Saves two things on the device: the on/off setting for live highlighting, and, only if the user sets it up, a few numbers describing their writing style (average sentence length, how often they use exclamation marks and so on) so drafts can be compared with it. The text itself is never stored, nothing is transmitted, and the user can delete the numbers from the popup.
```

**Host permission justification** (for content scripts on linkedin.com, x.com, twitter.com)
```
The content script runs only on linkedin.com, x.com and twitter.com, the two sites whose post editors this extension checks. It reads the text of the post being written in order to highlight AI-sounding phrases and apply the fixes the user clicks. The text is processed locally and never leaves the page.
```

**Are you using remote code?**
```
No, I am not using remote code.
```
(All JavaScript is in the package. No eval, no external scripts, no network requests.)

**Data usage: what user data do you collect?**
Leave **every box unchecked** (personally identifiable info, health, financial, authentication, personal communications, location, web history, user activity, website content).

> Why "website content" stays unchecked: the extension reads the draft only in memory, on the device, and never collects or transmits it. The optional "Your voice" feature stores only style numbers, locally. The Chrome policy counts data as "collected" only when it leaves the device or is stored by the developer.

**Certify all three:**
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL**
```
https://slop.ranuvo.tech/privacy.html
```

---

## Tab 3: Distribution

- **Payments:** Free of charge
- **Visibility:** Public
- **Regions:** All regions

---

## Tab 4: Account (one-time, if not done)

- Developer contact email: verify it (Google sends a link)
- Trader / non-trader declaration (EU DSA): choose **Non-trader** if this is a free hobby/personal project, **Trader** if it is part of the Ranuvo business. Trader means your address/phone are shown publicly on the listing.

---

## Notes for reviewers (optional field "Test instructions")
```
No login needed in the extension itself. To test: open linkedin.com (or x.com), start a new post, and paste: "In today's fast-paced world, AI isn't just a tool — it's a partner. Let's delve into this ever-evolving landscape." Phrases get underlined and a panel appears beside the post box with the score, reasons and a "Fix all" button. The toolbar popup also has a paste box that works on any page.
```
