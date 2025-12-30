/**
 * Digital Signage Application
 * Fetches and displays content from Contentful CMS
 * Uses IndexedDB for offline media storage
 */

const IMAGE_DURATION = 5000; // 5 seconds for images
const POLL_INTERVAL = 30000; // Check for new content every 30 seconds
const TRANSITION_DURATION = 300; // Transition duration in ms

let imageTimer = null;
let pollTimer = null;

// Blob URL cache (in-memory for current session)
const blobUrlCache = new Map();

/**
 * Get or create blob URL for an asset
 */
async function getAssetUrl(asset) {
  const id = asset.id;
  const originalUrl = asset.asset?.url;

  // Return cached blob URL if available
  if (blobUrlCache.has(id)) {
    return blobUrlCache.get(id);
  }

  // Try to get from IndexedDB
  try {
    const blobUrl = await Storage.getBlobUrl(id);
    if (blobUrl) {
      blobUrlCache.set(id, blobUrl);
      return blobUrl;
    }
  } catch (e) {
    console.warn('Failed to get blob URL:', e);
  }

  // Fallback to original URL
  return originalUrl;
}

/**
 * Revoke old blob URLs to free memory
 */
function revokeBlobUrl(id) {
  if (blobUrlCache.has(id)) {
    URL.revokeObjectURL(blobUrlCache.get(id));
    blobUrlCache.delete(id);
  }
}

/**
 * Preload asset into blob URL cache
 */
async function preloadAssetUrl(asset) {
  if (!asset || blobUrlCache.has(asset.id)) return;
  await getAssetUrl(asset);
}

// Alpine.js store for global state
document.addEventListener('alpine:init', () => {
  Alpine.store('signage', {
    assets: [],
    currentIndex: 0,
    loading: true,
    error: null,
    lastSync: null,
    transitioning: false,
    caching: false,
    cacheProgress: 0,
    currentBlobUrl: null,

    get currentAsset() {
      return this.assets[this.currentIndex] || null;
    },

    get isVideo() {
      const asset = this.currentAsset;
      if (!asset?.asset?.contentType) return false;
      return asset.asset.contentType.startsWith('video/');
    },

    get isImage() {
      const asset = this.currentAsset;
      if (!asset?.asset?.contentType) return false;
      return asset.asset.contentType.startsWith('image/');
    },

    async updateCurrentUrl() {
      if (this.currentAsset) {
        this.currentBlobUrl = await getAssetUrl(this.currentAsset);
      }
    },

    nextAsset() {
      if (this.assets.length > 1 && !this.transitioning) {
        this.transition(async () => {
          this.currentIndex = (this.currentIndex + 1) % this.assets.length;
          await this.updateCurrentUrl();
          this.preloadNext();
        });
      }
    },

    prevAsset() {
      if (this.assets.length > 1 && !this.transitioning) {
        this.transition(async () => {
          this.currentIndex =
            (this.currentIndex - 1 + this.assets.length) % this.assets.length;
          await this.updateCurrentUrl();
          this.preloadNext();
        });
      }
    },

    preloadNext() {
      if (this.assets.length <= 1) return;
      const nextIndex = (this.currentIndex + 1) % this.assets.length;
      preloadAssetUrl(this.assets[nextIndex]);
    },

    transition(callback) {
      this.transitioning = true;

      setTimeout(async () => {
        await callback();
        this.startSlideshow();

        setTimeout(() => {
          this.transitioning = false;
        }, TRANSITION_DURATION);
      }, TRANSITION_DURATION);
    },

    startSlideshow() {
      if (imageTimer) {
        clearTimeout(imageTimer);
        imageTimer = null;
      }

      if (this.isImage && this.assets.length > 1) {
        imageTimer = setTimeout(() => {
          this.nextAsset();
        }, IMAGE_DURATION);
      }
    },

    async refresh() {
      try {
        const assets = await Contentful.getEntries('assets');
        const newIds = assets
          .map((a) => a.id)
          .sort()
          .join(',');
        const oldIds = this.assets
          .map((a) => a.id)
          .sort()
          .join(',');

        if (newIds !== oldIds) {
          console.log('Content updated, refreshing assets...');
          this.assets = assets;

          // Save metadata
          await Storage.saveMetadata('assets', assets);

          // Cache new assets in background
          this.cacheAssetsInBackground(assets);

          if (this.currentIndex >= this.assets.length) {
            this.currentIndex = 0;
          }

          await this.updateCurrentUrl();
          this.preloadNext();
          this.startSlideshow();
        }

        this.lastSync = new Date();
      } catch (error) {
        console.warn('Failed to refresh assets:', error.message);
      }
    },

    async cacheAssetsInBackground(assets) {
      this.caching = true;
      this.cacheProgress = 0;

      await Storage.cacheAllAssets(assets, (cached, total) => {
        this.cacheProgress = Math.round((cached / total) * 100);
      });

      this.caching = false;
      console.log('All assets cached');
    },
  });
});

document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

async function initApp() {
  const store = Alpine.store('signage');

  try {
    // Initialize IndexedDB
    await Storage.initDB();

    // Try to load cached metadata first for faster startup
    const cachedAssets = await Storage.getMetadata('assets');

    let assets = null;

    // Try to fetch fresh assets
    try {
      assets = await Contentful.getEntries('assets');
      console.log('Assets from Contentful:', assets);

      // Save metadata for offline use
      await Storage.saveMetadata('assets', assets);
    } catch (fetchError) {
      console.warn('Failed to fetch from Contentful:', fetchError.message);

      // Use cached assets if available
      if (cachedAssets && cachedAssets.length > 0) {
        console.log('Using cached assets');
        assets = cachedAssets;
      } else {
        throw fetchError;
      }
    }

    if (assets && assets.length > 0) {
      store.assets = assets;

      // Get URL for first asset
      await store.updateCurrentUrl();

      // Preload next asset
      store.preloadNext();

      // Cache all assets in background
      store.cacheAssetsInBackground(assets);
    }

    store.loading = false;
    store.lastSync = new Date();

    if (store.assets.length > 0) {
      store.startSlideshow();
    }

    startPolling();
    setupWebhookListener();
  } catch (error) {
    store.loading = false;
    store.error = error.message;
  }
}

function startPolling() {
  pollTimer = setInterval(() => {
    Alpine.store('signage').refresh();
  }, POLL_INTERVAL);
}

function setupWebhookListener() {
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('contentful-webhook');
    channel.onmessage = (event) => {
      if (event.data?.type === 'content-update') {
        console.log('Webhook received, refreshing content...');
        Alpine.store('signage').refresh();
      }
    };
  }
}

window.refreshSignage = () => {
  Alpine.store('signage').refresh();
};

window.broadcastRefresh = () => {
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('contentful-webhook');
    channel.postMessage({ type: 'content-update' });
  }
  Alpine.store('signage').refresh();
};

// Clear blob URL cache on page unload
window.addEventListener('beforeunload', () => {
  blobUrlCache.forEach((url) => URL.revokeObjectURL(url));
  blobUrlCache.clear();
});
