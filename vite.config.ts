/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import preact from "@preact/preset-vite";

// Nur im fertigen Build: strenge Content-Security-Policy.
// Die Seite darf nur mit Microsoft-Anmeldung und Microsoft Graph / OneDrive sprechen.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob: https://*.sharepoint.com https://*.svc.ms",
  "connect-src 'self' https://login.microsoftonline.com https://graph.microsoft.com https://*.sharepoint.com",
  "frame-src https://login.microsoftonline.com blob:",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

function csp(): Plugin {
  return {
    name: "p4d-csp",
    apply: "build",
    transformIndexHtml: (html) =>
      html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

export default defineConfig({
  // Auf GitHub Pages liegt die Seite unter /<repo>/; die Action setzt BASE_PATH.
  base: process.env.BASE_PATH || "/",
  plugins: [preact(), csp()],
  build: {
    target: "es2019",
    sourcemap: false,
    // buch.html: Schulbuch im eigenen Tab
    rollupOptions: { input: { main: "index.html", buch: "buch.html" } },
  },
  test: {
    environment: "node",
  },
});
