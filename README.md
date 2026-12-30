# Sales Dashboard

Posts a daily Slack report of sales call bookings (from Calendly) and cash
collected pace (from the existing `Daily Cash Report` channel), so the team
can see at a glance whether Oz and Blake are on pace for the week's goals.

**Targets tracked:**
- $37,000 new cash collected per week (so the month clears $100,000+)
- Oz: 15 calls booked per week
- Blake: 20 calls booked per week

**Call breakdown tracked (Oz's calendar):**
- Booked from webinar
- Set by Blake
- Other

**Blake's own calendar:** total booked, and how many of those were her sets for Oz.

Runs automatically every day at 8am ET via GitHub Actions and posts to a
dedicated Slack channel. No server or database to host.

---

## How it works

1. Pulls Calendly's `scheduled_events` for the current week and current month.
2. Splits those events into buckets by **who's hosting** (Oz vs. Blake) and
   **which event type they came through** (matched by keywords in the event
   name — see "Calendly setup" below).
3. Reads the latest message in the private `Daily Cash Report` Slack channel
   and parses out this week's cash-so-far, last week's total, and
   month-to-date new cash.
4. Posts one combined summary to a new Slack channel, with ✅ / ⚠️ / 🔴 flags
   showing whether each number is on pace for a flat linear run at the
   weekly/monthly target.

**Important assumption to verify:** "calls Blake has set" and "calls on Oz's
calendar that are from Blake" are currently treated as the same number (the
calls she books onto Oz's calendar). If Blake also sets calls that land
somewhere else, tell me and I'll add a separate category.

---

## Setup

You'll need to do four things once: set up Calendly event types, get a
Calendly API token, create a Slack app, and add GitHub secrets.

### 1. Calendly event types

Calendly has no built-in field for "who booked this on behalf of the host,"
so the only reliable way to tell these apart is via **separate booking
links/event types**. Create these three event types if they don't already
exist:

| Event type | Host | Used for | Naming requirement |
|---|---|---|---|
| Oz — Webinar follow-up call | Oz | Link shared on/after the webinar | Name must contain **"webinar"** |
| Oz — Call set by Blake | Oz | The link Blake uses when she books a prospect straight onto Oz's calendar | Name must contain **"blake"** |
| Blake — Discovery call | Blake | Blake's own booking link | Any name — it's matched by host, not keyword |

Any other event type hosted by Oz that doesn't match "webinar" or "blake"
falls into an "Other" bucket automatically — nothing breaks if you add more
event types later, they just won't be separately categorized until you
update `src/config.js`.

> If you'd rather not create new event types, an alternative is tagging
> Calendly booking links with UTM parameters (e.g. `?utm_source=webinar`)
> and matching on that instead. That's not built yet — say the word and I'll
> add it.

### 2. Calendly API token + URIs

1. In Calendly: **Account → Integrations → API & Webhooks → Personal Access
   Tokens** → create a token. This requires a paid Calendly plan.
2. Get your org and user URIs by calling, with that token:
   ```bash
   curl -H "Authorization: Bearer YOUR_TOKEN" https://api.calendly.com/users/me
   ```
   The response gives you `resource.uri` (this user's URI) and
   `resource.current_organization` (the org URI).
3. Repeat for Oz's and Blake's own accounts (or ask them for their
   `users/me` URI) to get `CALENDLY_OZ_USER_URI` and `CALENDLY_BLAKE_USER_URI`.

### 3. Slack app

1. Go to <https://api.slack.com/apps> → **Create New App** → From scratch.
2. Under **OAuth & Permissions**, add these Bot Token Scopes:
   - `chat:write` — to post the daily report
   - `groups:history` — to read the private Daily Cash Report channel
   - `channels:history` — in case the dashboard channel or cash channel end up public
3. Install the app to your workspace, copy the **Bot User OAuth Token**
   (`xoxb-...`) → this is `SLACK_BOT_TOKEN`.
4. Create the new dashboard channel (e.g. `#sales-calls-dashboard`).
5. **Invite the bot** to both the `Daily Cash Report` channel and the new
   dashboard channel (`/invite @YourBotName` in each).
6. Get each channel's ID: right-click the channel → **View channel details**
   → ID is at the bottom (`C0XXXXXXX`).

### 4. GitHub repo secrets

In this repo: **Settings → Secrets and variables → Actions → New repository
secret**, add:

- `CALENDLY_API_TOKEN`
- `CALENDLY_ORG_URI`
- `CALENDLY_OZ_USER_URI`
- `CALENDLY_BLAKE_USER_URI`
- `SLACK_BOT_TOKEN`
- `CASH_REPORT_CHANNEL_ID`
- `DASHBOARD_CHANNEL_ID`

Then run the workflow manually once to test: **Actions → Daily Sales
Dashboard → Run workflow**.

---

## Local testing

```bash
npm install
cp .env.example .env   # fill in the values from setup above
DRY_RUN=true npm run report   # prints the report instead of posting to Slack
npm run report                # actually posts to Slack
```

## Adjusting targets

Edit the defaults in `src/config.js`, or override per-environment via the
`WEEKLY_REVENUE_TARGET`, `MONTHLY_REVENUE_FLOOR`, `OZ_WEEKLY_CALL_TARGET`,
`BLAKE_WEEKLY_CALL_TARGET` env vars / GitHub secrets.

## If the Daily Cash Report format changes

`src/cashReport.js` parses that message with regex against specific phrases
("`$X on the board`", "`Last week (...) closed at $X`", "`New cash collected
this month: $X`"). If whatever generates that report changes its wording,
those fields will silently come back `null` and the dashboard will say it
couldn't read the cash report — it won't post wrong numbers. Update the
regexes in that file to match the new wording.

## Changing the schedule

Edit the `cron` line in `.github/workflows/daily-report.yml`. Remember
GitHub Actions cron is UTC and doesn't auto-adjust for daylight saving —
there's a note in that file with both UTC times for ET.

---

## Closer Tracker dashboard (`dashboard/`)

A single shared page that replaces the monthly "Closer Tracker" spreadsheet:
closers (or their EA) log each call there, and it shows calls booked per week
per closer, show rate, offer rate, close rate, wins and cash — by week, month,
quarter, year-to-date and all time — plus a per-closer scorecard laid out like
the spreadsheet tab.

- `dashboard/closer-tracker.html` — the page, published as a Claude artifact
  (shared call log stored in the artifact's database; no server to host).
- `dashboard/data/historical-calls.json` — the 162 calls imported from the
  September, October and November 2026 trackers (Jill, Jacqueline, Jessica
  tabs), normalized to the record shape the page stores.
- `dashboard/scripts/extract_tracker.py` + `normalize_calls.py` — how that
  import was produced from the `.xlsx` exports of the trackers, so a future
  month can be back-filled the same way.

**Metric definitions** (shown in the page footer): completed = booked −
no-shows − lead cancels − rescheduled; show rate = completed ÷ (booked −
rescheduled); offer rate = offers ÷ completed; close rate = wins ÷ completed
(KPI 25%; also shown as wins ÷ booked, the spreadsheet's "close rate % of booked").
Cash goals: $30,000 per week, $150,000 per month (quarter = 3 × month).
Weeks inside a month follow the spreadsheet: week 1 is the 1st through the
first Sunday, then Monday–Sunday.

**Average deal size** (dashboard tile and scorecard row) = revenue generated ÷
wins with a revenue amount; wins without revenue are flagged, not averaged in.

**Per-lead fields** in the tracker grid, beyond the spreadsheet's columns:
Email, Notes (`memo`: anything worth remembering about the lead) and Bonuses
promised (`bonuses`: what the closer offered to get the deal done). The Find a
lead box at the top of the Closer Tracker searches lead name, email, next
steps, notes and bonuses across every month and closer, shows everything on
record for each match, and jumps to the row. Bonuses also show in the pipeline.

**Lead source and revenue level** (`server/attribution.js`): every hour the
server pulls #collective-calls-booked from Slack (every Calendly booking, with
the revenue range picked on the form) and the Collective webinar registrations
from WebinarJam (UTMs and the projected-revenue answer), matches each tracker
row by email, then by name, and writes the match as `attr` on the call. The
dashboard's "Where the calls came from" panel breaks the period down by source
and, within one source, by revenue level. Closers can pick a Source or Revenue
level on the row to override the match. Needs `SLACK_BOT_TOKEN` and
`WEBINARJAM_API_KEY` on the service (optional `CALLS_BOOKED_CHANNEL_ID`,
`WEBINARJAM_NAME_INCLUDES`); without them the panel stays empty.

**Bookings become rows on their own** (same hourly job): every "booked a call"
message in #collective-calls-booked ("completed a form" messages are ignored)
is remembered in the `bookings` collection, keyed by its Slack timestamp. If a
closer already typed that person in (same email or full name, call date on or
after the booking day) the booking is linked to that row. Otherwise a row is
created under the default closer (`BOOKINGS_DEFAULT_CLOSER`, Jill) with the
name, email, revenue level and the booking day as an estimated call date
(orange in the grid until someone sets the real date). The Closer column on the
row moves it to whoever is actually taking the call. Rows that share an email
or full name with another row get a "Duplicate?" pill listing the others.
Bookings older than 30 days are never imported; set `BOOKINGS_SINCE`
(ISO date) when switching the sync on so earlier bookings in that window are
marked seen instead of becoming back-dated rows. Only `SLACK_BOT_TOKEN` is
needed for this part.

### New Students tab

Every call marked WIN with a call date in the last 30, 60 or 90 days (chips at
the top), newest first, with closer, call date, source, revenue level,
revenue, cash, deposit, bonuses promised and notes, an "Open row" jump into
the tracker, summary tiles (count by closer, revenue, cash, average deal
size, per-30-day run rate) and a CSV export.

### Cheat Sheet tab

A team-editable page of links closers need on a call (payment links first:
the $8K Whop pay-in-full and 3-month checkouts). Stored in the `links`
collection, seeded from `dashboard/data/links.json` when the store has none;
anyone with write access can add, edit or delete a card, and each has Open
and Copy link buttons.

### Call Reviews tab

The second tab shows the qualitative side: the AI score, a one-line summary,
"what went well" / "what to work on", and links to the Notion review page,
recording and transcript for every reviewed call on the Notion **Sales Calls**
board. Snapshots live in the artifact's `reviews` collection (seeded from
`dashboard/data/call-reviews.json`). Rep mapping: Notion "Jess" and any
"Free Scale Strategy Call (Under 25k)" → Jessica; "Jill" → Jill.

---

## Hosting the Closer Tracker on Render

`server/` serves the same `dashboard/closer-tracker.html` behind a shared team
password, with the data in a Render Postgres database (so it survives deploys
and restarts). `render.yaml` describes the whole setup.

1. Push this branch to GitHub (done) and merge it to `main`, or deploy the
   branch directly.
2. In Render: **New → Blueprint**, connect the `theproductboss/sales-dashboard`
   repo, pick the branch. Render reads `render.yaml` and proposes one web
   service (`closer-tracker`) and one Postgres database (`closer-tracker-db`).
3. When it asks for `TEAM_PASSWORD`, type the password the closers will use.
   Click **Apply**. First deploy takes 2–3 minutes; on first boot the server
   seeds the database from `dashboard/data/` (162 historical calls, 15 call
   reviews, KPI settings).
4. Open the service URL (`https://closer-tracker.onrender.com` or similar),
   enter the password, and share the URL + password with the team. Sessions
   last 90 days per browser.

Environment variables (all set by the blueprint except the password):

| Variable | Purpose |
|---|---|
| `TEAM_PASSWORD` | Shared password for the login screen. Unset = open to anyone with the URL (local dev only). |
| `DATABASE_URL` | Postgres connection string (from the Render database). Without it the server stores a JSON file under `DATA_DIR` (default `./data`). |
| `SESSION_SECRET` | Signs the login cookie; generated by Render. Changing it logs everyone out. |
| `PORT` | Set by Render. |

Run it locally:

```bash
npm install
TEAM_PASSWORD=test npm start      # http://localhost:3000, data in ./data/closer-tracker.json
```

Notes:
- To change the password, edit `TEAM_PASSWORD` in the Render dashboard and
  redeploy; everyone signs in again.
- Render's Starter web service ($7/mo) stays awake; the free tier sleeps after
  15 minutes and takes ~30s to wake, which is annoying for a tracker the team
  opens all day. The Basic-256mb Postgres plan is $6/mo; the free Postgres
  plan is deleted after 30 days, so avoid it for this.
- Edits sync between open browsers every 15 seconds.
