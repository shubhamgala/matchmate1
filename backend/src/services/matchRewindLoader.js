import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, "../../../frontend");

let loaderPromise = null;
let cachedCatalogModule = null;
let cachedServer = null;

async function getCatalogModule() {
  if (cachedCatalogModule) {
    return cachedCatalogModule;
  }

  if (!loaderPromise) {
    loaderPromise = (async () => {
      const viteEntryPath = path.join(
        FRONTEND_ROOT,
        "node_modules/vite/dist/node/index.js",
      );
      const { createServer } = await import(pathToFileURL(viteEntryPath).href);
      const server = await createServer({
        root: FRONTEND_ROOT,
        server: { middlewareMode: true, watch: null },
        appType: "custom",
        logLevel: "silent",
      });
      cachedServer = server;
      cachedCatalogModule = await server.ssrLoadModule(
        "/src/services/matchRewindCatalog.ts",
      );
      return cachedCatalogModule;
    })();
  }

  try {
    return await loaderPromise;
  } catch (err) {
    loaderPromise = null;
    throw err;
  }
}

export async function loadMatchRewindSource(matchId) {
  const catalog = await getCatalogModule();
  return catalog.getMatchRewindSource(matchId);
}

export async function loadMatchRewindReport(matchId) {
  const catalog = await getCatalogModule();
  return catalog.buildMatchRewindById(matchId);
}

export async function closeMatchRewindLoader() {
  if (cachedServer) {
    await cachedServer.close();
    cachedServer = null;
  }
  cachedCatalogModule = null;
  loaderPromise = null;
}
