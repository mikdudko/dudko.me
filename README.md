# Mikalai Dudko, personal site

Static site, no build step. Everything in `public/` is what goes live, plus one small Worker (`src/worker.js`) behind the pitch and follow forms.

## Deploy

Cloudflare Workers (static assets), connected to this GitHub repo (`mikdudko/dudko.me`). `wrangler.jsonc` tells Cloudflare to serve `public/` and run `src/worker.js` for anything that isn't a file.

- Build command: none (leave empty)
- Deploy command: `npx wrangler deploy`

Every push to `main` deploys. Other branches get preview URLs.

## Forms

The pitch form, the follow form and the "I want to test it" form in the AI voice tool's card post to `/api/pitch`, `/api/follow` and `/api/test`. The Worker emails each one to dudko.mikalai@gmail.com from `forms@dudko.me`, with the visitor's email as reply-to when they gave one. If the send fails, the pitch form offers the visitor's email app, Gmail or copying the text, and the other two show a prefilled email link.

The test form has two sides: "I want to test it" needs a contact, and "I know someone who would" also asks who, without asking for that person's own contacts.

This depends on Cloudflare Email Routing being on for dudko.me with dudko.mikalai@gmail.com verified as a destination address. Sends to a verified destination are free on every plan. The `EMAIL` binding is locked to that one address, and a rate limit (5 posts a minute per IP) plus a hidden honeypot field keep bots out.

Local run: `npx wrangler dev` (needs Node). The email binding is simulated locally: nothing is sent, and wrangler prints where it saved each message.

## Interactive parts

All of it is plain JavaScript in `app.js`, with the copy in the HTML. Everything also works by keyboard and touch, and calms down for visitors who prefer reduced motion.

- **Timeline** (top of Journey): one lane per wallet card. Dates are the `data-from` / `data-to` months on each lane, both included; a lane without `data-to` runs on to the current month. The lines of the story are the `<li data-at="YYYY-MM">` items: each one shows from its month until the next. To add a project or close one, change those attributes on both pages.
- **Links to a card**: `dudko.me/#next`, `/#test` (straight to the test form), `/#nodly` and `/#nodly-game` open the right card, so they can be shared.
- **"Something is coming"**: each tap on the capsule shows the next `.hint`.
- **2 years of Nodly in 20 seconds**: the mini-game in the Nodly card. Its lines are the `data-chips`, `data-after` and `data-no` lists. The falling backlog is `pile.js`, a small physics engine of our own, loaded when it's first needed.
- **Things I shipped** (full width after the fuckup counter): tags that drop into a box, to grab, throw, shake and tap for their story. Each one is a `.thing` button with `data-story` and, if there's somewhere to go, `data-link` and `data-link-text`. It uses `pile.js` too.
- **My people**: a pile of photos to drag or tap through.
- **Five hidden capsules** (`.egg`): behind the hero photo, on the timeline around July 2025, in fuckup #1, on the last photo of the pile and in the footer. Finding all five opens the pitch form with "a coffee" picked. The count stays in the visitor's browser only.

This repo is public. Keep the new project's name out of code, file names and commits until it's announced.

## Look

Text is written in small letters. Only names (people, places, companies, products), "I" and abbreviations keep their capitals; month names don't. Inter for all text, IBM Plex Mono for small labels. The new project has its own colours: `--next-ink`, `--next-yellow`, `--next-paper`.

## Analytics

`depth.js` sends the same events to two places. Both count everyone, and neither stores anything in the visitor's browser, so there's no cookie question to ask:

- **PostHog** is the main one: where visitors come from, what they do, funnels, heatmaps. EU region, project "Default project" (417678), at eu.posthog.com.
- **Umami Cloud** is a simple second count, at cloud.umami.is.

PostHog runs in cookieless mode. That needs "Enable cookieless tracking" in its project settings (Settings > Project > Web analytics): switched off, PostHog accepts every event and throws it away. It works out who is who from a code that changes every day, so someone who comes back tomorrow counts as a new person, and there are no countries, only time zones. Recordings, surveys and automatic click capture are off. The token in `depth.js` is public by design: it can only send events.

Both count only on dudko.me and www.dudko.me, so local previews stay out. To leave your own visits out of both, run `localStorage.setItem('umami.disabled', 1)` once in each browser you use. To see what PostHog sends, open the site with `?__posthog_debug=true` and look at the browser console.

### Where visitors come from

PostHog reads the site that sent the visitor and any `utm_` tags in the link, and sorts them into channels: Organic Search, Organic Social, AI, Referral, Direct. What people typed into Google isn't in there, only in Search Console.

Apps often hide where a visitor came from, and those visits land in Direct. So tag every link you post yourself:

`https://dudko.me/?utm_source=linkedin&utm_medium=social&utm_campaign=name-of-the-post`

- `utm_source`: where it's posted (`linkedin`, `telegram`, `instagram`, `x`, `newsletter`)
- `utm_medium`: `social`, or `email` for letters
- `utm_campaign`: which post or place (`profile` for the link in your bio)

A link to a card keeps its `#` at the very end: `https://dudko.me/?utm_source=linkedin&utm_medium=social&utm_campaign=teaser#next`. Write tags in small letters, always the same way: `LinkedIn` and `linkedin` count as two sources. Don't tag links inside the site.

The dashboard is "dudko.me: where people come from". It leaves out visits whose first address contains `setup-test`, so to test something on the live site, open `https://dudko.me/?setup-test=1`. New events can take a few minutes to show up.

### How deep people look

Three steps, each sent once per visit. Each one includes the ones before it, so they read as a funnel.

| Event | Means |
|---|---|
| `depth-looked` | got past the middle of the page, or spent 30 active seconds |
| `depth-explored` | spent at least 3 seconds in 4 of the 5 sections, or tried 2 interactive objects |
| `depth-deep` | tried 4 objects, or 2 objects and 2 minutes, or sent a form |

A second is active when the tab is in front and the visitor did something in the last 20. The nine objects are the cards, the timeline, the capsule, the game, the box of shipped things, the photos, the clicker, the hidden capsules and the fuckup log.

### Events

To track a click, give the element `data-track="event-name"` and, if useful, `data-track-<prop>="value"`. Events that need values known only at click time call `track()` in `app.js`; `trackOnce()` sends an event at most once per visit. Every event carries `lang=en|ru`. Untagged links that leave the site are still caught as `outbound` with `to=<host>` (or `mailto`).

| Event | When | Properties |
|---|---|---|
| `scroll-depth` | 25, 50, 75 and 100% of the page, by the visitor's own scrolling (a shared link that opens halfway doesn't count) | `percent` |
| `section-view` | a section reaches the middle of the screen for the first time | `section` |
| `section-time` | 10 and 30 active seconds in a section | `section`, `seconds` |
| `block-view` | half of a block stayed on screen for a second | `block` |
| `object-used` | an interactive object is tried for the first time | `object`, `n` objects so far |
| `page-leave` | they leave or switch tabs; carries only what's new since the last one, so the totals add up | `section`, `active_seconds`, `objects_used` |
| `lead` | any form is sent | `form=test\|pitch\|follow`, `kind` |
| `dock` | a click in the bottom dock | `to` |
| `explore` | the hero's "Explore the journey" link | |
| `lang-switch` | the EN/RU switch | `to` |
| `journey-open` | a wallet card is opened | `card`, `from=timeline` when it was a lane |
| `timeline-play`, `timeline-drag` | "Play the story", and the first drag (once per visit) | |
| `next-link`, `follow-ride` | links to the new project's card and to the follow form | `where` |
| `test-kind`, `test-start`, `test-send`, `test-fallback` | the test form: a side is picked, first typing (once per visit), sent, and the email link after a failed send | `kind=test\|refer`, `result=sent\|failed` |
| `hint` | a hint in the "something is coming" card (each once per visit) | `n` |
| `nodly-game-start`, `nodly-game` | the mini-game is started (once per visit), and each ending | `result=lost\|won`, `features` |
| `egg-found`, `eggs-coffee` | a hidden capsule is found, and the coffee button after all five | `n` |
| `pitch-type` | a pitch chip is picked | `type` |
| `pitch-start` | first typing in the pitch form (once per visit) | `type` |
| `pitch-send` | the pitch form is sent | `type`, `result=sent\|failed` |
| `pitch-fallback` | a fallback after a failed send | `via=mailto\|gmail\|copy` |
| `pitch-again` | "Send another" | |
| `follow-start` | first typing in the follow email (once per visit) | |
| `follow-email` | the follow form is sent | `topics`, `result=sent\|failed` |
| `follow-fallback` | the email link after a failed follow | |
| `fail-open`, `fails-show-all` | the fuckup log | `n` |
| `clicker-tap` | the "I failed" clicker (once per visit) | |
| `carousel-swipe` | the photo pile is flicked (once per visit) | |
| `shelf-pick`, `shelf-link` | a shipped thing is tapped, and the link in its story | `item` |
| `shelf-throw`, `shelf-shake` | the first throw (once per visit), and "shake it" | |
| `copy-email`, `contact`, `social`, `nodly-link`, `project-link` | contact links, links out, and links to the Nodly card | `where`, `via`, `to` |
| `outbound` | any other link leaving the site | `to` |

Useful funnels: `depth-looked` → `depth-explored` → `depth-deep` → `lead`, `section-view` (journey) → `pitch-start` → `pitch-send` (sent), and `section-view` (life) → `follow-start` → `follow-email` (sent).

PostHog adds two of its own: `$pageview` (the page, with the source of the visit) and `$pageleave`.

## Google Search

`sitemap.xml` lists both languages and `robots.txt` points to it. A new page needs a line in the sitemap. The `google-site-verification` tag in `index.html` proves to Search Console that the site is ours, so it has to stay.

## Layout

- `public/` the live site
  - `index.html` English (`/`), `ru/index.html` Russian (`/ru/`). Same markup, different text: change both together.
  - `styles.css` and `app.js` are shared. All visible text lives in the HTML, including email subjects (`data-*` attributes). `pile.js` is the mini-game's physics. `depth.js` counts visits (see Analytics) and loads before `app.js`, which works without it.
- `src/worker.js` the form API (see Forms)
- `drafts/` design drafts (v2 = the Apple-style artifact version, not live)
  - `linkedin/` the LinkedIn header: `header.png` to upload, `header.html` to change it. The same file draws the link previews (`public/assets/og.jpg`, `og-ru.jpg`).
- `references/` design references, git-ignored
