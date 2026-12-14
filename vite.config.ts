import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";

function readJsonBody(req: NodeJS.ReadableStream): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += String(chunk);
    });
    req.on("end", () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

let activeWorkspaceProc: ChildProcess | null = null;
let activeWorkspaceUrl: string | null = null;
let activeWorkspaceDir: string | null = null;

function stopWorkspaceProcess() {
  if (activeWorkspaceProc && !activeWorkspaceProc.killed) {
    try {
      if (process.platform === "win32" && activeWorkspaceProc.pid) {
        spawn("taskkill", ["/pid", String(activeWorkspaceProc.pid), "/t", "/f"], {
          stdio: "ignore",
        });
      } else {
        activeWorkspaceProc.kill("SIGTERM");
      }
    } catch {
      // ignore
    }
  }
  activeWorkspaceProc = null;
  activeWorkspaceUrl = null;
}

function writeSafeWorkspaceFiles(baseDir: string, files: Record<string, string>) {
  for (const [relPath, content] of Object.entries(files)) {
    const cleanRel = relPath.replace(/^\/+/, "");
    const resolved = path.resolve(baseDir, cleanRel);
    if (!resolved.startsWith(path.resolve(baseDir))) continue;
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, content, "utf8");
  }
}

function webtouchBackendPlugin(): Plugin {
  const attachMiddleware = (middlewares: {
    use: (
      path: string,
      handler: (
        req: NodeJS.ReadableStream & { method?: string },
        res: {
          statusCode: number;
          setHeader: (k: string, v: string) => void;
          end: (body?: string) => void;
        },
        next: () => void
      ) => void
    ) => void;
  }) => {
    // --- GitHub OAuth Device & Redirect Flow Proxy ---
    middlewares.use("/api/github/oauth/config", (req, res, next) => {
      if (req.method !== "GET") return next();
      const clientId = process.env.GITHUB_CLIENT_ID || process.env.VITE_GITHUB_CLIENT_ID || "";
      const hasClientSecret = Boolean(process.env.GITHUB_CLIENT_SECRET);
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          clientId,
          hasClientSecret,
          oauthRedirectReady: Boolean(clientId && hasClientSecret),
        })
      );
    });

    middlewares.use("/api/github/oauth/device/code", async (req, res, next) => {
      if (req.method !== "POST") return next();
      try {
        const body = await readJsonBody(req);
        const clientId =
          (typeof body.clientId === "string" && body.clientId.trim()) ||
          process.env.GITHUB_CLIENT_ID ||
          process.env.VITE_GITHUB_CLIENT_ID ||
          "";
        if (!clientId) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Missing GitHub OAuth Client ID." }));
          return;
        }
        const scope = typeof body.scope === "string" ? body.scope : "repo read:user";
        const ghRes = await fetch("https://github.com/login/device/code", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ client_id: clientId, scope }).toString(),
        });
        const data = await ghRes.text();
        res.statusCode = ghRes.status;
        res.setHeader("Content-Type", "application/json");
        res.end(data);
      } catch (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({ error: err instanceof Error ? err.message : "OAuth device code error" })
        );
      }
    });

    middlewares.use("/api/github/oauth/device/token", async (req, res, next) => {
      if (req.method !== "POST") return next();
      try {
        const body = await readJsonBody(req);
        const clientId =
          (typeof body.clientId === "string" && body.clientId.trim()) ||
          process.env.GITHUB_CLIENT_ID ||
          process.env.VITE_GITHUB_CLIENT_ID ||
          "";
        const deviceCode = typeof body.deviceCode === "string" ? body.deviceCode : "";
        if (!clientId || !deviceCode) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Missing clientId or deviceCode." }));
          return;
        }
        const ghRes = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            client_id: clientId,
            device_code: deviceCode,
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          }).toString(),
        });
        const data = await ghRes.text();
        res.statusCode = ghRes.status;
        res.setHeader("Content-Type", "application/json");
        res.end(data);
      } catch (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({ error: err instanceof Error ? err.message : "OAuth token poll error" })
        );
      }
    });

    // --- Local React / Vite / Next.js Live Dev Server Runner ---
    middlewares.use("/api/workspace/sync-and-run", async (req, res, next) => {
      if (req.method !== "POST") return next();
      try {
        const body = await readJsonBody(req);
        const repoKey = String(body.repoKey || "preview-app").replace(/[^a-zA-Z0-9_-]/g, "_");
        const files = (body.files ?? {}) as Record<string, string>;
        const patchedFiles = (body.patchedFiles ?? {}) as Record<string, string>;

        const workspaceDir = path.resolve(process.cwd(), "_workspaces", repoKey);
        fs.mkdirSync(workspaceDir, { recursive: true });
        writeSafeWorkspaceFiles(workspaceDir, files);
        writeSafeWorkspaceFiles(workspaceDir, patchedFiles);
        activeWorkspaceDir = workspaceDir;

        if (!fs.existsSync(path.join(workspaceDir, "node_modules"))) {
          await new Promise<void>((resolve, reject) => {
            const install = spawn(
              process.platform === "win32" ? "npm.cmd" : "npm",
              ["install"],
              { cwd: workspaceDir, stdio: "ignore", shell: true }
            );
            install.on("exit", (code) =>
              code === 0 ? resolve() : reject(new Error(`npm install exited with ${code}`))
            );
            install.on("error", reject);
          });
        }

        stopWorkspaceProcess();
        const port = 5181;
        const pkgJsonPath = path.join(workspaceDir, "package.json");
        let isNext = false;
        if (fs.existsSync(pkgJsonPath)) {
          try {
            const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
              dependencies?: Record<string, string>;
              devDependencies?: Record<string, string>;
            };
            isNext = Boolean(pkg.dependencies?.next || pkg.devDependencies?.next);
          } catch {
            // ignore
          }
        }

        const args = isNext
          ? ["run", "dev", "--", "-p", String(port), "-H", "0.0.0.0"]
          : ["run", "dev", "--", "--port", String(port), "--host"];

        const proc = spawn(process.platform === "win32" ? "npm.cmd" : "npm", args, {
          cwd: workspaceDir,
          shell: true,
        });
        activeWorkspaceProc = proc;
        activeWorkspaceUrl = `http://localhost:${port}/`;

        await new Promise((resolve) => setTimeout(resolve, 2500));

        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ url: activeWorkspaceUrl, port, workspaceDir }));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            error: err instanceof Error ? err.message : "Could not launch workspace dev server.",
          })
        );
      }
    });

    middlewares.use("/api/workspace/write-overrides", async (req, res, next) => {
      if (req.method !== "POST") return next();
      try {
        if (!activeWorkspaceDir) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "No running workspace." }));
          return;
        }
        const body = await readJsonBody(req);
        const patchedFiles = (body.patchedFiles ?? {}) as Record<string, string>;
        writeSafeWorkspaceFiles(activeWorkspaceDir, patchedFiles);
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Sync failed" }));
      }
    });

    middlewares.use("/api/workspace/stop", (req, res, next) => {
      if (req.method !== "POST") return next();
      stopWorkspaceProcess();
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ stopped: true }));
    });
  };

  return {
    name: "webtouch-backend-plugin",
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), webtouchBackendPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
