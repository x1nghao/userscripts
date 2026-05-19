// ==UserScript==
// @name         Bannergress Default Distance Sort
// @namespace    https://github.com/felixonmars/userscripts
// @version      1.0
// @description  Make Bannergress browse pages default to sorting by banner distance/length.
// @match        https://bannergress.com/*
// @homepageURL  https://github.com/felixonmars/userscripts
// @supportURL   https://github.com/felixonmars/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/felixonmars/userscripts/main/bannergress-default-distance-sort.user.js
// @downloadURL  https://raw.githubusercontent.com/felixonmars/userscripts/main/bannergress-default-distance-sort.user.js
// @license      MIT
// @run-at       document-start
// @grant        unsafeWindow
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const page = typeof unsafeWindow === 'object' ? unsafeWindow : window;

  const json = (value, fallback) => {
    try {
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  };

  const setDefaults = () => {
    const root = json(sessionStorage.getItem('persist:root'), {});
    const settings = json(root.settings, {});

    root.settings = JSON.stringify({
      ...settings,
      defaultOrderBy: 'lengthMeters',
      defaultOrderDirection: 'ASC',
      defaultOnline: settings.defaultOnline ?? true,
    });
    root._persist ||= JSON.stringify({ version: -1, rehydrated: true });

    sessionStorage.setItem('persist:root', JSON.stringify(root));
  };

  const sortedBnrsUrl = url => {
    try {
      const parsed = new URL(url, location.href);

      if (!/^\/browse(?:\/|$)/.test(location.pathname) ||
          parsed.host !== 'api.bannergress.com' ||
          parsed.pathname !== '/bnrs') {
        return url;
      }

      parsed.searchParams.set('orderBy', 'lengthMeters');
      parsed.searchParams.set('orderDirection', 'ASC');
      return parsed.toString();
    } catch {
      return url;
    }
  };

  const onRouteChanged = () => {
    if (/^\/browse(?:\/|$)/.test(location.pathname)) {
      setDefaults();
    }
  };

  if (typeof page.fetch === 'function') {
    const fetch = page.fetch;
    page.fetch = function (input, init) {
      if (typeof input === 'string') {
        input = sortedBnrsUrl(input);
      } else if (page.Request && input instanceof page.Request) {
        input = new page.Request(sortedBnrsUrl(input.url), input);
      }

      return fetch.call(this, input, init);
    };
  }

  const open = page.XMLHttpRequest.prototype.open;
  page.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    return open.call(this, method, typeof url === 'string' ? sortedBnrsUrl(url) : url, ...rest);
  };

  for (const method of ['pushState', 'replaceState']) {
    const original = page.history[method];

    page.history[method] = function (...args) {
      const result = original.apply(this, args);
      page.queueMicrotask(onRouteChanged);
      return result;
    };
  }

  page.addEventListener('popstate', onRouteChanged);
  page.addEventListener('hashchange', onRouteChanged);
  setDefaults();
  onRouteChanged();
})();
