import "expo-sqlite/localStorage/install";

// Last page read per document, kept on this device.
const key = (id: string) => `reader.progress.${id}`;

export function getProgress(id: string): number {
  try {
    const n = Number(localStorage.getItem(key(id)));
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  } catch {
    return 1;
  }
}

export function setProgress(id: string, page: number) {
  try {
    localStorage.setItem(key(id), String(page));
  } catch {
    // best effort
  }
}
