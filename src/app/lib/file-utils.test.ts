import { describe, expect, it } from "vitest";
import { inlineContentDisposition, sanitizeFileName } from "./file-utils";

describe("sanitizeFileName", () => {
  // Arabic and Chinese names used to collapse to underscores and collide
  it("keeps non-Latin file names distinct", () => {
    const names = ["تقرير.pdf", "ملخص.pdf", "报告.pdf", "合同.pdf"].map(
      sanitizeFileName,
    );
    expect(names).toEqual(["تقرير.pdf", "ملخص.pdf", "报告.pdf", "合同.pdf"]);
    expect(new Set(names).size).toBe(4);
  });

  it("keeps Arabic combining marks", () => {
    expect(sanitizeFileName("كِتاب.txt")).toBe("كِتاب.txt");
  });

  it("still strips directories and unsafe characters", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName('a<b>:"c|?*.txt')).toBe("a_b___c___.txt");
    expect(sanitizeFileName(".env")).toBe("_env");
  });
});

describe("inlineContentDisposition", () => {
  it("is a valid header value for non-Latin names", () => {
    const value = inlineContentDisposition("تقرير.pdf");
    expect(() => new Headers({ "Content-Disposition": value })).not.toThrow();
    expect(value).toContain("filename*=UTF-8''%D8%AA");
  });

  it("keeps ASCII names readable", () => {
    expect(inlineContentDisposition("cat.png")).toBe(
      "inline; filename=\"cat.png\"; filename*=UTF-8''cat.png",
    );
  });
});
