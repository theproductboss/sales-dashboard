// Links a booking or payment made under a different email to the webinar
// lead it belongs to. In order of confidence:
//   1. alias:  a hand-entered pair in email-aliases.json (a null value there
//              means "never auto-match this email")
//   2. thread: a teammate posted the lead's registration email in the Slack
//              thread under the payment
//   3. name:   the first and last name on the payment exactly match one lead,
//              and no other lead has that name
// Matches from 2 and 3 are tagged so the team can see and double-check them.
//
// Bookings get one more pass (matchBookingsToSessions): a booking made
// during or just after a webinar, under an email that didn't register for
// it, goes to the one live attendee of that webinar with the same first name
// (narrowed by last name when several share it), as long as the last name
// agrees, they booked while the webinar was on, or the first name is in the
// booking email. People often register with one email and book with another.

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Full names (at least a first and last name) mapped to the registration
// emails that used them. First-name-only registrations are left out: too
// many people share a first name to match on it.
function buildNameIndex(registrations) {
  const index = new Map();
  for (const r of registrations) {
    const name = normalizeName(`${r.firstName} ${r.lastName}`);
    if (name.split(' ').length < 2) continue;
    if (!index.has(name)) index.set(name, new Set());
    index.get(name).add(r.email);
  }
  return index;
}

function matchItems(items, { aliases, leadEmails, nameIndex, threadEmails = new Map() }) {
  return items.map((item) => {
    const original = item.email;
    if (Object.prototype.hasOwnProperty.call(aliases, original)) {
      const to = aliases[original];
      return to ? { ...item, email: to, originalEmail: original, matchedBy: 'alias' } : item;
    }
    if (leadEmails.has(original)) return item;

    const fromThread = (threadEmails.get(item.ts) || []).find((e) => e !== original && leadEmails.has(e));
    if (fromThread) return { ...item, email: fromThread, originalEmail: original, matchedBy: 'thread' };

    const sameName = nameIndex.get(normalizeName(item.name));
    if (sameName && sameName.size === 1) {
      const [email] = sameName;
      return { ...item, email, originalEmail: original, matchedBy: 'name' };
    }
    return item;
  });
}

// The live webinar runs about two hours; allow a little over.
const LIVE_MS = 3 * 60 * 60 * 1000;
const SESSION_WINDOW = { beforeMs: 60 * 60 * 1000, afterMs: 2 * 24 * 60 * 60 * 1000 };

function matchBookingsToSessions(bookings, registrations, { aliases = {} } = {}) {
  // webinarDate -> registrations for that session
  const sessions = new Map();
  for (const r of registrations) {
    if (!r.webinarDate) continue;
    if (!sessions.has(r.webinarDate)) sessions.set(r.webinarDate, []);
    sessions.get(r.webinarDate).push(r);
  }
  const starts = [...sessions.keys()].sort();

  return bookings.map((b) => {
    if (b.matchedBy === 'alias' || Object.prototype.hasOwnProperty.call(aliases, b.originalEmail || b.email)) return b;
    const t = new Date(b.bookedAt).getTime();
    // The latest session whose booking window holds this booking.
    const start = starts.filter((s) => t >= new Date(s).getTime() - SESSION_WINDOW.beforeMs && t <= new Date(s).getTime() + SESSION_WINDOW.afterMs).pop();
    if (!start) return b;
    const regs = sessions.get(start);
    if (regs.some((r) => r.email === b.email)) return b;

    const [first, ...rest] = normalizeName(b.name).split(' ');
    const last = rest.join('').replace(/[^a-z]/g, '');
    if (!first || first.length < 3) return b;
    let pool = regs.filter((r) => r.attendedLive && normalizeName(r.firstName).split(' ')[0] === first);
    if (pool.length > 1 && last.length >= 3) {
      pool = pool.filter((r) => normalizeName(r.lastName).replace(/[^a-z]/g, '') === last || r.email.split('@')[0].includes(last));
    }
    const emails = [...new Set(pool.map((r) => r.email))];
    if (emails.length !== 1 || bookedInSession(bookings, emails[0], start)) return b;
    // A first name alone isn't enough: also need the last name to agree, the
    // booking to come in while the webinar was on, or the first name to be
    // in the booking email (ranell@creationsbyranell.com).
    const reg = pool.find((r) => r.email === emails[0]);
    const regLast = normalizeName(reg.lastName).replace(/[^a-z]/g, '');
    const lastAgrees = last.length >= 3 && (regLast === last || emails[0].split('@')[0].includes(last));
    if (last.length >= 3 && regLast.length >= 3 && regLast !== last) return b;
    const duringWebinar = t >= new Date(start).getTime() && t <= new Date(start).getTime() + LIVE_MS;
    const nameInEmail = String(b.originalEmail || b.email).split('@')[0].toLowerCase().includes(first);
    if (!lastAgrees && !duringWebinar && !nameInEmail) return b;
    return { ...b, email: emails[0], originalEmail: b.originalEmail || b.email, matchedBy: 'session' };
  });
}

// Whether that email already has its own booking for this session, in which
// case a second person with the same first name shouldn't be folded into it.
function bookedInSession(bookings, email, start) {
  const s = new Date(start).getTime();
  return bookings.some((b) => b.email === email && !b.originalEmail && new Date(b.bookedAt).getTime() >= s - SESSION_WINDOW.beforeMs && new Date(b.bookedAt).getTime() <= s + SESSION_WINDOW.afterMs);
}

module.exports = { normalizeName, buildNameIndex, matchItems, matchBookingsToSessions };
