/**
 * Digital Signage Application
 * Fetches and displays content from Contentful CMS
 */

const IMAGE_DURATION = 5000; // 5 seconds for images
const POLL_INTERVAL = 30000; // Check for new content every 30 seconds

let imageTimer = null;
let pollTimer = null;

// Alpine.js store for global state
document.addEventListener('alpine:init', () => {
  Alpine.store('signage', {
    assets: [],
    currentIndex: 0,
    loading: true,
    error: null,
    lastSync: null,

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

    nextAsset() {
      if (this.assets.length > 1) {
        this.currentIndex = (this.currentIndex + 1) % this.assets.length;
        this.startSlideshow();
      }
    },

    prevAsset() {
      if (this.assets.length > 1) {
        this.currentIndex =
          (this.currentIndex - 1 + this.assets.length) % this.assets.length;
        this.startSlideshow();
      }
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

          // Reset index if current is out of bounds
          if (this.currentIndex >= this.assets.length) {
            this.currentIndex = 0;
          }

          this.startSlideshow();
        }

        this.lastSync = new Date();
      } catch (error) {
        console.warn('Failed to refresh assets:', error.message);
      }
    },
  });
});

document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

async function initApp() {
  const store = Alpine.store('signage');

  try {
    const assets = await Contentful.getEntries('assets');
    console.log('Assets:', assets);
    if (assets.length > 0) {
      store.assets = assets;
    }
    store.loading = false;
    store.lastSync = new Date();

    if (store.assets.length > 0) {
      store.startSlideshow();
    }

    // Start polling for new content
    startPolling();

    // Listen for webhook trigger via BroadcastChannel (for same-origin tabs)
    setupWebhookListener();
  } catch (error) {
    store.loading = false;
    store.error = error.message;
  }
}

/**
 * Poll Contentful for new content periodically
 */
function startPolling() {
  pollTimer = setInterval(() => {
    Alpine.store('signage').refresh();
  }, POLL_INTERVAL);
}

/**
 * Listen for webhook notifications via BroadcastChannel
 * This allows a webhook handler to notify all open tabs
 */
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

/**
 * Manual refresh function (can be called from console or webhook handler)
 */
window.refreshSignage = () => {
  Alpine.store('signage').refresh();
};

/**
 * Trigger refresh across all tabs (call this from webhook handler)
 */
window.broadcastRefresh = () => {
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('contentful-webhook');
    channel.postMessage({ type: 'content-update' });
  }
  Alpine.store('signage').refresh();
};
