// ==UserScript==
// @name         Bannergress Regional Base Map
// @namespace    https://github.com/felixonmars/userscripts
// @version      1.1
// @description  Replace Bannergress banner maps with Gaode tiles for China banners and Google Maps tiles elsewhere.
// @match        https://bannergress.com/*
// @homepageURL  https://github.com/felixonmars/userscripts
// @supportURL   https://github.com/felixonmars/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/felixonmars/userscripts/main/bannergress-regional-base-map.user.js
// @downloadURL  https://raw.githubusercontent.com/felixonmars/userscripts/main/bannergress-regional-base-map.user.js
// @license      MIT
// @run-at       document-start
// @grant        unsafeWindow
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const page = typeof unsafeWindow === 'object' ? unsafeWindow : window;
  const API_ORIGIN = 'https://api.bannergress.com';
  const BANNER_PATH = /^\/banner\/([^/]+)\/?$/;
  const API_BANNER_PATH = /^\/bnrs\/([^/]+)$/;
  const OSM_HOST = '.tile.openstreetmap.org';

  const providers = {
    gaode: {
      attribution: '<a href="https://www.amap.com/" rel="noopener noreferrer">Gaode Maps</a>',
      url: ({ x, y, z }) => {
        const subdomain = ((Number(x) + Number(y)) % 4) + 1;
        return `https://wprd0${subdomain}.is.autonavi.com/appmaptile?style=7&x=${x}&y=${y}&z=${z}&lang=zh_cn`;
      },
    },
    google: {
      attribution: '<a href="https://www.google.com/maps" rel="noopener noreferrer">Google Maps</a>',
      url: ({ x, y, z }) => {
        const subdomain = (Number(x) + Number(y)) % 4;
        const scale = page.devicePixelRatio > 1 ? '&scale=2' : '';
        return `https://mt${subdomain}.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}${scale}`;
      },
    },
  };

  let currentBannerId = null;
  let currentProvider = 'google';
  let routeRun = 0;
  let scanTimer;
  let leafletPatched = false;
  const bannerProviders = new Map();
  const maps = new Set();

  const decodePathPart = value => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };

  const isChinaBanner = banner => {
    const address = String(banner?.formattedAddress || '').trim();
    if (/^China$/i.test(address) || /,\s*China$/i.test(address)) {
      return true;
    }

    const country = banner?.country || banner?.place?.country || banner?.startPlace?.country;
    return country?.shortName === 'CN' ||
      country?.id === 'china-fbe3' ||
      banner?.countryCode === 'CN' ||
      banner?.countryShortName === 'CN';
  };

  const wgsToGcj = ({ lat, lng }) => {
    if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) {
      return null;
    }

    const x = lng - 105;
    const y = lat - 35;
    const sin = Math.sin;
    const pi = Math.PI;
    let dLat = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    let dLng = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    dLat += (40 * sin(6 * x * pi) + 40 * sin(2 * x * pi) + 40 * sin(y * pi) +
      80 * sin(y / 3 * pi) + 320 * sin(y / 12 * pi) + 640 * sin(y / 30 * pi)) / 3;
    dLng += (40 * sin(6 * x * pi) + 40 * sin(2 * x * pi) + 40 * sin(x * pi) +
      80 * sin(x / 3 * pi) + 300 * sin(x / 12 * pi) + 600 * sin(x / 30 * pi)) / 3;

    const a = 6378245;
    const ee = 0.00669342162296594323;
    const radLat = lat / 180 * pi;
    const magic = 1 - ee * sin(radLat) * sin(radLat);
    const sqrtMagic = Math.sqrt(magic);

    return {
      lat: lat + dLat * 180 / (a * (1 - ee) / (magic * sqrtMagic) * pi),
      lng: lng + dLng * 180 / (a / sqrtMagic * Math.cos(radLat) * pi),
    };
  };

  const fixChinaOffset = (layer, center) => {
    if (currentProvider !== 'gaode' || !String(layer._url || '').includes(OSM_HOST)) {
      return center;
    }

    const gcj = wgsToGcj(center);
    return gcj && page.L?.latLng ? page.L.latLng(gcj.lat, gcj.lng) : center;
  };

  const refreshLeaflet = () => {
    const L = page.L;
    if (!leafletPatched || !L?.TileLayer) {
      return;
    }

    for (const map of maps) {
      try {
        map._resetView?.(map.getCenter(), map.getZoom(), true);
        map.eachLayer(layer => {
          if (layer instanceof L.TileLayer && String(layer._url || '').includes(OSM_HOST)) {
            layer.redraw();
          }
        });
      } catch {
        // The map can disappear during SPA navigation.
      }
    }
  };

  const useProvider = provider => {
    const changed = currentProvider !== provider;
    currentProvider = provider;
    if (changed) {
      refreshLeaflet();
    }
    scheduleScan();
  };

  const patchLeaflet = () => {
    const L = page.L;
    if (leafletPatched || !L?.TileLayer?.prototype || !L.GridLayer?.prototype || !L.Map?.addInitHook) {
      return leafletPatched;
    }

    leafletPatched = true;
    const getTiledPixelBounds = L.TileLayer.prototype._getTiledPixelBounds ||
      L.GridLayer.prototype._getTiledPixelBounds;
    const setZoomTransform = L.TileLayer.prototype._setZoomTransform ||
      L.GridLayer.prototype._setZoomTransform;

    L.TileLayer.prototype._getTiledPixelBounds = function (center) {
      return getTiledPixelBounds.call(this, fixChinaOffset(this, center));
    };
    L.TileLayer.prototype._setZoomTransform = function (level, center, zoom) {
      return setZoomTransform.call(this, level, fixChinaOffset(this, center), zoom);
    };
    L.Map.addInitHook(function () {
      maps.add(this);
      this.once('unload', () => maps.delete(this));
    });

    refreshLeaflet();
    scheduleScan();
    return true;
  };

  const watchLeaflet = () => {
    if (patchLeaflet()) {
      return;
    }

    try {
      let pendingL = page.L;
      Object.defineProperty(page, 'L', {
        configurable: true,
        get: () => pendingL,
        set: value => {
          pendingL = value;
          Object.defineProperty(page, 'L', { configurable: true, writable: true, value });
          patchLeaflet();
        },
      });
    } catch {
      // Fall back to polling when the page owns a non-configurable L property.
    }

    const timer = page.setInterval(() => {
      if (patchLeaflet()) {
        page.clearInterval(timer);
      }
    }, 50);
    page.setTimeout(() => page.clearInterval(timer), 10000);
  };

  const rewriteTileUrl = value => {
    if (!BANNER_PATH.test(page.location.pathname)) {
      return value;
    }

    let url;
    try {
      url = new URL(value, page.location.href);
    } catch {
      return value;
    }

    let x;
    let y;
    let z;

    if (url.hostname.endsWith(OSM_HOST)) {
      const match = url.pathname.match(/^\/(\d+)\/(\d+)\/(\d+)\.png$/);
      if (match) {
        z = match[1];
        x = match[2];
        y = match[3];
      }
    } else {
      const googleTile = /^mt\d+\.google\.com$/.test(url.hostname) && url.pathname === '/vt';
      const gaodeTile = /^(?:wprd|webrd|webst)0\d+\.is\.autonavi\.com$/.test(url.hostname) &&
        url.pathname === '/appmaptile';
      if (!googleTile && !gaodeTile) {
        return value;
      }

      x = url.searchParams.get('x');
      y = url.searchParams.get('y');
      z = url.searchParams.get('z');
    }

    return x && y && z ? providers[currentProvider].url({ x, y, z }) : value;
  };

  const scanTiles = () => {
    if (!document.documentElement || !BANNER_PATH.test(page.location.pathname)) {
      return;
    }

    for (const tile of document.querySelectorAll('img.leaflet-tile')) {
      const next = rewriteTileUrl(tile.src);
      if (next !== tile.src) {
        tile.src = next;
      }
    }

    document.documentElement.dataset.bannergressBaseMapProvider = currentProvider;
    for (const control of document.querySelectorAll('.leaflet-control-attribution')) {
      const prefix = control.querySelector('a[href*="leafletjs.com"]')?.outerHTML || '';
      const separator = prefix ? ' | ' : '';
      const html = `${prefix}${separator}© ${providers[currentProvider].attribution}`;
      if (control.innerHTML !== html) {
        control.innerHTML = html;
      }
    }
  };

  const scheduleScan = () => {
    page.clearTimeout(scanTimer);
    scanTimer = page.setTimeout(scanTiles, 0);
  };

  const rememberBanner = (banner, requestedId) => {
    const bannerId = requestedId || banner?.requestedId || banner?.id;
    if (!bannerId) {
      return;
    }

    const provider = isChinaBanner(banner) ? 'gaode' : 'google';
    bannerProviders.set(bannerId, provider);

    if (bannerId === currentBannerId || banner?.id === currentBannerId) {
      useProvider(provider);
    }
  };

  const fetchBannerProvider = async (bannerId, run) => {
    const cachedProvider = bannerProviders.get(bannerId);
    if (cachedProvider) {
      useProvider(cachedProvider);
      return;
    }

    try {
      const url = `${API_ORIGIN}/bnrs/${encodeURIComponent(bannerId)}`;
      const response = await page.fetch(url, {
        headers: { Accept: 'application/json' },
        mode: 'cors',
      });

      if (run !== routeRun || !response.ok) {
        return;
      }

      rememberBanner(await response.json(), bannerId);
    } catch {
      // Keep the Google default when Bannergress metadata cannot be loaded.
    }
  };

  const syncRoute = () => {
    routeRun += 1;
    const match = page.location.pathname.match(BANNER_PATH);

    if (!match) {
      currentBannerId = null;
      useProvider('google');
      return;
    }

    const bannerId = decodePathPart(match[1]);
    if (currentBannerId !== bannerId) {
      currentBannerId = bannerId;
      useProvider(bannerProviders.get(bannerId) || 'google');
    } else {
      scheduleScan();
    }

    fetchBannerProvider(bannerId, routeRun);
  };

  watchLeaflet();

  for (let prototype = page.HTMLImageElement?.prototype; prototype; prototype = Object.getPrototypeOf(prototype)) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'src');
    if (descriptor?.get && descriptor?.set) {
      Object.defineProperty(page.HTMLImageElement.prototype, 'src', {
        configurable: true,
        enumerable: descriptor.enumerable,
        get: descriptor.get,
        set(value) {
          return descriptor.set.call(this, rewriteTileUrl(String(value)));
        },
      });
      break;
    }
  }

  const setAttribute = page.Element.prototype.setAttribute;
  page.Element.prototype.setAttribute = function (name, value) {
    if (String(name).toLowerCase() === 'src' && this instanceof page.HTMLImageElement) {
      value = rewriteTileUrl(String(value));
    }

    return setAttribute.call(this, name, value);
  };

  if (typeof page.fetch === 'function') {
    const fetch = page.fetch;
    page.fetch = function (input, init) {
      const value = typeof input === 'string' || input instanceof URL ? input.toString() : input?.url;
      let requestedId;
      try {
        const url = new URL(value, page.location.href);
        const match = url.origin === API_ORIGIN && url.pathname.match(API_BANNER_PATH);
        requestedId = match && decodePathPart(match[1]);
      } catch {
        requestedId = null;
      }

      const response = fetch.call(this, input, init);

      if (requestedId) {
        response.then(result => {
          if (result.ok) {
            result.clone().json().then(banner => rememberBanner(banner, requestedId)).catch(() => {});
          }
        }).catch(() => {});
      }

      return response;
    };
  }

  const startObserver = () => {
    new MutationObserver(scheduleScan).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['src'],
      childList: true,
      subtree: true,
    });

    scheduleScan();
  };

  for (const method of ['pushState', 'replaceState']) {
    const original = page.history[method];
    page.history[method] = function (...args) {
      const result = original.apply(this, args);
      page.queueMicrotask(syncRoute);
      return result;
    };
  }

  page.addEventListener('popstate', syncRoute);
  page.addEventListener('hashchange', syncRoute);

  if (document.documentElement) {
    startObserver();
  } else {
    page.addEventListener('DOMContentLoaded', startObserver, { once: true });
  }

  syncRoute();
})();
