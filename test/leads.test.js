const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBookingMessage, parsePaymentMessage } = require('../src/leads/slackActivity');
const { normalizeRegistrant } = require('../src/leads/webinarjam');
const { buildLeads } = require('../src/leads/buildLeads');
const { renderTracker } = require('../src/leads/render');

const msg = (text) => ({ text, ts: '1793288439.879679' });

test('parses both #collective-calls-booked formats', () => {
  assert.deepEqual(parseBookingMessage(msg('Arren Leo <mailto:arreneleo@gmail.com|arreneleo@gmail.com> booked an Under 50k call!')), {
    email: 'arreneleo@gmail.com',
    name: 'Arren Leo',
    ts: '1793288439.879679',
    bookedAt: '2026-10-29T15:40:39.879Z',
    callType: 'Under 50k',
  });
  const b = parseBookingMessage(msg('Patty Owens <mailto:Patty@backyard-gatherings.com|Patty@backyard-gatherings.com> booked a call! (estimated revenue $25,000-$50,000)'));
  assert.equal(b.email, 'patty@backyard-gatherings.com');
  assert.equal(b.callType, '$25,000-$50,000');
});

test('parses #payments new-payment formats and skips subscription renewals', () => {
  const cases = [
    ['The Product Boss Collective - 1 Year [PIF] - $8000 - jacqoffer - 8000.00 New Payment from Sophia Kang (<mailto:sophia.kang27@gmail.com|sophia.kang27@gmail.com>)', 8000, 'sophia.kang27@gmail.com'],
    ['Emails for E-commerce course with template - $77 New payment from   (<mailto:theruckerromance@gmail.com|theruckerromance@gmail.com>)', 77, 'theruckerromance@gmail.com'],
    ['The Product Boss Collective - The Product Boss Collective - 12 month payment plan - 997 - New Payment from Jennifer Giese <mailto:jenny@jennygiese.com|jenny@jennygiese.com>', 997, 'jenny@jennygiese.com'],
    ['Build Your AI Holiday Team | PP - 499.00 New Payment from Elizabeth S Tyrrell (<mailto:liz@purplenestdesign.com|liz@purplenestdesign.com>)', 499, 'liz@purplenestdesign.com'],
  ];
  for (const [text, amount, email] of cases) {
    const p = parsePaymentMessage(msg(text));
    assert.equal(p.amount, amount, text);
    assert.equal(p.email, email);
  }
  assert.equal(parsePaymentMessage(msg('The Product Boss Collective - 1 Year [PIF] - $8000 - jacqoffer - 8000.00 New Payment from Emily Brown (<mailto:e@x.com|e@x.com>)')).name, 'Emily Brown');
  assert.equal(parsePaymentMessage(msg('X - $77 New payment from   (<mailto:e@x.com|e@x.com>)')).name, '');
  assert.equal(parsePaymentMessage(msg('X - 997 - New Payment from Jennifer Giese <mailto:j@x.com|j@x.com>')).name, 'Jennifer Giese');
  assert.equal(parsePaymentMessage(msg('The Product Boss Collective - 12 month payment plan - 997 - New Payment from Jennifer Giese <mailto:jenny@jennygiese.com|jenny@jennygiese.com>')).product,
    'The Product Boss Collective - 12 month payment plan');
  assert.equal(parsePaymentMessage(msg('Subscription Payment: 708.33')), null);
  assert.equal(parsePaymentMessage(msg('WOWIE WOWIE LOOK AT YOU TWO')), null);
});

test('normalizes a registrant in the shape the WebinarJam API actually returns', () => {
  const r = normalizeRegistrant(
    { first_name: 'Sam', last_name: '', email: 'Sam@x.com', phone_country_code: '', phone_number: '',
      'Phone Number (Optional)': '5551234567', schedule_id: 475, schedule: 'Wed, 28 Oct 2026, 01:00 PM',
      signup_date: 'Wed, 28 Oct 2026, 01:42 PM', attended_live: 'No', attended_replay: 'Yes', revenue_live: 0,
      'Projected Revenue - 2026': '$10,000 to $25,000', webinar: 'Collective Webinar - 28 October 2026',
      utm_source: 'convertkit', utm_medium: 'email', utm_campaign: 'psst', utm_term: null, utm_content: null },
    { name: 'Collective Webinar - 28 October 2026', timezone: 'America/New_York' },
    { 475: '2026-10-28T17:00:00.000Z' }
  );
  assert.equal(r.registeredAt, '2026-10-28T17:42:00.000Z');
  assert.equal(r.webinarDate, '2026-10-28T17:00:00.000Z');
  assert.equal(r.attendedLive, false);
  assert.equal(r.attendedReplay, true);
  assert.equal(r.phone, '5551234567');
  assert.equal(r.revenueLevel, '$10,000 to $25,000');
  assert.equal(r.utm.campaign, 'psst');
  assert.equal(r.utm.content, '');
  // Without the schedule lookup, the registrant's own schedule text is used.
  assert.equal(normalizeRegistrant({ email: 'a@b.c', schedule: 'Wed, 28 Oct 2026, 01:00 PM' }, { timezone: 'America/New_York' }, {}).webinarDate,
    '2026-10-28T17:00:00.000Z');
});

test('normalizes a WebinarJam registrant using the schedule-id lookup', () => {
  const r = normalizeRegistrant(
    { first_name: 'Jane', last_name: 'Doe', email: ' Jane@X.com ', signup_date: '2026-10-20 09:15', schedule_id: 77,
      attended_live: 'Yes', utm_source: 'facebook', utm_campaign: 'cold', 'What is your annual revenue?': '$50k-$100k', revenue_live: 0 },
    { name: 'Masterclass', timezone: 'America/New_York' },
    { 77: '2026-10-27T17:00:00.000Z' }
  );
  assert.equal(r.email, 'jane@x.com');
  assert.equal(r.registeredAt, '2026-10-20T13:15:00.000Z');
  assert.equal(r.webinarDate, '2026-10-27T17:00:00.000Z');
  assert.equal(r.attendedLive, true);
  assert.equal(r.revenueLevel, '$50k-$100k');
  assert.equal(r.utm.source, 'facebook');
});

test('joins registrations to bookings and payments by email', () => {
  const reg = (email, registeredAt, webinarDate, extra = {}) => ({
    email, firstName: 'A', lastName: 'B', phone: '', registeredAt, webinarName: 'W', webinarDate,
    attendedLive: false, attendedReplay: false, revenueLevel: null, utm: { source: 'fb', medium: '', campaign: 'c1', content: '', term: '' }, ...extra,
  });
  const now = new Date('2026-10-29T12:00:00Z');
  const leads = buildLeads(
    [
      reg('a@x.com', '2026-10-01T00:00:00Z', '2026-10-07T17:00:00Z', { attendedLive: true }),
      reg('a@x.com', '2026-10-20T00:00:00Z', '2026-10-27T17:00:00Z', { utm: { source: 'ig', medium: '', campaign: 'c2', content: '', term: '' } }),
      reg('b@x.com', '2026-10-28T00:00:00Z', '2026-11-03T17:00:00Z'),
      reg('c@x.com', '2026-10-10T00:00:00Z', '2026-10-14T17:00:00Z'),
    ],
    [
      { email: 'a@x.com', bookedAt: '2026-10-08T00:00:00Z', callType: 'Under 50k' },
      { email: 'c@x.com', bookedAt: '2026-09-01T00:00:00Z', callType: '' }, // before they registered
    ],
    [{ email: 'a@x.com', paidAt: '2026-10-09T00:00:00Z', amount: 8000, product: 'Collective' }],
    now
  );
  const byEmail = Object.fromEntries(leads.map((l) => [l.email, l]));
  assert.equal(leads.length, 3);
  assert.equal(byEmail['a@x.com'].registrationCount, 2);
  assert.equal(byEmail['a@x.com'].utm.campaign, 'c1', 'first-touch attribution');
  assert.equal(byEmail['a@x.com'].webinarDate, '2026-10-27T17:00:00Z', 'latest session');
  assert.equal(byEmail['a@x.com'].attendedLive, true);
  assert.equal(byEmail['a@x.com'].bookedCall, true);
  assert.equal(byEmail['a@x.com'].revenueLevel, 'Under 50k', 'falls back to call type');
  assert.equal(byEmail['a@x.com'].paidAmount, 8000);
  assert.equal(byEmail['b@x.com'].webinarHappened, false);
  assert.equal(byEmail['c@x.com'].bookedCall, false, 'bookings before registration do not count');
});

test('rendered page escapes lead data inside the script tag', () => {
  const html = renderTracker({ generatedAt: '', timeZone: 'UTC', warnings: [], leads: [{ name: '</script><b>x' }] });
  assert.ok(!html.includes('</script><b>'));
});


test('links a payment under another email by alias, Slack thread, or exact full name', () => {
  const { buildNameIndex, matchItems } = require('../src/leads/matchPeople');
  const regs = [
    { email: 'emily@reg.com', firstName: 'Emily', lastName: 'Brown' },
    { email: 'sam1@reg.com', firstName: 'Sam', lastName: 'Lee' },
    { email: 'sam2@reg.com', firstName: 'Sam', lastName: 'Lee' },
    { email: 'jo@reg.com', firstName: 'Jo', lastName: '' },
    { email: 'zoe@reg.com', firstName: 'Zoë', lastName: 'West' },
  ];
  const ctx = {
    aliases: { 'alias@pay.com': 'jo@reg.com', 'nope@pay.com': null },
    leadEmails: new Set(regs.map((r) => r.email)),
    nameIndex: buildNameIndex(regs),
    threadEmails: new Map([['t1', ['someone@else.com', 'jo@reg.com']]]),
  };
  const [byName, ambiguous, firstOnly, byAlias, never, byThread, accent, direct] = matchItems([
    { email: 'emily@pay.com', name: 'emily  BROWN' },
    { email: 'sam@pay.com', name: 'Sam Lee' },
    { email: 'jo@pay.com', name: 'Jo' },
    { email: 'alias@pay.com', name: 'Whoever' },
    { email: 'nope@pay.com', name: 'Emily Brown' },
    { email: 'thread@pay.com', name: 'Unknown', ts: 't1' },
    { email: 'z@pay.com', name: 'Zoe West' },
    { email: 'emily@reg.com', name: 'Emily Brown' },
  ], ctx);
  assert.deepEqual([byName.email, byName.matchedBy, byName.originalEmail], ['emily@reg.com', 'name', 'emily@pay.com']);
  assert.equal(ambiguous.email, 'sam@pay.com', 'two leads share the name, so no guess');
  assert.equal(firstOnly.email, 'jo@pay.com', 'first names alone never match');
  assert.deepEqual([byAlias.email, byAlias.matchedBy], ['jo@reg.com', 'alias']);
  assert.equal(never.email, 'nope@pay.com', 'a null alias blocks auto-matching');
  assert.deepEqual([byThread.email, byThread.matchedBy], ['jo@reg.com', 'thread']);
  assert.deepEqual([accent.email, accent.matchedBy], ['zoe@reg.com', 'name']);
  assert.equal(direct.matchedBy, undefined);
});

test('webinar stats: attendance curve, revenue ranges and the 20% goal', () => {
  const { buildWebinarStats, revenueRange, parsePostWebinarStats } = require('../src/leads/webinarStats');
  assert.equal(revenueRange('$25,000-$50,000').key, '25-50k');
  assert.equal(revenueRange('$100,000 to $500,000').key, '100-500k');
  assert.equal(revenueRange('$1,000,000 to $5,000,000').key, '1m-5m');
  assert.equal(revenueRange('Under $5000').key, 'u5k');

  const start = '2026-11-09T18:00:00.000Z';
  const reg = (email, revenueLevel, attendedLive, enteredLiveSec = 0, watchedLiveSec = 0) =>
    ({ email, revenueLevel, attendedLive, enteredLiveSec, watchedLiveSec, webinarDate: start, webinarName: 'W' });
  const regs = [
    reg('a@x', '$25,000-$50,000', true, 0, 60 * 60),
    reg('b@x', '$25,000-$50,000', true, 10 * 60, 20 * 60),
    reg('c@x', '$25,000-$50,000', false),
    reg('d@x', '$50,000 to $100,000', true, 0, 30 * 60),
    reg('e@x', 'Under $5000', true, 0, 5 * 60),
  ];
  const bookings = [
    { email: 'a@x', bookedAt: '2026-11-09T19:00:00.000Z' }, // during the webinar: counts
    { email: 'c@x', bookedAt: '2026-11-09T20:00:00.000Z' }, // didn't attend live
    { email: 'd@x', bookedAt: '2026-11-20T20:00:00.000Z' }, // too late to credit this webinar
  ];
  const [w] = buildWebinarStats(regs, bookings, {
    now: new Date('2026-11-10T00:00:00Z'),
    slackPosts: { '2026-11-09': { maxAtOnce: 3 } },
  });
  assert.equal(w.date, '2026-11-09');
  assert.equal(w.registered, 5);
  assert.equal(w.attended, 4);
  assert.equal(w.showRate, 0.8);
  const r25 = w.ranges.find((r) => r.key === '25-50k');
  assert.deepEqual([r25.registered, r25.attended, r25.booked, r25.bookedNotLive], [3, 2, 1, 1]);
  assert.equal(r25.bookRate, 0.5);
  assert.deepEqual(w.goal, { met: 1, of: 2 }, '25-50K is over 20%, 50-100K is not');
  assert.equal(w.moments.peak, 3, 'never more than three in the room at once');
  assert.equal(w.curve[15], 3, 'e@x left at minute 5, b@x joined at minute 10');
  assert.equal(w.slack.maxAtOnce, 3);

  const post = parsePostWebinarStats('*How many attended (in total)?*\n36\n*How many attended (max at one time)*\n31\n*What was the show up rate?*\n19.05%\n*How many booked a call? (Number and percentage)*\n15 - 48% (7 at 25k+ - 22.5%)');
  assert.deepEqual(post, { attendedTotal: 36, maxAtOnce: 31, showRate: 0.1905, bookedText: '15 - 48% (7 at 25k+ - 22.5%)' });
});

test('counts Meta ads, including ad leads re-captured by a reminder email', () => {
  const { isMetaAd } = require('../src/leads/sources');
  assert.equal(isMetaAd({ source: 'meta', campaign: 'x' }), true);
  assert.equal(isMetaAd({ source: 'meta-WebsiteKeyInfo' }), true);
  assert.equal(isMetaAd({ source: 'psst', medium: 'email', term: '52557124518780' }), true, 'ad-set ID survives the email link');
  assert.equal(isMetaAd({ source: 'psst', medium: 'button' }), false);
  assert.equal(isMetaAd({ source: 'invite', medium: 'email' }), false);
  assert.equal(isMetaAd({ source: 'metaphor' }), false);
  assert.equal(isMetaAd({ source: 'podcast', term: '52557124518780' }), false, 'only email links carry a re-captured ad');
});

test('matches a booking under another email to the one live attendee of that webinar with the same first name', () => {
  const { matchBookingsToSessions } = require('../src/leads/matchPeople');
  const start = '2026-12-14T18:00:00.000Z';
  const regs = [
    { email: 'ingleduej@x.com', firstName: 'Jami', lastName: '', webinarDate: start, attendedLive: true },
    { email: 'nikki1@x.com', firstName: 'Nikki', lastName: 'A', webinarDate: start, attendedLive: true },
    { email: 'nikki2@x.com', firstName: 'Nikki', lastName: 'B', webinarDate: start, attendedLive: true },
    { email: 'sam@x.com', firstName: 'Sam', lastName: 'Lee', webinarDate: start, attendedLive: false },
  ];
  const b = (name, email, at = '2026-12-14T18:50:00.000Z') => ({ name, email, bookedAt: at });
  const out = matchBookingsToSessions([
    b('Jami Ingledue', 'farm@x.com'),
    b('Nikki Smith', 'other@x.com'),
    b('Sam Lee', 'sam.biz@x.com'),
    b('Jami Ingledue', 'farm2@x.com', '2026-12-20T18:00:00.000Z'),
  ], regs);
  assert.equal(out[0].email, 'ingleduej@x.com');
  assert.equal(out[0].matchedBy, 'session');
  assert.equal(out[1].email, 'other@x.com', 'two live Nikkis, neither named Smith');
  assert.equal(out[2].email, 'sam.biz@x.com', 'only live attendees are matched');
  assert.equal(out[3].email, 'farm2@x.com', 'outside any webinar window');
});

test('a first-name-only booking match needs a second sign', () => {
  const { matchBookingsToSessions } = require('../src/leads/matchPeople');
  const start = '2026-12-14T18:00:00.000Z';
  const regs = [
    { email: 'cornettlisa@x.com', firstName: 'Lisa', lastName: '', webinarDate: start, attendedLive: true },
    { email: 'roddynikeya@x.com', firstName: 'Nikeya', lastName: '', webinarDate: start, attendedLive: true },
    { email: 'ranell.f@x.com', firstName: 'Ranell', lastName: 'Foxhoven', webinarDate: start, attendedLive: true },
    { email: 'kate@x.com', firstName: 'Kate', lastName: 'Jones', webinarDate: start, attendedLive: true },
  ];
  const out = matchBookingsToSessions([
    { name: 'Lisa Perry', email: 'zsazsa@x.com', bookedAt: '2026-12-14T22:04:00.000Z' },
    { name: 'Nikeya Burnett', email: 'nikkiburnett@x.com', bookedAt: '2026-12-14T19:12:00.000Z' },
    { name: 'Ranell', email: 'ranell@creations.com', bookedAt: '2026-12-15T01:08:00.000Z' },
    { name: 'Kate Smith', email: 'ks@x.com', bookedAt: '2026-12-14T18:30:00.000Z' },
  ], regs);
  assert.deepEqual(out.map((b) => b.email), ['zsazsa@x.com', 'roddynikeya@x.com', 'ranell.f@x.com', 'ks@x.com']);
});
