import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ account: vi.fn(), connect: vi.fn(), close: vi.fn() }));
vi.mock("./voice-auth.server", () => ({ voiceContext: mocks.account }));
vi.mock("@lovable.dev/ai-gateway", async (importOriginal) => ({ ...await importOriginal<typeof import("@lovable.dev/ai-gateway")>(), connectLive: mocks.connect, streamResponse: vi.fn() }));
import { bindLiveConnection, getLiveConfig, validateLiveUpgrade, type LiveSocket } from "./live-relay.server";
function browserSocket() {
  let receive: (data: unknown) => void = () => {};
  const send = vi.fn(); const close = vi.fn();
  const socket: LiveSocket = { readyState: 1, send, close, onMessage(fn) { receive = fn; }, onClose() {}, onError() {} };
  return { socket, send, close, receive(data: object) { receive(JSON.stringify(data)); } };
}
describe("authenticated Live relay", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
  afterEach(() => { vi.useRealTimers(); });
  it("rejects cross-origin hosted upgrades", () => {
    const request = new Request("https://rafiki.example/api/live", { headers: { Origin: "https://other.example", Upgrade: "websocket" } });
    expect(validateLiveUpgrade(request)?.status).toBe(403);
  });
  it("only permits missing Origin in the development adapter", () => {
    const request = new Request("https://rafiki.example/api/live", { headers: { Upgrade: "websocket" } });
    expect(validateLiveUpgrade(request)?.status).toBe(403);
    expect(validateLiveUpgrade(request, { allowMissingOrigin: true })).toBeNull();
  });
  it("never starts a paid session when account authentication fails", async () => {
    mocks.account.mockRejectedValue(new Error("Sign in to use voice."));
    const browser = browserSocket(); const tasks: Promise<unknown>[] = [];
    bindLiveConnection(browser.socket, getLiveConfig(), { waitUntil(task) { tasks.push(task); } });
    browser.receive({ type: "app.start", sdp: "offer", token: "invalid" });
    await Promise.all(tasks);
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalled();
  });
  it("cancels startup before opening a session if End call arrives during authentication", async () => {
    let finishAuth: (value: string) => void = () => {};
    mocks.account.mockImplementation(() => new Promise<string>((resolve) => { finishAuth = resolve; }));
    const browser = browserSocket(); const tasks: Promise<unknown>[] = [];
    bindLiveConnection(browser.socket, getLiveConfig(), { waitUntil(task) { tasks.push(task); } });
    browser.receive({ type: "app.start", sdp: "offer", token: "test" });
    browser.receive({ type: "session.close" });
    finishAuth("{}"); await Promise.all(tasks);
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalled();
  });
  it("uses the chosen AI voice with server verified account context", async () => {
    mocks.account.mockResolvedValue('{"name":"Asha"}');
    mocks.connect.mockResolvedValue({ close: mocks.close, async *[Symbol.asyncIterator]() {} });
    const browser = browserSocket(); const tasks: Promise<unknown>[] = [];
    bindLiveConnection(browser.socket, getLiveConfig(), { waitUntil(task) { tasks.push(task); } });
    browser.receive({ type: "app.start", sdp: "offer", token: "test", voice: "juma" });
    await Promise.all(tasks);
    expect(mocks.connect).toHaveBeenCalledWith(expect.objectContaining({ session: expect.objectContaining({ model: "openai/gpt-live-1.1", audio: { output: { voice: "ash" } }, delegation: { type: "client" }, input: expect.arrayContaining([expect.objectContaining({ role: "user" })]) }) }), expect.objectContaining({ runId: expect.any(String) }));
    expect(mocks.account).toHaveBeenCalledWith("test");
    expect(mocks.close).toHaveBeenCalled();
  });
});
