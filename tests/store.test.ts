import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { addCourse } from "./helpers";
import { clear, emptyData, hasContent, load, save, STORAGE_KEY } from "../src/lib/store";

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

describe("localStorage", () => {
  beforeEach(() => {
    (globalThis as { window?: unknown }).window = { localStorage: new MemoryStorage() };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  test("saves and loads", () => {
    const d = addCourse(emptyData(), "Biology");
    d.student.legalName = "Ada Example";
    save(d);
    expect(load()).toEqual(d);
    expect(hasContent(load()!)).toBe(true);
  });

  test("missing fields fall back to defaults; wrong versions and bad JSON are ignored", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, data: { student: { legalName: "Ada" } } }));
    const d = load()!;
    expect(d.student.legalName).toBe("Ada");
    expect(d.student.gradMonth).toBe(6);
    expect(d.courses).toEqual([]);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 2, data: {} }));
    expect(load()).toBeNull();
    window.localStorage.setItem(STORAGE_KEY, "{");
    expect(load()).toBeNull();
  });

  test("clear removes it", () => {
    save(emptyData());
    clear();
    expect(load()).toBeNull();
  });
});
