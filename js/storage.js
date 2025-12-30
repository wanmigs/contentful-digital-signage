/**
 * IndexedDB Storage for Digital Signage
 * Stores media files as blobs for offline playback
 */

const DB_NAME = 'digital-signage-db';
const DB_VERSION = 1;
const STORE_ASSETS = 'assets';
const STORE_METADATA = 'metadata';

let db = null;

/**
 * Initialize IndexedDB
 */
function initDB() {
  return new Promise((resolve, reject) => {
    if (db) {
      resolve(db);
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = event.target.result;

      // Store for media blobs
      if (!database.objectStoreNames.contains(STORE_ASSETS)) {
        database.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
      }

      // Store for metadata (asset list from Contentful)
      if (!database.objectStoreNames.contains(STORE_METADATA)) {
        database.createObjectStore(STORE_METADATA, { keyPath: 'key' });
      }
    };
  });
}

/**
 * Get a blob from IndexedDB
 */
async function getBlob(id) {
  const database = await initDB();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_ASSETS, 'readonly');
    const store = transaction.objectStore(STORE_ASSETS);
    const request = store.get(id);

    request.onsuccess = () => resolve(request.result?.blob || null);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Save a blob to IndexedDB
 */
async function saveBlob(id, blob, url, contentType) {
  const database = await initDB();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_ASSETS, 'readwrite');
    const store = transaction.objectStore(STORE_ASSETS);
    const request = store.put({
      id,
      blob,
      url,
      contentType,
      timestamp: Date.now(),
    });

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Delete a blob from IndexedDB
 */
async function deleteBlob(id) {
  const database = await initDB();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_ASSETS, 'readwrite');
    const store = transaction.objectStore(STORE_ASSETS);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get all stored asset IDs
 */
async function getAllStoredIds() {
  const database = await initDB();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_ASSETS, 'readonly');
    const store = transaction.objectStore(STORE_ASSETS);
    const request = store.getAllKeys();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Save metadata to IndexedDB
 */
async function saveMetadata(key, data) {
  const database = await initDB();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_METADATA, 'readwrite');
    const store = transaction.objectStore(STORE_METADATA);
    const request = store.put({ key, data, timestamp: Date.now() });

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get metadata from IndexedDB
 */
async function getMetadata(key) {
  const database = await initDB();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_METADATA, 'readonly');
    const store = transaction.objectStore(STORE_METADATA);
    const request = store.get(key);

    request.onsuccess = () => resolve(request.result?.data || null);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Download and cache a media file
 */
async function cacheAsset(id, url, contentType) {
  try {
    // Check if already cached
    const existing = await getBlob(id);
    if (existing) {
      return true;
    }

    // Download the file
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);

    const blob = await response.blob();
    await saveBlob(id, blob, url, contentType);

    console.log(`Cached: ${id}`);
    return true;
  } catch (error) {
    console.warn(`Failed to cache ${id}:`, error.message);
    return false;
  }
}

/**
 * Get blob URL for an asset (from cache or create object URL)
 */
async function getBlobUrl(id) {
  const blob = await getBlob(id);
  if (blob) {
    return URL.createObjectURL(blob);
  }
  return null;
}

/**
 * Clean up unused assets from cache
 */
async function cleanupCache(activeIds) {
  const storedIds = await getAllStoredIds();
  const activeSet = new Set(activeIds);

  for (const id of storedIds) {
    if (!activeSet.has(id)) {
      await deleteBlob(id);
      console.log(`Removed from cache: ${id}`);
    }
  }
}

/**
 * Cache all assets from a list
 */
async function cacheAllAssets(assets, onProgress) {
  const total = assets.length;
  let cached = 0;

  for (const asset of assets) {
    const id = asset.id;
    const url = asset.asset?.url;
    const contentType = asset.asset?.contentType;

    if (url) {
      await cacheAsset(id, url, contentType);
      cached++;
      if (onProgress) onProgress(cached, total);
    }
  }

  // Clean up old assets not in the current list
  const activeIds = assets.map((a) => a.id);
  await cleanupCache(activeIds);

  return cached;
}

// Export functions
window.Storage = {
  initDB,
  getBlob,
  saveBlob,
  deleteBlob,
  getBlobUrl,
  cacheAsset,
  cacheAllAssets,
  saveMetadata,
  getMetadata,
  cleanupCache,
};
