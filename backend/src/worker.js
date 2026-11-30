// Event worker — a separate process that LISTENS to what the API publishes
// over MQTT. Run it with `npm run worker` (or as its own container / pod).
//
// Today it logs each event as one JSON line and keeps simple counters. To
// add real consumers (a Slack/WhatsApp alert on stock/low, a warehouse
// display, analytics), add a handler to HANDLERS below — nothing in the API
// needs to change.
//
// It also serves GET /health on WORKER_HEALTH_PORT (default 4100) so Docker
// and Kubernetes can tell whether it is connected to the broker.

require("dotenv").config();
const http = require("http");
const mqtt = require("mqtt");
const { TOPIC_PREFIX } = require("./lib/mqtt");

const counts = {};

// topic (relative to the prefix) → function(payload)
const HANDLERS = {
  "stock/low": (p) => console.warn(`LOW STOCK: ${p.name} (${p.sku || p.productId}) has ${p.stock} left`),
  "orders/paid": (p) => console.log(`PAID: order ${p.orderId}, ${p.itemCount} item(s), ₹${p.total}`),
};

function handleMessage(topic, buffer) {
  const relative = topic.startsWith(`${TOPIC_PREFIX}/`) ? topic.slice(TOPIC_PREFIX.length + 1) : topic;
  counts[relative] = (counts[relative] || 0) + 1;

  let payload;
  try {
    payload = JSON.parse(buffer.toString());
  } catch {
    console.error(`Ignoring non-JSON message on ${topic}`);
    return;
  }

  console.log(JSON.stringify({ topic: relative, ...payload }));
  try {
    HANDLERS[relative]?.(payload);
  } catch (err) {
    console.error(`Handler for ${relative} failed:`, err.message);
  }
}

function start() {
  const url = process.env.MQTT_URL;
  if (!url) {
    console.error("MQTT_URL is not set — nothing to listen to.");
    process.exit(1);
  }

  const client = mqtt.connect(url, {
    // Fixed ID so the broker keeps our session (and queued events) across
    // restarts. Run ONE worker per ID — two with the same ID kick each other off.
    clientId: process.env.MQTT_CLIENT_ID || "taraknath-worker",
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
    reconnectPeriod: 5000,
    // Persistent session: events published while the worker restarts are
    // delivered when it comes back (QoS 1 subscription + fixed client id).
    clean: false,
  });

  client.on("connect", () => {
    console.log("Worker connected to MQTT broker");
    client.subscribe(`${TOPIC_PREFIX}/#`, { qos: 1 }, (err) => {
      if (err) console.error("Subscribe failed:", err.message);
      else console.log(`Subscribed to ${TOPIC_PREFIX}/#`);
    });
  });
  client.on("error", (err) => console.error("MQTT error:", err.message));
  client.on("message", handleMessage);

  const port = Number(process.env.WORKER_HEALTH_PORT || 4100);
  const health = http.createServer((req, res) => {
    if (req.url === "/health") {
      const ok = client.connected;
      res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ status: ok ? "ok" : "disconnected", counts }));
    }
    res.writeHead(404).end();
  });
  health.listen(port, () => console.log(`Worker health on :${port}/health`));

  const stop = () => {
    health.close();
    client.end(false, {}, () => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

if (require.main === module) start();

module.exports = { handleMessage, counts };
