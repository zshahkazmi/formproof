/* FormProof API server (Amplify Gen3 Node adapter, route /api).
   POST /api/audit {url}: server-side fetch of a public page's HTML and
   scoring with logic.js analyzeHtml. Nothing is ever submitted to the
   audited site — a single GET of markup only.

   SSRF protection, applied to the initial URL and re-applied to every
   redirect hop (redirects are followed manually, max 3):
   - http/https only, no embedded credentials, no non-standard ports
   - localhost / .local / .internal / single-label hosts refused
   - DNS resolved with all addresses; every address must be public
     (private, loopback, link-local, CGNAT, documentation, multicast and
     reserved ranges refused, IPv4 and IPv6, including IPv4-mapped IPv6)
   - 12s timeout, ~2MB response cap, text/html only

   Honest residual limit: DNS is checked, then fetch resolves again, so a
   hostile DNS server could rebind between check and connect (TOCTOU).
   Pinning the checked address would need a custom agent; not claimed. */
import http from "node:http";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createRequire } from "node:module";
import { createHmac, createHash, timingSafeEqual, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const L = require("./logic.js");

export const MAX_REDIRECTS = 3;
export const TIMEOUT_MS = 12000;
export const MAX_BYTES = 2 * 1024 * 1024;
const MAX_BODY = 16 * 1024;

export function isPublicIp(ip) {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return false;              // this-host, private, loopback
    if (a === 100 && b >= 64 && b <= 127) return false;              // CGNAT 100.64/10
    if (a === 169 && b === 254) return false;                        // link-local (cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return false;               // private
    if (a === 192 && b === 168) return false;                        // private
    if (a === 192 && b === 0) return false;                          // 192.0.0/24 + TEST-NET-1 192.0.2/24
    if (a === 192 && b === 88 && c === 99) return false;             // 6to4 relay (deprecated)
    if (a === 198 && (b === 18 || b === 19)) return false;           // benchmarking 198.18/15
    if (a === 198 && b === 51 && c === 100) return false;            // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return false;              // TEST-NET-3
    if (a >= 224) return false;                                      // multicast + reserved + broadcast
    return true;
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicIp(mapped[1]);
    const mappedHex = s.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16), lo = parseInt(mappedHex[2], 16);
      return isPublicIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    if (s === "::" || s === "::1") return false;                     // unspecified, loopback
    const first = parseInt(s.split(":")[0] || "0", 16);
    if ((first & 0xffc0) === 0xfe80) return false;                   // link-local fe80::/10
    if ((first & 0xfe00) === 0xfc00) return false;                   // unique-local fc00::/7
    if ((first & 0xff00) === 0xff00) return false;                   // multicast ff00::/8
    if (s.startsWith("2001:db8:") || s === "2001:db8::") return false; // documentation
    if (s.startsWith("100::") || s.startsWith("100:0:0:0:")) return false; // discard 100::/64
    if (s.startsWith("64:ff9b:") || s.startsWith("64:ff9b:1:")) return false; // NAT64 translation
    if (first < 0x2000 || first > 0x3fff) return false;              // only global unicast 2000::/3
    return true;
  }
  return false;
}

/* Validate one URL (initial or redirect hop). Returns {ok,url} or {ok:false,error,status}. */
export async function validateAuditUrl(raw, lookupFn = lookup) {
  let u;
  try { u = new URL(String(raw || "")); }
  catch { return { ok: false, status: 400, error: "That does not parse as a URL." }; }
  if (u.protocol !== "https:" && u.protocol !== "http:")
    return { ok: false, status: 400, error: "Only http:// and https:// pages can be audited." };
  if (u.username || u.password)
    return { ok: false, status: 400, error: "URLs with embedded credentials are refused." };
  if (u.port && u.port !== "80" && u.port !== "443")
    return { ok: false, status: 400, error: "Non-standard ports are refused — audit a public web page." };
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") && !isIP(host))
    return { ok: false, status: 400, error: "Local / private-network addresses are refused — audit a public page." };
  let addresses;
  if (isIP(host)) {
    addresses = [{ address: host }];
  } else {
    try { addresses = await lookupFn(host, { all: true, verbatim: true }); }
    catch { return { ok: false, status: 502, error: `Could not resolve ${host}. That proves nothing about the site.` }; }
  }
  if (!addresses.length)
    return { ok: false, status: 502, error: `Could not resolve ${host}. That proves nothing about the site.` };
  for (const a of addresses) {
    if (!isPublicIp(a.address))
      return { ok: false, status: 400, error: "That host resolves to a private/reserved address — refused. Audit a public page." };
  }
  u.hash = "";
  return { ok: true, url: u.href };
}

async function readCapped(res) {
  const len = Number(res.headers.get("content-length") || 0);
  if (len > MAX_BYTES) throw Object.assign(new Error("Page is larger than the 2MB audit cap."), { status: 502 });
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error("Page is larger than the 2MB audit cap."), { status: 502 });
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/* Fetch + audit. fetchFn/lookupFn injectable for tests. */
export async function auditUrl(rawUrl, { fetchFn = fetch, lookupFn = lookup } = {}) {
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const v = await validateAuditUrl(current, lookupFn);
    if (!v.ok) throw Object.assign(new Error(v.error), { status: v.status });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetchFn(v.url, {
        method: "GET", redirect: "manual", signal: ctrl.signal,
        headers: { "user-agent": "FormProof-Audit/1.0 (+https://formproof.amplify.app)", accept: "text/html" },
      });
    } catch (e) {
      throw Object.assign(new Error(
        e.name === "AbortError" ? "The page took longer than 12 seconds to answer. That proves nothing about the site."
        : "Could not fetch that page. That proves nothing about the site."), { status: 502 });
    } finally { clearTimeout(timer); }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      if (!loc) throw Object.assign(new Error(`HTTP ${res.status} with no redirect target.`), { status: 502 });
      if (hop === MAX_REDIRECTS)
        throw Object.assign(new Error("Too many redirects (more than 3) — audit the final page URL directly."), { status: 502 });
      current = new URL(loc, v.url).href; // next loop re-validates this hop
      continue;
    }
    if (!res.ok)
      throw Object.assign(new Error(`The page answered HTTP ${res.status}. That proves nothing about its form.`), { status: 502 });
    const type = (res.headers.get("content-type") || "").toLowerCase();
    if (!type.startsWith("text/html"))
      throw Object.assign(new Error("That URL did not return an HTML page, so there is no form markup to audit."), { status: 502 });
    const html = await readCapped(res);
    const result = L.analyzeHtml(html, v.url);
    result.limitations = result.limitations.map((s) =>
      s.startsWith("Browser fetch") ? "Fetched server-side by FormProof (GET of markup only, nothing submitted)." : s);
    result.fetchedBytes = Buffer.byteLength(html);
    result.finalUrl = v.url;
    return result;
  }
  throw Object.assign(new Error("Too many redirects."), { status: 502 });
}


/* ---- Signed receipts + waitlist (2027-01-01 win fixes) ----
   Receipts are issued AND signed server-side (HMAC-SHA256, secret from
   Amplify env FORMPROOF_RECEIPT_SECRET). Editing any field in a shared
   receipt breaks the signature -> INVALID. Honest limit printed on the
   receipt: evidence is self-attested (pasted by the owner); the signature
   proves the receipt was not edited after issue, not that the pasted
   email is genuine. No secret configured -> ephemeral per-process secret
   (signatures then only verify until restart; production sets the env). */
const RECEIPT_SECRET = process.env.FORMPROOF_RECEIPT_SECRET || randomBytes(32).toString("hex");
export const SECRET_CONFIGURED = !!process.env.FORMPROOF_RECEIPT_SECRET;
function canonical(v){
  if (Array.isArray(v)) return "["+v.map(canonical).join(",")+"]";
  if (v && typeof v==="object") return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
  return JSON.stringify(v);
}
export function signReceipt(receipt, secret=RECEIPT_SECRET){
  return createHmac("sha256", secret).update(canonical(receipt)).digest("hex");
}
export function verifyReceipt(receipt, signature, secret=RECEIPT_SECRET){
  if (!receipt || typeof signature!=="string") return false;
  const expected = signReceipt(receipt, secret);
  const a=Buffer.from(expected), b=Buffer.from(signature);
  return a.length===b.length && timingSafeEqual(a,b);
}
export function issueSignedReceipt(opts){
  const receipt = L.issueReceipt(opts||{});
  return { receipt, signature: signReceipt(receipt), signed:true, secretConfigured: SECRET_CONFIGURED };
}
/* Waitlist: real server-side email capture (free, same Amplify app).
   Stored in server memory with dedupe; honest limit: the store resets on
   redeploy/restart until Amplify Data lands — the UI says so. Owner can
   list entries with the receipt secret as x-formproof-secret header. */
const waitlist = new Map(); // sha256(email) -> {email,tier,at}
export function addWaitlist(email, tier){
  email=String(email||"").trim().toLowerCase(); tier=String(tier||"").slice(0,40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return {ok:false,error:"Enter a valid email address."};
  const key=createHash("sha256").update(email).digest("hex");
  const existed=waitlist.has(key);
  if(!existed) waitlist.set(key,{email,tier,at:new Date().toISOString()});
  return {ok:true, already:existed, count:waitlist.size};
}
export const waitlistCount=()=>waitlist.size;
export const waitlistEntries=()=>[...waitlist.values()];
/* Simple per-IP rate limit (audit proxy abuse guard). */
const hits=new Map();
export function rateLimited(ip, limit=30, windowMs=60000){
  const now=Date.now(); const arr=(hits.get(ip)||[]).filter(t=>now-t<windowMs);
  arr.push(now); hits.set(ip,arr); return arr.length>limit;
}
async function readJson(req){
  let body=""; for await (const chunk of req){ body+=chunk; if(body.length>MAX_BODY) throw Object.assign(new Error("Request too large."),{status:413}); }
  try{ return JSON.parse(body||"{}"); }catch{ throw Object.assign(new Error("Send JSON."),{status:400}); }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body), "cache-control": "no-store" });
  res.end(body);
}

const STATIC = { "/": "index.html", "/index.html": "index.html", "/app.js": "app.js",
  "/logic.js": "logic.js", "/styles.css": "styles.css" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8" };

export function createServer() {
  const distDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist");
  return http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://localhost");
    if (u.pathname === "/api/health") return sendJson(res, 200, { ok: true, service: "formproof-audit" });

    const ip = (req.headers["x-forwarded-for"]||req.socket.remoteAddress||"").toString().split(",")[0].trim();
    if (u.pathname === "/api/receipt/issue" && req.method === "POST") {
      if (rateLimited(ip,60)) return sendJson(res,429,{error:"Too many requests — wait a minute."});
      try { const b=await readJson(req);
        return sendJson(res,200,issueSignedReceipt({token:b.token,siteName:String(b.siteName||"My form").slice(0,120),kind:b.kind,evidenceText:String(b.evidenceText||"").slice(0,15000)}));
      } catch(e){ return sendJson(res,e.status||400,{error:e.message}); }
    }
    if (u.pathname === "/api/receipt/verify" && req.method === "POST") {
      try { const b=await readJson(req);
        return sendJson(res,200,{valid:verifyReceipt(b.receipt,b.signature)});
      } catch(e){ return sendJson(res,e.status||400,{error:e.message}); }
    }
    if (u.pathname === "/api/waitlist" && req.method === "POST") {
      if (rateLimited(ip,20)) return sendJson(res,429,{error:"Too many requests — wait a minute."});
      try { const b=await readJson(req); const r=addWaitlist(b.email,b.tier);
        return sendJson(res, r.ok?200:400, r);
      } catch(e){ return sendJson(res,e.status||400,{error:e.message}); }
    }
    if (u.pathname === "/api/waitlist" && req.method === "GET") {
      if (req.headers["x-formproof-secret"] && req.headers["x-formproof-secret"]===RECEIPT_SECRET)
        return sendJson(res,200,{count:waitlistCount(),entries:waitlistEntries()});
      return sendJson(res,200,{count:waitlistCount()});
    }
    if (u.pathname === "/api/audit") {
      if (rateLimited(ip,30)) return sendJson(res,429,{error:"Too many audits — wait a minute."});
      if (req.method !== "POST") return sendJson(res, 405, { error: "POST {\"url\": \"https://…\"} to audit a page." });
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY) return sendJson(res, 413, { error: "Request too large." });
      }
      let url;
      try { url = JSON.parse(body).url; }
      catch { return sendJson(res, 400, { error: "Send JSON: {\"url\": \"https://…\"}." }); }
      if (!url || typeof url !== "string") return sendJson(res, 400, { error: "Enter a page URL first." });
      try { return sendJson(res, 200, await auditUrl(url)); }
      catch (e) { return sendJson(res, e.status || 502, { error: e.message }); }
    }
    if (u.pathname.startsWith("/api/")) return sendJson(res, 404, { error: "Unknown API route." });
    /* Local-dev convenience only: on Amplify the adapter serves dist/
       statically and forwards only /api here. */
    const file = STATIC[u.pathname];
    if (file && req.method === "GET") {
      try {
        const data = await readFile(path.join(distDir, file));
        res.writeHead(200, { "content-type": MIME[path.extname(file)] });
        return res.end(data);
      } catch { /* fall through to 404 */ }
    }
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  });
}

if (process.env.PORT || process.argv[1] === fileURLToPath(import.meta.url)) { // Amplify adapter loads entrypoint; argv check alone never fires there
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || "0.0.0.0";
  createServer().listen(port, host, () =>
    console.log(`FormProof server listening on http://${host}:${port} (POST /api/audit)`));
}
