# Digital Signage

A lightweight digital signage application that displays images and videos from Contentful CMS with offline support via IndexedDB.

## Features

- **Image & Video Slideshow** - Automatically cycles through media assets
- **Smart Timing** - Images display for 5 seconds, videos play until completion
- **Smooth Transitions** - Fade transitions between slides
- **IndexedDB Caching** - Downloads and stores media locally for instant playback
- **Offline Support** - Works without internet once assets are cached
- **Auto-refresh** - Polls Contentful every 30 seconds for new content
- **Responsive** - Fullscreen display that works on any screen size

## Tech Stack

- **Alpine.js** - Reactive UI framework
- **Contentful** - Headless CMS for content management
- **IndexedDB** - Local storage for media files
- Custom Contentful client in [`js/contentful.js`](js/contentful.js)
- Custom storage module in [`js/storage.js`](js/storage.js)

## Setup

### 1. Contentful Configuration

Create a content type in Contentful:

**Content Type:** `assets`

| Field | Type        | Description         |
| ----- | ----------- | ------------------- |
| asset | Media       | Image or video file |

### 2. Update Credentials

Edit `js/contentful.js` with your Contentful credentials:

```javascript
const CONTENTFUL_CONFIG = {
  spaceId: 'YOUR_SPACE_ID',
  accessToken: 'YOUR_ACCESS_TOKEN',
  environment: 'master',
};
```

Find these in Contentful under **Settings → API Keys**.

### 3. Deploy

Deploy to GitHub Pages or any static hosting:

```bash
git add .
git commit -m "Initial commit"
git push origin main
```

Enable GitHub Pages in repository settings.

## Configuration

Edit `js/app.js` to customize timing:

```javascript
const IMAGE_DURATION = 5000;    // Image display time (ms)
const POLL_INTERVAL = 30000;    // Content refresh interval (ms)
const TRANSITION_DURATION = 300; // Fade transition time (ms)
```

## How It Works

### IndexedDB Storage

The app uses IndexedDB to store media files locally:

1. **First Load** - Fetches asset metadata from Contentful
2. **Background Caching** - Downloads all media files to IndexedDB
3. **Playback** - Serves media from local blob URLs (instant load)
4. **Updates** - Detects new content and caches new assets
5. **Cleanup** - Removes old assets when content changes

### Storage Module (`js/storage.js`)

```javascript
// Initialize database
await Storage.initDB();

// Cache an asset
await Storage.cacheAsset(id, url, contentType);

// Get blob URL for playback
const blobUrl = await Storage.getBlobUrl(id);

// Cache all assets with progress
await Storage.cacheAllAssets(assets, (cached, total) => {
  console.log(`${cached}/${total} cached`);
});
```

## Manual Refresh

Trigger a content refresh from the browser console:

```javascript
refreshSignage();     // Refresh current tab
broadcastRefresh();   // Refresh all open tabs
```

## Browser Support

- Chrome 24+
- Firefox 16+
- Safari 10+
- Edge 12+

Requires IndexedDB and Blob URL support.

## License

MIT
