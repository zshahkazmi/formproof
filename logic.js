/* FormProof core logic — pure, deterministic, no network.
   The one rule everything hangs on: UNCERTAIN never counts as DELIVERED.
   A form that merely cleared after submit is not evidence of delivery. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FormProofLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CAPTCHA_SCORES = {
    invisible: { points: 10, reason: 'Invisible spam protection — no friction for a real enquiry.' },
    none:      { points: 6,  reason: 'No captcha — zero friction, but spam can flood the inbox and bury real enquiries.' },
    checkbox:  { points: 4,  reason: 'Checkbox captcha adds a step; some genuine enquiries abandon here.' },
    math:      { points: 2,  reason: 'Math/puzzle captcha is the highest-friction option for a ready-to-buy visitor.' },
    unknown:   { points: 0,  reason: 'Captcha type not verified — scored as unknown, never assumed good.' }
  };

  function check(id, label, points, max, reason) {
    return { id: id, label: label, points: points, max: max, reason: reason,
             status: points >= max * 0.8 ? 'pass' : points >= max * 0.4 ? 'warn' : 'fail' };
  }


  /* Evidence tiers. Delivered requires E2 minimum, and the receipt prints
     which tier proved it. E1 (thank-you page / cleared form) never delivers. */
  var EVIDENCE_TIERS = {
    E0: 'No evidence',
    E1: 'Thank-you page or cleared form — not receipt evidence',
    E2: 'Auto-reply received at the test address',
    E3: 'Notification copy received at a canary address',
    E4: 'Human reply or CRM record confirmed'
  };
  function tierRankOf(tier) {
    var m = /^E([0-4])$/.exec(String(tier || ''));
    return m ? Number(m[1]) : 0;
  }
  function evidenceTier(evidence) {
    evidence = evidence || {};
    if (evidence.humanReplyAt || evidence.crmConfirmedAt) return 'E4';
    if (evidence.notificationCopyAt) return 'E3';
    if (evidence.autoReplyAt) return 'E2';
    if (evidence.confirmationShown || evidence.formClearedOnly) return 'E1';
    return 'E0';
  }
  function evidenceAgeDays(input) {
    if (input.evidenceAgeDays !== undefined && input.evidenceAgeDays !== null
        && !isNaN(Number(input.evidenceAgeDays))) return Number(input.evidenceAgeDays);
    var at = Date.parse(input.lastEvidenceAt || '');
    if (isNaN(at)) return null;
    var now = Date.parse(input.now || new Date().toISOString());
    return Math.max(0, (now - at) / 86400000);
  }

  /* input: {
       formPresent: bool, fieldCount: int, requiredCount: int, labelsPresent: bool,
       captcha: 'invisible'|'none'|'checkbox'|'math'|'unknown',
       responsePromiseHours: number|null, autoReplyClaimed: bool,
       confirmationShown: 'yes'|'no'|'unknown',
       contactAlternatives: int (phone/email routes besides the form), https: bool
     } */
  function scoreFormHealth(input) {
    input = input || {};
    var checks = [];

    checks.push(input.formPresent
      ? check('form', 'Enquiry form present', 20, 20, 'A visitor can send an enquiry without leaving the page.')
      : check('form', 'Enquiry form present', 0, 20, 'No form found — every enquiry depends on the visitor phoning or emailing instead.'));

    var f = Number(input.fieldCount) || 0;
    var fieldPoints, fieldReason;
    if (!input.formPresent) { fieldPoints = 0; fieldReason = 'No form, so no fields to judge.'; }
    else if (f >= 3 && f <= 6) { fieldPoints = 15; fieldReason = f + ' fields — inside the 3–6 sweet spot for a first enquiry.'; }
    else if (f === 2 || (f >= 7 && f <= 9)) { fieldPoints = 9; fieldReason = f + ' fields — workable, but ' + (f < 3 ? 'too little detail to qualify the enquiry.' : 'long enough to cost completions.'); }
    else if (f === 1) { fieldPoints = 4; fieldReason = 'Only 1 field — you learn almost nothing about the enquiry.'; }
    else if (f >= 10) { fieldPoints = 3; fieldReason = f + ' fields — a first enquiry form this long loses ready-to-buy visitors.'; }
    else { fieldPoints = 0; fieldReason = 'Field count not verified.'; }
    checks.push(check('fields', 'Field count', fieldPoints, 15, fieldReason));

    checks.push(input.formPresent && input.labelsPresent
      ? check('labels', 'Visible field labels', 10, 10, 'Every field is labelled, so visitors know what to type.')
      : check('labels', 'Visible field labels', 0, 10, input.formPresent
          ? 'Labels missing or placeholder-only — visitors guess, and some give up.'
          : 'No form to label.'));

    var cap = CAPTCHA_SCORES[input.captcha] || CAPTCHA_SCORES.unknown;
    checks.push(input.formPresent
      ? check('captcha', 'Captcha friction', cap.points, 10, cap.reason)
      : check('captcha', 'Captcha friction', 0, 10, 'No form, so captcha friction does not apply.'));

    var p = input.responsePromiseHours;
    var promisePoints, promiseReason;
    if (p === null || p === undefined || isNaN(Number(p))) {
      promisePoints = 0; promiseReason = 'No response-time promise — the visitor has no idea if anyone will ever reply.';
    } else if (Number(p) <= 4) { promisePoints = 15; promiseReason = 'Promises a reply within ' + p + 'h — fast, specific, believable.'; }
    else if (Number(p) <= 24) { promisePoints = 12; promiseReason = 'Promises a reply within ' + p + 'h — inside one working day.'; }
    else if (Number(p) <= 72) { promisePoints = 6; promiseReason = 'Promises a reply within ' + p + 'h — slow enough that the visitor keeps shopping.'; }
    else { promisePoints = 2; promiseReason = 'Promise is ' + p + 'h — effectively no promise at all.'; }
    checks.push(check('promise', 'Response-time promise', promisePoints, 15, promiseReason));

    checks.push(input.autoReplyClaimed
      ? check('autoreply', 'Auto-reply claimed', 10, 10, 'Site says an automatic confirmation email is sent — receipt can be proven.')
      : check('autoreply', 'Auto-reply claimed', 0, 10, 'No auto-reply mentioned — the visitor gets no proof their enquiry arrived.'));

    var conf = input.confirmationShown;
    checks.push(!input.formPresent
      ? check('confirmation', 'Confirmation after submit', 0, 10, 'No form, so no confirmation to show.')
      : conf === 'yes'
      ? check('confirmation', 'Confirmation after submit', 10, 10, 'A clear confirmation is shown after submitting.')
      : conf === 'unknown'
        ? check('confirmation', 'Confirmation after submit', 4, 10, 'Confirmation behaviour not verified — partial credit only, never assumed.')
        : check('confirmation', 'Confirmation after submit', 0, 10, 'No confirmation shown — the visitor cannot tell if anything was sent.'));

    var alt = Math.max(0, Number(input.contactAlternatives) || 0);
    checks.push(check('alternatives', 'Other contact routes', alt >= 2 ? 5 : alt === 1 ? 3 : 0, 5,
      alt >= 2 ? 'Phone and email routes sit beside the form — a broken form is not a dead end.'
        : alt === 1 ? 'One alternative contact route beside the form.'
        : 'The form is the only way in — if it breaks, enquiries silently stop.'));

    checks.push(input.https
      ? check('https', 'Secure connection (HTTPS)', 5, 5, 'Form data travels over HTTPS.')
      : check('https', 'Secure connection (HTTPS)', 0, 5, 'Not HTTPS — browsers warn visitors away from typing personal details.'));

    var rawScore = checks.reduce(function (s, c) { return s + c.points; }, 0);
    var max = checks.reduce(function (s, c) { return s + c.max; }, 0);
    /* THE CAP: a pretty form with no evidence-backed test (tier E2+) in the
       last 30 days is UNPROVEN, capped at 59 — no matter how it scores.
       The score serves the verdict, never the other way round. */
    var age = evidenceAgeDays(input);
    var tierRank = tierRankOf(input.evidenceTier);
    var proven = tierRank >= 2 && age !== null && age <= 30;
    var capped = !proven && rawScore > 59;
    var score = capped ? 59 : rawScore;
    var grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';
    return { score: score, rawScore: rawScore, max: max, grade: grade, checks: checks,
             proven: proven, capped: capped, unproven: !proven,
             capReason: proven ? null
               : 'Unproven — no evidence-backed test (E2 or higher) in the last 30 days, so the score is capped at 59.' };
  }

  /* evidence: {
       submittedAt: ISO string, confirmationShown: bool, formClearedOnly: bool,
       autoReplyAt: ISO string|null, humanReplyAt: ISO string|null,
       now: ISO string, windowHours: number (default 72)
     }
     Verdicts: DELIVERED only on receipt evidence (auto-reply or human reply).
     A cleared form / thank-you page alone stays UNCERTAIN inside the window,
     then becomes NO_REPLY. It can never become DELIVERED. */
  function verdict(evidence) {
    evidence = evidence || {};
    var submitted = Date.parse(evidence.submittedAt);
    var now = Date.parse(evidence.now || new Date().toISOString());
    var windowHours = Number(evidence.windowHours) > 0 ? Number(evidence.windowHours) : 72;
    var tier = evidenceTier(evidence);
    if (evidence.noForm) {
      return { verdict: 'UNCERTAIN', tier: 'E0', tierLabel: EVIDENCE_TIERS.E0,
               basis: 'No enquiry form exists to test — delivery cannot be proven or disproven. The missing form is itself the finding.',
               humanReplyPending: true, hoursWaiting: null };
    }
    if (isNaN(submitted)) {
      return { verdict: 'UNCERTAIN', tier: tier, tierLabel: EVIDENCE_TIERS[tier],
               basis: 'No submission time recorded — nothing can be proven either way.',
               humanReplyPending: true, hoursWaiting: null };
    }
    var hoursWaiting = Math.max(0, (now - submitted) / 3600000);
    if (evidence.humanReplyAt || evidence.crmConfirmedAt) {
      return { verdict: 'DELIVERED', tier: 'E4', tierLabel: EVIDENCE_TIERS.E4,
               basis: 'E4 — a human replied (or a CRM record is confirmed). Delivery and attention both proven.',
               humanReplyPending: false, hoursWaiting: hoursWaiting };
    }
    if (evidence.notificationCopyAt) {
      return { verdict: 'DELIVERED', tier: 'E3', tierLabel: EVIDENCE_TIERS.E3,
               basis: 'E3 — a notification copy reached the canary address. The enquiry provably entered the system; a human reply is still pending.',
               humanReplyPending: true, hoursWaiting: hoursWaiting };
    }
    if (evidence.autoReplyAt) {
      return { verdict: 'DELIVERED', tier: 'E2', tierLabel: EVIDENCE_TIERS.E2,
               basis: 'E2 — auto-reply received at the test address. The autoresponder fired; that proves the system got the enquiry, not that a human read it. A human reply is still pending.',
               humanReplyPending: true, hoursWaiting: hoursWaiting };
    }
    if (hoursWaiting < windowHours) {
      return { verdict: 'UNCERTAIN', tier: tier, tierLabel: EVIDENCE_TIERS[tier],
               basis: evidence.formClearedOnly
                 ? 'The form cleared after submit, but that is not evidence anyone received it. Still inside the ' + windowHours + 'h reply window.'
                 : 'No receipt evidence yet. Still inside the ' + windowHours + 'h reply window.',
               humanReplyPending: true, hoursWaiting: hoursWaiting };
    }
    return { verdict: 'NO_REPLY', tier: tier, tierLabel: EVIDENCE_TIERS[tier],
             basis: 'No auto-reply and no human reply within ' + windowHours + 'h. The form may have said "sent" — nobody answered.',
             humanReplyPending: true, hoursWaiting: hoursWaiting };
  }

  /* Summary keeps UNCERTAIN in its own column, always. The proven-delivery
     rate is computed only over settled checks (DELIVERED + NO_REPLY). */
  function summarize(verdicts) {
    var counts = { DELIVERED: 0, UNCERTAIN: 0, NO_REPLY: 0 };
    (verdicts || []).forEach(function (v) {
      var key = typeof v === 'string' ? v : v && v.verdict;
      if (counts.hasOwnProperty(key)) counts[key]++;
    });
    var settled = counts.DELIVERED + counts.NO_REPLY;
    return {
      delivered: counts.DELIVERED,
      uncertain: counts.UNCERTAIN,
      noReply: counts.NO_REPLY,
      total: counts.DELIVERED + counts.UNCERTAIN + counts.NO_REPLY,
      settled: settled,
      provenRate: settled === 0 ? null : Math.round((counts.DELIVERED / settled) * 100),
      /* Always show the denominator — 100% from one settled check must read
         as "1 of 1 settled", never as a bare 100%. */
      denominatorText: counts.DELIVERED + ' of ' + settled + ' settled, ' +
        counts.UNCERTAIN + ' uncertain'
    };
  }


  /* Token + paste-in evidence. FormProof issues a token; the user includes it
     in their OWN test enquiry on a form they own/manage, then pastes the
     auto-reply / notification / human reply back. No inbox infrastructure,
     no submitting to third-party sites, no bare "mark delivered" button. */
  function generateToken(entropy) {
    var alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    var chars = '';
    if (typeof entropy === 'string' && entropy.length) {
      var h = 0;
      for (var i = 0; i < 8; i++) {
        h = (h * 31 + entropy.charCodeAt(i % entropy.length) + i * 7) >>> 0;
        chars += alphabet[h % alphabet.length];
      }
    } else {
      var buf = new Uint8Array(8);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(buf);
      else for (var k = 0; k < 8; k++) buf[k] = Math.floor(Math.random() * 256);
      for (var j = 0; j < 8; j++) chars += alphabet[buf[j] % alphabet.length];
    }
    return 'FP-' + new Date().getFullYear() + '-' + chars;
  }

  function parseEvidence(text, token) {
    text = String(text || '');
    var found = text.match(/FP-\d{4}-[A-Z0-9]{4,8}/i);
    var tokenFound = found ? found[0].toUpperCase() : null;
    var email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    var dateLine = text.match(/^(?:Date|Sent|Received):\s*(.+)$/im);
    var iso = text.match(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:?\d{2})?/);
    var when = null;
    if (iso && !isNaN(Date.parse(iso[0]))) when = new Date(iso[0]).toISOString();
    else if (dateLine && !isNaN(Date.parse(dateLine[1]))) when = new Date(dateLine[1]).toISOString();
    return {
      tokenFound: tokenFound,
      tokenMatches: !!token && tokenFound === String(token).toUpperCase(),
      sender: email ? email[0] : null,
      receivedAt: when
    };
  }

  /* kind: 'auto-reply' (E2) | 'notification-copy' (E3) | 'human-reply' (E4).
     A pasted text whose token does not match proves nothing: UNCERTAIN. */
  function issueReceipt(opts) {
    opts = opts || {};
    var parsed = parseEvidence(opts.evidenceText, opts.token);
    var now = opts.now || new Date().toISOString();
    var evidence = { submittedAt: opts.submittedAt || now, now: now,
                     windowHours: opts.windowHours, confirmationShown: true };
    if (parsed.tokenMatches) {
      var at = parsed.receivedAt || now;
      if (opts.kind === 'human-reply') evidence.humanReplyAt = at;
      else if (opts.kind === 'notification-copy') evidence.notificationCopyAt = at;
      else evidence.autoReplyAt = at;
    }
    var result = verdict(evidence);
    if (!parsed.tokenMatches) {
      result = { verdict: 'UNCERTAIN', tier: 'E1', tierLabel: EVIDENCE_TIERS.E1,
        basis: parsed.tokenFound
          ? 'The pasted evidence carries token ' + parsed.tokenFound + ', not ' + opts.token + '. It proves nothing about this check, so the verdict stays UNCERTAIN.'
          : 'No FormProof token found in the pasted evidence. Without the token, this text cannot be tied to the test enquiry, so the verdict stays UNCERTAIN.',
        humanReplyPending: true, hoursWaiting: result.hoursWaiting };
    }
    return {
      id: opts.token || generateToken(),
      siteName: opts.siteName || 'Unnamed site',
      submittedAt: evidence.submittedAt,
      verdict: result.verdict, tier: result.tier, tierLabel: result.tierLabel,
      basis: result.basis, sender: parsed.sender, receivedAt: parsed.receivedAt,
      tokenMatches: parsed.tokenMatches, issuedAt: now,
      attestation: 'SELF-ATTESTED evidence (pasted by the form owner); a server signature, when present, proves this receipt was not edited after issue — it does not prove the pasted email itself is genuine.'
    };
  }

  /* ---- URL audit (honest limits) ----
     The page is fetched server-side by server.mjs (POST /api/audit) with
     SSRF protection, because browser fetches are CORS-blocked by most
     sites. normalizeAuditUrl below is the client-side pre-check; the
     server re-validates everything, including DNS and every redirect hop.
     Paste-HTML remains the fallback when a fetch fails. */
  function normalizeAuditUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return { ok: false, error: 'Enter a page URL first.' };
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
    var u;
    try { u = new URL(s); } catch (e) { return { ok: false, error: 'That does not parse as a URL.' }; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:')
      return { ok: false, error: 'Only http:// and https:// pages can be audited.' };
    if (u.username || u.password)
      return { ok: false, error: 'URLs with embedded credentials are refused.' };
    var host = u.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') ||
        /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === '::1' || host === '0.0.0.0')
      return { ok: false, error: 'Local / private-network addresses are refused — audit a public page.' };
    return { ok: true, url: u.href, https: u.protocol === 'https:', host: host };
  }

  function countMatches(re, s) { var m = s.match(re); return m ? m.length : 0; }

  /* Pure HTML analysis (regex-based so it runs identically in the browser
     and in Node tests). It reads markup only: it never submits anything,
     so confirmation-after-submit stays 'unknown' and no evidence tier is
     claimed — the Unproven cap therefore always applies to a URL audit. */
  function analyzeHtml(html, pageUrl) {
    html = String(html || '');
    var lower = html.toLowerCase();
    var norm = normalizeAuditUrl(pageUrl || 'https://example.invalid/');
    var https = norm.ok ? norm.https : false;

    var formBlocks = html.match(/<form\b[\s\S]*?<\/form>/gi) || [];
    /* Prefer the form that looks like an enquiry form (has a textarea or an
       email field); otherwise the largest form on the page. */
    var best = null, bestScore = -Infinity;
    formBlocks.forEach(function (block) {
      var b = block.toLowerCase();
      var score = countMatches(/<textarea\b/g, b) * 3 +
        countMatches(/type\s*=\s*["']?email/g, b) * 2 +
        countMatches(/<(input|select|textarea)\b/g, b);
      if (/search|newsletter|subscribe|login|sign[- ]?in|language-switcher|lang_form/.test(b) &&
          !/<textarea\b/.test(b) && !/type\s*=\s*["']?email/.test(b)) return; /* not an enquiry form */
      if (score > bestScore) { bestScore = score; best = block; }
    });
    var formPresent = !!best;
    var scope = best || '';
    var fieldTags = scope.match(/<(input|select|textarea)\b[^>]*>/gi) || [];
    var fields = fieldTags.filter(function (t) {
      return !/type\s*=\s*["']?(hidden|submit|button|image|reset|checkbox|radio)\b/i.test(t);
    });
    var labelCount = countMatches(/<label\b/gi, scope);
    var ariaCount = countMatches(/aria-label\s*=/gi, scope);
    var placeholderCount = countMatches(/placeholder\s*=/gi, scope);
    var labelsPresent = fields.length > 0 && (labelCount + ariaCount) >= Math.ceil(fields.length / 2);

    var captcha = 'unknown';
    if (/recaptcha|g-recaptcha|hcaptcha|turnstile|cf-turnstile/.test(lower)) captcha = 'checkbox';
    else if (/<input[^>]*type\s*=\s*["']?hidden[^>]*name\s*=\s*["'][^"']*(honey|bot-field|hp-field)/i.test(scope) ||
             /class\s*=\s*["'][^"']*honeypot/i.test(scope)) captcha = 'invisible';
    else if (formPresent) captcha = 'none';

    var promiseHours = null;
    var pm = lower.match(/(?:reply|respond|response|get back)[^<]{0,60}?within\s+(\d+)\s*(hour|hr|day|working day)/) ||
             lower.match(/within\s+(\d+)\s*(hour|hr|day|working day)[^<]{0,40}?(?:reply|respond|response)/);
    if (pm) promiseHours = /day/.test(pm[2]) ? Number(pm[1]) * 24 : Number(pm[1]);
    else if (/reply within one working day|respond within one working day|within 24 hours/.test(lower)) promiseHours = 24;

    var autoReplyClaimed = /auto[- ]?reply|automatic (confirmation|reply|email)|confirmation email|we (will|'ll) (send|email) you a confirmation/.test(lower);
    var hasMailto = /href\s*=\s*["']mailto:/i.test(html);
    var hasTel = /href\s*=\s*["']tel:/i.test(html);

    var input = {
      formPresent: formPresent,
      fieldCount: fields.length,
      labelsPresent: labelsPresent,
      captcha: captcha,
      responsePromiseHours: promiseHours,
      autoReplyClaimed: autoReplyClaimed,
      confirmationShown: 'unknown', /* markup cannot prove post-submit behaviour */
      contactAlternatives: (hasMailto ? 1 : 0) + (hasTel ? 1 : 0),
      https: https,
      evidenceTier: 'E1', evidenceAgeDays: null /* a page read is not delivery evidence */
    };
    var findings = [];
    findings.push(formBlocks.length + ' form(s) in the markup' +
      (formPresent ? '; audited the most enquiry-like one (' + fields.length + ' visible fields).'
                   : '; none of them is an enquiry form (search / newsletter / language forms do not count).'));
    findings.push(labelCount + ' <label> element(s), ' + ariaCount + ' aria-label(s), ' +
      placeholderCount + ' placeholder(s) in that form.');
    findings.push('Captcha signal: ' + captcha + ' (markup signal only — invisible protection may not appear in HTML).');
    findings.push(hasMailto || hasTel
      ? 'Alternative contact routes in markup: ' + [hasTel ? 'tel: link' : null, hasMailto ? 'mailto: link' : null].filter(Boolean).join(', ') + '.'
      : 'No tel: or mailto: link found in the markup.');
    return {
      url: norm.ok ? norm.url : String(pageUrl || ''),
      input: input,
      health: scoreFormHealth(input),
      findings: findings,
      limitations: [
        'HTML only: JavaScript-rendered forms may not appear in the fetched markup.',
        'Nothing was submitted, so confirmation-after-submit is unknown and delivery is Unproven (cap 59) until a consented E2+ test exists.',
        'A failed fetch proves nothing about the site; paste-HTML is the fallback.'
      ]
    };
  }

  return { scoreFormHealth: scoreFormHealth, verdict: verdict, summarize: summarize,
           evidenceTier: evidenceTier, EVIDENCE_TIERS: EVIDENCE_TIERS,
           generateToken: generateToken, parseEvidence: parseEvidence, issueReceipt: issueReceipt,
           normalizeAuditUrl: normalizeAuditUrl, analyzeHtml: analyzeHtml };
});
