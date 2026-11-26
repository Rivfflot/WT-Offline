// Shared helpers of the local web pages, shown in the game's built-in browser (Chromium 100).
// The game adds ?skin_lang=<language> to links tagged auto_local (scripts/onlineShop/url.nut),
// so the pages follow the game's language: Chinese for zh, English otherwise.
'use strict';

const WtoUi = (() => {
  const query = new URLSearchParams(location.search);
  const lang = (query.get('skin_lang') || navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const ACCOUNT_KEY = 'wto.userId';
  let labels = {};

  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';

  /** Pick this page's language from a { en, zh } pair. */
  function text(pair) {
    return pair ? (pair[lang] || pair.en || '') : '';
  }

  /** Look up a page string: dict = { zh: {...}, en: {...} }; {name} placeholders are filled from params. */
  function tr(dict, key, params) {
    const template = (dict[lang] && dict[lang][key]) || dict.en[key] || key;
    return template.replace(/\{(\w+)\}/g, (_, name) => (params && params[name] !== undefined ? String(params[name]) : ''));
  }

  function num(value) {
    return Number(value || 0).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US');
  }

  /** A GJN amount in hundredths: 1299 -> "12.99", 100 -> "1". */
  function gjn(cents) {
    const value = Number(cents || 0) / 100;
    return value.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  /** The game's name for a country or vehicle type key (country_usa, mainmenu/type_tank). */
  function label(key) {
    return labels[key] ? text(labels[key]) : key;
  }

  async function getJson(url) {
    const response = await fetch(url);
    return response.json();
  }

  async function postJson(url, body) {
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return response.json();
  }

  async function loadLabels() {
    labels = await getJson('/_wto/ui/labels.json');
  }

  function iconImg(kind, name, className) {
    const img = document.createElement('img');
    img.className = className;
    img.alt = '';
    img.src = '/_wto/ui/' + kind + '/' + encodeURIComponent(name) + '.svg';
    img.onerror = () => { img.style.visibility = 'hidden'; };
    return img;
  }

  /**
   * Manual account override chosen in the page dropdown during this browser session.
   * Kept in sessionStorage (not auto-written on initial load) so opening the store or
   * marketplace defaults to the account currently signed into the game.
   */
  function savedAccount() {
    try { return sessionStorage.getItem(ACCOUNT_KEY) || ''; } catch (error) { return ''; }
  }

  function saveAccount(userId) {
    try { sessionStorage.setItem(ACCOUNT_KEY, userId); } catch (error) { /* storage unavailable */ }
  }

  function clearSavedAccount() {
    try { sessionStorage.removeItem(ACCOUNT_KEY); } catch (error) { /* storage unavailable */ }
  }

  function fillAccountSelect(select, accounts, currentId) {
    select.innerHTML = '';
    for (const account of accounts) {
      const option = document.createElement('option');
      option.value = account.userId;
      option.textContent = account.nick + ' (' + account.login + ')';
      option.selected = account.userId === currentId;
      select.appendChild(option);
    }
  }

  /** A link to another local page that keeps the language. */
  function pageLink(path) {
    return path + '?skin_lang=' + lang;
  }

  function showNotice(element, message, ok) {
    element.textContent = message;
    element.className = 'notice ' + (ok ? 'ok' : 'err');
  }

  const ASSET_PACK = '/_wto/ui/asset-pack/';
  const STORE_MEDIA = '/_wto/ui/store-media/';
  let officialImages = { base: '', byKey: {} };
  let officialStore = { byProduct: {}, catalogOrder: {} };
  let packIndex = new Set();

  async function mediaJson(url, fallback) {
    try {
      const response = await fetch(url);
      return response.ok ? await response.json() : fallback;
    } catch (error) {
      return fallback;
    }
  }

  /** Page startup depends only on metadata served by the local service. */
  async function loadImageSources(withStore = false) {
    const [images, index, store] = await Promise.all([
      mediaJson('/_wto/ui/official-images.json', officialImages),
      mediaJson(ASSET_PACK + 'index.json', []),
      withStore ? mediaJson('/_wto/ui/official-store-media.json', officialStore) : officialStore,
    ]);
    officialImages = images;
    officialStore = store;
    packIndex = new Set(Array.isArray(index) ? index : []);
  }

  function imageAvailable(url) {
    return new Promise((resolve) => {
      const probe = new Image();
      const finish = (available) => {
        clearTimeout(timer);
        probe.onload = probe.onerror = null;
        if (!available) probe.removeAttribute('src');
        resolve(available);
      };
      const timer = setTimeout(() => finish(false), url.startsWith(STORE_MEDIA) ? 8500 : 2500);
      probe.crossOrigin = 'anonymous';
      probe.referrerPolicy = 'no-referrer';
      probe.onload = () => finish(true);
      probe.onerror = () => finish(false);
      probe.src = url;
    });
  }

  async function preferPublicImage(img, urls) {
    for (const url of urls) {
      if (!img.isConnected) return;
      const ready = await imageAvailable(url);
      if (ready && img.isConnected) {
        const previous = img.getAttribute('src');
        img.onload = null;
        img.onerror = () => {
          img.onerror = null;
          if (previous) img.src = previous;
          else img.style.visibility = 'hidden';
        };
        img.style.visibility = '';
        img.src = url;
        return;
      }
    }
  }

  /** Use packed art first and show game art while attempting an official source. */
  function tieredImg(urls, fallbacks, className) {
    const img = document.createElement('img');
    img.className = className;
    img.alt = '';
    img.loading = 'lazy';
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const official = [...new Set(urls.filter(Boolean))];
    const packed = official.map((url) => url.replace(/^https:\/\//, ''))
      .filter((key) => packIndex.has(key))
      .map((key) => ASSET_PACK + key);
    const local = [...packed, ...fallbacks];
    const upgrade = () => queueMicrotask(() => { void preferPublicImage(img, official); });

    function nextLocal() {
      const url = local.shift();
      if (!url) {
        img.style.visibility = 'hidden';
        upgrade();
        return;
      }
      img.onload = url.startsWith(ASSET_PACK) ? null : upgrade;
      img.src = url;
    }

    img.onerror = nextLocal;
    nextLocal();
    return img;
  }

  const officialUrl = (key) => {
    const path = officialImages.byKey[key] || officialImages.byKey[key.toLowerCase()];
    return path ? officialImages.base + path : '';
  };

  const artworkUrl = (kind, key) => '/_wto/ui/art/' + kind + '/' + encodeURIComponent(key);

  function vehicleUrls(unitName) {
    return [officialUrl(unitName), 'https://static.encyclopedia.warthunder.com/images/' + unitName.toLowerCase() + '.png'];
  }

  function vehicleImg(unitName, className) {
    return tieredImg(vehicleUrls(unitName), [artworkUrl('vehicle', unitName)], className);
  }

  function itemImg(kind, key, className) {
    return tieredImg([officialUrl(key)], [artworkUrl(kind, key)], className);
  }

  function storeOrder(mode) {
    return officialStore.catalogOrder?.[mode] || [];
  }

  function storeMedia(productId) {
    const entry = officialStore.byProduct[productId];
    if (!entry) return { cover: '', screenshots: [], videos: [] };
    const url = (path) => path ? STORE_MEDIA + path : '';
    const clips = new Map();
    for (const path of entry.videos || []) {
      const name = path.replace(/\.(webm|mp4)$/i, '');
      const sources = clips.get(name) || [];
      sources.push(url(path));
      clips.set(name, sources);
    }
    return { cover: url(entry.cover), screenshots: (entry.screenshots || []).map(url), videos: [...clips.values()] };
  }

  return {
    lang, query, text, tr, num, gjn, escapeHtml, label, getJson, postJson, loadLabels, iconImg, savedAccount, saveAccount,
    clearSavedAccount, fillAccountSelect, pageLink, showNotice, loadImageSources, artworkUrl, vehicleUrls, vehicleImg, itemImg, storeMedia, storeOrder, tieredImg,
  };
})();
