# Lumio — Ask Señor Pico

Education-only Hong Kong insurance guide. Plain static pages plus two serverless
functions. No accounts, no ads, no commission.

- `index.html` — landing page, three choices, trilingual (EN / 繁體 / 简体)
- `chat.html` — the guide: knowledge-base answers, policy PDF/photo reading, seller
  check, two calculators, owner review panel
- `clinics.html` — map and list of private hospitals and clinic chains
- `privacy.html` — what stays on the device, what leaves it, how to delete it
- `kb.js` — the 513-entry knowledge base, searched in the browser
- `lang.js` — one language preference shared by every page
- `api/proxy.js` — the only place the model is called
- `api/log.js` — counts and ratings only, never text

## How an answer is made

1. The page searches `kb.js` locally and picks the entries that match.
2. It posts **entry IDs**, any policy excerpts, and the question to `/api/proxy`.
3. The proxy reads the same published `kb.js`, looks the entries up itself, builds
   the system prompt and calls DeepSeek. The client never sends prompt text, so it
   cannot inject rules or put words in the brand's mouth. The KB is fetched once
   per warm instance and cached for ten minutes.
4. The proxy returns the answer plus which entries and sources were used, and the
   date the knowledge base was last checked. The page renders the source line from
   that response, not from anything it made up.

If nothing matches and no policy is loaded, the proxy returns `{ noInfo: true }`
without calling the model. Nothing is spent and the page says so plainly.

## Privacy model

- Documents are read in the browser (pdf.js, or Tesseract for photos). The file is
  never uploaded; only the excerpts needed to answer are sent as text, after ID,
  passport, email and policy numbers are stripped.
- Chat history stays in the browser and is capped. Policy answers are saved as
  placeholders, not text.
- The owner review log is **off** unless Review is switched on (long-press the
  Lumio name). It keeps 7 days, never leaves the device, and is deleted when
  Review is switched off.
- `/api/log` accepts `rating`, `no-info` and `error` signals only. It has no field
  for a question or an answer.
- `privacy.html` is the user-facing version of all of this.

## Environment

| Variable | Required | What it does |
| --- | --- | --- |
| `DEEPSEEK_KEY` | yes | Upstream model key, server-side only |
| `ALLOWED_ORIGINS` | no | Extra exact origins allowed to call the API, comma separated. The request host is always allowed, so previews work without it |

The API requires an exact `Origin` match against the request host (or the list).
Requests with no Origin, or with a host that merely ends with yours, are refused.
Per-IP minute and day caps plus a global day cap are in memory, so they brake
abuse rather than guarantee a quota. Set a spend limit on the DeepSeek key too.

## Deploy

Pushing to `main` deploys through Vercel. Static files are served as-is; `api/*.js`
are the functions. `vercel.json` carries the security headers (CSP, nosniff,
referrer policy, frame denial, permissions policy).

## Knowledge base workflow

Edit `kb.js`, then:

```
npm run check               # KB parses, unique ids, no secrets, privacy links
node scripts/test-api.mjs   # the door: origin, caps, no client prompt, no text logging
```

Every entry may carry a `checked` date; when it does not, the proxy falls back to
`KB_CHECKED` (2026-12-29). The answer shows the oldest date among the entries it
used, so a stale entry is visible instead of hidden behind one global label. Add a
per-entry date as you re-check an entry and the line gets more precise.

`S8` and `S20` are general-practice sources with no single named document. They
are shown as "general practice" and never as an official anchor. If you can name
the document behind an entry, add the source and its URL so the line improves.

## Known limits

- Chinese answers are machine translations of English source text; the page says so.
- Clinic card acceptance is not verified anywhere in the data, so the pages say
  "call before you go" rather than promising a check.
- The proxy's rate limits live in memory per instance. Fine as a brake, not a
  billing guarantee.
