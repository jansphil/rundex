import { describe, expect, it } from "vitest";
import { assertBrowserSafe } from "../scripts/vendor-qrcode.mjs";
// Raw import of the artifact the web `test` script generates via `prebuild`
// before vitest runs; `vite build` copies it to dist/vendor/qrcode.js, which
// the worker serves at /vendor/qrcode.js.
import vendored from "../public/vendor/qrcode.js?raw";

// Regression guard for issue #17: the club QR view loads /vendor/qrcode.js
// with a plain <script> tag (no bundler), so the vendored file must be a
// browser-safe bundle defining window.QRCode — never the CommonJS browser
// entry (qrcode/lib/browser.js), which throws "require is not defined".

describe("vendored /vendor/qrcode.js (issue #17)", () => {
  it("contains no top-level CommonJS require", () => {
    expect(vendored).not.toMatch(/\brequire\s*\(/);
  });

  it("defines the QRCode global the club QR view calls (window.QRCode.toCanvas)", () => {
    expect(vendored).toMatch(/global\.QRCode\s*=/);
    expect(vendored).toMatch(/toCanvas/);
  });

  it("passes the prebuild assertion", () => {
    expect(() => assertBrowserSafe(vendored)).not.toThrow();
  });

  it("the assertion rejects the CommonJS bundle that shipped before (qrcode/lib/browser.js)", () => {
    const commonJsEntry = "const QRCode = require('./core/qrcode')\n";
    expect(() => assertBrowserSafe(commonJsEntry)).toThrow(/require/);
  });
});
