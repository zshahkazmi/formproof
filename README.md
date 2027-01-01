# FormProof

**Your contact form said "sent". Did anyone actually get it?**

FormProof issues a client-ready **proof receipt** for a website enquiry form:
a consented test enquiry, the evidence that came back, and one of three
verdicts — **Delivered / Uncertain / No reply**. The one rule:
**Uncertain never counts as Delivered.** A form that merely cleared, or
showed a thank-you page, is not evidence.

Form-monitoring tools already exist, and they alert the agency. FormProof's
wedge is the evidence ledger and the monthly receipt the agency puts in front
of the client to justify the care-plan fee. We sell the receipt, not the ping.

Built for the AWS Amplify "Amplify Your Ideas" hackathon
(#commercial-potential) by Zaigham Abbas (@zshahkazmi).

**Live: https://formproof.amplify.app** (AWS Amplify Gen 3, Sydney
ap-southeast-2, Basic/free). Article: `docs/article.md` · Video script:
`docs/video-script.md` · Three real public-site audits (2027-01-01,
markup only, nothing submitted): `docs/real-audits-2027-01-01.md`.

## Run it locally

No build step, no dependencies:

```sh
npm test          # 37 tests (logic + server SSRF)
npm run build     # writes dist/ (the 4 static files Amplify serves)
npm start         # node server.mjs — API + static locally
# open http://localhost:8080
```

## What the app does today

| Piece | What it does |
|---|---|
| URL audit | Paste a page URL: FormProof's **server** fetches the markup (`POST /api/audit`, `server.mjs`) — no CORS wall — and scores it. SSRF-protected: http/https only, no credentials or non-standard ports, DNS answers must all be public (private/loopback/link-local/CGNAT/reserved refused, IPv4+IPv6), redirects followed manually (max 3) with every hop re-validated, 12s timeout, 2MB cap, `text/html` only. Nothing is submitted to the audited site; a failed fetch proves nothing and paste-the-HTML is the fallback. A page read is not delivery evidence, so a URL audit is always Unproven, capped at 59. |
| Form-health audit | 9 weighted checks summing to 100, each with a written reason. Unknowns score as unknown, never assumed good. |
| **The Unproven cap** | No evidence-backed test (tier E2+) in the last 30 days → the score displays as **Unproven, capped at 59**, however pretty the form is. A beautiful form nobody proved delivers does not get an A. |
| Verdict engine | Delivered only on receipt evidence at tier E2 or higher; the tier is printed on the receipt. |
| Token + paste evidence | FormProof issues a token (`FP-YYYY-XXXXXXXX`, 8 crypto-random chars). You include it in your own test enquiry on a form you own/manage, paste the reply back, and the parser ties the evidence to the token and issues the receipt. No token in the pasted text = UNCERTAIN. There is no bare "mark delivered" button. |
| Signed shareable receipt | Receipts are issued **and HMAC-signed server-side** (`POST /api/receipt/issue`, secret in Amplify env, never in code). The link (`#receipt=…`) carries receipt + signature; opening it verifies against the server — **edit any field and it shows SIGNATURE INVALID**. Honest limit, printed on the receipt: evidence is self-attested (pasted by the owner); the signature proves the receipt was not edited after issue, not that a pasted email is genuine. Unsigned receipts are stamped SELF-ATTESTED — NOT VERIFIED. |
| The Lying Thank-You Page | Two demo forms on the page, one wired, one silently discarding enquiries while thanking you. Submit to both, guess which arrived, then see the evidence. Both forms and their demo inbox run in the browser; no real email is sent, and the page says so. |
| Pricing + waitlist | Studio $29/month (up to 10 forms), Agency $79/month (up to 50, white-label receipts), or $3–5 per site/month resold inside a care-plan line item. Waitlist emails are captured server-side (`POST /api/waitlist`, same Amplify app, $0; in-memory store resets on redeploy until Amplify Data lands — the page says so). Entries are intent signals — never reported as customers. |

### Verdicts and evidence tiers

| Tier | Evidence | Verdict it can support |
|---|---|---|
| E1 | Thank-you page shown / form cleared | UNCERTAIN only — never Delivered |
| E2 | Auto-reply received at the test address | DELIVERED (system receipt; human still pending) |
| E3 | Notification copy received at a canary address | DELIVERED (enquiry entered the system) |
| E4 | Human reply or CRM record confirmed | DELIVERED (delivery and attention proven) |
| — | No E2+ evidence inside the reply window (72h default) | NO REPLY |

Summary counts keep Uncertain in its own column, and the proven rate always
shows its denominator ("1 of 1 settled, 2 uncertain") — never a bare 100%.

## What's real vs seeded — honestly

**Real, working, unit-tested (37 tests):** `logic.js` — scoring with the
Unproven cap, verdicts with evidence tiers, token generation, paste-evidence
parsing and receipt issuing, summary with denominator, URL normalisation
(private/local/credential refusal) and HTML analysis (enquiry-form detection
that excludes search/newsletter/language forms). The audit bench, URL audit,
token bench, Lying Thank-You Page and pricing waitlist all run on it.

**Seeded, labelled in the UI:** three fictional demo businesses with
hand-written timelines, so every verdict is visible without an account. They
are shown in a different treatment from a real issued receipt. The demo clock
is fixed so verdicts don't drift.

**Also real:** the server-side URL fetcher (`server.mjs`, SSRF controls
above; one honest residual: DNS is checked, then fetch re-resolves, so a
hostile DNS could rebind between check and connect — address pinning is
not claimed).

**Amplify skill — installed AND used:** `aws-amplify` v3 installed
2026-12-27; on 2027-01-01 the owner approved AWS CLI login and
`aws amplifygen3 deploy` shipped a preview (deployment `ok4235y543`,
https://preview-xvnj--formproof.amplify.app, 200 verified). Full honest
log, including the earlier console-driven production deploy, in
`docs/agent-toolkit-proof.md` — nothing backdated.

**Not built yet:** Amplify Auth/Data backend, saved sites, scheduled
tests, persistent waitlist store. Those are the next build steps.

## Consent boundary and limitations

FormProof tests only forms you own or manage with the owner's permission. It
never submits enquiries to third-party sites, never solves captchas, and
never guesses a result it cannot evidence. An auto-reply (E2) proves an
autoresponder fired, not that a human read the enquiry — the receipt says
exactly that.

## Deploy shape

Static front end + Node API for AWS Amplify (Gen 3): `amplify.jsonc` runs
`npm ci --ignore-scripts`, then `npm run build` plus the Amplify Gen3 Node
adapter (`@aws-amplifygen3/adapter-nodejs build --entrypoint server.mjs
--route /api --static-dir dist`), output `.amplify/` (git-ignored, as are
`.secrets/` and `amplify.local.json`). No secrets in `amplify.jsonc`, zero
npm dependencies in the app itself. Running cost so far: $0.00. Live since
2027-01-01 at https://formproof.amplify.app on the Amplify Basic plan
($0/month; when an allowance runs out the resource pauses instead of
billing), AWS Free plan with $100 credits loaded, no database, no Auth/Data
backend yet. The `/api/audit` route runs inside the same Amplify app; if
usage ever exceeds the Basic allowance the resource pauses rather than
billing, and any future AWS services would bill separately.

## Licence

MIT — see `LICENSE`.
