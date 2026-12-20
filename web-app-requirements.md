# Dainik Jagran to X: web app requirements

## Goal

Help my mother turn her own notes about a story she read in the Hindi edition of Dainik Jagran into a polished X post with a source readers can check. She should be able to do this on her phone without switching between writing, search and photo-editing apps.

This is a build brief for Claude Opus 5.5. It does not require a particular model or service at runtime.

## User flow

1. **Enter a story.** Type a note or photograph a handwritten note.
2. **Check the text.** Correct any transcription errors and confirm the story.
3. **Prepare the post.** Proofread and rewrite the note using the supplied tone instructions. Search Dainik Jagran for the story using the confirmed note.
4. **Attach a source.** Confirm the matching article or, if there is no match, scan the relevant part of the printed newspaper.
5. **Review and copy.** Edit the final post, check its source and copy it for X.

## Functional requirements

### 1. Story input and handwriting recognition

- Offer two clear choices: **Type a note** and **Photograph a handwritten note**. Support Hindi in Devanagari, including English names and numbers within Hindi text.
- For photos, allow the phone camera or an existing image. Show a preview with a retake or replace option.
- Extract the handwriting as editable text and show it alongside the photo. Let her correct names, dates, places and figures before continuing.
- If the handwriting is unreadable, explain what went wrong and offer a retake or manual entry. Never invent missing words.
- Both input methods must lead to the same editable note. A handwritten note is **not** the newspaper source.

### 2. Proofreading and tone

- Accept reusable tone instructions as context, separate from the story. She should not need to enter the instructions for every post.
- Correct spelling, grammar and punctuation, then produce a concise draft in the supplied voice. Preserve her perspective and the distinction between reported facts and her opinion.
- Do not add claims, quotes or details, change figures or turn uncertainty into fact. Flag unclear details for review.
- Keep the confirmed note available for comparison. Let her edit the draft or request a new version without losing the original.

### 3. Find the Dainik Jagran article

- Search [Dainik Jagran](https://www.jagran.com/) using distinctive details from the confirmed note, not wording introduced by the rewrite. Use Hindi keywords, names, location and date when available.
- Check that each candidate URL opens an individual article and that the reported event matches the note. A similar headline alone is insufficient. Never generate a URL from a guessed headline.
- Show the headline, publication date when available, link and a short explanation of the match. If several stories are plausible, let her open and choose one or select **None of these**.
- If important details conflict, show the discrepancy for review rather than silently changing the draft or attaching the article.
- Attach the selected URL to the post as `Source: Dainik Jagran — <article URL>`. Allow her to change or remove it before copying.
- Distinguish **No matching article found** from **Search unavailable**. On a search error, preserve the draft and offer retry or the print-source option.

### 4. Print-source fallback

- When no match is found or she rejects the suggestions, prompt her to photograph the **printed newspaper article**, not her notes.
- Allow camera capture or upload. Let her crop to the relevant clipping, straighten it and adjust readability. Show the result before she accepts it, with options to recrop or retake.
- Let her enter the edition, date and page number if known. Label the clipping as *Dainik Jagran, print edition* and include only the details she supplies.
- Present the approved clipping with the draft as its source. Do not substitute a homepage link or invent a digital article URL.

### 5. Final review and handoff to X

- Preview the editable post with its selected source. Make it clear if no source has been confirmed yet.
- For a web source, **Copy post** includes the article URL. For a print source, copy the text and print citation, provide **Download clipping**, and explain that the image must be attached separately on X.
- Keep publishing manual. Do not post automatically or require an X login for this first version.

## Usability and defaults

- Use a mobile-first layout, readable Hindi text, large controls and one clear next action per step.
- Keep entered text and draft edits intact when moving between steps or retrying a failed operation.
- Default to Hindi output unless the supplied context requests another language. If no tone is supplied, use clear, neutral Hindi. The final tone instructions will be provided separately.

## Acceptance scenarios

| Scenario | Expected result |
|---|---|
| She types a Hindi note and confirms an online match. | No photo is required. The copied draft includes the selected article URL. |
| Handwriting recognition misreads a place name. | She corrects it once. Both the rewrite and the search use the corrected name. |
| Two articles describe similar incidents in different cities. | She can inspect the candidates and reject either or both. No source is silently attached. |
| No article matches. | The app requests a newspaper photo, previews the crop and provides a downloadable clipping with a print citation. |
| Search times out after she edits the draft. | Her edits remain available. She can retry or use the print source. |
| She changes the tone and regenerates the draft. | The wording changes, but the confirmed facts, original note and selected source are preserved. |
