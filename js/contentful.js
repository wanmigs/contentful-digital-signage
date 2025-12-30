/**
 * Contentful Configuration and Client Setup
 */

const CONTENTFUL_CONFIG = {
  spaceId: 'i6t9kh2jhuou',
  accessToken: 'FJP6u0L7i5q9_uhEP9QZjXHhQ9otJR6EoTnxNKCDvvg',
  environment: 'master',
};

const CONTENTFUL_BASE_URL = `https://cdn.contentful.com/spaces/${CONTENTFUL_CONFIG.spaceId}/environments/${CONTENTFUL_CONFIG.environment}`;

/**
 * Fetch entries from Contentful
 */
async function getEntries(contentType, options = {}) {
  const params = new URLSearchParams({
    access_token: CONTENTFUL_CONFIG.accessToken,
    content_type: contentType,
    ...options,
  });

  const response = await fetch(`${CONTENTFUL_BASE_URL}/entries?${params}`);

  if (!response.ok) {
    throw new Error(`Contentful API error: ${response.status}`);
  }

  const data = await response.json();
  return parseEntries(data);
}

/**
 * Parse Contentful response and resolve linked assets
 */
function parseEntries(response) {
  const { items, includes } = response;
  const assets = includes?.Asset || [];

  const assetMap = new Map();
  assets.forEach((asset) => {
    assetMap.set(asset.sys.id, {
      url: asset.fields.file?.url ? `https:${asset.fields.file.url}` : null,
      title: asset.fields.title,
      description: asset.fields.description,
      contentType: asset.fields.file?.contentType,
    });
  });

  return items.map((item) => {
    const fields = { ...item.fields };

    Object.keys(fields).forEach((key) => {
      const value = fields[key];

      if (value?.sys?.linkType === 'Asset') {
        fields[key] = assetMap.get(value.sys.id) || null;
      }

      if (Array.isArray(value)) {
        fields[key] = value.map((v) => {
          if (v?.sys?.linkType === 'Asset') {
            return assetMap.get(v.sys.id) || null;
          }
          return v;
        });
      }
    });

    return {
      id: item.sys.id,
      ...fields,
    };
  });
}

window.Contentful = { getEntries };
