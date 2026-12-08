// Which registrations came from Meta ads. The page (template.html,
// sourceGroup) uses the same rules; keep the two in step.
//
// - utm_source meta/facebook/fb, including variants like "meta-WebsiteKeyInfo"
// - any utm_medium marked paid/cpc/ppc
// - a Kit reminder email ("psst, you can still get in") whose link still
//   carries the Meta ad-set ID in utm_term: these people registered from an
//   ad first, and clicking the reminder overwrote WebinarJam's ad tags.
function isMetaAd(utm = {}) {
  const src = String(utm.source || '').toLowerCase();
  const med = String(utm.medium || '').toLowerCase();
  if (/^(meta|facebook|fb)\b/.test(src) || /\b(paid|cpc|ppc)\b/.test(med)) return true;
  return isRecapturedAd(utm);
}

function isRecapturedAd(utm = {}) {
  const src = String(utm.source || '').toLowerCase();
  const med = String(utm.medium || '').toLowerCase();
  const fromEmail = /email|convertkit|^kit$|newsletter|invite/.test(src) || /email/.test(med);
  return fromEmail && /^\d{12,}$/.test(String(utm.term || '').trim());
}

module.exports = { isMetaAd, isRecapturedAd };
