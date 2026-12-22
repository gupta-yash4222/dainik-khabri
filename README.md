# Dainik Khabari

A small, mobile-first web app that helps a reader of the Hindi newspaper **Hindustan** turn an interesting story into a fact-checked, ready-to-post message for X, with its source attached.

Requirements are in [`web-app-requirements.md`](web-app-requirements.md).

## What it does

1. **खबर (write)**: she types a note in Hindi or photographs a handwritten note. The AI shows how it understood the story (summary, key facts, unclear points), and she confirms it.
2. **अख़बार (newspaper)**: she photographs the printed article. The AI reads the photo while the server loads the chosen edition (default Delhi) and date from the Hindustan e-paper, then matches the photo against every story in it. She confirms the right story, shown with the e-paper's own cropped image. If it isn't there, she can try another date or edition, or crop her own photo into a captioned clipping.
3. **स्रोत (source)**: the app looks for the same story on livehindustan.com, opens each candidate to confirm it is a real article, and asks the AI whether it reports the same story as the printed one. The newest same-story article is picked automatically; if the newest ones tie, she chooses. With no match, the printed clipping is the source.
4. **जांच (check)**: the AI fixes only spelling, grammar and punctuation (each change is listed) and may suggest a better version in the saved tone. The post is fact-checked against the printed article and the online one. The X preview shows the source line and a 280-character count. Copying is blocked until the check passes or she confirms she checked it herself; print sources get a downloadable captioned clipping. The app never logs in to or posts on X.

Work in progress is saved in the browser (localStorage), so a refresh does not lose it.

## Stack

- **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4**: one project for the UI and the server API, which keeps API keys off the phone.
- **Any OpenAI-compatible AI provider** via the `openai` SDK (`chat.completions`): Gemini, GitHub Models, Groq, OpenRouter, OpenAI, etc. Switch providers with env vars only.
- **Hindustan e-paper** (`epaper.livehindustan.com`), read as described in `../epaper/EPAPER_IMAGE_URLS.md`: the edition page's `__NEXT_DATA__` gives the page list, and each page's story regions and story details come from the e-paper's JSON. The server validates the edition and date (the site silently serves its latest issue for unavailable dates), the page count and every ID and image URL, and never guesses URLs. An edition (~200 stories, about 230 e-paper requests) is loaded once and saved on the server, with its manifest (pages and story IDs per page), until 12:00 noon India time on the day after it was loaded. Later photos and fact-checks for that edition use the saved copy and make no e-paper requests. See [Saved e-paper editions](#saved-e-paper-editions). E-paper images are shown through `/api/epaper-image`, which fetches only e-paper article images.
- **livehindustan.com sources, searched in parallel**:
  - **Tavily or Brave Search API**, restricted to `livehindustan.com`, with two AI-written queries: the story's key facts in Hindi (names, places, numbers) and an English headline-style query (livehindustan.com URLs are English translations of the Hindi headline). Tavily uses `advanced` depth, 2 credits per query;
  - the site's **news sitemap** (latest articles only, cached 10 minutes), matched locally against the printed headline.

  The top results of each source are taken in turn (up to 10), opened, and judged by the AI.
  - Sections disallowed by `robots.txt` (`/news/`, `/s/`, `/web-stories`, …) are never used.
- `react-easy-crop` for the clipping editor, `twitter-text` for X-accurate character counting, and `zod` for validating requests and AI replies.

```
src/app/api/transcribe     handwritten note photo → text (vision model)
src/app/api/interpret      note → summary, key facts, unclear points
src/app/api/match-story    article photo + edition + date → matching e-paper stories
src/app/api/find-online    printed story → verified livehindustan.com articles, latest pick or tie
src/app/api/proofread      post + printed story → grammar-only correction + optional better version
src/app/api/verify         post + printed story (+ online URL) → claim-by-claim fact check
src/app/api/epaper-image   e-paper article image proxy
src/app/api/config         what is configured (no secrets)
src/lib/server/*           AI client, prompts, e-paper + livehindustan parsing, search
src/lib/story-match.ts     photo ↔ e-paper story matching (calibrated on a live edition)
src/components/*           the four steps, clipping editor, settings
```

## How fact-checking works

- The **writer and the checker are separate AI calls**. The checker runs at temperature 0, sees only the post and the references, and is told to use no outside knowledge. Set `AI_VERIFY_MODEL` to use a stronger model for checking.
- The references are re-fetched by the server, never taken from the browser: the e-paper story text (from the server's saved edition, or re-read by e-paper ID) and its cropped image, plus the full `articleBody` of the chosen livehindustan.com article. For her own photo clipping, the clipping image and the text read from it are used.
- The checker splits the post into claims and marks each as supported, contradicted, missing or her opinion. Dropping an attribution ("मेयर ने कहा") counts as contradicted.
- **The app decides the verdict in code, not the AI.** The post passes only if it has factual claims and every one is supported. A non-AI check also confirms that every number in the post appears in the reference (digits, Devanagari digits or common Hindi number words).
- Proofreading is kept only if it looks like proofreading: if the "corrected" text is much shorter or longer, her own text is kept.
- AI checks can still be wrong in either direction, so the app always shows the claim list and lets her open the source.

## Run locally

Requires Node 20.9+.

```bash
npm install
cp .env.example .env.local   # then fill in AI_API_KEY (and optionally TAVILY_API_KEY)
npm run dev                  # http://localhost:3000
```

To try it on a phone over the same Wi-Fi, use HTTPS as described below.

### Local HTTPS (for testing on a phone)

```bash
npm run dev:https
```

This runs `scripts/dev-cert.sh`, which uses `openssl` to create a private local CA (once) and a certificate for `localhost`, the Mac's `<name>.local` hostname and its current Wi-Fi IP. It then starts the dev server on all interfaces at `https://<host>:3000`. The files go in `certificates/`, which git ignores. If the Wi-Fi IP changes, just run the command again.

Nothing is added to any trust store, so browsers warn until you trust `certificates/dev-ca.pem`. Choose one:

- **Accept the warning**: tap "Advanced → Proceed" on Android Chrome or "Show Details → visit this website" on iPhone Safari.
- **Trust it on the Mac**: `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain certificates/dev-ca.pem`
- **Trust it on a phone**:
  - Transfer `dev-ca.pem` to the phone.
  - **iPhone**: install it as a profile, then enable it under Settings → General → About → Certificate Trust Settings.
  - **Android**: Settings → Security → Encryption & credentials → Install a certificate → CA certificate.

Keep `certificates/dev-ca-key.pem` private: anyone who has it and whose device trusts the CA could impersonate HTTPS sites to that device. To undo everything, delete `certificates/` and remove the trusted CA.

Checks:

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

## Configuration

See [`.env.example`](.env.example). Summary:

| Variable | Purpose |
| --- | --- |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | OpenAI-compatible endpoint for interpreting, proofreading and source checks |
| `AI_VISION_MODEL` | Image-capable model for reading handwriting and newspaper photos (defaults to `AI_MODEL`) |
| `AI_VERIFY_MODEL` | Optional model for fact-checking (defaults to `AI_VISION_MODEL`); must support images, because the printed article image is checked too |
| `AI_JSON_MODE` | `off` if the provider rejects JSON mode |
| `SEARCH_PROVIDER`, `TAVILY_API_KEY` / `BRAVE_API_KEY` | livehindustan.com source search (optional) |
| `APP_PASSCODE` | Optional shared passcode. Set it on any public deployment |

The default edition (Delhi) and the tone are set in the app's ⚙️ settings. Missing keys show a setup message. Without a search key, the source step still finds stories from the last few days via the livehindustan.com sitemap. "No matching article" is shown only when every search and the sitemap worked; otherwise the app reports "search unavailable" and falls back to the printed clipping.

## Hosting

GitHub **Pages** is not suitable because it serves static files only. It cannot run the API routes or keep keys secret. Instead, push this repo to GitHub and connect it to one of these hosts:

- **Vercel Hobby (recommended, free)**: import the GitHub repo, add the env vars, and deploy. Each `git push` redeploys automatically. Free tier is for personal, non-commercial use. Request bodies are limited to 4.5 MB, so the app downscales photos before upload.
- **Netlify** or **Cloudflare Workers** (via OpenNext): also free and Git-connected.
- **Render** free web service: works, but sleeps when idle, so the first request is slow.

Always set `APP_PASSCODE` on a public URL.

### Saved e-paper editions

Loaded editions are saved as JSON files on the server, one per edition and date (about 0.5 MB each), never on her phone. Each file expires at 12:00 noon India time on the day after it was loaded and is deleted on the next save. Editions where some stories failed to load are not saved; they are kept in memory for 5 minutes.

- **Locally, Render or Azure App Service**: saved in `.cache/epaper/` in the project folder (git ignores it), or in `EPAPER_CACHE_DIR`.
- **Vercel**: only `/tmp` is writable, so files are saved there. `/tmp` is per server instance and is cleared when the instance is recycled, so on Vercel the edition is sometimes loaded again. For a copy that always survives, use a host with a persistent disk.
