const mockHttpsRequest = jest.fn();

jest.mock("../utils/httpsRequest", () => ({
  httpsRequest: (...args: any[]) => mockHttpsRequest(...args),
}));

import { sharedApiCache } from "../utils/apiCache";
import EdServerTickClient, {
  DEFAULT_TICK_SYSTEM,
} from "../utils/edServerTick";

function mockJsonResponse(data: unknown, ok: boolean = true, status: number = 200) {
  return {
    ok,
    status,
    statusText: ok ? "OK" : "Error",
    json: async () => data,
  };
}

describe("utils/edServerTick", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sharedApiCache.clear();
  });

  it("defaults empty input to Sol without calling suggest", async () => {
    const client = new EdServerTickClient();
    const resolved = await client.resolveSystem("");
    expect(resolved).toEqual(DEFAULT_TICK_SYSTEM);
    expect(mockHttpsRequest).not.toHaveBeenCalled();
  });

  it("parses autocomplete-encoded address:name values directly", async () => {
    const client = new EdServerTickClient();
    const resolved = await client.resolveSystem(
      "3932277478106:Shinrarta Dezhra",
    );
    expect(resolved).toEqual({
      system_address: 3932277478106,
      name: "Shinrarta Dezhra",
    });
    expect(mockHttpsRequest).not.toHaveBeenCalled();
  });

  it("prefers exact case-insensitive match when resolving by name", async () => {
    mockHttpsRequest.mockResolvedValueOnce(
      mockJsonResponse([
        { system_address: 1, name: "Lave Minor" },
        { system_address: 2, name: "Lave" },
      ]),
    );
    const client = new EdServerTickClient();
    const resolved = await client.resolveSystem("lave");
    expect(resolved).toEqual({ system_address: 2, name: "Lave" });
  });

  it("returns prediction + tick history bundle in parallel", async () => {
    const prediction = {
      system_address: 10477373803,
      last_tick: "2026-12-21T18:41:03Z",
      next_tick: "2026-12-22T18:34:00Z",
      window_minutes: 16,
      samples: 13,
      slots_per_day: 2,
    };
    const ticks = [
      {
        system_address: 10477373803,
        tick_lower: "2026-12-21T18:22:19Z",
        tick_upper: "2026-12-21T18:41:03Z",
        bracket_seconds: 1124,
        detected_at: "2026-12-22T18:09:44Z",
      },
    ];

    mockHttpsRequest
      .mockResolvedValueOnce(mockJsonResponse(prediction))
      .mockResolvedValueOnce(mockJsonResponse(ticks));

    const bundle = await new EdServerTickClient().getSystemTickBundle("Sol");
    expect(bundle).toEqual({
      system: DEFAULT_TICK_SYSTEM,
      prediction,
      ticks,
    });
  });

  it("handles API errors gracefully without throwing", async () => {
    mockHttpsRequest.mockResolvedValueOnce(mockJsonResponse(null, false, 500));
    const prediction = await new EdServerTickClient().getTickPrediction(
      10477373803,
    );
    expect(prediction).toBeNull();
  });
});
