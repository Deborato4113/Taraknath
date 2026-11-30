// Event publishing over MQTT.
//
// The API announces things that happen (an order was paid, stock ran low…)
// on topics under `taraknath/`. Other programs — the notification worker, a
// dashboard, a warehouse display — can subscribe to those without the API
// knowing or caring who is listening.
//
// Design rules:
//   * OPTIONAL. If MQTT_URL isn't set, publish() does nothing, so local
//     development and the existing tests need no broker.
//   * BEST EFFORT. Publishing never throws and never blocks a request. A
//     payment that succeeded must not turn into an error because a broker
//     was down — same rule as the email helpers.
//   * BOUNDED. If the broker is unreachable, events are dropped (with an
//     occasional log line) instead of piling up in memory.
//   * NO PERSONAL DATA. Payloads carry ids, statuses and amounts only —
//     never names, emails, phone numbers or addresses.

const mqtt = require("mqtt");

const TOPIC_PREFIX = process.env.MQTT_TOPIC_PREFIX || "taraknath";

let client = null;
let lastDropLog = 0;

function getClient() {
  const url = process.env.MQTT_URL;
  if (!url) return null;
  if (client) return client;

  client = mqtt.connect(url, {
    clientId: `taraknath-api-${process.pid}-${Math.random().toString(16).slice(2, 8)}`,
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
    reconnectPeriod: 5000,
    connectTimeout: 10000,
    clean: true,
  });
  client.on("connect", () => console.log("MQTT connected"));
  client.on("error", (err) => console.error("MQTT error:", err.message));
  return client;
}

// topic is relative, e.g. "orders/paid" → "taraknath/orders/paid"
function publish(topic, payload) {
  try {
    const c = getClient();
    if (!c) return;

    if (!c.connected) {
      const now = Date.now();
      if (now - lastDropLog > 60000) {
        lastDropLog = now;
        console.warn(`MQTT not connected — dropping events (latest: ${topic})`);
      }
      return;
    }

    const message = JSON.stringify({ ...payload, at: new Date().toISOString() });
    c.publish(`${TOPIC_PREFIX}/${topic}`, message, { qos: 1 }, (err) => {
      if (err) console.error("MQTT publish failed:", err.message);
    });
  } catch (err) {
    console.error("MQTT publish error:", err.message);
  }
}

// For graceful shutdown and tests.
function close() {
  return new Promise((resolve) => {
    if (!client) return resolve();
    const c = client;
    client = null;
    // Closing: ignore any late connection errors (e.g. a reconnect attempt
    // still in flight) instead of logging them after shutdown, then force-close.
    c.removeAllListeners("error");
    c.on("error", () => {});
    c.end(true, {}, () => resolve());
  });
}

module.exports = { publish, close, TOPIC_PREFIX };
