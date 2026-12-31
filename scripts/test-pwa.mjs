import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
function embeddedPng(source, name) {
  const match = source.match(new RegExp(`export const ${name} =([\\s\\S]*?);`));
  assert.ok(match, name);
  const base64 = [...match[1].matchAll(/"([^"]*)"/g)].map((part) => part[1]).join("");
  return Buffer.from(base64, "base64");
}

function pngSize(buffer) {
  assert.equal(buffer.toString("ascii", 1, 4), "PNG");
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

const manifest = JSON.parse(await read("public/manifest.webmanifest"));
assert.equal(manifest.name, "BlogAI Pro");
assert.equal(manifest.short_name, "BlogAI Pro");
assert.equal(manifest.start_url, "/?source=pwa");
assert.equal(manifest.scope, "/");
assert.equal(manifest.display, "standalone");
assert.equal(manifest.theme_color, "#6d28d9");
assert.equal(manifest.background_color, "#0f0a1f");
assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.purpose === "any"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "any"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));
assert.ok(manifest.screenshots.length >= 2);

const iconSource = await read("src/lib/pwa-icons.server.ts");
const iconConstants = {
  "/icons/icon-192.png": "PWA_ICON_192_BASE64",
  "/icons/icon-512.png": "PWA_ICON_512_BASE64",
  "/icons/maskable-512.png": "PWA_MASKABLE_512_BASE64",
};
for (const icon of manifest.icons) {
  const [width, height] = pngSize(embeddedPng(iconSource, iconConstants[icon.src]));
  assert.equal(`${width}x${height}`, icon.sizes, icon.src);
}
for (const screenshot of manifest.screenshots) {
  assert.equal(screenshot.sizes, "640x906", screenshot.src);
  assert.equal(screenshot.type, "image/webp", screenshot.src);
}
assert.deepEqual(pngSize(embeddedPng(iconSource, "PWA_APPLE_TOUCH_ICON_BASE64")), [180, 180]);

const sw = await read("public/sw.js");
for (const forbidden of ["/api/", "/login", "/dashboard", "/pricing", "/financeiro"]) {
  assert.ok(sw.includes(`"${forbidden}"`), `SW must bypass ${forbidden}`);
}
assert.ok(sw.includes('request.mode === "navigate"'));
assert.ok(sw.includes("fetch(request).catch"));
assert.ok(sw.includes('"/offline.html"'));
assert.ok(!sw.includes('cache.addAll(["/"'));

const rootRoute = await read("src/routes/__root.tsx");
assert.ok(rootRoute.includes('rel: "manifest"'));
assert.ok(rootRoute.includes('name: "theme-color"'));
assert.ok(rootRoute.includes('rel: "apple-touch-icon"'));
assert.ok(rootRoute.includes("<PwaInstallPrompt />"));

const prompt = await read("src/components/PwaInstallPrompt.tsx");
assert.ok(prompt.includes("beforeinstallprompt"));
assert.ok(prompt.includes("navigator.serviceWorker"));
assert.ok(prompt.includes('register("/sw.js"'));
assert.ok(prompt.includes("DISMISS_MS"));

console.log("PWA checks passed: manifest, icons, screenshots, service worker and install prompt.");
