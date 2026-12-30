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

  // Keep letters, marks and digits of any script so that names in different alphabets stay distinct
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

// Header values are limited to Latin-1, so the full name goes in the RFC 5987 filename* parameter
export function inlineContentDisposition(fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, "_");
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(
    fileName,
  )}`;
}
