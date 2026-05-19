// ==UserScript==
// @name         Bannergress Default Todo Proximity Sort
// @namespace    https://github.com/felixonmars/userscripts
// @version      1.0
// @description  Make Bannergress todo banners default to sorting by proximity.
// @match        https://bannergress.com/*
// @homepageURL  https://github.com/felixonmars/userscripts
// @supportURL   https://github.com/felixonmars/userscripts/issues
// @updateURL    https://raw.githubusercontent.com/felixonmars/userscripts/main/bannergress-default-todo-proximity-sort.user.js
// @downloadURL  https://raw.githubusercontent.com/felixonmars/userscripts/main/bannergress-default-todo-proximity-sort.user.js
// @license      MIT
// @run-at       document-start
// @grant        unsafeWindow
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const page = typeof unsafeWindow === 'object' ? unsafeWindow : window;
  const HIDDEN_MODAL = 'data-bannergress-todo-default-sort';
  const TODO_PAGE = /^\/user\/banners\/todo\/?$/;
  const MODAL = '.filter-and-sort-modal';
  const ORDER_BUTTONS = `${MODAL} .filter-and-sort-button-row .order-button`;
  const BACK_BUTTON = `${MODAL} .back-button`;
  const OPENER = '.user-banner-list-page .filter-and-sort > button.order-button.selected';
  let todoSortStarted;
  let todoStateSynced;
  let todoRun = 0;
  let positionPromise;

  const clearHiddenModal = () => document.documentElement.removeAttribute(HIDDEN_MODAL);
  const isTodoPage = () => TODO_PAGE.test(page.location.pathname);

  const resetTodoIfAway = () => {
    if (isTodoPage()) {
      return;
    }

    todoRun += 1;
    todoSortStarted = false;
    todoStateSynced = false;
    clearHiddenModal();
  };

  const getPosition = () => {
    positionPromise ||= new Promise(resolve => {
      page.navigator.geolocation.getCurrentPosition(
        position => resolve(position.coords),
        () => resolve(null),
        { enableHighAccuracy: true, maximumAge: 300000, timeout: 10000 },
      );
    });

    return positionPromise;
  };

  const sortedUrl = async url => {
    resetTodoIfAway();

    try {
      const parsed = new URL(url, page.location.href);
      const shouldSort =
        page.location.pathname === '/' || (isTodoPage() && !todoStateSynced);

      if (!shouldSort ||
          parsed.host !== 'api.bannergress.com' ||
          parsed.pathname !== '/bnrs' ||
          parsed.searchParams.get('listTypes') !== 'todo' ||
          parsed.searchParams.get('orderBy') !== 'listAdded') {
        return url;
      }

      const position = await getPosition();
      if (!position) {
        return url;
      }

      parsed.searchParams.set('orderBy', 'proximityStartPoint');
      parsed.searchParams.set('orderDirection', 'ASC');
      parsed.searchParams.set('proximityLatitude', position.latitude);
      parsed.searchParams.set('proximityLongitude', position.longitude);
      return parsed.toString();
    } catch {
      return url;
    }
  };

  const showModalWhenClosed = (run, attempts = 20) => {
    if (run === todoRun && document.querySelector(MODAL) && attempts > 0) {
      page.setTimeout(() => showModalWhenClosed(run, attempts - 1), 50);
    } else {
      clearHiddenModal();
    }
  };

  const clickProximity = (run, attempts = 40) => {
    if (run !== todoRun) {
      return;
    }

    const proximity = [...document.querySelectorAll(ORDER_BUTTONS)]
      .find(button => button.textContent.includes('Proximity'));

    if (!proximity && attempts > 0) {
      page.setTimeout(() => clickProximity(run, attempts - 1), 50);
      return;
    }

    if (!proximity) {
      clearHiddenModal();
      return;
    }

    proximity.click();
    page.setTimeout(() => {
      if (run !== todoRun) {
        return;
      }

      todoStateSynced = true;
      document.querySelector(BACK_BUTTON)?.click();
      showModalWhenClosed(run);
    }, 100);
  };

  const apply = () => {
    resetTodoIfAway();

    if (!isTodoPage() || todoSortStarted) {
      return;
    }

    const opener = document.querySelector(OPENER);
    if (!opener) {
      return;
    }

    document.documentElement.setAttribute(HIDDEN_MODAL, '');
    todoSortStarted = true;
    todoRun += 1;
    opener.click();
    clickProximity(todoRun);
  };

  if (typeof page.fetch === 'function') {
    const fetch = page.fetch;

    page.fetch = async function (input, init) {
      if (typeof input === 'string' || input instanceof URL) {
        input = await sortedUrl(input);
      } else if (page.Request && input instanceof page.Request) {
        input = new page.Request(await sortedUrl(input.url), input);
      }

      return fetch.call(this, input, init);
    };
  }

  for (const method of ['pushState', 'replaceState']) {
    const original = page.history[method];

    page.history[method] = function (...args) {
      const result = original.apply(this, args);
      page.queueMicrotask(apply);
      return result;
    };
  }

  const observe = () => {
    const style = document.createElement('style');
    style.textContent = `
      html[${HIDDEN_MODAL}] :is(.ant-modal-mask, .ant-modal-wrap, .ant-modal-root, .filter-and-sort-modal) {
        visibility: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
    `;
    document.documentElement.append(style);

    new MutationObserver(apply).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    apply();
  };

  page.addEventListener('popstate', apply);
  page.addEventListener('hashchange', apply);

  if (document.documentElement) {
    observe();
  } else {
    page.addEventListener('DOMContentLoaded', observe, { once: true });
  }
})();
