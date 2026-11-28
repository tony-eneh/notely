// Route-level checks of who may do what, with auth and the database mocked.
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: () => authMock() }));

const db = {
  note: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
  },
  folder: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  noteVersion: { findFirst: vi.fn(), create: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
  $transaction: vi.fn(async (ops: unknown[]) => ops),
  $queryRaw: vi.fn(),
};
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/storage")>()),
  deleteNoteAudio: vi.fn(),
  deleteObject: vi.fn(),
}));

const json = (body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ userId: "u1" });
});

describe("PATCH /api/notes/[id]", () => {
  it("is 401 when signed out", async () => {
    authMock.mockResolvedValue({ userId: null });
    const { PATCH } = await import("./notes/[id]/route");
    const res = await PATCH(new Request("http://x/api/notes/n1", { ...json({ title: "x" }), method: "PATCH" }), params("n1"));
    expect(res.status).toBe(401);
  });

  it("is 404 for a note that isn't the caller's (scoped lookup finds nothing)", async () => {
    db.note.findUnique.mockResolvedValue(null);
    const { PATCH } = await import("./notes/[id]/route");
    const res = await PATCH(new Request("http://x/api/notes/n1", { ...json({ title: "x" }), method: "PATCH" }), params("n1"));
    expect(res.status).toBe(404);
    expect(db.note.findUnique).toHaveBeenCalledWith({ where: { id: "n1", userId: "u1" } });
    expect(db.note.update).not.toHaveBeenCalled();
  });

  it("refuses to file a note into someone else's collection", async () => {
    db.note.findUnique.mockResolvedValue({ id: "n1", userId: "u1", title: "t", content: [], plainText: "", audioUrl: null });
    db.folder.findFirst.mockResolvedValue(null); // not found for this user
    const { PATCH } = await import("./notes/[id]/route");
    const res = await PATCH(
      new Request("http://x/api/notes/n1", { ...json({ folderId: "theirs" }), method: "PATCH" }),
      params("n1")
    );
    expect(res.status).toBe(404);
    expect(db.folder.findFirst).toHaveBeenCalledWith({ where: { id: "theirs", userId: "u1" }, select: { id: true } });
    expect(db.note.update).not.toHaveBeenCalled();
  });

  it("rejects an external audioUrl", async () => {
    db.note.findUnique.mockResolvedValue({ id: "n1", userId: "u1", title: "t", content: [], plainText: "", audioUrl: null });
    const { PATCH } = await import("./notes/[id]/route");
    const res = await PATCH(
      new Request("http://x/api/notes/n1", { ...json({ audioUrl: "https://evil/a.mp3" }), method: "PATCH" }),
      params("n1")
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /api/notes/bulk", () => {
  it("scopes every update to the caller", async () => {
    db.note.updateMany.mockResolvedValue({ count: 1 });
    const { POST } = await import("./notes/bulk/route");
    const res = await POST(new Request("http://x", json({ ids: ["a", "b"], action: "archive" })));
    expect(res.status).toBe(200);
    expect(db.note.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", id: { in: ["a", "b"] } },
      data: { isArchived: true },
    });
  });

  it("rejects an empty or oversized id list", async () => {
    const { POST } = await import("./notes/bulk/route");
    expect((await POST(new Request("http://x", json({ ids: [], action: "archive" })))).status).toBe(400);
    const many = Array.from({ length: 501 }, (_, i) => `n${i}`);
    expect((await POST(new Request("http://x", json({ ids: many, action: "archive" })))).status).toBe(400);
  });
});

describe("POST /api/folders/reorder", () => {
  it("won't order collections that aren't all the caller's siblings", async () => {
    db.folder.findMany.mockResolvedValue([
      { id: "f1", parentId: null },
      { id: "f2", parentId: "f1" },
    ]);
    const { POST } = await import("./folders/reorder/route");
    const res = await POST(new Request("http://x", json({ ids: ["f1", "f2"] })));
    expect(res.status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("GET /api/notes/[id]/backlinks", () => {
  it("never queries with an id that isn't a plain cuid", async () => {
    const { GET } = await import("./notes/[id]/backlinks/route");
    const res = await GET(new Request("http://x"), params("abc%' OR 1=1"));
    expect(await res.json()).toEqual([]);
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
});

describe("GET /api/cron/reminders", () => {
  it("is 401 without the cron secret", async () => {
    process.env.CRON_SECRET = "s3cret";
    const { GET } = await import("./cron/reminders/route");
    expect((await GET(new Request("http://x"))).status).toBe(401);
    expect(
      (await GET(new Request("http://x", { headers: { authorization: "Bearer wrong" } }))).status
    ).toBe(401);
    expect(db.note.findMany).not.toHaveBeenCalled();
  });
});
