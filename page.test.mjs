import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
const script = html.split('<script type="module">')[1].split("</script>")[0];

function page(fetch) {
  const events = {};
  const result = {};
  const input = {
    addEventListener(name, handler) { events[name] = handler; },
    focus() {},
  };
  const document = { querySelector: selector => selector === "#result" ? result : input };
  runInNewContext(script, { document, fetch });
  return {
    result,
    submit(value) {
      input.value = value;
      return events.submit({ preventDefault() {} });
    },
  };
}

const ready = () => Response.json( { status: "ready", topic: "pricing", draft: "Тестовый ответ" });

test("После сбоя старый черновик исчезает", async () => {
  const replies = [ready(), Response.json({ status: "manual_review", topic: null, draft: null })];
  const { submit, result } = page(() => replies.shift());
  await submit("Цена");
  assert.match(result.textContent, /Тестовый ответ/);
  await submit("[error]");
  assert.match(result.textContent, /ручной разбор/);
  assert.doesNotMatch(result.textContent, /Тестовый ответ|Цены/);
  await submit("   ");
  assert.match(result.textContent, /Введите текст/);
});

test("Запоздалый ответ не заменяет свежий", async () => {
  let finish;
  const slow = new Promise(resolve => { finish = resolve; });
  const replies = [slow, ready()];
  const { submit, result } = page(() => replies.shift());
  const first = submit("Первая");
  await submit("Цена");
  finish(Response.json({ status: "manual_review" }));
  await first;
  assert.match(result.textContent, /Тестовый ответ/);
});
