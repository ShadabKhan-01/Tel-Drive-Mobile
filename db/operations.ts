// db/operations.ts
import { desc, eq, inArray, isNull, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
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

export const deleteFolder = async (folderId: string) => {
  // Note: For a production app, you'd want a recursive deletion here to delete 
  // all nested files and subfolders. For this MVP, we delete the specific folder.
  await db.delete(folders).where(eq(folders.id, folderId));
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
    localCacheUri: null,
    createdAt: now,
    updatedAt: now,
  });

  return newId;
};

// Call this after the fetch request to Telegram's Bot API succeeds
export const markFileAsSynced = async (fileId: string, telegramFileId: string) => {
  await db
    .update(files)
    .set({
      telegramFileId,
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
  await db.delete(files).where(eq(files.id, fileId));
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
  // Because we set ON DELETE CASCADE in the schema, deleting a folder 
  // automatically deletes all files and subfolders inside it instantly!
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
  const searchTerm = `%${query}%`; // The % symbols act as wildcards for partial matches
  
  const matchedFolders = await db.select().from(folders).where(like(folders.name, searchTerm)).orderBy(desc(folders.createdAt));
  const matchedFiles = await db.select().from(files).where(like(files.name, searchTerm)).orderBy(desc(files.createdAt));
  
  return { folders: matchedFolders, files: matchedFiles };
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
        is_synced INTEGER DEFAULT 0 NOT NULL,
        local_cache_uri TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE CASCADE
      );
    `);
    console.log("✅ Local SQLite Database Initialized!");
  } catch (error) {
    console.error("❌ Error initializing database:", error);
  }
};