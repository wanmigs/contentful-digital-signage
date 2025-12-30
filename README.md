# Digital Signage

A lightweight digital signage application that displays images and videos from Contentful CMS.

## Features

- **Image & Video Slideshow** - Automatically cycles through media assets
- **Smart Timing** - Images display for 5 seconds, videos play until completion
- **Auto-refresh** - Polls Contentful every 30 seconds for new content
- **Responsive** - Fullscreen display that works on any screen size

## Tech Stack

- **Alpine.js** - Reactive UI framework
- **Contentful** - Headless CMS for content management
- Custom Contentful client implementation in [`js/contentful.js`](js/contentful.js)

## Setup

### 1. Contentful Configuration

Create a content type in Contentful:

**Content Type:** `assets`

| Field  | Type  | Description            |
| ------ | ----- | ---------------------- |
| asset  | Media | Image or video file    |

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
const IMAGE_DURATION = 5000;  // Image display time (ms)
const POLL_INTERVAL = 30000;  // Content refresh interval (ms)
```

## Manual Refresh

Trigger a content refresh from the browser console:

```javascript
refreshSignage()      // Refresh current tab
broadcastRefresh()    // Refresh all open tabs
```

## License

MIT

