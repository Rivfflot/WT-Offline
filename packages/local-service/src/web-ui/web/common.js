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

  return { lang, query, text, tr, num, gjn, escapeHtml, label, getJson, postJson, loadLabels, iconImg, savedAccount, saveAccount, clearSavedAccount, fillAccountSelect, pageLink, showNotice };
})();
