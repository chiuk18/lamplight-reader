import "expo-sqlite/localStorage/install";

export type FolderColor = "blue" | "indigo" | "amber" | "emerald" | "rose" | "slate";

export interface Folder {
  id: string;
  name: string;
  color: FolderColor;
  createdAt: string;
}

export const FOLDER_COLORS: Record<FolderColor, { label: string; tab: string; body: string; bodyDark: string; accent: string }> = {
  blue: { label: "블루", tab: "#2563EB", body: "#3B82F6", bodyDark: "#1D4ED8", accent: "#DBEAFE" },
  indigo: { label: "인디고", tab: "#4F46E5", body: "#6366F1", bodyDark: "#3730A3", accent: "#E0E7FF" },
  amber: { label: "앰버", tab: "#D97706", body: "#F59E0B", bodyDark: "#B45309", accent: "#FEF3C7" },
  emerald: { label: "그린", tab: "#059669", body: "#10B981", bodyDark: "#047857", accent: "#D1FAE5" },
  rose: { label: "로즈", tab: "#E11D48", body: "#F43F5E", bodyDark: "#BE123C", accent: "#FFE4E6" },
  slate: { label: "슬레이트", tab: "#475569", body: "#64748B", bodyDark: "#334155", accent: "#E2E8F0" },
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
