import { describe, expect, it, vi } from "vitest";
import { requestScreenStream, SCREEN_SHARE_UNAVAILABLE } from "./screen-share";

describe("screen sharing source consent", () => {
  it("never opens the camera when screen sharing is unavailable", async () => {
    const getUserMedia = vi.fn();
    const devices = { getUserMedia };
    await expect(requestScreenStream(devices as unknown as MediaDevices)).rejects.toThrow(SCREEN_SHARE_UNAVAILABLE);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("requests only a screen video from a supported browser", async () => {
    const stream = {} as MediaStream;
    const getDisplayMedia = vi.fn().mockResolvedValue(stream);
    expect(await requestScreenStream({ getDisplayMedia })).toBe(stream);
    expect(getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: false });
  });

  it("handles missing media APIs without pretending to share", async () => {
    await expect(requestScreenStream(undefined)).rejects.toThrow(SCREEN_SHARE_UNAVAILABLE);
  });
});