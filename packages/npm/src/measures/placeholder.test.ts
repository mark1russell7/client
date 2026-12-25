import { describe, expect, it } from "vitest";
import { isPlaceholderVersion, releasedLatest } from "./index.js";

describe("the placeholder version of a new package", () => {
  it.each([
    ["0.0.0-bootstrap.0", true],
    ["0.0.0-stage", true],
    ["0.0.0", false],
    ["0.0.1-rc.1", false],
    ["10.0.0-rc.1", false],
    ["1.2.3", false],
  ])("tells for %s: %s", (version, placeholder) => {
    expect(isPlaceholderVersion(version)).toBe(placeholder);
  });

  it("gives the latest release, and null for a placeholder or no tag", () => {
    expect(releasedLatest({ latest: "0.1.0", next: "0.2.0-rc.1" })).toBe("0.1.0");
    expect(releasedLatest({ latest: "0.0.0-bootstrap.0" })).toBeNull();
    expect(releasedLatest({ next: "0.1.0" })).toBeNull();
    expect(releasedLatest({ latest: 1 })).toBeNull();
    expect(releasedLatest(null)).toBeNull();
    expect(releasedLatest("0.1.0")).toBeNull();
  });
});
