const fallbackStore = require("../store.json");

const storeKey = process.env.STORE_KEY || "commerce-product-admin-store";

function send(res, status, body) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  res.status(status).json(body);
}

function hasKv() {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}

async function kvRequest(command) {
  const response = await fetch(process.env.KV_REST_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(command)
  });

  if (!response.ok) {
    throw new Error(`KV request failed: ${response.status}`);
  }

  return response.json();
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    send(res, 204, {});
    return;
  }

  try {
    if (req.method === "GET") {
      if (!hasKv()) {
        send(res, 200, fallbackStore);
        return;
      }

      const data = await kvRequest(["GET", storeKey]);
      send(res, 200, data.result ? JSON.parse(data.result) : fallbackStore);
      return;
    }

    if (req.method === "POST") {
      if (!hasKv()) {
        send(res, 501, {
          error: "KV_REST_API_URL and KV_REST_API_TOKEN are required for saving data on Vercel."
        });
        return;
      }

      await kvRequest(["SET", storeKey, JSON.stringify(req.body)]);
      send(res, 200, { ok: true, version: req.body?.version });
      return;
    }

    send(res, 405, { error: "Method not allowed" });
  } catch (error) {
    send(res, 500, { error: error.message });
  }
};
