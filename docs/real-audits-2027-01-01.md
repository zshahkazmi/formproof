# Three real public-site audits — 2027-01-01

Method, honestly: on 2027-01-01 the HTML of three public pages was fetched
once each (plain GET, markup read only — **nothing was submitted to any
site**) and run through the same `analyzeHtml` + `scoreFormHealth` code the
live app uses. This is a markup audit, not a delivery test: confirmation
after submit is unknown, no evidence tier is claimed, and every score is
**Unproven** until a consented E2+ test exists. JavaScript-rendered forms
may not appear in fetched HTML. Note: at the time of these audits the
in-app URL audit fetched from the visitor's browser and was CORS-blocked
on real sites; it now fetches server-side (`POST /api/audit`, SSRF-
protected). These three fetches were made from the build workspace.

What the three audits show, in one line each: our own live app scores raw
82 but is capped at 59 Unproven (we have not run an E2+ test on it — the
cap bites us first, as designed); Mozilla's contact page has no enquiry
form in its markup at all (only a language switcher); WordPress.org About
likewise has only a search form. "No form in the markup" is itself the
finding an agency receipt would print.

## FormProof (own live app) — https://formproof.amplify.app/

HTML fetched: 14115 bytes. Score **59/100 (grade C)**, raw 82 capped at 59 — Unproven.

| Check | Points | Reason |
|---|---|---|
| Enquiry form present | 20/20 | A visitor can send an enquiry without leaving the page. |
| Field count | 15/15 | 6 fields — inside the 3–6 sweet spot for a first enquiry. |
| Visible field labels | 10/10 | Every field is labelled, so visitors know what to type. |
| Captcha friction | 6/10 | No captcha — zero friction, but spam can flood the inbox and bury real enquiries. |
| Response-time promise | 12/15 | Promises a reply within 24h — inside one working day. |
| Auto-reply claimed | 10/10 | Site says an automatic confirmation email is sent — receipt can be proven. |
| Confirmation after submit | 4/10 | Confirmation behaviour not verified — partial credit only, never assumed. |
| Other contact routes | 0/5 | The form is the only way in — if it breaks, enquiries silently stop. |
| Secure connection (HTTPS) | 5/5 | Form data travels over HTTPS. |

Findings:
- 4 form(s) in the markup; audited the most enquiry-like one (6 visible fields).
- 10 <label> element(s), 0 aria-label(s), 1 placeholder(s) in that form.
- Captcha signal: none (markup signal only — invisible protection may not appear in HTML).
- No tel: or mailto: link found in the markup.

## Mozilla contact page — https://www.mozilla.org/en-US/contact/

HTML fetched: 35507 bytes. Score **8/100 (grade F)**, Unproven (no E2+ test).

| Check | Points | Reason |
|---|---|---|
| Enquiry form present | 0/20 | No form found — every enquiry depends on the visitor phoning or emailing instead. |
| Field count | 0/15 | No form, so no fields to judge. |
| Visible field labels | 0/10 | No form to label. |
| Captcha friction | 0/10 | No form, so captcha friction does not apply. |
| Response-time promise | 0/15 | No response-time promise — the visitor has no idea if anyone will ever reply. |
| Auto-reply claimed | 0/10 | No auto-reply mentioned — the visitor gets no proof their enquiry arrived. |
| Confirmation after submit | 0/10 | No form, so no confirmation to show. |
| Other contact routes | 3/5 | One alternative contact route beside the form. |
| Secure connection (HTTPS) | 5/5 | Form data travels over HTTPS. |

Findings:
- 1 form(s) in the markup; none of them is an enquiry form (search / newsletter / language forms do not count).
- 0 <label> element(s), 0 aria-label(s), 0 placeholder(s) in that form.
- Captcha signal: unknown (markup signal only — invisible protection may not appear in HTML).
- Alternative contact routes in markup: mailto: link.

## WordPress.org About — https://wordpress.org/about/

HTML fetched: 186893 bytes. Score **5/100 (grade F)**, Unproven (no E2+ test).

| Check | Points | Reason |
|---|---|---|
| Enquiry form present | 0/20 | No form found — every enquiry depends on the visitor phoning or emailing instead. |
| Field count | 0/15 | No form, so no fields to judge. |
| Visible field labels | 0/10 | No form to label. |
| Captcha friction | 0/10 | No form, so captcha friction does not apply. |
| Response-time promise | 0/15 | No response-time promise — the visitor has no idea if anyone will ever reply. |
| Auto-reply claimed | 0/10 | No auto-reply mentioned — the visitor gets no proof their enquiry arrived. |
| Confirmation after submit | 0/10 | No form, so no confirmation to show. |
| Other contact routes | 0/5 | The form is the only way in — if it breaks, enquiries silently stop. |
| Secure connection (HTTPS) | 5/5 | Form data travels over HTTPS. |

Findings:
- 1 form(s) in the markup; none of them is an enquiry form (search / newsletter / language forms do not count).
- 0 <label> element(s), 0 aria-label(s), 0 placeholder(s) in that form.
- Captcha signal: unknown (markup signal only — invisible protection may not appear in HTML).
- No tel: or mailto: link found in the markup.

## Limitations (all three)

- HTML only; JS-rendered forms, invisible captcha and post-submit
  behaviour cannot be seen in markup.
- A low score here is not an accusation against the site — these pages may
  intentionally route contact elsewhere. It is exactly what a visitor's
  browser receives, scored by published rules.
- Next step for a real receipt on any of these would be a consented test
  enquiry by the site's owner/manager with a FormProof token (E2+).

## Update — server-side audit verified locally (2027-01-01)

After the CORS fix, the same server-side audit path was run against
https://checkmymot.com/ (the owner's own site): **49/100, grade D,
Unproven** — the homepage carries a 1-field MOT plate form, not an
enquiry form; no response-time promise, no auto-reply claim, no tel:/mailto:
route in the markup. Private/reserved targets (e.g. cloud metadata
169.254.169.254, localhost) are refused with HTTP 400 before any fetch.
