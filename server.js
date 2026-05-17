const http = require("http");
const fs = require("fs/promises");
const path = require("path");

const root = __dirname;
const storePath = path.join(root, "store.json");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function readStore() {
  try {
    return JSON.parse(await fs.readFile(storePath, "utf8"));
  } catch {
    return null;
  }
}

async function writeStore(store) {
  await fs.writeFile(storePath, JSON.stringify(store, null, 2), "utf8");
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": type
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "OPTIONS") {
      send(res, 204, "");
      return;
    }

    if (url.pathname === "/api/store" && req.method === "GET") {
      send(res, 200, JSON.stringify(await readStore()));
      return;
    }

    if (url.pathname === "/api/store" && req.method === "POST") {
      const store = JSON.parse(await readBody(req));
      await writeStore(store);
      send(res, 200, JSON.stringify({ ok: true, version: store.version }));
      return;
    }

    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/") pathname = "/index.html";
    const filePath = path.join(root, pathname);
    if (!filePath.startsWith(root)) {
      send(res, 403, "Forbidden", "text/plain; charset=utf-8");
      return;
    }

    const data = await fs.readFile(filePath);
    send(res, 200, data, types[path.extname(filePath)] || "application/octet-stream");
  } catch (error) {
    send(res, 404, "Not found", "text/plain; charset=utf-8");
  }
});

server.listen(port, host, () => {
  console.log(`商品管理后台已启动: http://${host}:${port}/`);
});
