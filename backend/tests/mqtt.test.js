// Real MQTT round trips against an in-process Aedes broker — no mocks of the
// mqtt library, so the actual publish/subscribe path is exercised.
const net = require("net");
const mqttLib = require("mqtt");
const Aedes = require("aedes");

function startBroker() {
  return new Promise((resolve) => {
    const aedes = new Aedes();
    const server = net.createServer(aedes.handle);
    server.listen(0, "127.0.0.1", () => resolve({ aedes, server, port: server.address().port }));
  });
}
const stopBroker = ({ aedes, server }) =>
  new Promise((r) => aedes.close(() => server.close(() => r())));

const waitFor = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return false;
};

beforeEach(() => {
  jest.resetModules();
  delete process.env.MQTT_URL;
  delete process.env.MQTT_TOPIC_PREFIX;
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("publish()", () => {
  test("does nothing and doesn't throw when MQTT_URL is unset", () => {
    const { publish } = require("../src/lib/mqtt");
    expect(() => publish("orders/paid", { orderId: "x" })).not.toThrow();
  });

  test("delivers a JSON event on the prefixed topic", async () => {
    const broker = await startBroker();
    const sub = mqttLib.connect(`mqtt://127.0.0.1:${broker.port}`);
    const received = [];
    await new Promise((r) => sub.on("connect", r));
    await new Promise((r) => sub.subscribe("taraknath/#", r));
    sub.on("message", (topic, buf) => received.push({ topic, body: JSON.parse(buf.toString()) }));

    process.env.MQTT_URL = `mqtt://127.0.0.1:${broker.port}`;
    const mq = require("../src/lib/mqtt");
    // Wait for the publisher to connect (events are dropped until it has)
    mq.publish("warmup", {});
    await new Promise((r) => setTimeout(r, 300));
    mq.publish("orders/paid", { orderId: "o1", total: 1500 });

    expect(await waitFor(() => received.some((m) => m.topic === "taraknath/orders/paid"))).toBe(true);
    const msg = received.find((m) => m.topic === "taraknath/orders/paid");
    expect(msg.body).toMatchObject({ orderId: "o1", total: 1500 });
    expect(typeof msg.body.at).toBe("string");

    await mq.close();
    sub.end(true);
    await stopBroker(broker);
  });

  test("honours MQTT_TOPIC_PREFIX", async () => {
    const broker = await startBroker();
    const sub = mqttLib.connect(`mqtt://127.0.0.1:${broker.port}`);
    const topics = [];
    await new Promise((r) => sub.on("connect", r));
    await new Promise((r) => sub.subscribe("shop-test/#", r));
    sub.on("message", (t) => topics.push(t));

    process.env.MQTT_URL = `mqtt://127.0.0.1:${broker.port}`;
    process.env.MQTT_TOPIC_PREFIX = "shop-test";
    const mq = require("../src/lib/mqtt");
    mq.publish("warmup", {});
    await new Promise((r) => setTimeout(r, 300));
    mq.publish("stock/low", { stock: 2 });

    expect(await waitFor(() => topics.includes("shop-test/stock/low"))).toBe(true);
    await mq.close();
    sub.end(true);
    await stopBroker(broker);
  });

  test("drops events quietly (no throw) when the broker is unreachable", async () => {
    process.env.MQTT_URL = "mqtt://127.0.0.1:1"; // nothing listens here
    const mq = require("../src/lib/mqtt");
    expect(() => {
      mq.publish("orders/paid", { orderId: "x" });
      mq.publish("orders/paid", { orderId: "y" });
    }).not.toThrow();
    await mq.close();
  });
});

describe("worker handleMessage()", () => {
  test("counts events and ignores non-JSON without throwing", () => {
    const { handleMessage, counts } = require("../src/worker");
    handleMessage("taraknath/orders/paid", Buffer.from(JSON.stringify({ orderId: "o1", itemCount: 2, total: 10 })));
    handleMessage("taraknath/orders/paid", Buffer.from("not json"));
    expect(counts["orders/paid"]).toBe(2);
  });

  test("a failing handler doesn't crash the worker", () => {
    const { handleMessage } = require("../src/worker");
    // stock/low handler reads p.name etc.; an empty payload is still safe
    expect(() => handleMessage("taraknath/stock/low", Buffer.from("{}"))).not.toThrow();
  });
});
