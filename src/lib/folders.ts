import "expo-sqlite/localStorage/install";

export type FolderColor = "blue" | "indigo" | "amber" | "emerald" | "rose" | "slate";

export interface Folder {
  id: string;
  name: string;
  color: FolderColor;
  createdAt: string;
}

export const FOLDER_COLORS: Record<FolderColor, { label: string; tab: string; body: string; bodyDark: string; accent: string }> = {
  blue: { label: "블루", tab: "#007AFF", body: "#3395FF", bodyDark: "#0A84FF", accent: "#EBF4FF" },
  indigo: { label: "인디고", tab: "#5856D6", body: "#7472E4", bodyDark: "#5E5CE6", accent: "#EFEFFE" },
  amber: { label: "오렌지", tab: "#FF9500", body: "#FFAD33", bodyDark: "#FF9F0A", accent: "#FFF4E5" },
  emerald: { label: "그린", tab: "#28B84E", body: "#45CE69", bodyDark: "#30D158", accent: "#EAF9EE" },
  rose: { label: "핑크", tab: "#FF2D55", body: "#FF5878", bodyDark: "#FF375F", accent: "#FFECF0" },
  slate: { label: "그레이", tab: "#787880", body: "#9898A0", bodyDark: "#636366", accent: "#F2F2F7" },
};

export const FOLDER_COLOR_LIST: FolderColor[] = ["blue", "indigo", "amber", "emerald", "rose", "slate"];

const FOLDERS_KEY = "lamplight.folders.v1";
const ASSIGN_KEY = "lamplight.folderAssign.v1";
const FAV_KEY = "lamplight.favorites.v1";
const INIT_KEY = "lamplight.folders.seeded.v1";

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // best effort
  }
}

function ensureSeeded() {
  try {
    if (localStorage.getItem(INIT_KEY)) return;
    const now = new Date().toISOString();
    const defaults: Folder[] = [
      { id: "folder-finance", name: "재무관리", color: "blue", createdAt: now },
      { id: "folder-papers", name: "논문·리포트", color: "amber", createdAt: now },
    ];
    writeJSON(FOLDERS_KEY, defaults);
    writeJSON(ASSIGN_KEY, {
      "demo-bonds-slides": "folder-finance",
      "demo-spacing": "folder-papers",
    });
    localStorage.setItem(INIT_KEY, "1");
  } catch {
    // best effort
  }
}

export function getFolders(): Folder[] {
  ensureSeeded();
  return readJSON<Folder[]>(FOLDERS_KEY, []);
}

export function createFolder(name: string, color: FolderColor = "blue"): Folder {
  ensureSeeded();
  const list = getFolders();
  const folder: Folder = {
    id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 40) || "새 폴더",
    color,
    createdAt: new Date().toISOString(),
  };
  writeJSON(FOLDERS_KEY, [...list, folder]);
  return folder;
}

export function updateFolder(id: string, patch: { name?: string; color?: FolderColor }): Folder[] {
  const list = getFolders().map((f) =>
    f.id === id
      ? {
          ...f,
          ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 40) || f.name } : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
        }
      : f,
  );
  writeJSON(FOLDERS_KEY, list);
  return list;
}

export function deleteFolder(id: string): Folder[] {
  const list = getFolders().filter((f) => f.id !== id);
  writeJSON(FOLDERS_KEY, list);
  const map = getFolderAssignments();
  for (const [docId, fid] of Object.entries(map)) {
    if (fid === id) delete map[docId];
  }
  writeJSON(ASSIGN_KEY, map);
  return list;
}

export function getFolderAssignments(): Record<string, string> {
  ensureSeeded();
  return readJSON<Record<string, string>>(ASSIGN_KEY, {});
}

export function setDocFolder(docId: string, folderId: string | null): Record<string, string> {
  const map = getFolderAssignments();
  if (folderId) map[docId] = folderId;
  else delete map[docId];
  writeJSON(ASSIGN_KEY, map);
  return map;
}

export function getFavorites(): string[] {
  return readJSON<string[]>(FAV_KEY, []);
}

export function toggleFavorite(docId: string): string[] {
  const list = getFavorites();
  const next = list.includes(docId) ? list.filter((x) => x !== docId) : [docId, ...list];
  writeJSON(FAV_KEY, next);
  return next;
}
