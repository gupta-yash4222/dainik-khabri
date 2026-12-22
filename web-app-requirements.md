# Hindustan to X: web app requirements

## Goal

Help my mother turn her own notes about a story she read in the Hindi newspaper **Hindustan** into a fact-checked X post with a source readers can check. She should be able to do this on her phone without switching between writing, search and photo-editing apps.

This is a build brief for Claude Opus 5.5. It does not require a particular model or service at runtime.

## User flow

1. **Write the story.** Type a note or photograph a handwritten note. The app shows how it understood the story, and she confirms it.
2. **Photograph the newspaper article.** The app finds the same article in the Hindustan e-paper ([epaper.livehindustan.com](https://epaper.livehindustan.com/)).
3. **Find the online source.** The app finds the same story on [livehindustan.com](https://www.livehindustan.com/), preferring the newest article. If articles tie, she chooses.
4. **Check and post.** The app fact-checks and proofreads her post, offers an optional better version, and she copies the post for X.

## Functional requirements

### 1. Write and confirm the story

- Offer two clear choices: **Type a note** and **Photograph a handwritten note**. Support Hindi in Devanagari, including English names and numbers within Hindi text.
- For photos, extract the handwriting as editable text. Mark unreadable words instead of guessing. A handwritten note is **not** the newspaper source.
- Show back how the AI understood the note: a one-line summary, the key facts (who, what, where, when, numbers) and questions about anything unclear. The facts must come only from her note.
- She confirms the interpretation or edits the note and asks again. Nothing proceeds until she confirms.

### 2. Find the article in the e-paper

- Ask for a photo of the **printed article**. Default the edition to Delhi; she can change the edition (and the default in settings) and the issue date.
- Load that edition from the e-paper as described in `epaper/EPAPER_IMAGE_URLS.md`:
  - Validate that the returned edition and issue date match the request. The site silently serves its latest issue for unavailable dates; treat that as "not available".
  - Check the page count and duplicate pages.
  - Use only story IDs and image URLs from the e-paper's own data. Never guess or construct URLs.
  - Report access checks or errors as "e-paper unavailable", not as "not found".
  - Save each fully loaded edition (its stories and manifest) on the server, not on her device, until 12:00 noon India time on the day after it was loaded, so the e-paper is read about once a day per edition.
- Read the headline and text from her photo, then match them against every story in the edition. Show the best matches with the e-paper's cropped article image, headline, page and a strong/possible label. She confirms one.
- If the story isn't found, offer: a different date or edition, a retake, or **use her own photo as the clipping** (crop, straighten, adjust; captioned "Hindustan (print), <edition>, <date>, page <n>").

### 3. Find the livehindustan.com source

- Search livehindustan.com for the confirmed printed story using its own headline and text, not her note. Use a web search API restricted to livehindustan.com, with AI-written queries in Hindi (key facts) and English (livehindustan.com URLs are English translations of the headline), plus the site's news sitemap (latest articles only).
- Open each candidate to confirm it is a single article (canonical URL, `NewsArticle` data). Exclude sections disallowed by `robots.txt`. Never generate a URL.
- Ask the AI whether each article reports the **same** story as the printed article. Drop different stories; show related ones only as unconfirmed.
- Among same-story articles, pick the **latest** published one automatically. If the latest ones were published in the same minute (or have no date), **ask her to choose**.
- If no article is found, use the e-paper crop (or her clipping) as the source: `Source: Hindustan (print), Delhi, 22 Dec 2026, page 3 (photo attached)`.

### 4. Fact-check, proofread and post

- **Proofread only**: correct spelling, grammar and punctuation without changing facts, wording style or length. List each change. If the AI rewrites instead, keep her text.
- **Fact-check** the post claim by claim against the printed article (text and image) and, if chosen, the online article. Numbers are also checked without AI. The verdict is decided in code; any change to the post or source requires a new check.
- **Suggestions**: optionally offer a better post in the saved tone, using only facts from the printed article. She chooses whether to use it; it is fact-checked like any other text.
- Show the X preview with `Source: Hindustan — <URL>` or the print citation and a 280-character count. Copying is blocked until the check passes or she confirms she has checked the facts herself. For print sources, offer **Download clipping**.
- Keep publishing manual. Do not post automatically or require an X login.

## Usability and defaults

- Mobile-first layout, readable Hindi, large controls and one clear next action per page.
- Keep entered text and choices when moving between pages, retrying or reloading.
- Default edition: Delhi. Default tone: clear, neutral Hindi (editable in settings).

## Acceptance scenarios

| Scenario | Expected result |
|---|---|
| She types a note and photographs today's article. | The e-paper story is found as a strong match; the newest same-story livehindustan.com article is picked; the post passes the fact-check and copies with its URL. |
| The photo is of an article from another day's paper. | No "strong" match is claimed; she can change the date or use her own photo as the clipping. |
| Two same-story articles were published in the same minute. | Nothing is picked automatically; she must choose one. |
| No online article exists. | The print crop becomes the source, with a print citation and a downloadable captioned clipping. |
| She changes a number in the post. | The previous check no longer applies; copy is blocked until the new check passes or she confirms. |
| The e-paper is down or the date is not yet published. | The app says so (not "not found") and offers retry, another date or her own photo. |
