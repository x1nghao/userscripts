// ==UserScript==
// @name         Bannergress Regional Base Map
// @namespace    https://github.com/felixonmars/userscripts
// @version      1.2.6
// @description  Replace Bannergress and OpenBanners maps with Gaode tiles in mainland China and Google Maps tiles elsewhere.
// @match        https://bannergress.com/*
// @match        https://openbanners.org/*
// @match        https://www.openbanners.org/*
// @homepageURL  https://github.com/x1nghao/userscripts
// @supportURL   https://github.com/x1nghao/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/x1nghao/userscripts/main/bannergress-regional-base-map.user.js
// @downloadURL  https://raw.githubusercontent.com/x1nghao/userscripts/main/bannergress-regional-base-map.user.js
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      mt0.google.com
// @connect      mt1.google.com
// @connect      mt2.google.com
// @connect      mt3.google.com
// @connect      wprd01.is.autonavi.com
// @connect      wprd02.is.autonavi.com
// @connect      wprd03.is.autonavi.com
// @connect      wprd04.is.autonavi.com
// @connect      webst01.is.autonavi.com
// @connect      webst02.is.autonavi.com
// @connect      webst03.is.autonavi.com
// @connect      webst04.is.autonavi.com
// @license      MIT
// @run-at       document-start
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const page = typeof unsafeWindow === 'object' ? unsafeWindow : window;
  const API_ORIGIN = 'https://api.bannergress.com';
  const BANNER_PATH = /^\/banner\/([^/]+)\/?$/;
  const MAP_PATH = /^\/map\/?$/;
  const API_BANNER_PATH = /^\/bnrs\/([^/]+)$/;
  const OSM_HOST = '.tile.openstreetmap.org';
  const OPENBANNERS = /(^|\.)openbanners\.org$/i.test(page.location.hostname);
  const MAX_CACHED_TILES = 600;
  const TILE_RETRY_MS = 60000;

  // Natural Earth 1:110m, Douglas-Peucker simplified. Used only to pick the
  // tile provider for a map viewport, not for the banner country lookup.
  const CHINA_MAINLAND = [
    [80.25999, 42.349999], [80.18015, 42.920068], [80.866206, 43.180362],
    [79.966106, 44.917517], [82.458926, 45.53965], [83.180484, 47.330031],
    [85.16429, 47.000956], [85.768233, 48.455751], [87.751264, 49.297198],
    [88.013832, 48.599463], [90.280826, 47.693549], [90.970809, 46.888146],
    [90.585768, 45.719716], [90.94554, 45.286073], [95.306875, 44.241331],
    [96.349396, 42.725635], [100.845866, 42.663804], [104.964994, 41.59741],
    [109.243596, 42.519446], [111.829588, 43.743118], [111.348377, 44.457442],
    [111.873306, 45.102079], [113.463907, 44.808893], [117.421701, 46.672733],
    [119.66327, 46.69268], [118.064143, 48.06673], [115.742837, 47.726545],
    [115.485282, 48.135383], [116.678801, 49.888531], [117.879244, 49.510983],
    [119.288461, 50.142883], [120.7382, 51.96411], [120.177089, 52.753886],
    [122.245748, 53.431726], [125.946349, 52.792799], [127.6574, 49.76027],
    [129.397818, 49.4406], [130.582293, 48.729687], [130.98726, 47.79013],
    [135.026311, 48.47823], [133.09712, 45.14409], [131.02519, 44.96796],
    [131.144688, 42.92999], [130.633866, 42.903015], [130.64, 42.395024],
    [129.994267, 42.985387], [128.052215, 41.994285], [128.208433, 41.466772],
    [126.869083, 41.816569], [124.265625, 39.928493], [121.054554, 38.897471],
    [122.168595, 40.422443], [121.640359, 40.94639], [117.532702, 38.737636],
    [119.702802, 37.156389], [120.823457, 37.870428], [122.357937, 37.454484],
    [122.519995, 36.930614], [121.104164, 36.651329], [119.151208, 34.909859],
    [120.227525, 34.360332], [121.908146, 31.692174], [121.891919, 30.949352],
    [121.264257, 30.676267], [122.092114, 29.83252], [121.684439, 28.225513],
    [121.125661, 28.135673], [118.656871, 24.547391], [115.890735, 22.782873],
    [110.785466, 21.397144], [110.444039, 20.341033], [109.889861, 20.282457],
    [109.864488, 21.395051], [107.04342, 21.811899], [106.725403, 22.794268],
    [105.329209, 23.352063], [101.652018, 22.318199], [101.80312, 21.174367],
    [101.270026, 21.201652], [101.150033, 21.849984], [100.416538, 21.558839],
    [99.240899, 22.118314], [99.531992, 22.949039], [98.898749, 23.142722],
    [98.660262, 24.063286], [97.60472, 23.897405], [97.724609, 25.083637],
    [98.671838, 25.918703], [98.68269, 27.508812], [97.911988, 28.335945],
    [96.248833, 28.411031], [96.586591, 28.83098], [96.117679, 29.452802],
    [94.56599, 29.277438], [92.503119, 27.896876], [90.015829, 28.296439],
    [88.814248, 27.299316], [88.730326, 28.086865], [85.82332, 28.203576],
    [78.738894, 31.515906], [78.458446, 32.618164], [79.176129, 32.48378],
    [79.208892, 32.994395], [78.912269, 34.321936], [77.837451, 35.49401],
    [76.192848, 35.898403], [74.980002, 37.41999], [74.864816, 38.378846],
    [73.928852, 38.505815], [73.675379, 39.431237], [74.776862, 40.366425],
    [76.526368, 40.427946], [76.904484, 41.066486], [80.25999, 42.349999],
  ];
  const HAINAN = [
    [109.47521, 18.197701], [108.655208, 18.507682], [108.626217, 19.367888],
    [109.119056, 19.821039], [110.211599, 20.101254], [110.786551, 20.077534],
    [111.010051, 19.69593], [110.570647, 19.255879], [110.339188, 18.678395],
    [109.47521, 18.197701],
  ];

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

  const gmRequest = (() => {
    try {
      if (typeof GM_xmlhttpRequest === 'function') {
        return GM_xmlhttpRequest;
      }
      if (typeof GM === 'object' && typeof GM.xmlHttpRequest === 'function') {
        return GM.xmlHttpRequest.bind(GM);
      }
    } catch {
      // Fall back to direct image URLs when no userscript request API exists.
    }
    return null;
  })();

  let pageMode = 'other';
  let currentBannerId = null;
  let currentProvider = 'google';
  let routeRun = 0;
  let scanTimer;
  let leafletPatched = false;
  let nativeImageSrcSet = null;
  const bannerProviders = new Map();
  const maps = new Set();
  const imageTargets = new WeakMap();
  const tileCache = new Map();
  const tileFailures = new Map();

  const decodePathPart = value => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };

  const isOsmHost = hostname => hostname === 'tile.openstreetmap.org' ||
    hostname.endsWith(OSM_HOST);

  const isOsmUrl = value => {
    try {
      return isOsmHost(new URL(String(value), page.location.href).hostname);
    } catch {
      return false;
    }
  };

  const isOsmLayer = layer => {
    const url = String(layer?._url || '');
    return url.includes('tile.openstreetmap.org') || isOsmUrl(url);
  };

  const pointInRing = (lat, lng, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [lng1, lat1] = ring[i];
      const [lng2, lat2] = ring[j];
      const crosses = (lat1 > lat) !== (lat2 > lat) &&
        lng < (lng2 - lng1) * (lat - lat1) / (lat2 - lat1) + lng1;
      if (crosses) {
        inside = !inside;
      }
    }
    return inside;
  };

  const isMainlandChina = ({ lat, lng }) =>
    pointInRing(lat, lng, CHINA_MAINLAND) || pointInRing(lat, lng, HAINAN);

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
    if (!center || currentProvider !== 'gaode' || !isOsmLayer(layer)) {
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
          try {
            if (layer instanceof L.TileLayer && isOsmLayer(layer)) {
              layer.redraw();
            }
          } catch {
            // Ignore layers that disappear during SPA navigation.
          }
        });
      } catch {
        // The map can disappear during SPA navigation.
      }
    }
  };

  const useProvider = provider => {
    const next = providers[provider] ? provider : 'google';
    const changed = currentProvider !== next;
    currentProvider = next;
    if (changed) {
      refreshLeaflet();
    }
    scheduleScan();
  };

  const providerForPoint = (center, zoom = null) => {
    if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng)) {
      return 'google';
    }
    const usefulZoom = zoom === null || !Number.isFinite(zoom) || zoom >= 3;
    return usefulZoom && isMainlandChina(center) ? 'gaode' : 'google';
  };

  const mapCenterFromLocation = () => {
    try {
      const search = new URLSearchParams(page.location.search);
      const lat = Number(search.get('lat'));
      const lng = Number(search.get('lng'));
      const zoom = Number(search.get('zoom'));
      if (Number.isFinite(lat) && Number.isFinite(lng) && search.has('lat') && search.has('lng')) {
        return {
          center: { lat, lng },
          zoom: search.has('zoom') && Number.isFinite(zoom) ? zoom : null,
        };
      }

      const bounds = String(search.get('bounds') || '').split(',').map(Number);
      if (bounds.length === 4 && bounds.every(Number.isFinite)) {
        return {
          center: { lat: (bounds[0] + bounds[2]) / 2, lng: (bounds[1] + bounds[3]) / 2 },
          zoom: null,
        };
      }

      if (OPENBANNERS) {
        const state = JSON.parse(page.localStorage.getItem('openbanners.discoveryMap.state') || 'null');
        const viewport = state?.viewport;
        if (Number.isFinite(viewport?.center?.latitude) &&
          Number.isFinite(viewport?.center?.longitude) &&
          Number.isFinite(viewport?.zoom)) {
          return {
            center: { lat: viewport.center.latitude, lng: viewport.center.longitude },
            zoom: viewport.zoom,
          };
        }
      }
    } catch {
      // Use the Leaflet map center once it is ready.
    }
    return null;
  };

  const syncMapProvider = map => {
    if (pageMode !== 'map') {
      return;
    }
    try {
      const center = map.getCenter();
      useProvider(providerForPoint({ lat: center.lat, lng: center.lng }, map.getZoom()));
    } catch {
      // Ignore maps that have not finished initializing.
    }
  };

  const patchLeaflet = () => {
    const L = page.L;
    if (leafletPatched || !L?.TileLayer?.prototype || !L.GridLayer?.prototype || !L.Map?.addInitHook) {
      return leafletPatched;
    }

    leafletPatched = true;
    if (OPENBANNERS && L.Map.mergeOptions) {
      L.Map.mergeOptions({ fadeAnimation: false });
    }
    const getTiledPixelBounds = L.TileLayer.prototype._getTiledPixelBounds ||
      L.GridLayer.prototype._getTiledPixelBounds;
    const setZoomTransform = L.TileLayer.prototype._setZoomTransform ||
      L.GridLayer.prototype._setZoomTransform;
    const pruneTiles = L.GridLayer.prototype._pruneTiles;
    const hasActiveCurrentTile = layer => {
      for (const key in layer._tiles || {}) {
        const tile = layer._tiles[key];
        if (tile.current && tile.active && tile.coords.z === layer._tileZoom) {
          return true;
        }
      }
      return false;
    };

    L.TileLayer.prototype._getTiledPixelBounds = function (center) {
      return getTiledPixelBounds.call(this, fixChinaOffset(this, center));
    };
    L.TileLayer.prototype._setZoomTransform = function (level, center, zoom) {
      if (OPENBANNERS && level && level.zoom !== this._tileZoom &&
        !hasActiveCurrentTile(this) && level.el?.style.transform) {
        return undefined;
      }
      return setZoomTransform.call(this, level, fixChinaOffset(this, center), zoom);
    };
    if (OPENBANNERS && pruneTiles) {
      L.GridLayer.prototype._pruneTiles = function () {
        if (this._map && this._tiles) {
          let pendingCurrent = false;
          for (const key in this._tiles) {
            const tile = this._tiles[key];
            if (tile.current && !tile.active) {
              pendingCurrent = true;
              break;
            }
          }
          if (pendingCurrent) {
            const promoted = [];
            for (const key in this._tiles) {
              const tile = this._tiles[key];
              if (!tile.current && tile.active) {
                tile.current = true;
                promoted.push(tile);
              }
            }
            pruneTiles.call(this);
            for (const tile of promoted) {
              tile.current = false;
            }
            return;
          }
        }
        return pruneTiles.call(this);
      };
    }
    L.Map.addInitHook(function () {
      if (OPENBANNERS) {
        this.options.fadeAnimation = false;
        this._container?.classList.remove('leaflet-fade-anim');
      }
      maps.add(this);
      this.on('moveend zoomend', () => syncMapProvider(this));
      this.whenReady(() => syncMapProvider(this));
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

  const parseTileCoordinates = value => {
    let url;
    try {
      url = new URL(value, page.location.href);
    } catch {
      return null;
    }

    let x;
    let y;
    let z;
    if (isOsmHost(url.hostname)) {
      const match = url.pathname.match(/^\/(\d+)\/(\d+)\/(\d+)(?:@2x)?\.(?:png|jpe?g)$/i);
      if (!match) {
        return null;
      }
      z = match[1];
      x = match[2];
      y = match[3];
    } else {
      const googleTile = /^mt\d+\.google\.com$/.test(url.hostname) && url.pathname === '/vt';
      const gaodeTile = /^(?:wprd|webrd|webst)0\d+\.is\.autonavi\.com$/.test(url.hostname) &&
        url.pathname === '/appmaptile';
      if (!googleTile && !gaodeTile) {
        return null;
      }
      x = url.searchParams.get('x');
      y = url.searchParams.get('y');
      z = url.searchParams.get('z');
    }

    if (![x, y, z].every(part => /^\d+$/.test(String(part)))) {
      return null;
    }
    const numberZ = Number(z);
    return numberZ >= 0 && numberZ <= 22 ? { x, y, z } : null;
  };

  const tileTarget = value => {
    if (pageMode !== 'banner' && pageMode !== 'map') {
      return null;
    }
    const coordinates = parseTileCoordinates(value);
    if (!coordinates) {
      return null;
    }
    const url = providers[currentProvider].url(coordinates);
    if (url === value) {
      return null;
    }
    if (OPENBANNERS && tileFailures.has(url) &&
      Date.now() - tileFailures.get(url) < TILE_RETRY_MS) {
      return null;
    }
    return { url, proxy: OPENBANNERS };
  };

  const trimTileCache = () => {
    if (tileCache.size <= MAX_CACHED_TILES) {
      return;
    }

    for (const key of tileCache.keys()) {
      if (tileCache.size <= MAX_CACHED_TILES) {
        break;
      }
      tileCache.delete(key);
    }
  };

  const tileResponseToDataUrl = async payload => {
    if (typeof payload === 'string' &&
      (payload.startsWith('data:image/') || payload.startsWith('blob:'))) {
      return payload;
    }

    let buffer;
    if (payload && typeof payload.arrayBuffer === 'function') {
      buffer = await payload.arrayBuffer();
    } else if (payload instanceof ArrayBuffer || ArrayBuffer.isView(payload) ||
      (payload && typeof payload.byteLength === 'number')) {
      buffer = payload;
    } else {
      throw new Error('Unsupported tile response');
    }

    const bytes = ArrayBuffer.isView(buffer)
      ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : new Uint8Array(buffer);
    const png = bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const webp = bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    if (!png && !jpeg && !webp) {
      throw new Error('Unexpected tile image data');
    }
    const mime = png ? 'image/png' : jpeg ? 'image/jpeg' : 'image/webp';
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return `data:${mime};base64,${btoa(binary)}`;
  };

  const alternateTileUrl = url => url.includes('//wprd0')
    ? url.replace('//wprd0', '//webst0')
    : url;

  const setNativeImageSource = (image, value) => {
    if (nativeImageSrcSet) {
      nativeImageSrcSet.call(image, value);
    } else {
      image.setAttribute('src', value);
    }
  };

  const loadProxiedTile = (image, target, fallback) => {
    let entry = tileCache.get(target);
    if (entry?.dataUrl) {
      if (imageTargets.get(image) === target) {
        setNativeImageSource(image, entry.dataUrl);
      }
      return;
    }
    if (entry) {
      entry.waiters.add(image);
      return;
    }
    if (!gmRequest) {
      if (imageTargets.get(image) === target) {
        setNativeImageSource(image, fallback);
      }
      return;
    }

    entry = { dataUrl: null, done: false, waiters: new Set([image]) };
    tileCache.set(target, entry);
    let timeoutTimer;
    let generation = 0;
    let attempt = 0;
    const requestUrls = [target, alternateTileUrl(target)]
      .filter((url, index, urls) => urls.indexOf(url) === index);
    const finish = dataUrl => {
      if (entry.done || tileCache.get(target) !== entry) {
        return;
      }
      page.clearTimeout(timeoutTimer);
      entry.done = true;
      entry.dataUrl = dataUrl;
      tileFailures.delete(target);
      for (const waiting of entry.waiters) {
        if (imageTargets.get(waiting) === target) {
          setNativeImageSource(waiting, entry.dataUrl);
        }
      }
      entry.waiters.clear();
      trimTileCache();
    };
    const fail = () => {
      page.clearTimeout(timeoutTimer);
      generation += 1;
      entry.done = true;
      tileCache.delete(target);
      tileFailures.set(target, Date.now());
      for (const waiting of entry.waiters) {
        if (imageTargets.get(waiting) === target) {
          setNativeImageSource(waiting, fallback);
          imageTargets.delete(waiting);
          delete waiting.dataset.bannergressBaseMap;
        }
      }
      entry.waiters.clear();
    };
    const retry = () => {
      if (entry.done || tileCache.get(target) !== entry) {
        return;
      }
      attempt += 1;
      if (attempt < requestUrls.length) {
        request(requestUrls[attempt]);
      } else {
        fail();
      }
    };
    const request = url => {
      const current = ++generation;
      page.clearTimeout(timeoutTimer);
      timeoutTimer = page.setTimeout(() => {
        if (current === generation) {
          retry();
        }
      }, 12000);

      try {
        gmRequest({
          method: 'GET',
          url,
          responseType: 'arraybuffer',
          timeout: 11000,
          anonymous: true,
          headers: { Referer: `${page.location.origin}/` },
          onload: response => {
            if (current !== generation || entry.done) {
              return;
            }
            if (response.status < 200 || response.status >= 300 || !response.response) {
              retry();
              return;
            }
            tileResponseToDataUrl(response.response).then(dataUrl => {
              if (current === generation) {
                finish(dataUrl);
              }
            }, () => {
              if (current === generation) {
                retry();
              }
            });
          },
          onerror: () => {
            if (current === generation) {
              retry();
            }
          },
          ontimeout: () => {
            if (current === generation) {
              retry();
            }
          },
          onabort: () => {
            if (current === generation) {
              retry();
            }
          },
        });
      } catch {
        retry();
      }
    };
    request(requestUrls[0]);
  };

  const applyImageSource = (image, value) => {
    const target = tileTarget(value);
    if (!target) {
      imageTargets.delete(image);
      setNativeImageSource(image, value);
      return;
    }

    if (!target.proxy) {
      imageTargets.delete(image);
      image.dataset.bannergressBaseMap = currentProvider;
      setNativeImageSource(image, target.url);
      return;
    }

    if (!gmRequest) {
      imageTargets.delete(image);
      delete image.dataset.bannergressBaseMap;
      setNativeImageSource(image, value);
      return;
    }

    if (imageTargets.get(image) === target.url) {
      loadProxiedTile(image, target.url, value);
      return;
    }

    imageTargets.set(image, target.url);
    image.dataset.bannergressBaseMap = currentProvider;
    // Leave src unset until the replacement tile is ready so Leaflet keeps
    // the previous zoom level visible instead of pruning it immediately.
    loadProxiedTile(image, target.url, value);
  };

  const installImageHook = () => {
    for (let prototype = page.HTMLImageElement?.prototype; prototype; prototype = Object.getPrototypeOf(prototype)) {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, 'src');
      if (descriptor?.get && descriptor?.set) {
        nativeImageSrcSet = descriptor.set;
        Object.defineProperty(page.HTMLImageElement.prototype, 'src', {
          configurable: true,
          enumerable: descriptor.enumerable,
          get: descriptor.get,
          set(value) {
            applyImageSource(this, String(value));
          },
        });
        break;
      }
    }

    const setAttribute = page.Element.prototype.setAttribute;
    page.Element.prototype.setAttribute = function (name, value) {
      if (String(name).toLowerCase() === 'src' && this instanceof page.HTMLImageElement) {
        applyImageSource(this, String(value));
        return undefined;
      }
      return setAttribute.call(this, name, value);
    };
  };

  const scanTiles = () => {
    if (!document.documentElement || (pageMode !== 'banner' && pageMode !== 'map')) {
      return;
    }

    let managed = false;
    for (const tile of document.querySelectorAll('img.leaflet-tile')) {
      if (imageTargets.has(tile) || tile.dataset.bannergressBaseMap) {
        managed = true;
      }
      const next = tileTarget(tile.src);
      if (next && imageTargets.get(tile) !== next.url) {
        applyImageSource(tile, tile.src);
      }
    }

    document.documentElement.dataset.bannergressBaseMapProvider = currentProvider;
    if (!OPENBANNERS || managed) {
      for (const control of document.querySelectorAll('.leaflet-control-attribution')) {
        const prefix = control.querySelector('a[href*="leafletjs.com"]')?.outerHTML || '';
        const separator = prefix ? ' | ' : '';
        const html = `${prefix}${separator}© ${providers[currentProvider].attribution}`;
        if (control.innerHTML !== html) {
          control.innerHTML = html;
        }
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

    if (pageMode === 'banner' && (bannerId === currentBannerId || banner?.id === currentBannerId)) {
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
    const bannerMatch = page.location.pathname.match(BANNER_PATH);

    if (bannerMatch) {
      pageMode = 'banner';
      const bannerId = decodePathPart(bannerMatch[1]);
      if (currentBannerId !== bannerId) {
        currentBannerId = bannerId;
        useProvider(bannerProviders.get(bannerId) || 'google');
      } else {
        scheduleScan();
      }
      fetchBannerProvider(bannerId, routeRun);
      return;
    }

    if (MAP_PATH.test(page.location.pathname)) {
      pageMode = 'map';
      currentBannerId = null;
      const locationView = mapCenterFromLocation();
      if (locationView) {
        useProvider(providerForPoint(locationView.center, locationView.zoom));
      } else if (maps.size) {
        for (const map of maps) {
          syncMapProvider(map);
        }
      } else {
        useProvider('google');
      }
      scheduleScan();
      return;
    }

    pageMode = 'other';
    currentBannerId = null;
    useProvider('google');
  };

  installImageHook();
  watchLeaflet();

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
