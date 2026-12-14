const TEXT_EXTS = new Set([
  "html", "htm", "css", "scss", "js", "jsx", "ts", "tsx", "mjs", "cjs", "json", "svg", "md",
]);
const IMG_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif", "ico"]);
const IGNORE_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build"]);

function readFileAsText(file: File): Promise<string> {
  return file.text();
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function collectFromEntry(
  entry: FileSystemEntry,
  prefix = ""
): Promise<Array<{ path: string; file: File }>> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) =>
      fileEntry.file(resolve, reject)
    );
    const rel = prefix ? `${prefix}/${file.name}` : file.name;
    return [{ path: rel, file }];
  }
  if (entry.isDirectory) {
    if (IGNORE_DIRS.has(entry.name)) return [];
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const allEntries: FileSystemEntry[] = [];
    // readEntries may return batches of 100
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject)
      );
      if (batch.length === 0) break;
      allEntries.push(...batch);
    }
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested = await Promise.all(
      allEntries.map((child) => collectFromEntry(child, nextPrefix))
    );
    return nested.flat();
  }
  return [];
}

export async function readDroppedOrPickedFiles(
  dataTransfer: DataTransfer | FileList
): Promise<{ files: Record<string, string>; assets: Record<string, string> }> {
  const collected: Array<{ path: string; file: File }> = [];

  if ("items" in dataTransfer && dataTransfer.items && dataTransfer.items.length > 0) {
    const entries: FileSystemEntry[] = [];
    for (let i = 0; i < dataTransfer.items.length; i++) {
      const item = dataTransfer.items[i];
      const entry = item.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }
    if (entries.length > 0) {
      const nested = await Promise.all(entries.map((e) => collectFromEntry(e)));
      collected.push(...nested.flat());
    } else {
      for (let i = 0; i < dataTransfer.files.length; i++) {
        const f = dataTransfer.files[i];
        collected.push({ path: f.webkitRelativePath || f.name, file: f });
      }
    }
  } else {
    const fileList = "files" in dataTransfer ? dataTransfer.files : dataTransfer;
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      // Strip top-level folder prefix if picking via webkitdirectory so src/ or index.html stays clean
      let rel = f.webkitRelativePath || f.name;
      if (rel.includes("/")) {
        const parts = rel.split("/");
        if (parts.length > 1) rel = parts.slice(1).join("/");
      }
      collected.push({ path: rel, file: f });
    }
  }

  const files: Record<string, string> = {};
  const assets: Record<string, string> = {};

  for (const { path, file } of collected) {
    if (path.split("/").some((seg) => IGNORE_DIRS.has(seg))) continue;
    const ext = path.split(".").pop()?.toLowerCase() ?? "";
    if (TEXT_EXTS.has(ext) && file.size <= 1_048_576) {
      files[path] = await readFileAsText(file);
    } else if (IMG_EXTS.has(ext) && file.size <= 524_288) {
      assets[path] = await readFileAsDataUrl(file);
    }
  }

  return { files, assets };
}
