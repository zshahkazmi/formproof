import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { scoreFormHealth, verdict, summarize, evidenceTier, generateToken, parseEvidence, issueReceipt } = createRequire(import.meta.url)('../logic.js');

const perfect = {
  formPresent: true, fieldCount: 5, requiredCount: 3, labelsPresent: true,
  captcha: 'invisible', responsePromiseHours: 4, autoReplyClaimed: true,
  confirmationShown: 'yes', contactAlternatives: 2, https: true
};

test('perfect form WITH recent E2 evidence scores 100 / grade A, weights sum to 100', () => {
  const r = scoreFormHealth({ ...perfect, evidenceTier: 'E2', evidenceAgeDays: 3 });
  assert.equal(r.max, 100);
  assert.equal(r.score, 100);
  assert.equal(r.grade, 'A');
  assert.ok(r.checks.every(c => c.reason.length > 0));
});

test('no form at all scores near zero and fails', () => {
  const r = scoreFormHealth({ formPresent: false, fieldCount: 0, labelsPresent: false,
    captcha: 'unknown', responsePromiseHours: null, autoReplyClaimed: false,
    confirmationShown: 'no', contactAlternatives: 0, https: false });
  assert.equal(r.score, 0);
  assert.equal(r.grade, 'F');
});

test('long form + math captcha + no promise is penalised with reasons', () => {
  const r = scoreFormHealth({ ...perfect, fieldCount: 14, captcha: 'math',
    responsePromiseHours: null, autoReplyClaimed: false });
  assert.ok(r.score < 70, `score ${r.score}`);
  const byId = Object.fromEntries(r.checks.map(c => [c.id, c]));
  assert.equal(byId.fields.points, 3);
  assert.equal(byId.captcha.points, 2);
  assert.equal(byId.promise.points, 0);
});

test('unknown confirmation gets partial credit, never full', () => {
  const r = scoreFormHealth({ ...perfect, confirmationShown: 'unknown' });
  assert.equal(r.checks.find(c => c.id === 'confirmation').points, 4);
});

const T0 = '2026-12-20T10:00:00Z';
test('human reply proves DELIVERED', () => {
  const v = verdict({ submittedAt: T0, humanReplyAt: '2026-12-20T15:00:00Z', now: '2026-12-21T10:00:00Z' });
  assert.equal(v.verdict, 'DELIVERED');
  assert.equal(v.humanReplyPending, false);
});

test('auto-reply proves system receipt, human still pending', () => {
  const v = verdict({ submittedAt: T0, autoReplyAt: '2026-12-20T10:01:00Z', now: '2026-12-21T10:00:00Z' });
  assert.equal(v.verdict, 'DELIVERED');
  assert.equal(v.humanReplyPending, true);
});

test('THE RULE: form cleared only is UNCERTAIN inside window, never DELIVERED', () => {
  const v = verdict({ submittedAt: T0, formClearedOnly: true, confirmationShown: true, now: '2026-12-21T10:00:00Z' });
  assert.equal(v.verdict, 'UNCERTAIN');
});

test('silence past the window becomes NO_REPLY', () => {
  const v = verdict({ submittedAt: T0, formClearedOnly: true, now: '2026-12-24T10:00:01Z', windowHours: 72 });
  assert.equal(v.verdict, 'NO_REPLY');
});

test('missing submission time is UNCERTAIN, not a guess', () => {
  assert.equal(verdict({ now: T0 }).verdict, 'UNCERTAIN');
});

test('summary never merges UNCERTAIN into delivered or the proven rate', () => {
  const s = summarize(['DELIVERED', 'DELIVERED', 'UNCERTAIN', 'UNCERTAIN', 'UNCERTAIN', 'NO_REPLY']);
  assert.deepEqual([s.delivered, s.uncertain, s.noReply, s.total], [2, 3, 1, 6]);
  assert.equal(s.provenRate, 67); // 2 of 3 settled — uncertain excluded both ways
  assert.equal(summarize(['UNCERTAIN']).provenRate, null);
});

test('no form to test is UNCERTAIN with the finding stated', () => {
  const v = verdict({ noForm: true, now: T0 });
  assert.equal(v.verdict, 'UNCERTAIN');
  assert.match(v.basis, /No enquiry form exists/);
});

test('THE CAP: perfect form, no evidence-backed test, is Unproven capped at 59', () => {
  const r = scoreFormHealth(perfect);
  assert.equal(r.rawScore, 100);
  assert.equal(r.score, 59);
  assert.equal(r.capped, true);
  assert.equal(r.unproven, true);
  assert.match(r.capReason, /capped at 59/);
});

test('THE CAP: E2 evidence older than 30 days does not lift the cap', () => {
  const r = scoreFormHealth({ ...perfect, evidenceTier: 'E2', evidenceAgeDays: 45 });
  assert.equal(r.score, 59);
  assert.equal(r.proven, false);
});

test('THE CAP: E1 thank-you evidence never lifts the cap, however recent', () => {
  const r = scoreFormHealth({ ...perfect, evidenceTier: 'E1', evidenceAgeDays: 1 });
  assert.equal(r.score, 59);
});

test('evidence tiers: E1 thank-you, E2 auto-reply, E3 notification, E4 human', () => {
  assert.equal(evidenceTier({ confirmationShown: true }), 'E1');
  assert.equal(evidenceTier({ autoReplyAt: T0 }), 'E2');
  assert.equal(evidenceTier({ notificationCopyAt: T0 }), 'E3');
  assert.equal(evidenceTier({ humanReplyAt: T0 }), 'E4');
  assert.equal(evidenceTier({}), 'E0');
});

test('E3 notification copy delivers, tier printed on the verdict', () => {
  const v = verdict({ submittedAt: T0, notificationCopyAt: '2026-12-20T10:02:00Z', now: '2026-12-21T10:00:00Z' });
  assert.equal(v.verdict, 'DELIVERED');
  assert.equal(v.tier, 'E3');
});

test('summary always shows the denominator', () => {
  assert.equal(summarize(['DELIVERED']).denominatorText, '1 of 1 settled, 0 uncertain');
  assert.equal(summarize(['DELIVERED', 'UNCERTAIN', 'UNCERTAIN']).denominatorText,
    '1 of 1 settled, 2 uncertain');
});

test('token format and paste-evidence receipt: matching token delivers at E2', () => {
  assert.match(generateToken('seed'), /^FP-\d{4}-[A-Z0-9]{8}$/);
  const r = issueReceipt({ token: 'FP-2027-AB12', siteName: 'My form', kind: 'auto-reply',
    submittedAt: T0, now: '2026-12-21T10:00:00Z',
    evidenceText: 'From: site@example.com\nDate: 2026-12-20T10:01:00Z\nThanks! Ref FP-2027-AB12' });
  assert.equal(r.verdict, 'DELIVERED');
  assert.equal(r.tier, 'E2');
  assert.equal(r.sender, 'site@example.com');
  assert.equal(r.tokenMatches, true);
});

test('paste evidence without the token stays UNCERTAIN, never delivered', () => {
  const r = issueReceipt({ token: 'FP-2027-AB12', kind: 'human-reply',
    submittedAt: T0, now: '2026-12-21T10:00:00Z',
    evidenceText: 'From: someone@example.com\nWe got your message, thanks!' });
  assert.equal(r.verdict, 'UNCERTAIN');
  assert.equal(r.tier, 'E1');
});

test('paste evidence with a different token stays UNCERTAIN', () => {
  const r = issueReceipt({ token: 'FP-2027-AB12', kind: 'auto-reply',
    submittedAt: T0, now: '2026-12-21T10:00:00Z',
    evidenceText: 'Auto-reply ref FP-2027-ZZ99' });
  assert.equal(r.verdict, 'UNCERTAIN');
  assert.match(r.basis, /FP-2027-ZZ99/);
});

test('parseEvidence extracts token, sender and timestamp', () => {
  const p = parseEvidence('From: a@b.co\nDate: 2026-12-20T10:01:00Z\nFP-2027-AB12', 'FP-2027-AB12');
  assert.equal(p.tokenMatches, true);
  assert.equal(p.sender, 'a@b.co');
  assert.equal(p.receivedAt, '2026-12-20T10:01:00.000Z');
});

const { normalizeAuditUrl, analyzeHtml } = createRequire(import.meta.url)('../logic.js');

test('normalizeAuditUrl adds https, refuses private/local/credential/non-http', () => {
  assert.equal(normalizeAuditUrl('example.com/contact').url, 'https://example.com/contact');
  assert.equal(normalizeAuditUrl('http://example.com').https, false);
  for (const bad of ['http://localhost:8000', 'http://127.0.0.1/', 'http://192.168.1.1/',
                     'https://user:pass@example.com/', 'file:///etc/passwd', '']) {
    assert.equal(normalizeAuditUrl(bad).ok, false, bad);
  }
});

test('analyzeHtml finds enquiry form, fields, labels, promise, alternatives', () => {
  const html = `<html><body><a href="tel:+441234">call</a><a href="mailto:a@b.co">mail</a>
    <form action="/send"><label>Name<input name="n"></label>
    <label>Email<input type="email" name="e"></label>
    <label>Message<textarea name="m"></textarea></label>
    <input type="hidden" name="hp"><button>Send</button></form>
    <p>We reply within 24 hours. An automatic confirmation email is sent.</p></body></html>`;
  const r = analyzeHtml(html, 'https://example.com/contact');
  assert.equal(r.input.formPresent, true);
  assert.equal(r.input.fieldCount, 3);
  assert.equal(r.input.labelsPresent, true);
  assert.equal(r.input.responsePromiseHours, 24);
  assert.equal(r.input.autoReplyClaimed, true);
  assert.equal(r.input.contactAlternatives, 2);
  assert.equal(r.input.confirmationShown, 'unknown');
});

test('URL audit is always Unproven capped at 59 (a page read is not evidence)', () => {
  const html = `<form><label>A<input></label><label>B<input type="email"></label>
    <label>C<textarea></textarea></label></form><p>reply within 4 hours</p>`;
  const r = analyzeHtml(html, 'https://example.com/');
  assert.equal(r.health.unproven, true);
  assert.ok(r.health.score <= 59);
  assert.ok(r.limitations.length >= 3);
});

test('analyzeHtml with no form reports formPresent false, never invents one', () => {
  const r = analyzeHtml('<html><body><h1>Hi</h1></body></html>', 'https://example.com/');
  assert.equal(r.input.formPresent, false);
  assert.equal(r.input.fieldCount, 0);
});

test('analyzeHtml detects checkbox captcha signal from markup', () => {
  const r = analyzeHtml('<form><div class="g-recaptcha"></div><textarea></textarea></form>', 'https://example.com/');
  assert.equal(r.input.captcha, 'checkbox');
});

test('search/language forms are not counted as enquiry forms', () => {
  const html = '<form role="search" action="/search"><label>Search<input type="search"></label></form>' +
               '<form id="lang_form"><label>Language<select name="lang"></select></label></form>';
  const r = analyzeHtml(html, 'https://example.com/about');
  assert.equal(r.input.formPresent, false);
  assert.match(r.findings[0], /none of them is an enquiry form/);
});
