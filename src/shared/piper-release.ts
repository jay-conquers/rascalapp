import { createHash } from "node:crypto";

/** sha256 of the official Piper 2023.11.14-2 archives. GitHub does not publish these; they were hashed from those exact files. */
export const PIPER_SHA256: Record<string, string> = {
  "piper_linux_x86_64.tar.gz": "a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992",
  "piper_linux_aarch64.tar.gz": "fea0fd2d87c54dbc7078d0f878289f404bd4d6eea6e7444a77835d1537ab88eb",
  "piper_macos_aarch64.tar.gz": "6b1eb03b3735946cb35216e063e7eebcc33a6bbf5dd96ec0217959bf1cdcb0cc",
  "piper_windows_amd64.zip": "f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea",
};

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function checksumMatches(archive: string, bytes: Uint8Array): boolean {
  const expected = PIPER_SHA256[archive];
  return !!expected && sha256Hex(bytes) === expected;
}
