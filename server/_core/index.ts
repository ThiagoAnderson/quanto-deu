import "dotenv/config";
import express from "express";
import { createServer } from "http";
import fs from "fs";
import net from "net";
import path from "path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Atrás de proxy (Render, Railway...) o Express precisa confiar no proxy
  // para enxergar o protocolo/IP reais.
  app.set("trust proxy", 1);

  // CORS: em desenvolvimento reflete qualquer origem (Metro em :8081 chamando
  // a API em :3000). Em produção, o site e a API ficam na mesma origem e não
  // precisam de CORS; só origens listadas em CORS_ORIGINS (separadas por
  // vírgula) são liberadas, por exemplo para um app nativo ou outro domínio.
  const allowedOrigins = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const isProduction = process.env.NODE_ENV === "production";

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (!isProduction || allowedOrigins.includes(origin))) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header("Vary", "Origin");
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header(
      "Access-Control-Allow-Headers",
      "Origin, X-Requested-With, Content-Type, Accept, Authorization",
    );
    res.header("Access-Control-Allow-Credentials", "true");

    // Handle preflight requests
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    next();
  });

  // Fotos não trafegam aqui (vão para o Storage), então 2 MB bastam.
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "2mb", extended: true }));

  registerStorageProxy(app);
  registerOAuthRoutes(app);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  // Site (export web do Expo) servido pelo mesmo servidor da API.
  // Gerado por `npm run build:web` em ./web-dist; se não existir, só a API sobe.
  const webDir = path.resolve(process.env.WEB_DIST_DIR ?? "web-dist");
  const indexHtml = path.join(webDir, "index.html");
  if (fs.existsSync(indexHtml)) {
    app.use(
      express.static(webDir, {
        index: false,
        // Arquivos em _expo/ têm hash no nome e podem ficar em cache por muito tempo.
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}_expo${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      }),
    );
    // Qualquer outra rota (exceto /api) é do roteador do app: devolve o index.html.
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(indexHtml);
    });
    console.log(`[web] servindo o site a partir de ${webDir}`);
  } else {
    console.log(`[web] ${webDir} não encontrado: apenas a API está ativa`);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  // Em produção a plataforma define a porta e ela não pode mudar.
  const port = isProduction ? preferredPort : await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, "0.0.0.0", () => {
    console.log(`[api] server listening on port ${port}`);
  });
}

startServer().catch(console.error);
