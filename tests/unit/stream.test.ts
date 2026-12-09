import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn().mockResolvedValue({}) }));
import { GET } from "../../src/app/api/mock/stream/route";

afterEach(() => vi.useRealTimers());

it("announces scheduled reconnection before closing the heartbeat stream", async () => {
  vi.useFakeTimers();
  const response = await GET(new Request("http://localhost/api/mock/stream"));
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  expect(decoder.decode((await reader.read()).value)).toContain('"type":"heartbeat"');
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  const messages: string[] = [];
  for (;;) {
    const result = await reader.read();
    if (result.done) break;
    messages.push(decoder.decode(result.value));
  }
  expect(messages.at(-1)).toBe("event: reconnect\ndata: {}\n\n");
});
