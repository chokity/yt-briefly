# YT Briefly

Firefox add-on that loads the transcript on YouTube video pages and uses an AI model of your choice
(**Anthropic Claude**, **OpenAI** or **Google Gemini**; the default is Claude Haiku 5.5) to show a short
summary: the key message, bullet points with **clickable timestamps**, a **verdict** on whether the
video delivers what its title promises, and optionally a conclusion.

The interface is available in English (default), German, Spanish and French. Independently of that,
summaries are in German by default (configurable: German, English, Spanish, French or the video's language).

## Requirements

- Firefox ≥ 140 (desktop)
- Node.js ≥ 20
- An API key from at least one provider:
  [Claude Console](https://platform.claude.com/settings/keys),
  [OpenAI Platform](https://platform.openai.com/api-keys) or
  [Google AI Studio](https://aistudio.google.com/apikey)

## Build and run

```bash
npm install
npm run build        # bundles into dist/
npm start            # starts Firefox with the add-on in the persistent profile .firefox-profile/
npm run start:fresh  # starts with an empty throwaway profile
```

`npm start` uses the development profile `.firefox-profile/` in the project folder. API keys, settings and
history persist there across restarts. To reset, quit Firefox and delete the folder.
The start script lives in `scripts/start-firefox.mjs`.

Alternatively, load it manually: `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on…" →
select `dist/manifest.json`.

More scripts:

| Command | Purpose |
|---|---|
| `npm run watch` | Rebuild on changes (with source maps) |
| `npm test` | Unit tests (vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint + `web-ext lint` |
| `npm run package` | ZIP for distribution into `web-ext-artifacts/` |
| `npm run sign:check` | Dry run for signing: build, lint, source archive, no upload |
| `npm run sign` | Sign with Mozilla (unlisted) and download the installable `.xpi` |

## Signing (install in regular Firefox)

Release builds of Firefox only install add-ons signed by Mozilla. Signing on the **unlisted** channel is free,
does not publish anything on addons.mozilla.org (AMO), and usually finishes within minutes after an automated
review. The result is an `.xpi` that installs in any Firefox like a regular add-on.

One-time setup:

1. Sign in at [addons.mozilla.org](https://addons.mozilla.org/developers/) and accept the developer agreement.
2. Create API credentials at <https://addons.mozilla.org/developers/addon/api/key/>
   (JWT issuer = API key, JWT secret = API secret).
3. Store them either in your shell or in the git-ignored file `.amo.env` in the project root:

   ```bash
   WEB_EXT_API_KEY=user:12345678:123
   WEB_EXT_API_SECRET=your-secret
   ```

Each release:

1. Raise `version` in `manifest.json` (and `package.json`). AMO accepts every version number only once.
2. Commit all changes. The source archive is built from the last commit with `git archive`, and the script
   refuses to run with uncommitted changes.
3. Run `npm run sign:check` and then `npm run sign`.

The script bundles the add-on, runs `web-ext lint`, packs the source code into
`web-ext-artifacts/yt_briefly-<version>-source.zip` and submits both with `web-ext sign --channel=unlisted`.
AMO requires the source because esbuild bundles and minifies the code. Build instructions for the reviewers are in
`amo-metadata.json`. When the signature is ready, the `.xpi` is downloaded into `web-ext-artifacts/`.
Install it via drag and drop onto Firefox or via `about:addons` → gear icon → "Install Add-on From File…".

The add-on ID is `yt-briefly@chokity`. Keep it unchanged: Firefox and AMO identify the add-on by it, and updates
of a signed add-on only work with the same ID.

## Usage

1. Open the options page via the add-on menu → "Settings":
   - Pick the interface language under **Interface language**. The panel, history and settings
     switch immediately; a summary already on screen appears in the new language from the next one on.
   - Choose a **Provider** (Anthropic, OpenAI or Gemini).
   - Enter the API key and click **Load models**. This loads the provider's available models,
     checks the key along the way (costs no tokens) and saves it.
   - Pick a model under **Model**. Each provider keeps its own key and model; when you switch
     providers, that provider's key is used.
2. Open a video at `youtube.com/watch?v=…`.
3. Next to the button, choose the length: **Short**, **Medium** or **By chapter**. The choice is saved as
   the default. Then click **✦ Summarize** or press **Alt+Shift+S**.
4. In the panel:
   - The **timestamp** before each bullet point (e.g. `3:42`) jumps to that position in the video.
   - The **verdict** shows whether the video delivers what its title promises
     (✓ yes · ◐ partly · ! title promises more), with a one-sentence reason.
     It is based on the transcript only; the model does not see images or demonstrations.
   - Icon bar (tooltip on hover): **Copy as text** (with timestamps and verdict),
     **Copy as Markdown** (to the clipboard, e.g. for pasting into Obsidian), **Regenerate**
     (bypasses the history), **Open history**, **Close**. After copying, the button briefly shows a checkmark.

### History

Every summary is stored locally, up to 500 entries; the least recently used are dropped first.
If you open the same video again (same language, length and model), the summary comes from the history
and costs nothing. Each entry shows which model created it. Open the history page via the **toolbar icon**,
the **Open history** button in the panel, or the settings. There you can:

- search titles, key messages and bullet points,
- expand bullet points with their timestamps (the links open the video at that position),
- copy individual entries as Markdown (M↓ icon),
- delete individual entries (trash icon) or the whole history.

### Markdown export

**Copy as Markdown** (in the panel and on the history page) puts the summary on the clipboard,
e.g. for pasting into an Obsidian note. The file has YAML front matter (`title`, `url`, `date`, `verdict`, `tags`), and
every timestamp is a link to the matching position in the video:

```markdown
---
title: "Rust in 100 Seconds"
url: https://www.youtube.com/watch?v=…
date: 2026-12-12
verdict: delivers
tags: [youtube, summary]
---

# [Rust in 100 Seconds](https://www.youtube.com/watch?v=…)

> Key message in one sentence.

**Verdict:** ✓ Delivers what the title promises – …

## Key points

- [1:01](https://www.youtube.com/watch?v=…&t=61s) Borrow Checker
```

You set the language (German / English / Spanish / French / video language) on the options page, along with
the default length.

### Questions about the video (chat)

Below every summary is the field **Ask about this video**. The selected model answers based only on
the transcript, in the language of the question, and backs up statements with timestamps like [1:05].
Clicking one jumps to that position in the video. If something is not in the transcript, it says so instead of guessing.

- Follow-up questions refer to the chat so far (up to 20 messages).
- The transcript sits at the start of every request. For Claude a cache breakpoint is set there; OpenAI
  and Gemini cache identical prefixes automatically. From the second question on, the transcript therefore
  usually costs only a fraction (the cache lasts a few minutes).
- The chat is not saved. It starts over with a new summary or a different video.

### Token counter

The bar below the video always shows usage on the right: input and output tokens for the
current video (summaries and questions combined) and the overall total. The footer of a
summary and each chat answer additionally show the tokens of that exact request.

- It is based on the usage figures the providers report. For Anthropic, input includes cache tokens;
  for OpenAI and Gemini, output includes thinking tokens.
- Refused or truncated answers are counted too, since they also cost money.
- Summaries from the history cost nothing and are not counted.
- In the settings under **Token usage** you find the exact totals per provider, since when counting started,
  and a button to reset.

### Chapter mode

"By chapter" summarizes the video section by section, 1–3 sentences per chapter with a jump link.
This is most useful for long videos, courses and talks.

- **Video has its own chapters:** The add-on reads them from the page and passes them to the model. Titles,
  order and timestamps then come from the video; the model only translates the titles if needed. The
  footer shows "N video chapters".
- **Video has no chapters:** The model creates 3–12 thematic sections itself ("sections chosen by
  the model"), with timestamps from the transcript.
- The mode allows more output (up to 16,000 instead of 6,000 tokens). Even for a 4.5-hour course
  this stays in the cent range with Haiku.

## How it works

```
Content Script (youtube.com)            Background (Event Page)                 AI provider
  Button + Panel (Shadow DOM)  ──msg──▶  Key + model of the active        ──▶   Anthropic (SDK)
  Load transcript                        provider from storage.local            OpenAI (fetch)
                                         History (500 entries, LRU)             Gemini (fetch)
```

**Transcript** – two strategies, one after the other:

1. *Caption tracks* from the player response (`captionTracks`, `fmt=json3`).
   YouTube now often returns these URLs empty when a "PO token" is missing; then step 2 kicks in.
2. *DOM fallback*: The add-on opens YouTube's transcript panel, reads the segments
   and closes the panel again. In practice this is currently the main path.

Both paths return segments with a start time.

**Timestamps** ([`src/shared/time.ts`](src/shared/time.ts)):

1. The segments are merged into blocks of at least 20 seconds. Each block is sent to the model as
   `[m:ss] Text`. This costs roughly 10–20 % more input tokens.
2. The model gives the timestamp for each bullet point, exactly as in the transcript.
3. The code converts it to seconds and snaps it to the start of the matching block. A mistyped
   or invented time therefore always lands on a real position; if it is unusable, the jump button is omitted.

All YouTube selectors are in [`src/content/selectors.ts`](src/content/selectors.ts). If YouTube changes
its markup, this is the only place to adjust.

**Model call** ([`src/background/providers/`](src/background/providers/)) – one shared
interface (`listModels`, `complete`) with three implementations. All receive the same JSON schema
(`tldr` / `points[{text, timestamp}]` / `chapters[{title, timestamp, summary}]` / `conclusion` /
`verdict{rating, reason}`) and the same check for refusal and truncation:

| Provider | Model list | Request | Structured output |
|---|---|---|---|
| Anthropic | SDK `models.list` | SDK `messages.create`, `effort: "low"` if the model supports it | `output_config.format`, otherwise schema in the prompt (based on Models API capabilities) |
| OpenAI | `GET /v1/models` (chat models only) | `POST /v1/chat/completions`, `max_completion_tokens` | `response_format: json_schema` (strict) |
| Gemini | `GET /v1beta/models` (`generateContent` only) | `POST …:generateContent`, key in header | `responseMimeType` + `responseJsonSchema` |

The system prompt is in [`src/background/prompt.ts`](src/background/prompt.ts).

## Security and privacy

- **Permissions:** `storage` (settings, history) and
  access to `www.youtube.com`, `api.anthropic.com`, `api.openai.com` and
  `generativelanguage.googleapis.com`.
- The API keys (one per provider) are stored only in `browser.storage.local` of this Firefox profile. They are used exclusively in the
  background script, never in YouTube's page context, never in URLs and never logged. A key is only sent
  to its own provider.
- The SDK is created with `dangerouslyAllowBrowser: true`. That SDK warning targets websites that
  ship *someone else's* key to visitors. Here it is the user's own key in their own
  extension. **Do not distribute the add-on with a built-in key.**
- When summarizing and asking questions, the video title and transcript are sent to the selected provider. No other
  data is transmitted, and there is no telemetry.
- Model output is rendered only via `textContent` (ESLint rule against `innerHTML`).
- Costs depend on the selected model. Example: Claude Haiku 5.5 costs $0.10 per 1M input tokens and $0.50 per 1M output tokens
  (up to 100k prompt tokens). A one-hour video has roughly 10–15k tokens. From about 400,000 characters the
  add-on asks for confirmation first.

## Known limitations

- The add-on's name, description and keyboard shortcut text in Firefox itself (Add-ons Manager) stay
  in English; the language setting applies to the panel, history and settings.
- Shorts (`/shorts/…`) are not supported.
- The result depends on YouTube's markup and can break when it changes (see `selectors.ts`).
- Videos without captions/transcript cannot be summarized.
- With the DOM fallback, YouTube's transcript panel opens briefly.

## Project structure

```
src/
  background/  index.ts (messaging, keyboard shortcut), summarize.ts, chat.ts (questions about the video), prompt.ts, cache.ts
    providers/ common.ts (interface, errors), anthropic.ts, openai.ts, gemini.ts
  content/     index.ts (navigation, flow), ui.ts (panel), chapters.ts (video chapters), selectors.ts, navigation.ts, styles.ts
  transcript/  provider.ts, playerResponse.ts, tracks.ts, parse.ts, domFallback.ts
  options/     options.ts
  history/     history.ts (history page)
  shared/      types.ts, messages.ts, settings.ts, providers.ts, i18n.ts (translations EN/DE/ES/FR), usage.ts (token counter), time.ts (timestamps), chapters.ts, summary.ts, markdown.ts, icons.ts, pages.ts
  static/      options.html/.css, history.html/.css, icons/
test/          unit tests + fixtures
scripts/       start-firefox.mjs (persistent dev profile), sign.mjs (AMO signing)
amo-metadata.json  reviewer notes sent along when signing
```
