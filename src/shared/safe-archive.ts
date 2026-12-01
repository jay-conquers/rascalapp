import fs from "node:fs";
import path from "node:path";
import { gunzipSync, inflateRawSync } from "node:zlib";

export interface ArchiveFile {
  name: string;
  bytes: Uint8Array;
  /** Relative symlink target. Empty for a normal file. */
  link: string;
}

/** A path that stays inside root. Absolute paths, drive letters, and .. are refused. */
export function safeChildPath(root: string, entry: string): string | null {
  if (!entry || entry.includes("\0")) return null;
  const normalized = entry.replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (!normalized || normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) return null;
  const parts = normalized.split("/").filter((part) => part.length > 0 && part !== ".");
  if (parts.length === 0 || parts.some((part) => part === "..")) return null;
  const dest = path.resolve(root, ...parts);
  const base = path.resolve(root);
  if (dest !== base && !dest.startsWith(base + path.sep)) return null;
  return dest;
}

export function readTar(bytes: Uint8Array): { ok: true; files: ArchiveFile[] } | { ok: false; error: string } {
  const files: ArchiveFile[] = [];
  let offset = 0;
  let longName = "";
  while (offset + 512 <= bytes.length) {
    const header = bytes.subarray(offset, offset + 512);
    offset += 512;
    if (header.every((byte) => byte === 0)) break;
    const size = parseOctal(header.subarray(124, 136));
    if (size == null || size > bytes.length) return { ok: false, error: "The archive is not a valid tar file." };
    const type = header[156] ?? 0;
    const prefix = textField(header.subarray(345, 500));
    const name = longName || (prefix ? `${prefix}/${textField(header.subarray(0, 100))}` : textField(header.subarray(0, 100)));
    longName = "";
    const data = bytes.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;
    if (type === 76) {
      longName = new TextDecoder().decode(data).replace(/\0+$/, "");
      continue;
    }
    if (type === 53) continue;
    if (type === 50) {
      const link = safeLink(textField(header.subarray(157, 257)));
      if (!name || !link) return { ok: false, error: "The archive contains a link that leaves the destination." };
      files.push({ name, bytes: new Uint8Array(), link });
      continue;
    }
    if (type !== 0 && type !== 48) continue;
    if (!name) continue;
    files.push({ name, bytes: data, link: "" });
  }
  return { ok: true, files };
}

export function readTarGz(bytes: Uint8Array): { ok: true; files: ArchiveFile[] } | { ok: false; error: string } {
  try {
    return readTar(gunzipSync(bytes));
  } catch {
    return { ok: false, error: "The archive is not a gzip file." };
  }
}

export function readZip(bytes: Uint8Array): { ok: true; files: ArchiveFile[] } | { ok: false; error: string } {
  const view = Buffer.from(bytes);
  const eocd = findEocd(view);
  if (eocd < 0) return readZipLocal(view);
  const count = view.readUInt16LE(eocd + 10);
  let cursor = view.readUInt32LE(eocd + 16);
  const files: ArchiveFile[] = [];
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > view.length || view.readUInt32LE(cursor) !== 0x02014b50) return { ok: false, error: "The archive is not a valid zip file." };
    const method = view.readUInt16LE(cursor + 10);
    const compressed = view.readUInt32LE(cursor + 20);
    const nameLength = view.readUInt16LE(cursor + 28);
    const extraLength = view.readUInt16LE(cursor + 30);
    const commentLength = view.readUInt16LE(cursor + 32);
    const local = view.readUInt32LE(cursor + 42);
    const name = view.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    cursor += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith("/")) continue;
    if (local + 30 > view.length || view.readUInt32LE(local) !== 0x04034b50) return { ok: false, error: "The archive is not a valid zip file." };
    const localName = view.readUInt16LE(local + 26);
    const localExtra = view.readUInt16LE(local + 28);
    const start = local + 30 + localName + localExtra;
    const slice = view.subarray(start, start + compressed);
    if (slice.length !== compressed) return { ok: false, error: "The archive is not a valid zip file." };
    const data = inflateZip(method, slice);
    if (!data) return { ok: false, error: "The archive is not a valid zip file." };
    files.push({ name, bytes: data, link: "" });
  }
  return { ok: true, files };
}

/** Write every file, or nothing if any name would leave the destination. */
export function extractArchive(bytes: Uint8Array, root: string, kind: "tar.gz" | "zip"): { ok: true; files: string[] } | { ok: false; error: string } {
  const read = kind === "zip" ? readZip(bytes) : readTarGz(bytes);
  if (!read.ok) return read;
  const planned: { dest: string; bytes: Uint8Array; link: string }[] = [];
  for (const file of read.files) {
    const dest = safeChildPath(root, file.name);
    if (!dest || (file.link && !safeLink(file.link))) return { ok: false, error: "The archive contains a path that leaves the destination." };
    planned.push({ dest, bytes: file.bytes, link: file.link });
  }
  fs.mkdirSync(root, { recursive: true });
  const written: string[] = [];
  for (const file of planned) {
    fs.mkdirSync(path.dirname(file.dest), { recursive: true });
    if (file.link) fs.symlinkSync(file.link, file.dest);
    else fs.writeFileSync(file.dest, file.bytes);
    written.push(file.dest);
  }
  return { ok: true, files: written };
}

function safeLink(target: string): string | null {
  if (!target || target.includes("\0") || target.startsWith("/") || /^[A-Za-z]:/.test(target)) return null;
  if (target.replace(/\\/g, "/").split("/").some((part) => part === "..")) return null;
  return target;
}

function textField(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  const slice = end >= 0 ? bytes.subarray(0, end) : bytes;
  return new TextDecoder().decode(slice).trim();
}

function parseOctal(bytes: Uint8Array): number | null {
  const text = textField(bytes).replace(/\s/g, "");
  if (!text || !/^[0-7]+$/.test(text)) return null;
  const value = parseInt(text, 8);
  return Number.isFinite(value) ? value : null;
}

function findEocd(view: Buffer): number {
  const start = Math.max(0, view.length - 66_000);
  for (let index = view.length - 22; index >= start; index -= 1) {
    if (view.readUInt32LE(index) === 0x06054b50) return index;
  }
  return -1;
}

function inflateZip(method: number, slice: Buffer): Uint8Array | null {
  if (method === 0) return slice;
  if (method !== 8) return null;
  try {
    return inflateRawSync(slice);
  } catch {
    return null;
  }
}

function readZipLocal(view: Buffer): { ok: true; files: ArchiveFile[] } | { ok: false; error: string } {
  const files: ArchiveFile[] = [];
  let offset = 0;
  while (offset + 30 <= view.length) {
    if (view.readUInt32LE(offset) !== 0x04034b50) break;
    const flags = view.readUInt16LE(offset + 6);
    const method = view.readUInt16LE(offset + 8);
    const compressed = view.readUInt32LE(offset + 18);
    const nameLength = view.readUInt16LE(offset + 26);
    const extraLength = view.readUInt16LE(offset + 28);
    if (flags & 0x1 || flags & 0x8) return { ok: false, error: "The archive is not a valid zip file." };
    const name = view.subarray(offset + 30, offset + 30 + nameLength).toString("utf8");
    const start = offset + 30 + nameLength + extraLength;
    const slice = view.subarray(start, start + compressed);
    offset = start + compressed;
    if (name.endsWith("/")) continue;
    const data = inflateZip(method, slice);
    if (!data) return { ok: false, error: "The archive is not a valid zip file." };
    files.push({ name, bytes: data, link: "" });
  }
  return { ok: true, files };
}
