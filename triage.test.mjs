import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

process.env.PORT = "0";
const { server } = await import("./server.mjs");
if (!server.listening) await once(server, "listening");
after(() => server.close());

async function check(body, code, expected) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/triage`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body,
  });
  assert.equal(response.status, code);
  assert.deepEqual(await response.json(), expected);
}

test("Неверный ввод", async () => {
  for (const body of ["", "{", "null", "{}", '{"text":3}', '{"text":""}', '{"text":"   "}']) {
    await check(body, 400, { status: "invalid_input" });
  }
});

for (const [text, topic] of [["Доставка", "delivery"], ["Цена", "pricing"], ["Привет", "other"]]) {
  test(topic, () => check(JSON.stringify({ text }), 200, {
    status: "ready", topic, draft: "Спасибо за обращение. Уточним детали заявки.",
  }));
}

for (const text of ["[error]", "[bad-json]", "[bad-topic]", "[empty-draft]", "[timeout]"]) {
  test("Ручной разбор " + text, async () => {
    const start = performance.now();
    await check(JSON.stringify({ text }), 200, {
      status: "manual_review", topic: null, draft: null,
    });
    // Допуск на HTTP и планировщик. Без отмены имитатор ждёт 1200 мс.
    if (text === "[timeout]") assert.ok(performance.now() - start < 800);
  });
}
