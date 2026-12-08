// Prebuild step (issue #17): vendor a browser-safe qrcode bundle to
// public/vendor/qrcode.js so the club QR view's plain
// `<script src="/vendor/qrcode.js">` defines window.QRCode without a
// CommonJS `require` (the deployed page previously shipped
// qrcode/lib/browser.js verbatim, which throws "require is not defined").
//
// qrcode@1.5.4's npm tarball does not include the precompiled
// build/qrcode.js (the `build` dir is gitignored upstream and only exists
// after a local `npm run build`), so when it is missing we generate the
// exact equivalent ourselves: the same UMD bundle the upstream rollup
// config produces, bundling lib/browser.js with the global name QRCode.
//
// The script is also the regression guard: it fails the build if the
// vendored file contains a top-level `require(` or does not define the
// QRCode global.

import { createRequire } from "node:module";
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(here, "..", "public", "vendor", "qrcode.js");

/** Resolve a path inside the installed qrcode package, or null if absent. */
function resolveQrcodeFile(subpath) {
  try {
    return require.resolve(`qrcode/${subpath}`);
  } catch {
    return null;
  }
}

/**
 * Bundle qrcode's browser entry (lib/browser.js) into a standalone UMD
 * file defining the QRCode global — the same output as upstream's
 * build/qrcode.js.
 */
async function buildUmdFromLib() {
  const { rollup } = await import("rollup");
  const commonjs = (await import("@rollup/plugin-commonjs")).default;
  const { nodeResolve } = await import("@rollup/plugin-node-resolve");
  const input = resolveQrcodeFile("lib/browser.js");
  if (!input) throw new Error("qrcode/lib/browser.js not found in the installed qrcode package");
  const bundle = await rollup({ input, plugins: [nodeResolve(), commonjs()] });
  const { output } = await bundle.generate({ format: "umd", name: "QRCode" });
  await bundle.close();
  return output[0].code;
}

/**
 * Regression guard (issue #17): the vendored file must be loadable by a
 * plain <script> tag — no top-level CommonJS `require`, and it must define
 * the QRCode global the QR view calls (window.QRCode.toCanvas).
 */
export function assertBrowserSafe(code) {
  if (/\brequire\s*\(/.test(code)) {
    throw new Error(
      "vendor/qrcode.js contains a CommonJS require — it must be a browser-safe bundle (loads via plain <script>, no bundler)"
    );
  }
  if (!/QRCode/.test(code)) {
    throw new Error("vendor/qrcode.js does not define the QRCode global");
  }
}

async function main() {
  // Prefer the precompiled UMD bundle when the installed qrcode package
  // ships it; otherwise generate the equivalent from the lib sources.
  const prebuilt = resolveQrcodeFile("build/qrcode.js");
  const code = prebuilt ? readFileSync(prebuilt, "utf8") : await buildUmdFromLib();

  assertBrowserSafe(code);

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, code);
  console.log(`vendored browser-safe qrcode bundle -> ${outFile}${prebuilt ? " (from qrcode/build/qrcode.js)" : " (UMD generated from qrcode/lib/browser.js)"}`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
