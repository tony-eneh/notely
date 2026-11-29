import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";

// public/sw.js is a plain script, so it runs here as-is inside a sandbox
// with a fake IndexedDB, fetch and service worker globals. Its top-level
// function declarations (queueRequest, drainQueue, handleNoteWrite...)
// become properties of the sandbox and are called directly.
const SOURCE = readFileSync(fileURLToPath(new URL("../../public/sw.js", import.meta.url)), "utf8");
const ORIGIN = "https://notely.test";

interface Entry {
  id?: number;
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
  queuedAt: number;
}

interface Worker {
  queueRequest(entry: Entry): Promise<void>;
  readQueue(): Promise<Entry[]>;
  drainQueue(): Promise<void>;
  handleNoteWrite(request: Request): Promise<Response>;
  handleNoteCreate(request: Request): Promise<Response>;
}

let worker: Worker;
let fetchMock: ReturnType<typeof vi.fn>;
let messages: unknown[];
let listeners: Record<string, (event: unknown) => void>;
let syncRegistered: string[];

beforeEach(() => {
  fetchMock = vi.fn();
  messages = [];
  listeners = {};
  syncRegistered = [];
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners[type] = fn;
    },
    clients: { matchAll: async () => [{ postMessage: (m: unknown) => messages.push(m) }] },
    registration: { sync: { register: async (tag: string) => void syncRegistered.push(tag) } },
    skipWaiting: () => undefined,
  };
  const context = vm.createContext({
    self,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
    fetch: fetchMock,
    caches: { open: async () => ({}), keys: async () => [], match: async () => undefined },
    Request,
    Response,
    Headers,
    URL,
    console,
  });
  vm.runInContext(SOURCE, context);
  worker = context as unknown as Worker;
});

function patch(id: string, body: object) {
  return new Request(`${ORIGIN}/api/notes/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: "session=1", authorization: "Bearer x" },
    body: JSON.stringify(body),
  });
}

function entry(path: string, method: string, queuedAt: number, body = "{}"): Entry {
  return { url: `${ORIGIN}${path}`, method, headers: {}, body, queuedAt };
}

describe("queueing writes made offline", () => {
  it("passes the response through when online and queues nothing", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    const res = await worker.handleNoteWrite(patch("n1", { title: "a" }));
    expect(res.status).toBe(200);
    expect(await worker.readQueue()).toHaveLength(0);
  });

  it("queues a failed edit with its body and answers 202", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const res = await worker.handleNoteWrite(patch("n1", { title: "a" }));
    expect(res.status).toBe(202);
    expect(res.headers.get("X-Notely-Queued")).toBe("1");

    const queue = await worker.readQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ url: `${ORIGIN}/api/notes/n1`, method: "PATCH", body: '{"title":"a"}' });
    // Auth is reattached by the browser on replay, never stored.
    expect(queue[0].headers).not.toHaveProperty("cookie");
    expect(queue[0].headers).not.toHaveProperty("authorization");
    expect(queue[0].headers["content-type"]).toBe("application/json");
    expect(syncRegistered).toEqual(["notely-sync"]);
  });

  it("queues an offline create that carries an id and echoes the id", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const res = await worker.handleNoteCreate(
      new Request(`${ORIGIN}/api/notes`, { method: "POST", body: JSON.stringify({ id: "c123", title: "t" }) })
    );
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ queued: true, id: "c123" });
    expect(await worker.readQueue()).toHaveLength(1);
  });

  it("lets an offline create without an id fail like a network error", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const create = new Request(`${ORIGIN}/api/notes`, { method: "POST", body: JSON.stringify({ title: "t" }) });
    await expect(worker.handleNoteCreate(create)).rejects.toThrow("offline");
    expect(await worker.readQueue()).toHaveLength(0);
  });
});

describe("replaying the outbox", () => {
  it("replays oldest first, so a create lands before its edits", async () => {
    await worker.queueRequest(entry("/api/notes/c1", "PATCH", 2000));
    await worker.queueRequest(entry("/api/notes", "POST", 1000));
    await worker.queueRequest(entry("/api/notes/c1", "DELETE", 3000));
    fetchMock.mockImplementation(async () => new Response("{}", { status: 200 }));

    await worker.drainQueue();

    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${new URL(url).pathname}`)).toEqual([
      "POST /api/notes",
      "PATCH /api/notes/c1",
      "DELETE /api/notes/c1",
    ]);
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
    expect(await worker.readQueue()).toHaveLength(0);
    expect(messages).toEqual([{ type: "notely-sync-complete", replayed: 3, pending: false }]);
  });

  it("drops writes the server refuses (4xx) and keeps ones that hit a 5xx", async () => {
    await worker.queueRequest(entry("/api/notes/gone", "PATCH", 1));
    await worker.queueRequest(entry("/api/notes/flaky", "PATCH", 2));
    await worker.queueRequest(entry("/api/notes/ok", "PATCH", 3));
    fetchMock.mockImplementation(async (url: string) => {
      const status = url.endsWith("gone") ? 404 : url.endsWith("flaky") ? 503 : 200;
      return new Response("{}", { status });
    });

    await expect(worker.drainQueue()).rejects.toThrow(/pending/);

    const left = await worker.readQueue();
    expect(left.map((e) => e.url)).toEqual([`${ORIGIN}/api/notes/flaky`]);
    expect(messages).toEqual([{ type: "notely-sync-complete", replayed: 1, pending: true }]);
  });

  it("stops at the first network error and keeps everything not yet sent", async () => {
    await worker.queueRequest(entry("/api/notes/a", "PATCH", 1));
    await worker.queueRequest(entry("/api/notes/b", "PATCH", 2));
    fetchMock.mockRejectedValue(new TypeError("still offline"));

    await expect(worker.drainQueue()).rejects.toThrow();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await worker.readQueue()).toHaveLength(2);
  });

  it("does nothing and broadcasts nothing when the outbox is empty", async () => {
    await worker.drainQueue();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(messages).toEqual([]);
  });
});

describe("which requests the worker takes over", () => {
  function dispatch(request: Request) {
    const respondWith = vi.fn();
    listeners.fetch({ request, respondWith });
    return respondWith;
  }

  it("intercepts note edits and the create, not other note POSTs", () => {
    expect(dispatch(patch("n1", {}))).toHaveBeenCalled();
    expect(dispatch(new Request(`${ORIGIN}/api/notes`, { method: "POST", body: "{}" }))).toHaveBeenCalled();
    expect(dispatch(new Request(`${ORIGIN}/api/notes/bulk`, { method: "POST", body: "{}" }))).not.toHaveBeenCalled();
    expect(dispatch(new Request(`${ORIGIN}/api/notes/n1/share`, { method: "POST" }))).not.toHaveBeenCalled();
  });

  it("leaves downloads and signed file redirects alone", () => {
    for (const path of ["/api/notes/export", "/api/images/u/a.png", "/api/audio/u/a.webm", "/api/s/tok/images/a.png"]) {
      expect(dispatch(new Request(`${ORIGIN}${path}`))).not.toHaveBeenCalled();
    }
  });
});
