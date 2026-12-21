import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { describe, it } from "node:test";
import {
  checkPathAllowed,
  isHttpsRequest,
  isLocalHostRequest,
  originOK,
} from "../../src/server/security.ts";

function fakeReq(headers: Record<string, string>, remoteAddress = "127.0.0.1"): IncomingMessage {
  return {
    headers,
    socket: { remoteAddress },
  } as unknown as IncomingMessage;
}

describe("server security helpers", () => {
  it("accepts genuine loopback host and rejects spoofed proxy headers", () => {
    assert.equal(isLocalHostRequest(fakeReq({ host: "127.0.0.1:3000" }), 3000), true);
    assert.equal(isLocalHostRequest(fakeReq({ host: "localhost:3000" }), 3000), true);
    assert.equal(
      isLocalHostRequest(fakeReq({ host: "127.0.0.1:3000", "cf-connecting-ip": "1.2.3.4" }), 3000),
      false,
    );
    assert.equal(
      isLocalHostRequest(fakeReq({ host: "127.0.0.1:3000", "x-forwarded-for": "1.2.3.4" }), 3000),
      false,
    );
    assert.equal(isLocalHostRequest(fakeReq({ host: "demo.trycloudflare.com" }), 3000), false);
    assert.equal(
      isLocalHostRequest(fakeReq({ host: "127.0.0.1:3000" }, "192.168.1.5"), 3000),
      false,
    );
  });

  it("detects HTTPS via x-forwarded-proto and validates same-origin", () => {
    assert.equal(isHttpsRequest(fakeReq({ "x-forwarded-proto": "https" })), true);
    assert.equal(isHttpsRequest(fakeReq({ origin: "https://abc.trycloudflare.com" })), true);
    assert.equal(isHttpsRequest(fakeReq({ host: "127.0.0.1:3000" })), false);

    assert.equal(
      originOK(
        fakeReq({ host: "abc.trycloudflare.com", origin: "https://abc.trycloudflare.com" }),
        true,
      ),
      true,
    );
    assert.equal(
      originOK(fakeReq({ host: "abc.trycloudflare.com", origin: "https://evil.example" }), true),
      false,
    );
    assert.equal(originOK(fakeReq({ host: "127.0.0.1:3000" }), true), false);
    assert.equal(originOK(fakeReq({ host: "127.0.0.1:3000" }), false), true);
  });

  it("blocks internal paths and malformed encodings", () => {
    assert.equal(checkPathAllowed("/"), null);
    assert.equal(checkPathAllowed("/assets/app-123.js"), null);
    assert.equal(checkPathAllowed("/.env"), 403);
    assert.equal(checkPathAllowed("/data/log.txt"), 403);
    assert.equal(checkPathAllowed("/src/server/main.ts"), 403);
    assert.equal(checkPathAllowed("/%E0%A4%A"), 400);
  });
});
