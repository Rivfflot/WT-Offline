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

  // Resolve images from the player's asset pack, reachable public URLs, or local game data.
  const ONLINE_PROBE = 'https://static-ggc.gaijin.net/units/ussr_object_292.png';
  let officialImages = { base: 'https://static-ggc.gaijin.net/', byKey: {} };
  let packIndex = new Set();
  let online = false;

  /** Load the official image table, the asset pack index and probe the official site (2.5 s at most). */
  async function loadImageSources() {
    const table = fetch('/_wto/ui/official-images.json').then((r) => r.json()).then((j) => { officialImages = j; }).catch(() => {});
    const pack = fetch('/_wto/ui/asset-pack/index.json').then((r) => (r.ok ? r.json() : [])).then((list) => { packIndex = new Set(list); }).catch(() => {});
    const probe = new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => resolve(false), 2500);
      img.onload = () => { clearTimeout(timer); resolve(true); };
      img.onerror = () => { clearTimeout(timer); resolve(false); };
      img.src = ONLINE_PROBE + '?t=' + Date.now();
    }).then((ok) => { online = ok; });
    await Promise.all([table, pack, probe]);
  }

  /** Candidate image sources for official URLs: asset-pack copies first, then (if online) the URLs. */
  function sourcesFor(urls) {
    const out = [];
    for (const url of urls) {
      const key = url.replace(/^https?:\/\//, '');
      if (packIndex.has(key)) out.push('/_wto/ui/asset-pack/' + key);
    }
    if (online) out.push(...urls);
    return out;
  }

  /** An <img> that walks through `sources` and ends at `fallback` (a local URL) or hides itself. */
  function tieredImg(sources, fallback, className) {
    const img = document.createElement('img');
    img.className = className;
    img.alt = '';
    const queue = [...sources, ...(fallback ? [fallback] : [])];
    const next = () => {
      const src = queue.shift();
      if (src) img.src = src; else img.style.visibility = 'hidden';
    };
    img.onerror = next;
    next();
    return img;
  }

  const officialUrl = (key) => (officialImages.byKey[key] ? officialImages.base + officialImages.byKey[key] : '');

  /** A vehicle picture: market render, encyclopedia render, then the game's silhouette. */
  function vehicleImg(unitName, className) {
    const urls = [officialUrl(unitName), 'https://static.encyclopedia.warthunder.com/images/' + unitName.toLowerCase() + '.png'].filter(Boolean);
    return tieredImg(sourcesFor(urls), '/_wto/ui/vehicle/' + encodeURIComponent(unitName) + '.svg', className);
  }

  /** An item picture by its resource key (decal, attachable, avatar), with an optional local fallback. */
  function itemImg(key, fallback, className) {
    const url = officialUrl(key);
    return tieredImg(sourcesFor(url ? [url] : []), fallback, className);
  }

  /** A store product picture by its official store GUID, then a fallback. */
  function storeImg(guid, fallback, className) {
    const urls = guid ? ['https://static-store.gaijin.net/img/items/' + guid + '.jpg'] : [];
    return tieredImg(sourcesFor(urls), fallback, className);
  }

  return {
    lang, query, text, tr, num, gjn, escapeHtml, label, getJson, postJson, loadLabels, iconImg, savedAccount, saveAccount,
    clearSavedAccount, fillAccountSelect, pageLink, showNotice, loadImageSources, vehicleImg, itemImg, storeImg, tieredImg,
  };
})();
