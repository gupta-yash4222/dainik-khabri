# Dainik Khabari

A small, mobile-first web app that helps a Dainik Jagran reader turn an interesting story into a ready-to-post message for X, with its source attached.

Requirements are in [`web-app-requirements.md`](web-app-requirements.md).

## What it does

1. **Enter**: type a note in Hindi or take a photo of a handwritten note.
2. **Check**: AI reads the handwriting. She corrects it side-by-side with the photo, and unclear words are marked `[अस्पष्ट]`.
3. **Prepare**: AI proofreads and rewrites the note in the saved tone without adding facts. Anything worth double-checking is listed.
4. **Source**: the app searches jagran.com, opens each result to verify it is a real article, and asks the AI whether it is the same story. She picks one or chooses "None of these". If no article is found, she photographs the newspaper, then crops, straightens and brightens the clipping and adds edition/date/page.
5. **Review**: the app shows the final post with a `Source: Dainik Jagran — <link>` line and a live X character count. She copies it and downloads the clipping, then posts manually on X. The app never logs in to or posts on X.

Work in progress is saved in the browser (localStorage), so a refresh does not lose it.

## Stack

- **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4**: one project for the UI and the server API, which keeps API keys off the phone.
- **Any OpenAI-compatible AI provider** via the `openai` SDK (`chat.completions`): Gemini, GitHub Models, Groq, OpenRouter, OpenAI, etc. Switch providers with env vars only.
- **Two article sources, searched in parallel.** Jagran's `robots.txt` disallows its own `/search/` pages, so the app does not use them.
  - **Jagran's news sitemap** (`all-news-sitemap.xml`, advertised in `robots.txt`): a free list of the latest ~2,500 articles (about two days) with Hindi headlines and English keywords. The server matches the note against it locally, so this catches stories from today's paper that web search hasn't indexed yet. It is cached for 10 minutes.
  - **Tavily or Brave Search API**, restricted to `jagran.com`, for older stories.
  - The app opens each candidate article page to confirm it is a real article, reads its `NewsArticle` metadata, and the AI then judges whether it is the same story.
- `react-easy-crop` for the clipping editor, `twitter-text` for X-accurate character counting, and `zod` for validating requests and AI replies.

```
src/app/api/transcribe     photo → text (vision model)
src/app/api/rewrite        note + tone → draft + flags
src/app/api/find-source    note → verified jagran.com candidates (or none / unavailable)
src/app/api/config         what is configured (no secrets)
src/lib/server/*           AI client, prompts, search, Jagran URL rules + metadata parsing
src/components/*           the five steps, clipping editor, tone settings
```

## Run locally

Requires Node 20.9+.

```bash
npm install
cp .env.example .env.local   # then fill in AI_API_KEY and TAVILY_API_KEY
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
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | OpenAI-compatible endpoint for rewriting and source checks |
| `AI_VISION_MODEL` | Image-capable model for reading handwriting (defaults to `AI_MODEL`) |
| `AI_JSON_MODE` | `off` if the provider rejects JSON mode |
| `SEARCH_PROVIDER`, `TAVILY_API_KEY` / `BRAVE_API_KEY` | Jagran source search |
| `APP_PASSCODE` | Optional shared passcode. Set it on any public deployment |

Missing keys show a setup message. Without a search key, the source step can still find stories from the last ~2 days via the sitemap. "No matching article" is shown only when both the sitemap and web search worked; otherwise the app reports "search unavailable" and offers the newspaper-photo fallback.

## Hosting

GitHub **Pages** is not suitable because it serves static files only. It cannot run the API routes or keep keys secret. Instead, push this repo to GitHub and connect it to one of these hosts:

- **Vercel Hobby (recommended, free)**: import the GitHub repo, add the env vars, and deploy. Each `git push` redeploys automatically. Free tier is for personal, non-commercial use. Request bodies are limited to 4.5 MB, so the app downscales photos before upload.
- **Netlify** or **Cloudflare Workers** (via OpenNext): also free and Git-connected.
- **Render** free web service: works, but sleeps when idle, so the first request is slow.

Always set `APP_PASSCODE` on a public URL.
