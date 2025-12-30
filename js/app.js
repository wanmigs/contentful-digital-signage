/**
 * Digital Signage Application
 * Fetches and displays content from Contentful CMS
 */

const IMAGE_DURATION = 5000; // 5 seconds for images
const POLL_INTERVAL = 30000; // Check for new content every 30 seconds
const TRANSITION_DURATION = 300; // Transition duration in ms

let imageTimer = null;
let pollTimer = null;

// Preload cache
const preloadedImages = new Map();
const preloadedVideos = new Map();

/**
 * Preload an image
 */
function preloadImage(url) {
  if (!url || preloadedImages.has(url)) return Promise.resolve();

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      preloadedImages.set(url, true);
      resolve();
    };
    img.onerror = resolve;
    img.src = url;
  });
}

/**
 * Preload a video
 */
function preloadVideo(url) {
  if (!url || preloadedVideos.has(url)) return Promise.resolve();

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.oncanplaythrough = () => {
      preloadedVideos.set(url, true);
      resolve();
    };
    video.onerror = resolve;
    video.src = url;
    video.load();
  });
}

/**
 * Preload next asset
 */
function preloadNext(assets, currentIndex) {
  if (assets.length <= 1) return;

  const nextIndex = (currentIndex + 1) % assets.length;
  const nextAsset = assets[nextIndex];
  const url = nextAsset?.asset?.url;
  const contentType = nextAsset?.asset?.contentType || '';

  if (contentType.startsWith('image/')) {
    preloadImage(url);
  } else if (contentType.startsWith('video/')) {
    preloadVideo(url);
  }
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
      if (this.assets.length > 1 && !this.transitioning) {
        this.transition(() => {
          this.currentIndex = (this.currentIndex + 1) % this.assets.length;
        });
      }
    },

    prevAsset() {
      if (this.assets.length > 1 && !this.transitioning) {
        this.transition(() => {
          this.currentIndex =
            (this.currentIndex - 1 + this.assets.length) % this.assets.length;
        });
      }
    },

    transition(callback) {
      this.transitioning = true;

      // Wait for fade out, then change, then fade in
      setTimeout(() => {
        callback();
        preloadNext(this.assets, this.currentIndex);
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

          if (this.currentIndex >= this.assets.length) {
            this.currentIndex = 0;
          }

          preloadNext(this.assets, this.currentIndex);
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

      // Preload first asset and next
      const firstUrl = assets[0]?.asset?.url;
      const firstType = assets[0]?.asset?.contentType || '';

      if (firstType.startsWith('image/')) {
        await preloadImage(firstUrl);
      }

      preloadNext(assets, 0);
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
