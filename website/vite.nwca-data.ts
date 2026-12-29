import type { Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";

/** Public snapshots only. Never point this at the raw migration archive or SQL exports. */
export function nwcaPublicDataPlugin(): Plugin {
  const source = path.resolve(import.meta.dirname, "data/nwca-public");
  const media = path.resolve(import.meta.dirname, "assets/nwca-migration");
  let output = "";
  let copyOnBuild = false;
  return {
    name: "nwca-public-data",
    configResolved(config) {
      output = config.build.outDir;
      copyOnBuild = config.command === "build" && config.mode !== "test";
    },
    configureServer(server) {
      server.middlewares.use("/nwca-assets", (request, response) => {
        const name = (request.url || "").split("?")[0].replace(/^\//, "");
        if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)+$/.test(name) || name.split("/").some(part => part === ".." || part.startsWith("."))) {
          response.writeHead(404); response.end(); return;
        }
        const file = path.join(media, name);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          response.writeHead(404); response.end(); return;
        }
        const types: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".pdf": "application/pdf" };
        response.writeHead(200, { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
        fs.createReadStream(file).pipe(response);
      });
      server.middlewares.use("/nwca-data", (request, response) => {
        const name = (request.url || "").split("?")[0].replace(/^\//, "");
        if (!/^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\.json$/.test(name)) {
          response.writeHead(404); response.end(); return;
        }
        const file = path.join(source, name);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          response.writeHead(404); response.end(); return;
        }
        response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
        fs.createReadStream(file).pipe(response);
      });
    },
    closeBundle() {
      if (!copyOnBuild) return;
      if (fs.existsSync(source) && output) fs.cpSync(source, path.join(output, "nwca-data"), { recursive: true });
      if (fs.existsSync(media) && output) fs.cpSync(media, path.join(output, "nwca-assets"), { recursive: true });
    },
  };
}
