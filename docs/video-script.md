# FormProof demo video script — under 3 minutes

Target runtime **2:40**. Screen-record https://formproof.amplify.app at
1080p, cursor visible, no cuts inside a panel. Voiceover lines are timed;
on-screen actions in brackets. Total spoken words ≈ 330 (≈2:30 at a calm
130 wpm, leaving pauses).

| Time | On screen | Voiceover |
|---|---|---|
| 0:00–0:15 | Live app header + rule strip | "Your contact form said 'sent'. Did anyone actually get it? This is FormProof — proof receipts for website enquiry forms. One rule: Uncertain never counts as Delivered." |
| 0:15–0:45 | Panel D, The Lying Thank-You Page: submit Form A, then Form B, both thank you | "Two forms. Both ours. One is wired correctly. One silently throws your enquiry away — and thanks you anyway. [submit both] Both thanked me. Which one arrived?" [click a guess, reveal] "From the thank-you page, there was no way to tell. That gap is what FormProof receipts." |
| 0:45–1:15 | Panel B receipts: click the NO REPLY specimen, then DELIVERED | "Every check ends in a receipt. Delivered only on evidence tier E2 or higher — auto-reply, notification copy, or a human reply — and the tier is printed on the receipt. E1, a thank-you page, never earns the stamp. Uncertain stays in its own column, with the denominator shown." |
| 1:15–1:45 | Panel A URL audit: paste formproof.amplify.app, fetch or paste-HTML fallback; show capped score | "The form-health audit scores nine checks, each with a reason. And the Unproven cap: no evidence-backed test in 30 days, the score caps at 59 — however pretty the form. Our own page scores raw 82, capped at 59. The cap bites us first." |
| 1:45–2:15 | Panel C token bench: copy token, paste a prepared auto-reply containing it, issue receipt, open share link | "To prove a form you own, FormProof issues a token. Put it in your test enquiry, paste the reply back, and the receipt is issued — shareable by link, no account. No token in the evidence? It stays Uncertain. There is no 'mark delivered' button." |
| 2:15–2:40 | Panel E pricing, then header | "Agencies resell the monthly receipt inside the care plan — Studio 29, Agency 79, or 3 to 5 dollars per site. Built on AWS Amplify, running cost so far: zero dollars. FormProof — because 'sent' is not proof." |

## Recording notes (honest-claims checklist)

- Say "demo forms run in the browser; no real email is sent" if the
  Lying Thank-You segment is questioned — it is printed on the panel;
  keep it in frame for two seconds.
- The three receipt specimens are fictional seed data, labelled in the
  UI — keep the "FICTIONAL" tag visible; do not present them as clients.
- URL audit: fetch is server-side now (no CORS wall). If a fetch still
  fails on camera, keep that in the video and use the paste-HTML
  fallback — the honest limit is part of the pitch.
- Prepare the token auto-reply text in a notes window before recording,
  with the exact token the page issued; re-issue if the token changes.
- Do not claim customers, revenue, or an Auth/Data backend (the audit API route is real; saved sites are not built). Waitlist = intent clicks.
