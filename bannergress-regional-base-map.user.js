// ==UserScript==
// @name         Bannergress Regional Base Map
// @namespace    https://github.com/felixonmars/userscripts
// @version      1.0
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
  const bannerProviders = new Map();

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
      currentProvider = provider;
      scheduleScan();
    }
  };

  const fetchBannerProvider = async (bannerId, run) => {
    const cachedProvider = bannerProviders.get(bannerId);
    if (cachedProvider) {
      currentProvider = cachedProvider;
      scheduleScan();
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
      currentProvider = 'google';
      scheduleScan();
      return;
    }

    const bannerId = decodePathPart(match[1]);
    if (currentBannerId !== bannerId) {
      currentBannerId = bannerId;
      currentProvider = bannerProviders.get(bannerId) || 'google';
    }

    scheduleScan();
    fetchBannerProvider(bannerId, routeRun);
  };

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
