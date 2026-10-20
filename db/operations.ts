// db/operations.ts
import { desc, eq, inArray, isNull, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { deleteTelegramMessage } from '../lib/telegram';
import { files, folders } from './schema';

// Initialize the SQLite database connection
// 'vfs.db' is the physical file stored in the app's document directory
const sqliteDb = SQLite.openDatabaseSync('vfs.db');
export const db = drizzle(sqliteDb);

// ==========================================
// FOLDER OPERATIONS
// ==========================================

export const createFolder = async (name: string, parentId: string | null = null) => {
  const newId = Crypto.randomUUID();
  const now = new Date();

  await db.insert(folders).values({
    id: newId,
    name,
    parentId,
    createdAt: now,
    updatedAt: now,
  });

  return newId;
};

// Gets everything inside a specific folder (or the root if folderId is null)
export const getFolderContents = async (folderId: string | null = null) => {
  // 1. Fetch subfolders
  const subFolders = await db
    .select()
    .from(folders)
    .where(folderId ? eq(folders.parentId, folderId) : isNull(folders.parentId))
    .orderBy(desc(folders.createdAt));

  // 2. Fetch files
  const folderFiles = await db
    .select()
    .from(files)
    .where(folderId ? eq(files.folderId, folderId) : isNull(files.folderId))
    .orderBy(desc(files.createdAt));

  return { folders: subFolders, files: folderFiles };
};

// Helper: Find all recursive descendant folder IDs to prevent circular loops
export const getDescendantFolderIds = async (parentFolderIds: string[]): Promise<string[]> => {
  if (parentFolderIds.length === 0) return [];
  const all = await db.select().from(folders);
  const descendants = new Set<string>();

  const findChildren = (pIds: string[]) => {
    const children = all.filter((f) => f.parentId && pIds.includes(f.parentId));
    if (children.length === 0) return;
    const nextPIds: string[] = [];
    for (const child of children) {
      if (!descendants.has(child.id)) {
        descendants.add(child.id);
        nextPIds.push(child.id);
      }
    }
    if (nextPIds.length > 0) findChildren(nextPIds);
  };

  findChildren(parentFolderIds);
  return Array.from(descendants);
};

// ==========================================
// FILE OPERATIONS
// ==========================================

// Call this immediately when the user picks a file (Optimistic UI)
export const insertLocalFile = async (
  name: string,
  folderId: string | null,
  mimeType: string,
  size: number
) => {
  const newId = Crypto.randomUUID();
  const now = new Date();

  await db.insert(files).values({
    id: newId,
    name,
    folderId,
    mimeType,
    size,
    isSynced: false, // Explicitly false until Telegram responds
    telegramFileId: null,
    telegramMessageId: null,
    localCacheUri: null,
    createdAt: now,
    updatedAt: now,
  });

  return newId;
};

// Roll back file creation if Telegram upload fails
export const removeLocalFile = async (fileId: string) => {
  await db.delete(files).where(eq(files.id, fileId));
};

// Call this after the fetch request to Telegram's Bot API succeeds
export const markFileAsSynced = async (
  fileId: string,
  telegramFileId: string,
  telegramMessageId?: number
) => {
  await db
    .update(files)
    .set({
      telegramFileId,
      telegramMessageId: telegramMessageId ?? null,
      isSynced: true,
      updatedAt: new Date(),
    })
    .where(eq(files.id, fileId));
};

// Call this when a user downloads a file to view it, so it opens instantly next time
export const updateLocalCacheUri = async (fileId: string, localUri: string) => {
  await db
    .update(files)
    .set({
      localCacheUri: localUri,
      updatedAt: new Date(),
    })
    .where(eq(files.id, fileId));
};

export const deleteFile = async (fileId: string) => {
  await deleteItems([], [fileId]);
};

// ==========================================
// RENAME, MOVE, AND DELETE OPERATIONS
// ==========================================

export const renameItem = async (id: string, newName: string, isFolder: boolean) => {
  const now = new Date();
  if (isFolder) {
    await db.update(folders).set({ name: newName, updatedAt: now }).where(eq(folders.id, id));
  } else {
    await db.update(files).set({ name: newName, updatedAt: now }).where(eq(files.id, id));
  }
};

export const deleteItems = async (folderIds: string[], fileIds: string[]) => {
  // 1. Gather all files to be deleted (direct + inside cascaded folders)
  const allFolderIdsToDelete = [...folderIds];
  if (folderIds.length > 0) {
    const childFolderIds = await getDescendantFolderIds(folderIds);
    allFolderIdsToDelete.push(...childFolderIds);
  }

  // Find all affected files to clean up Telegram messages & local cache
  const filesToDelete: any[] = [];
  if (fileIds.length > 0) {
    const directFiles = await db.select().from(files).where(inArray(files.id, fileIds));
    filesToDelete.push(...directFiles);
  }
  if (allFolderIdsToDelete.length > 0) {
    const nestedFiles = await db.select().from(files).where(inArray(files.folderId, allFolderIdsToDelete));
    filesToDelete.push(...nestedFiles);
  }

  // Clean up Telegram messages and cached files
  for (const f of filesToDelete) {
    if (f.telegramMessageId) {
      deleteTelegramMessage(f.telegramMessageId).catch(() => {});
    }
    if (f.localCacheUri) {
      try {
        const fileRef = new File(f.localCacheUri);
        if (fileRef.exists) fileRef.delete();
      } catch (_) {}
    }
    // Also clean up ID-based cached file in Paths.cache
    try {
      const safeName = f.name.replace(/ /g, '_');
      const cachedFile = new File(Paths.cache, `${f.id}_${safeName}`);
      if (cachedFile.exists) cachedFile.delete();
    } catch (_) {}
  }

  // 2. Delete database records (Foreign key cascade handles children)
  if (folderIds.length > 0) {
    await db.delete(folders).where(inArray(folders.id, folderIds));
  }
  if (fileIds.length > 0) {
    await db.delete(files).where(inArray(files.id, fileIds));
  }
};

export const moveItems = async (folderIds: string[], fileIds: string[], targetFolderId: string | null) => {
  const now = new Date();
  if (folderIds.length > 0) {
    await db.update(folders).set({ parentId: targetFolderId, updatedAt: now }).where(inArray(folders.id, folderIds));
  }
  if (fileIds.length > 0) {
    await db.update(files).set({ folderId: targetFolderId, updatedAt: now }).where(inArray(files.id, fileIds));
  }
};

// We need this to show a list of destination folders when moving items
export const getAllFolders = async () => {
  return await db.select().from(folders).orderBy(folders.name);
};

export const searchVault = async (query: string) => {
  const searchTerm = `%${query}%`;
  
  const matchedFolders = await db.select().from(folders).where(like(folders.name, searchTerm)).orderBy(desc(folders.createdAt));
  const matchedFiles = await db.select().from(files).where(like(files.name, searchTerm)).orderBy(desc(files.createdAt));
  
  return { folders: matchedFolders, files: matchedFiles };
};

export const getVaultStats = async () => {
  const allFiles = await db.select().from(files);
  const allFolders = await db.select().from(folders);
  const totalSizeBytes = allFiles.reduce((acc, f) => acc + (f.size || 0), 0);
  return {
    totalFiles: allFiles.length,
    totalFolders: allFolders.length,
    totalSizeBytes,
  };
};

export const initializeDatabase = async () => {
  try {
    await sqliteDb.execAsync(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS folders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        parent_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (parent_id) REFERENCES folders(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        folder_id TEXT,
        mime_type TEXT NOT NULL,
        size INTEGER NOT NULL,
        telegram_file_id TEXT,
        telegram_message_id INTEGER,
        is_synced INTEGER DEFAULT 0 NOT NULL,
        local_cache_uri TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE CASCADE
      );
    `);

    // Defensive migration for existing installations
    try {
      await sqliteDb.execAsync(`ALTER TABLE files ADD COLUMN telegram_message_id INTEGER;`);
    } catch (_) {
      // Column already exists
    }

    console.log("✅ Local SQLite Database Initialized!");
  } catch (error) {
    console.error("❌ Error initializing database:", error);
  }
};