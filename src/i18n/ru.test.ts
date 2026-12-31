import { expect, test } from "vitest";
import { localeOf, resolveLang } from "./index";
import { ru } from "./ru";

test("Windows language and explicit overrides", () => {
  expect(resolveLang("system", "RU-ru")).toBe("ru");
  expect(resolveLang("en", "ru-RU")).toBe("en");
  expect(resolveLang("ru", "fr-FR")).toBe("ru");
  expect(localeOf("ru")).toBe("ru-RU");
});

test("Russian plurals", () => {
  expect([1, 2, 11, 21].map(ru.notifications.count)).toEqual([
    "1 уведомление", "2 уведомления", "11 уведомлений", "21 уведомление"
  ]);
});
