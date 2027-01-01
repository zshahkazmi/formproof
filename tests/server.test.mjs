import test from "node:test";
import assert from "node:assert/strict";
import { isPublicIp, validateAuditUrl, auditUrl } from "../server.mjs";

const pub = async () => [{ address: "93.184.216.34", family: 4 }];

test("isPublicIp refuses private/reserved IPv4", () => {
  for (const ip of ["127.0.0.1","10.0.0.5","192.168.1.1","172.16.0.1","172.31.255.1",
    "169.254.169.254","100.64.0.1","0.0.0.0","192.0.2.1","198.51.100.1","203.0.113.1",
    "224.0.0.1","255.255.255.255","198.18.0.1"])
    assert.equal(isPublicIp(ip), false, ip);
  assert.equal(isPublicIp("93.184.216.34"), true);
  assert.equal(isPublicIp("8.8.8.8"), true);
});

test("isPublicIp refuses private/reserved IPv6 incl. mapped", () => {
  for (const ip of ["::1","::","fe80::1","fc00::1","fd12::1","ff02::1","2001:db8::1",
    "::ffff:127.0.0.1","::ffff:7f00:1","64:ff9b::a9fe:a9fe"])
    assert.equal(isPublicIp(ip), false, ip);
  assert.equal(isPublicIp("2606:2800:220:1:248:1893:25c8:1946"), true);
});

test("validateAuditUrl refuses schemes, credentials, ports, local hosts", async () => {
  for (const u of ["file:///etc/passwd","ftp://example.com/","https://user:pass@example.com/",
    "https://example.com:8443/","http://localhost/","http://foo.local/","http://intranet/",
    "http://127.0.0.1/","http://[::1]/","http://169.254.169.254/latest/meta-data/"])
    assert.equal((await validateAuditUrl(u, pub)).ok, false, u);
});

test("validateAuditUrl refuses DNS answers that are private (any one)", async () => {
  const mixed = async () => [{ address: "93.184.216.34" }, { address: "10.0.0.1" }];
  assert.equal((await validateAuditUrl("https://evil.example.com/", mixed)).ok, false);
  assert.equal((await validateAuditUrl("https://example.com/", pub)).ok, true);
});

test("auditUrl re-validates redirect hops (public -> private refused)", async () => {
  const fetchFn = async () => new Response(null,
    { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } });
  await assert.rejects(() => auditUrl("https://example.com/", { fetchFn, lookupFn: pub }),
    /private\/reserved|refused/);
});

test("auditUrl caps redirects at 3 and requires text/html", async () => {
  const loop = async () => new Response(null, { status: 302, headers: { location: "https://example.com/next" } });
  await assert.rejects(() => auditUrl("https://example.com/", { fetchFn: loop, lookupFn: pub }), /Too many redirects/);
  const json = async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  await assert.rejects(() => auditUrl("https://example.com/", { fetchFn: json, lookupFn: pub }), /did not return an HTML/);
});

test("auditUrl scores fetched HTML and stays Unproven", async () => {
  const html = `<html><body><form><label>Name<input name="n"></label>
    <label>Email<input type="email" name="e"></label>
    <label>Message<textarea></textarea></label></form>
    <a href="mailto:x@example.com">mail</a></body></html>`;
  const fetchFn = async () => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  const r = await auditUrl("https://example.com/contact", { fetchFn, lookupFn: pub });
  assert.equal(r.health.unproven, true);
  assert.ok(r.health.score <= 59);
  assert.equal(r.finalUrl, "https://example.com/contact");
});

import { signReceipt, verifyReceipt, issueSignedReceipt, addWaitlist, rateLimited } from "../server.mjs";
test("signed receipt verifies; any edit makes it INVALID", () => {
  const { receipt, signature } = issueSignedReceipt({ token:"FP-2027-ABCDEFGH", siteName:"Mine", kind:"auto-reply",
    evidenceText:"From: a@b.example\nThanks. Reference FP-2027-ABCDEFGH" });
  assert.equal(receipt.verdict, "DELIVERED");
  assert.equal(verifyReceipt(receipt, signature), true);
  assert.equal(verifyReceipt({ ...receipt, verdict:"DELIVERED", tier:"E4" }, signature), false);
  assert.equal(verifyReceipt({ ...receipt, siteName:"Forged Co" }, signature), false);
  assert.equal(verifyReceipt(receipt, "deadbeef"), false);
  assert.match(receipt.attestation, /SELF-ATTESTED/);
});
test("waitlist capture validates, dedupes, counts", () => {
  assert.equal(addWaitlist("not-an-email","Studio $29").ok, false);
  const a=addWaitlist("Owner@Agency.example","Studio $29");
  const b=addWaitlist("owner@agency.example","Agency $79");
  assert.equal(a.ok,true); assert.equal(b.already,true); assert.equal(a.count,b.count);
});
test("rate limit trips after limit", () => {
  let limited=false; for(let i=0;i<5;i++) limited=rateLimited("203.0.113.9",3,60000);
  assert.equal(limited,true);
});
