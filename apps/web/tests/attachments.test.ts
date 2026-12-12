import { describe, expect, it } from "vitest";

import { formatFileSize, validateAttachmentFile } from "@/lib/attachments";

describe("attachment helpers", () => {
  it("accepts allowed file types under the size limit", () => {
    expect(validateAttachmentFile({ type: "application/pdf", size: 1024 })).toBeNull();
    expect(
      validateAttachmentFile({
        type: "image/png",
        size: 25 * 1024 * 1024,
      }),
    ).toBeNull();
  });

  it("rejects disallowed types and oversized files", () => {
    expect(validateAttachmentFile({ type: "image/svg+xml", size: 10 })).toBe("type");
    expect(validateAttachmentFile({ type: "application/pdf", size: 26 * 1024 * 1024 })).toBe(
      "size",
    );
  });

  it("formats file sizes", () => {
    expect(formatFileSize(500, "en")).toBe("500 B");
    expect(formatFileSize(1536, "en")).toBe("1.5 KB");
    expect(formatFileSize(5 * 1024 * 1024, "en")).toBe("5 MB");
  });
});
