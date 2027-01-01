/* FormProof starter UI. Scoring/verdicts come from logic.js (real, tested).
   The three businesses below are FICTIONAL seed data for the no-login demo —
   no real business, site or enquiry is represented. */
(function () {
  'use strict';
  var L = window.FormProofLogic;
  var NOW = '2026-12-26T15:00:00Z'; // fixed demo clock so verdicts are stable

  var SEED = [
    { id: 'FP-0101', name: 'Northgate Dental Studio', trade: 'Dental practice · fictional demo business',
      audit: { formPresent: true, fieldCount: 5, labelsPresent: true, captcha: 'invisible',
               responsePromiseHours: 4, autoReplyClaimed: true, confirmationShown: 'yes',
               contactAlternatives: 2, https: true },
      evidence: { submittedAt: '2026-12-22T09:14:00Z', confirmationShown: true,
                  autoReplyAt: '2026-12-22T09:14:40Z', humanReplyAt: '2026-12-22T11:02:00Z', now: NOW },
      timeline: [
        ['2026-12-22 09:14 UTC', 'Consented test enquiry submitted', ''],
        ['2026-12-22 09:14 UTC', 'Auto-reply received — system receipt proven', 'good'],
        ['2026-12-22 11:02 UTC', 'Human reply from reception (1h 48m)', 'good']] },
    { id: 'FP-0102', name: 'Harbour & Pine Kitchens', trade: 'Kitchen fitters · fictional demo business',
      audit: { formPresent: true, fieldCount: 9, labelsPresent: true, captcha: 'checkbox',
               responsePromiseHours: null, autoReplyClaimed: false, confirmationShown: 'unknown',
               contactAlternatives: 1, https: true },
      evidence: { submittedAt: '2026-12-20T16:40:00Z', formClearedOnly: true, now: NOW },
      timeline: [
        ['2026-12-20 16:40 UTC', 'Consented test enquiry submitted — form cleared, nothing else shown', 'wait'],
        ['—', 'No auto-reply received', 'bad'],
        ['2026-12-23 16:40 UTC', '72h window expired in silence', 'bad']] },
    { id: 'FP-0103', name: 'Castlefield Physio', trade: 'Physiotherapy clinic · fictional demo business',
      audit: { formPresent: true, fieldCount: 6, labelsPresent: false, captcha: 'math',
               responsePromiseHours: 72, autoReplyClaimed: false, confirmationShown: 'no',
               contactAlternatives: 1, https: true },
      evidence: { submittedAt: '2026-12-26T08:20:00Z', formClearedOnly: true, now: NOW },
      timeline: [
        ['2026-12-26 08:20 UTC', 'Consented test enquiry submitted — form cleared only', 'wait'],
        ['—', 'No receipt evidence yet; 72h window still open', 'wait']] }
  ];

  SEED.forEach(function (s) {
    s.result = L.verdict(s.evidence);
    var audit = Object.assign({}, s.audit, {
      evidenceTier: s.result.tier,
      lastEvidenceAt: s.evidence.humanReplyAt || s.evidence.autoReplyAt || null,
      now: NOW });
    s.health = L.scoreFormHealth(audit);
  });

  var summary = L.summarize(SEED.map(function (s) { return s.result; }));
  document.getElementById('sum-delivered').textContent = summary.delivered;
  document.getElementById('sum-uncertain').textContent = summary.uncertain;
  document.getElementById('sum-noreply').textContent = summary.noReply;
  document.getElementById('sum-rate').textContent =
    summary.provenRate === null ? '—' : summary.provenRate + '%';
  document.getElementById('sum-denominator').textContent = summary.denominatorText;

  var list = document.getElementById('specimens');
  SEED.forEach(function (s, i) {
    var b = document.createElement('button');
    b.className = 'specimen-row';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', i === 1 ? 'true' : 'false');
    b.innerHTML = '<span>' + s.name + '<small>' + s.trade + '</small></span>' +
      '<span class="health">health ' + s.health.score + '/' + s.health.max + (s.health.unproven ? ' · UNPROVEN' : '') + '</span>' +
      '<span class="mini-stamp ' + s.result.verdict + '">' + s.result.verdict.replace('_', ' ') + '</span>';
    b.addEventListener('click', function () { select(i); });
    list.appendChild(b);
  });

  function select(i) {
    var s = SEED[i];
    Array.prototype.forEach.call(list.children, function (el, j) {
      el.setAttribute('aria-selected', j === i ? 'true' : 'false');
    });
    document.getElementById('r-id').textContent = s.id + ' · FICTIONAL';
    document.getElementById('r-name').textContent = s.name;
    document.getElementById('r-sub').textContent = s.trade;
    var stamp = document.getElementById('r-stamp');
    stamp.textContent = s.result.verdict.replace('_', ' ');
    stamp.className = 'stamp ' + s.result.verdict;
    document.getElementById('r-basis').textContent = s.result.basis;
    document.getElementById('r-health').textContent =
      'FORM HEALTH ' + s.health.score + '/' + s.health.max + ' · GRADE ' + s.health.grade +
      (s.health.capped ? ' · CAPPED AT 59 (RAW ' + s.health.rawScore + ')' : s.health.unproven ? ' · UNPROVEN' : '');
    document.getElementById('r-tier').textContent =
      'EVIDENCE ' + s.result.tier + ' — ' + s.result.tierLabel;
    document.getElementById('r-timeline').innerHTML = s.timeline.map(function (t) {
      return '<li class="' + t[2] + '"><time>' + t[0] + '</time>' + t[1] + '</li>';
    }).join('');
  }
  select(1); // open on the NO REPLY receipt — the story of the product

  function runAudit(ev) {
    if (ev) ev.preventDefault();
    var promiseRaw = document.getElementById('f-promise').value;
    var r = L.scoreFormHealth({
      formPresent: document.getElementById('f-present').checked,
      fieldCount: Number(document.getElementById('f-fields').value),
      labelsPresent: document.getElementById('f-labels').checked,
      captcha: document.getElementById('f-captcha').value,
      responsePromiseHours: promiseRaw === '' ? null : Number(promiseRaw),
      autoReplyClaimed: document.getElementById('f-autoreply').checked,
      confirmationShown: document.getElementById('f-confirmation').value,
      contactAlternatives: Number(document.getElementById('f-alt').value),
      https: document.getElementById('f-https').checked,
      evidenceTier: document.getElementById('f-evidence').value === 'none' ? 'E1' : 'E2',
      evidenceAgeDays: document.getElementById('f-evidence').value === 'recent' ? 3
        : document.getElementById('f-evidence').value === 'old' ? 45 : null
    });
    document.getElementById('score-num').textContent = r.score;
    document.getElementById('score-grade').textContent = r.grade;
    var arc = document.getElementById('dial-arc');
    arc.style.strokeDashoffset = String(326.7 * (1 - r.score / r.max));
    arc.style.stroke = r.score >= 70 ? '#5fc98a' : r.score >= 40 ? '#c98a1b' : '#e0685e';
    document.getElementById('score-note').textContent =
      r.capped ? 'Raw score ' + r.rawScore + ' — capped at 59. ' + r.capReason
      : r.unproven ? r.capReason
      : r.score >= 85 ? 'A form a visitor can trust — and a receipt trail to prove it.'
      : r.score >= 70 ? 'Solid, with named weak points below. Each one is a fixable leak.'
      : r.score >= 55 ? 'Enquiries are leaking. The ledger below names where.'
      : r.score >= 40 ? 'This form is costing enquiries. Start with the red rows.'
      : 'Effectively no working enquiry route. This is the silent-money-loss case.';
    document.getElementById('ledger').innerHTML = r.checks.map(function (c) {
      return '<li class="' + c.status + '"><span class="pts">' + c.points +
        '<small>/' + c.max + '</small></span><span class="why"><strong>' + c.label +
        '.</strong> ' + c.reason + '</span></li>';
    }).join('');
  }
  document.getElementById('audit-form').addEventListener('submit', runAudit);
  runAudit();

  /* ---- A2: live URL audit (server-side /api/audit) + paste fallback ----
     The browser no longer fetches the audited site (CORS blocked most
     sites). FormProof's own API fetches the markup server-side with SSRF
     protection; if that fails, the paste-HTML fallback below still works. */
  function renderUrlAudit(r, sourceNote) {
    var box = document.getElementById('url-result');
    box.hidden = false;
    document.getElementById('url-score').textContent =
      r.health.score + '/100 · GRADE ' + r.health.grade + ' · UNPROVEN';
    document.getElementById('url-note').textContent = sourceNote +
      (r.health.capped ? ' Raw score ' + r.health.rawScore + ' — capped at 59. ' : ' ') +
      r.health.capReason;
    document.getElementById('url-ledger').innerHTML = r.health.checks.map(function (c) {
      return '<li class="' + c.status + '"><span class="pts">' + c.points +
        '<small>/' + c.max + '</small></span><span class="why"><strong>' + c.label +
        '.</strong> ' + c.reason + '</span></li>';
    }).join('');
    document.getElementById('url-findings').innerHTML =
      r.findings.concat(r.limitations).map(function (f) { return '<li>' + f + '</li>'; }).join('');
  }
  document.getElementById('url-audit-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var status = document.getElementById('url-status');
    var norm = L.normalizeAuditUrl(document.getElementById('url-input').value);
    if (!norm.ok) { status.textContent = '✗ ' + norm.error; return; }
    status.textContent = 'Fetching ' + norm.url + ' server-side…';
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 20000) : null;
    fetch('/api/audit', { method: 'POST', credentials: 'omit',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: norm.url }),
        signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) {
        if (timer) clearTimeout(timer);
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
          return data;
        });
      })
      .then(function (r) {
        status.textContent = '✓ Fetched ' + (r.fetchedBytes || '?') +
          ' bytes of HTML server-side. Nothing was submitted to the site.';
        renderUrlAudit(r, 'Server-side fetch of ' + (r.finalUrl || norm.url) + '.');
      })
      .catch(function (err) {
        if (timer) clearTimeout(timer);
        status.textContent = '✗ ' + err.message +
          ' You can still open the page, view-source, and paste the HTML below instead.';
        document.getElementById('paste-box').open = true;
      });
  });
  document.getElementById('paste-run').addEventListener('click', function () {
    var html = document.getElementById('paste-html').value;
    var status = document.getElementById('url-status');
    if (!html.trim()) { status.textContent = '✗ Paste the page HTML first.'; return; }
    var norm = L.normalizeAuditUrl(document.getElementById('url-input').value || 'https://pasted.example/');
    status.textContent = '✓ Auditing ' + html.length + ' bytes of pasted HTML.';
    renderUrlAudit(L.analyzeHtml(html, norm.ok ? norm.url : 'https://pasted.example/'),
      'Pasted HTML audit.');
  });

  /* ---- C: token + paste evidence ---- */
  var token = L.generateToken();
  var tokenEl = document.getElementById('token-value');
  function showToken() { tokenEl.textContent = token; }
  showToken();
  document.getElementById('token-new').addEventListener('click', function () {
    token = L.generateToken(); showToken();
  });
  document.getElementById('token-copy').addEventListener('click', function () {
    if (navigator.clipboard) navigator.clipboard.writeText(token);
    this.textContent = 'Copied ✓';
  });
  function renderIssued(r, signature, sigState) {
    var box = document.getElementById('issued-receipt');
    box.hidden = false;
    document.getElementById('ir-id').textContent = r.id;
    document.getElementById('ir-name').textContent = r.siteName;
    var stamp = document.getElementById('ir-stamp');
    stamp.textContent = r.verdict.replace('_', ' ');
    stamp.className = 'stamp ' + r.verdict;
    document.getElementById('ir-basis').textContent = r.basis;
    document.getElementById('ir-meta').textContent =
      (r.sender ? 'Evidence from ' + r.sender + ' · ' : '') +
      (r.receivedAt ? 'received ' + r.receivedAt + ' · ' : '') +
      'issued ' + r.issuedAt;
    document.getElementById('ir-tier').textContent = 'EVIDENCE ' + r.tier + ' — ' + r.tierLabel;
    var share = document.getElementById('receipt-share');
    share.hidden = false;
    var link = document.getElementById('receipt-link');
    document.getElementById('ir-sig').textContent =
      sigState === 'valid' ? '🔏 SERVER-SIGNED ✓ — signature verified, receipt unedited since issue. ' + (r.attestation || '')
      : sigState === 'invalid' ? '✗ SIGNATURE INVALID — this receipt was edited after issue. Do not trust it.'
      : 'SELF-ATTESTED — NOT VERIFIED (unsigned receipt). ' + (r.attestation || '');
    var payload = signature ? { receipt: r, signature: signature } : r;
    link.href = '#receipt=' + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(payload)))));
    link.textContent = 'open / copy the shareable receipt link';
  }
  document.getElementById('evidence-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var payload = { token: token,
      siteName: document.getElementById('ev-site').value || 'My form',
      kind: document.getElementById('ev-kind').value,
      evidenceText: document.getElementById('ev-text').value };
    fetch('/api/receipt/issue', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload) })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(function (d) { renderIssued(d.receipt, d.signature, 'valid'); })
      .catch(function () { /* offline fallback: clearly unsigned */
        renderIssued(L.issueReceipt(payload), null, 'unsigned'); });
  });
  if (location.hash.indexOf('#receipt=') === 0) {
    try {
      var parsed = JSON.parse(decodeURIComponent(escape(atob(
        decodeURIComponent(location.hash.slice(9))))));
      if (parsed && parsed.receipt && parsed.signature) {
        renderIssued(parsed.receipt, parsed.signature, 'checking');
        document.getElementById('ir-sig').textContent = 'Verifying signature…';
        fetch('/api/receipt/verify', { method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify(parsed) })
          .then(function (res) { return res.json(); })
          .then(function (d) { renderIssued(parsed.receipt, parsed.signature, d.valid ? 'valid' : 'invalid'); })
          .catch(function () { renderIssued(parsed.receipt, parsed.signature, 'invalid'); });
      } else if (parsed) {
        renderIssued(parsed, null, 'unsigned');
      }
    } catch (e) { /* a mangled link shows nothing rather than a fake receipt */ }
  }

  /* ---- D: The Lying Thank-You Page ----
     Both forms are ours and run in this page. One is wired to the demo
     inbox; the other discards the enquiry and thanks you anyway. Which is
     which is decided per visit, so the guess is a real guess. */
  var lyingWired = Math.random() < 0.5 ? 'a' : 'b';
  var lyingSent = {};
  ['a', 'b'].forEach(function (side) {
    document.getElementById('lying-' + side).addEventListener('submit', function (ev) {
      ev.preventDefault();
      lyingSent[side] = true;
      this.querySelector('.lying-thanks').hidden = false;
      this.querySelector('button[type=submit]').disabled = true;
      if (lyingSent.a && lyingSent.b) document.getElementById('lying-guess').hidden = false;
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-guess]'), function (btn) {
    btn.addEventListener('click', function () {
      var guess = btn.getAttribute('data-guess');
      var broken = lyingWired === 'a' ? 'b' : 'a';
      var reveal = document.getElementById('lying-reveal');
      reveal.hidden = false;
      reveal.innerHTML =
        '<p><strong>' + (guess === lyingWired
          ? 'You guessed right — this time. Most visitors never get to guess; they just wait.'
          : 'Wrong. That is the point: from the thank-you page, there was no way to tell.') + '</strong></p>' +
        '<p>Form ' + lyingWired.toUpperCase() + ' — <strong class="v-delivered">DELIVERED · E2</strong>: the demo inbox holds the enquiry and an auto-reply was issued. Evidence exists.</p>' +
        '<p>Form ' + broken.toUpperCase() + ' — <strong class="v-uncertain">UNCERTAIN · E1</strong>: the form cleared and thanked you, and the enquiry was discarded. No auto-reply, no notification, nothing. Inside the window it is UNCERTAIN; after 72 hours of silence it becomes NO REPLY. It can never become DELIVERED.</p>' +
        '<p>That gap — between “sent” and proven — is what FormProof receipts.</p>';
      document.getElementById('lying-guess').hidden = true;
    });
  });

  /* ---- E: pricing waitlist — real server capture, intent only ---- */
  function waitlistCount() {
    fetch('/api/waitlist').then(function (r) { return r.json(); }).then(function (d) {
      document.getElementById('waitlist-count').textContent =
        'Currently ' + d.count + ' waitlist entr' + (d.count === 1 ? 'y' : 'ies') + ' on the server.';
    }).catch(function () {});
  }
  waitlistCount();
  Array.prototype.forEach.call(document.querySelectorAll('.waitlist'), function (btn) {
    btn.addEventListener('click', function () {
      var tier = btn.getAttribute('data-tier');
      var email = document.getElementById('waitlist-email').value.trim();
      var note = document.getElementById('waitlist-note');
      if (!email) {
        note.textContent = 'Enter your work email below first, then pick a tier — the email is captured on our server. Intent signal only, not a customer.';
        document.getElementById('waitlist-email').focus();
        return;
      }
      btn.disabled = true;
      fetch('/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: email, tier: tier }) })
        .then(function (res) { return res.json().then(function (d) {
          if (!res.ok) throw new Error(d.error || ('HTTP ' + res.status)); return d; }); })
        .then(function (d) {
          btn.textContent = 'On the waitlist ✓';
          note.textContent = (d.already ? 'Already on the waitlist — ' : 'Captured on our server — ') +
            tier + '. That is an intent signal, not a customer, and it is reported as exactly that. ';
          var span = document.createElement('span'); span.id = 'waitlist-count'; note.appendChild(span);
          waitlistCount();
        })
        .catch(function (err) { btn.disabled = false; note.textContent = '✗ ' + err.message; });
    });
  });
})();
