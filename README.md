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
npm test          # 27 tests
npm run build     # writes dist/ (the 4 static files Amplify serves)
python3 -m http.server 8000
# open http://localhost:8000
```

## What the app does today

| Piece | What it does |
|---|---|
| URL audit | Paste a page URL: your **browser** fetches it (no backend fetcher, credentials omitted) and the markup is scored. Most sites block cross-origin reads (CORS) — the app says so and offers paste-the-HTML instead; a blocked fetch proves nothing. Local/private/credential URLs are refused before any fetch. Nothing is submitted to the audited site, and a page read is not delivery evidence, so a URL audit is always Unproven, capped at 59. |
| Form-health audit | 9 weighted checks summing to 100, each with a written reason. Unknowns score as unknown, never assumed good. |
| **The Unproven cap** | No evidence-backed test (tier E2+) in the last 30 days → the score displays as **Unproven, capped at 59**, however pretty the form is. A beautiful form nobody proved delivers does not get an A. |
| Verdict engine | Delivered only on receipt evidence at tier E2 or higher; the tier is printed on the receipt. |
| Token + paste evidence | FormProof issues a token (`FP-YYYY-XXXX`). You include it in your own test enquiry on a form you own/manage, paste the reply back, and the parser ties the evidence to the token and issues the receipt. No token in the pasted text = UNCERTAIN. There is no bare "mark delivered" button. |
| Shareable receipt | The issued receipt travels in its own link (`#receipt=…`) — readable with no account. |
| The Lying Thank-You Page | Two demo forms on the page, one wired, one silently discarding enquiries while thanking you. Submit to both, guess which arrived, then see the evidence. Both forms and their demo inbox run in the browser; no real email is sent, and the page says so. |
| Pricing + waitlist | Studio $29/month (up to 10 forms), Agency $79/month (up to 50, white-label receipts), or $3–5 per site/month resold inside a care-plan line item. Waitlist clicks are intent signals, reported as clicks — never as customers. |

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

**Real, working, unit-tested (27 tests):** `logic.js` — scoring with the
Unproven cap, verdicts with evidence tiers, token generation, paste-evidence
parsing and receipt issuing, summary with denominator, URL normalisation
(private/local/credential refusal) and HTML analysis (enquiry-form detection
that excludes search/newsletter/language forms). The audit bench, URL audit,
token bench, Lying Thank-You Page and pricing waitlist all run on it.

**Seeded, labelled in the UI:** three fictional demo businesses with
hand-written timelines, so every verdict is visible without an account. They
are shown in a different treatment from a real issued receipt. The demo clock
is fixed so verdicts don't drift.

**Not built yet:** a *server-side* URL fetcher (today's URL audit fetches
from the visitor's browser and is CORS-limited; there is no backend, so no
server-side SSRF surface is claimed), Amplify Auth/Data backend, saved
sites, scheduled tests. Those are the next build steps; the Amplify skill
proof log is in `docs/agent-toolkit-proof.md` and is not backdated — the
2027-01-01 deploy was console-driven, and skill-command use is logged
honestly as still to come.

## Consent boundary and limitations

FormProof tests only forms you own or manage with the owner's permission. It
never submits enquiries to third-party sites, never solves captchas, and
never guesses a result it cannot evidence. An auto-reply (E2) proves an
autoresponder fired, not that a human read the enquiry — the receipt says
exactly that.

## Deploy shape

Static front end for AWS Amplify (Gen 3): `amplify.jsonc` in the repo root
runs `npm ci --ignore-scripts`, then `npm run build`, and serves `dist/`
(index.html, styles.css, logic.js, app.js). No secrets in `amplify.jsonc`;
`.amplify/`, `.secrets/` and `amplify.local.json` are git-ignored.
Running cost so far: $0.00. Live since 2027-01-01 at
https://formproof.amplify.app on the Amplify Basic plan ($0/month; when an
allowance runs out the resource pauses instead of billing), AWS Free plan
with $100 credits loaded, no database, no other AWS services called. Other
AWS services, if ever called, bill separately — this app calls none today.

## Licence

MIT — see `LICENSE`.
