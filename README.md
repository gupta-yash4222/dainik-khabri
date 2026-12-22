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

- **Azure Container Apps (chosen)**: a Docker image built by GitHub Actions and stored in GitHub Container Registry, with saved editions on an Azure Files share. See [Azure Container Apps](#azure-container-apps).
- **Vercel Hobby (free)**: import the GitHub repo, add the env vars, and deploy. Each `git push` redeploys automatically. Free tier is for personal, non-commercial use. Request bodies are limited to 4.5 MB, so the app downscales photos before upload.
- **Netlify** or **Cloudflare Workers** (via OpenNext): also free and Git-connected.
- **Render** free web service: works, but sleeps when idle, so the first request is slow.

Always set `APP_PASSCODE` on a public URL.

### Saved e-paper editions

Loaded editions are saved as JSON files on the server, one per edition and date (about 0.5 MB each), never on her phone. Each file expires at 12:00 noon India time on the day after it was loaded and is deleted on the next save. Editions where some stories failed to load are not saved; they are kept in memory for 5 minutes.

- **Azure Container Apps**: saved on the Azure Files share mounted at `/data`, so they survive restarts, updates and scale-to-zero.
- **Locally, Render or Azure App Service**: saved in `.cache/epaper/` in the project folder (git ignores it), or in `EPAPER_CACHE_DIR`.
- **Vercel**: only `/tmp` is writable, so files are saved there. `/tmp` is per server instance and is cleared when the instance is recycled, so on Vercel the edition is sometimes loaded again. For a copy that always survives, use a host with a persistent disk.

## Azure Container Apps

The app runs as one container that scales to zero when idle. Files involved:

| File | Purpose |
| --- | --- |
| `Dockerfile` | Builds the Next.js standalone server (`node server.js`, port 3000, non-root user). `.dockerignore` keeps `.env*`, `.cache` and certificates out of the image. |
| `.github/workflows/container.yml` | On every push to `main`: typecheck, lint and tests, then build and push `ghcr.io/<owner>/<repo>:sha-<commit>` and `:latest`. Optionally updates the Azure app. |
| `infra/main.bicep` | Log Analytics (capped at 0.1 GB/day), a storage account with a 1 GB `epaper` file share, the Container Apps environment and the app (0.5 vCPU, 1 GiB, 0–1 replicas, HTTPS ingress, keys stored as secrets). |

Keys are never in the image or in git. They are stored as Container Apps secrets.

### 1. Push to GitHub and build the image

1. Create an empty repository on your GitHub account (here `dainik-khabri`). It can be private.
2. Push this folder:

   ```bash
   git remote add origin https://github.com/gupta-yash4222/dainik-khabri.git
   git push -u origin main
   ```

3. Under the repository's **Actions** tab, wait for the **Container** workflow to finish. The image is then at `ghcr.io/gupta-yash4222/dainik-khabri` (named after the repository) (see your profile, **Packages**).

### 2. Let Azure pull the image

Choose one:

- **Public package (simplest)**: open the package, then **Package settings**, **Change visibility**, **Public**. The image contains only the built app and no keys. Anyone could download it.
- **Private package**: create a **classic** personal access token (GitHub, **Settings**, **Developer settings**; fine-grained tokens don't work with the container registry) with only the `read:packages` scope. Azure uses it to pull. When it expires, update it with step 6.

### 3. Create the Azure resources

Run in a terminal. You need the Azure CLI (`brew install azure-cli`).

```bash
az login
az account set --subscription "<subscription name or id>"
az extension add --name containerapp --upgrade
az provider register --namespace Microsoft.App --wait
az provider register --namespace Microsoft.OperationalInsights --wait
az provider register --namespace Microsoft.Storage --wait

RG=dainik-khabari-rg
GH_USER=gupta-yash4222
IMAGE=ghcr.io/$GH_USER/dainik-khabri
az group create --name $RG --location centralindia

# Typed without echo, so the keys stay out of the terminal history.
read -rsp "Gemini API key: " AI_KEY; echo
read -rsp "Tavily API key: " TAVILY_KEY; echo
read -rsp "App passcode for her phone: " PASSCODE; echo
read -rsp "GitHub read:packages token (Enter if the package is public): " GHCR_TOKEN; echo

az deployment group create --resource-group $RG --template-file infra/main.bicep \
  --parameters image=$IMAGE:latest \
    aiApiKey="$AI_KEY" tavilyApiKey="$TAVILY_KEY" appPasscode="$PASSCODE" \
    ghcrUsername="${GHCR_TOKEN:+$GH_USER}" ghcrToken="$GHCR_TOKEN" \
  --query properties.outputs.url.value --output tsv
```

The last command prints the app URL, for example `https://dainik-khabari.<random>.centralindia.azurecontainerapps.io`. Open it on her phone, enter the passcode once and add the page to the home screen. Azure provides HTTPS, which the camera needs.

Optional parameters (add as `name=value` after `--parameters`): `aiVerifyModel=gemini-3.5-flash` (stronger fact-checking), `aiModel=…`, `appName=…`, `minReplicas=1` (always warm, see costs).

### 4. Deploy updates automatically (optional)

Without this, each push still builds a new image, but Azure keeps running the old one until step 5. To let GitHub roll the app forward on every push, give the workflow a sign-in to Azure that needs no stored password (OpenID Connect):

```bash
REPO=$GH_USER/dainik-khabri
# GitHub identifies the repository by name and numeric ID in its sign-in token,
# e.g. repo:gupta-yash4222@70295771/dainik-khabri@1506987889:ref:refs/heads/main
SUBJECT=$(curl -s https://api.github.com/repos/$REPO | python3 -c \
  "import sys,json; r=json.load(sys.stdin); print(f\"repo:{r['owner']['login']}@{r['owner']['id']}/{r['name']}@{r['id']}:ref:refs/heads/main\")")
APP_ID=$(az ad app create --display-name dainik-khabari-github --query appId --output tsv)
az ad sp create --id $APP_ID
az role assignment create --assignee $APP_ID --role "Container Apps Contributor" \
  --scope $(az group show --name $RG --query id --output tsv)
az ad app federated-credential create --id $APP_ID --parameters "{
  \"name\": \"github-main\",
  \"issuer\": \"https://token.actions.githubusercontent.com\",
  \"subject\": \"$SUBJECT\",
  \"audiences\": [\"api://AzureADTokenExchange\"]
}"
echo "AZURE_CLIENT_ID=$APP_ID"
az account show --query "{AZURE_TENANT_ID:tenantId, AZURE_SUBSCRIPTION_ID:id}" --output yaml
```

On GitHub, go to the repository's **Settings**, **Secrets and variables**, **Actions**, **Variables**, and add `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` (printed above), `AZURE_RESOURCE_GROUP` = `dainik-khabari-rg` and `AZURE_CONTAINER_APP` = `dainik-khabari`. The identity can only manage container apps in this resource group. If the deploy job fails with `AADSTS700213`, the subject differs: copy the "subject claim" from the job log into the federated credential.

### 5. Day-to-day commands

```bash
# Deploy a specific build by hand (tag from the Actions run or the package page)
az containerapp update -n dainik-khabari -g $RG --image $IMAGE:sha-<commit>

# Live logs
az containerapp logs show -n dainik-khabari -g $RG --follow

# Change a key or the passcode, then restart
az containerapp secret set -n dainik-khabari -g $RG --secrets ai-api-key=<new-key>
az containerapp revision restart -n dainik-khabari -g $RG \
  --revision $(az containerapp show -n dainik-khabari -g $RG --query properties.latestRevisionName -o tsv)
```

The secret names are `ai-api-key`, `tavily-api-key`, `app-passcode` and `ghcr-token`. Re-running step 3 is also safe. It keeps the saved editions and resets every setting to the values you pass.

### 6. Costs

Approximate monthly costs, against the subscription's ₹12,500 credit:

| Resource | Cost |
| --- | --- |
| Container Apps, scale to zero (default) | ₹0. A few hours of use a month stays inside the free allowance (180,000 vCPU-seconds, 360,000 GiB-seconds, 2 million requests). The first request after about 5 idle minutes takes roughly 10 seconds. |
| Container Apps, `minReplicas=1` (always warm) | About ₹800–1,000 |
| Azure Files share (1 GB limit, ~15 MB used) | Under ₹10 |
| Log Analytics (capped at 0.1 GB/day; first 5 GB a month free) | ₹0 |
| GitHub Container Registry | ₹0 |

Gemini and Tavily are billed by their own free tiers, not by Azure. To be warned early, add a budget under **Cost Management**, **Budgets** (for example ₹1,000 a month with an alert at 50%). To remove everything: `az group delete --name dainik-khabari-rg`.
