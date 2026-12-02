# Collective Webinar Funnel — Organic Tracking Plan

Dashboard: https://claude.ai/artifact/9m8b1fMdxkGCKkQrrh9sjW (live from Kit tag counts + Dec 2 snapshots)

## Funnel we're measuring

Source (organic channel) → Registered → Phone captured → Attended → Booked call → Joined the Collective

## What exists today (Kit audit, 2026-12-02)

| Stage | Where it lives | Status |
|---|---|---|
| Registered / Attended / Not Attend | Kit tags `[The Collective Webinar] 2026 <Month> MM/DD <State>` (2 sessions/week) | Working — dashboard reads it live |
| New vs already on list | Kit subscriber `created_at` vs session date | Working (snapshot) |
| Prior ManyChat contact | Kit tags like `10K Freebie \| Instagram Comments` | Partial — history only |
| Registration source | WebinarJam (embedded form on theproductbossworkshops.com; ads vs organic tracked there) | **Missing in Kit.** WebinarJam's native Kit integration sends no source/UTM |
| Phone number | EZ Texting SMS form (separate from WebinarJam) | **Not in Kit.** Needs EZ Texting export or Zap |
| Booked call | Calendly (repo's Slack report reads it) | Not joined to webinar data |
| Joined Collective | Kit tag `Collective - Current Member`; SamCart / Whop; Slack Payments channel | Partly joined via Kit tag (snapshot) |

## Findings so far

- ~60% of each session's registrants are brand-new to the list (includes ads).
- New registrants show up ~16–25%; existing subscribers 22–57%.
- Only 42 of 1,262 registrants (3.3%) across 11/16–11/30 have ever come through a ManyChat freebie.
- Of 59 new members tagged Sep 1–Dec 1, 36 registered for a Collective webinar and 33 attended live; 20 of those 33 were already on the list before their webinar.
- Show-up on 11/30 was 19% vs ~31% average of the four sessions before.

## Fixes needed to track organic source

1. One tracked link per organic channel, e.g. `?utm_source=instagram&utm_medium=manychat&utm_campaign=collective-webinar&utm_content=<keyword>`.
   Channels: ManyChat (per keyword), IG bio, IG stories, podcast, website banner/page, each email broadcast, each nurture sequence, YouTube, Facebook group, partners.
2. Hidden UTM fields on the webinar registration page, passed to the webinar platform AND to Kit (custom fields `reg_utm_source`, `reg_utm_medium`, `reg_utm_campaign`, `reg_utm_content`, `reg_date`).
3. Make phone required (or strongly prompted) on registration and pass it to Kit.
4. Calendly: pass the registrant's email/UTMs on the booking link so calls join back to the webinar and source.
