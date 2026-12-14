import { applyVideoLimits, videoLimits } from "../utils/meshVideo";

test("each copy of the video gets smaller as the room grows", () => {
  const rates = [1, 4, 8, 12, 40].map((peers) => videoLimits(peers).maxBitrate);
  expect(rates).toEqual([...rates].sort((a, b) => b - a));
  expect(new Set(rates).size).toBe(rates.length);
});

test("a shared screen keeps its full size", () => {
  expect(videoLimits(20, true).scaleResolutionDownBy).toBe(1);
});

test("limits are applied only once the connection has been negotiated", async () => {
  const waiting = { getParameters: () => ({ encodings: [] }), setParameters: jest.fn() };
  await applyVideoLimits(waiting, 8);
  expect(waiting.setParameters).not.toHaveBeenCalled();

  const ready = { getParameters: () => ({ encodings: [{}] }), setParameters: jest.fn() };
  await applyVideoLimits(ready, 8);
  expect(ready.setParameters).toHaveBeenCalledWith({ encodings: [videoLimits(8)] });
});
