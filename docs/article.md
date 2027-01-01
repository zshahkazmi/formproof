# Your contact form said "sent". Did anyone actually get it?

*FormProof — built for the AWS Amplify "Amplify Your Ideas" hackathon,
#commercial-potential. Live app: https://formproof.amplify.app ·
Code: https://github.com/zshahkazmi/formproof*

Every agency that runs client websites on a care plan knows this phone
call. A client says, "We haven't had an enquiry in weeks." The agency
opens the site, fills in the contact form, and watches it clear. A
thank-you message appears. Everything looks fine. And yet nobody can
answer the only question that matters: did that enquiry actually arrive
anywhere — an inbox, a CRM, a human being?

That gap is where money quietly leaks. Forms break in boring ways: an
SMTP password rotates, a plugin update changes a field name, a spam
filter starts eating legitimate mail, a notification goes to an employee
who left last year. The form keeps smiling. The thank-you page keeps
thanking. The enquiries go nowhere, and because nothing visibly failed,
nobody investigates until a client notices the silence.

FormProof exists to close that gap with evidence instead of reassurance.
It issues a client-ready **proof receipt** for a website enquiry form: a
consented test enquiry, the evidence that came back, and one of three
verdicts — **Delivered**, **Uncertain**, or **No reply**. The whole
product hangs on one rule, printed on every receipt: **Uncertain never
counts as Delivered.** A form that merely cleared, or showed a thank-you
page, is not evidence of anything except that the page can display text.

## Evidence tiers, not vibes

FormProof grades evidence into tiers. **E1** is a thank-you page or a
cleared form — it can only ever support Uncertain. **E2** is an auto-reply
received at the test address: the system provably got the enquiry, though
a human may not have read it, and the receipt says exactly that. **E3**
is a notification copy received at a canary address, proving the enquiry
entered the client's system. **E4** is a human reply or a confirmed CRM
record — delivery and attention both proven. Delivered requires E2 or
higher, and the tier is printed on the receipt, so a client can see
precisely how strong the proof is. Summary counts keep Uncertain in its
own column and always show the denominator — "1 of 1 settled, 2
uncertain" — never a bare, flattering 100%.

The form-health audit follows the same discipline. Nine weighted checks
sum to 100, each with a written reason: form present, field count,
labels, captcha friction, response-time promise, auto-reply claimed,
confirmation behaviour, alternative contact routes, HTTPS. Unknowns score
as unknown, never assumed good. And then the rule that makes agencies
uncomfortable in the right way: **the Unproven cap.** If there is no
evidence-backed test at tier E2 or higher in the last 30 days, the score
is capped at 59 and labelled Unproven, however beautiful the form looks.
A gorgeous form nobody has proved delivers does not get an A. When we ran
the audit on FormProof's own live page, it scored a raw 82 — and was
capped at 59, because we had not yet run an E2+ test on it. The cap bites
us first. That is the point.

## Proving a form without spamming anyone

FormProof never submits enquiries to third-party sites. To prove a form
you own or manage, it issues a token such as `FP-2027-AB12`. You include
the token in your own test enquiry; when the auto-reply, notification
copy or human reply lands in your inbox, you paste it back. The parser
ties the evidence to the token and issues the receipt, which travels in
its own shareable link — readable with no account. Paste evidence without
the token, or with the wrong token, and the verdict stays Uncertain.
There is deliberately no bare "mark delivered" button; that button would
destroy the premise.

The live app also includes **The Lying Thank-You Page**: two demo forms,
both ours, both on the page. One is wired correctly. One silently
discards your enquiry while thanking you warmly. You submit to both,
guess which arrived, and then see the evidence. Most people guess wrong
or hesitate — and that thirty seconds of doubt is the entire sales pitch.
From the thank-you page alone, there is no way to tell. You need a
receipt.

The URL audit reads a page's markup and scores what a visitor meets. The
first version fetched from the visitor's browser — and most sites blocked
the cross-origin read (CORS), including our own test site. So FormProof
now fetches server-side, through a small Node API route on the same
Amplify app, with SSRF protection: public http/https pages only, DNS
answers must all be public addresses, every redirect hop re-validated,
a 12-second timeout and a 2MB cap. Honestly stated limits: nothing is
submitted to the audited site, JavaScript-rendered forms may not appear
in markup, a failed fetch proves nothing (paste-the-HTML is the
fallback), and a page read is not delivery evidence — so a URL audit is
always Unproven, capped at 59, until a consented test exists.

## Who pays, and why

Monitoring tools already exist, and they alert the agency. FormProof's
wedge is different: the monthly, client-ready receipt the agency puts in
front of the client to justify the care-plan fee. We sell the receipt,
not the ping. Pricing is Studio at $29/month for up to 10 client forms,
Agency at $79/month for up to 50 with white-label receipts, or $3–5 per
site per month resold inside a care-plan line item — aimed at WordPress
care-plan agencies managing 10–50 client sites, for whom one silently
broken form can cost a client relationship worth far more than the fee.
Waitlist clicks in the demo are intent signals, reported as clicks, never
as customers.

## What it cost to build and run

Cost so far: **$0.00.** FormProof is a static front end plus one small
Node API route for the server-side audit fetch — zero npm dependencies,
no database, no paid APIs — deployed on AWS Amplify (Gen 3) in the Asia
Pacific (Sydney) region on the Basic plan, which is $0/month; when an
allowance runs out the resource pauses instead of billing. The AWS
account is on the Free plan with $100 in credits loaded, and the app
calls no other AWS services today (no Auth/Data backend yet), so there
is nothing else to meter. Build and test run on Node's built-in test
runner (34 tests, including SSRF refusal tests) with zero npm
dependencies, which also keeps the supply chain boring. The honest cost
caveat: saved sites, scheduled consented tests and email ingestion would
add services that bill separately, and this section will be rewritten
with real numbers when they land. Until then, the running cost of
proving your form works is, fittingly, nothing but the evidence.

Uncertain is not a failure state. It is an honest one. FormProof simply
refuses to launder it into Delivered — and hands the agency a receipt
that proves the difference.
