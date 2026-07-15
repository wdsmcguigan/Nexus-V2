import { describe, it, expect, vi } from "vitest";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

import {
  encodeModulePopoutPayload,
  decodeModulePopoutPayload,
  takePopoutPayload,
} from "@/storage/tauri";

describe("module popout payload", () => {
  it("round-trips a componentKey", () => {
    const enc = encodeModulePopoutPayload({ componentKey: "org.nexus.tasks:tasks.main" });
    expect(decodeModulePopoutPayload(enc)).toEqual({ componentKey: "org.nexus.tasks:tasks.main" });
  });
  it("returns null for absent payloads", () => {
    expect(decodeModulePopoutPayload(null)).toBeNull();
    expect(decodeModulePopoutPayload(undefined)).toBeNull();
    expect(decodeModulePopoutPayload("")).toBeNull();
  });
  it("returns null for non-JSON", () => {
    expect(decodeModulePopoutPayload("not json")).toBeNull();
  });
  it("returns null for JSON without a string componentKey", () => {
    expect(decodeModulePopoutPayload(JSON.stringify({ foo: 1 }))).toBeNull();
    expect(decodeModulePopoutPayload(JSON.stringify({ componentKey: "" }))).toBeNull();
    expect(decodeModulePopoutPayload(JSON.stringify({ componentKey: 5 }))).toBeNull();
  });
});

describe("takePopoutPayload memoization", () => {
  // The backend take_popout_payload is one-shot (removes on read). React
  // StrictMode double-invokes the pull effect, so the wrapper must memoize the
  // first resolution per label — otherwise the second call gets null and the
  // pop-out loses its seeded payload/targetId.
  it("returns the same envelope on a repeat call even after the backend empties", async () => {
    const inner = JSON.stringify({ componentKey: "org.nexus.tasks:tasks.main" });
    const envelope = JSON.stringify({ kind: "module", targetId: null, payload: inner });
    invokeMock.mockResolvedValueOnce(envelope).mockResolvedValueOnce(null);

    const label = "popout-module-memoize";
    const first = await takePopoutPayload(label);
    const second = await takePopoutPayload(label);

    expect(first).toEqual({ kind: "module", targetId: null, payload: inner });
    expect(second).toEqual(first);
    // Backend hit exactly once — the second call resolved from cache.
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it("hits the backend again for a different window label", async () => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(null);

    await takePopoutPayload("popout-viewer-a");
    await takePopoutPayload("popout-viewer-b");

    expect(invokeMock).toHaveBeenCalledTimes(2);
  });
});
