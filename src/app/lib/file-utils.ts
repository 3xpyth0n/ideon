import path from "path";

/**
 * Sanitizes a filename to prevent directory traversal attacks.
 * Removes directory separators and ensures the filename contains only safe characters.
 *
 * @param fileName
 * @returns
 */
export function sanitizeFileName(fileName: string): string {
  const baseName = path.basename(fileName);

  // Remove any remaining non-safe characters. Letters, marks and digits of any
  // script are kept: an ASCII-only class turned "تقرير.pdf" and "合同.pdf" into
  // "_____.pdf" / "__.pdf", so different uploads overwrote each other.
  const safeName = baseName.replace(/[^\p{L}\p{M}\p{N}.\-_ ]/gu, "_");

  // Prevent hidden files (starting with dot)
  if (safeName.startsWith(".")) {
    return `_${safeName.substring(1)}`;
  }

  // Ensure it's not empty
  if (!safeName || safeName.trim() === "") {
    return "unnamed_file";
  }

  return safeName;
}

/**
 * Builds an inline Content-Disposition value for a sanitized file name.
 * Header values must be ByteStrings, so a name outside Latin-1 goes in the
 * RFC 5987 `filename*` parameter with an ASCII fallback in `filename`.
 */
export function inlineContentDisposition(fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, "_");
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
