// Local store page, shown in the game's built-in browser.
'use strict';

const T = {
  zh: {
    title: 'WTOffline 本地商店', hint: '买完关闭本窗口，机库会自动刷新', toMarket: '前往交易所',
    eagles: '金鹰', lions: '银狮', premium: '高级账户', premiumOff: '未开通', premiumLeft: '剩余 {days} 天',
    tabPacks: '礼包载具', tabPremium: '高级账户', tabEagles: '金鹰', tabRedeem: '兑换码',
    search: '搜索礼包或载具名称', allCountries: '全部国家', allRanks: '全部等级', rank: '{rank} 级',
    includesUnit: '包含载具：{name}', containsEagles: '附赠 {n} 金鹰', containsSilver: '附赠 {n} 银狮', containsPremium: '附赠 {days} 天高级账户', premiumDays: '{days} 天高级账户',
    buy: '购买', freeBuy: '老福爷付过了', owned: '已拥有', pickAccount: '请先选择账号', redeem: '兑换', codePlaceholder: '输入兑换码', empty: '没有符合条件的商品',
  },
  en: {
    title: 'WTOffline Store', hint: 'Close this window after buying to refresh the hangar', toMarket: 'Go to Marketplace',
    eagles: 'Golden Eagles', lions: 'Silver Lions', premium: 'Premium', premiumOff: 'inactive', premiumLeft: '{days} days left',
    tabPacks: 'Vehicle packs', tabPremium: 'Premium Account', tabEagles: 'Golden Eagles', tabRedeem: 'Redeem code',
    search: 'Search packs or vehicles', allCountries: 'All nations', allRanks: 'All ranks', rank: 'Rank {rank}',
    includesUnit: 'Vehicle: {name}', containsEagles: '+{n} Golden Eagles', containsSilver: '+{n} Silver Lions', containsPremium: '+{days} days of Premium Account', premiumDays: '{days} days of Premium Account',
    buy: 'Buy', freeBuy: '老福爷付过了', owned: 'Owned', pickAccount: 'Pick an account first', redeem: 'Redeem', codePlaceholder: 'Enter a code', empty: 'Nothing matches the filters',
  },
};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const t = (key, params) => WtoUi.tr(T, key, params);
const $ = (id) => document.getElementById(id);

let state = { accounts: [], activeUserId: '', balance: { gjnCents: 0, goldenEagles: 0, silverLions: 0 }, premiumDays: 0, products: [], redeemHelp: [] };
let currentTab = 'vehicle-pack';

function applyStaticTexts() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  $('searchInput').placeholder = t('search');
  $('codeInput').placeholder = t('codePlaceholder');
  $('marketLink').href = WtoUi.pageLink('/trade.gaijin.net/');
}

async function loadState(userId) {
  state = await WtoUi.getJson('/store/api/state' + (userId ? '?userId=' + encodeURIComponent(userId) : ''));
  if (userId && !state.activeUserId) {
    WtoUi.clearSavedAccount();
    return loadState('');
  }
  renderHeader();
  renderFilters();
  renderContent();
}

function renderHeader() {
  WtoUi.fillAccountSelect($('accountSelect'), state.accounts, state.activeUserId);
  $('gjnVal').textContent = WtoUi.gjn(state.balance.gjnCents);
  $('goldVal').textContent = WtoUi.num(state.balance.goldenEagles);
  $('silverVal').textContent = WtoUi.num(state.balance.silverLions);
  $('premVal').textContent = state.premiumDays > 0 ? t('premiumLeft', { days: state.premiumDays }) : t('premiumOff');
}

function fillSelect(select, firstText, values, textOf) {
  const previous = select.value;
  select.innerHTML = '';
  select.appendChild(new Option(firstText, ''));
  for (const value of values) select.appendChild(new Option(textOf(value), String(value), false, String(value) === previous));
}

function renderFilters() {
  const packs = state.products.filter((p) => p.kind === 'vehicle-pack');
  fillSelect($('countryFilter'), t('allCountries'), [...new Set(packs.map((p) => p.country).filter(Boolean))], WtoUi.label);
  const allRanks = packs.flatMap((p) => p.ranks || (p.rank ? [p.rank] : []));
  fillSelect($('rankFilter'), t('allRanks'), [...new Set(allRanks)].sort((a, b) => a - b), (r) => t('rank', { rank: ROMAN[r] || r }));
}

function matchesFilters(product) {
  if (product.kind !== currentTab) return false;
  if (currentTab !== 'vehicle-pack') return true;
  const country = $('countryFilter').value;
  const rank = $('rankFilter').value;
  const query = $('searchInput').value.trim().toLowerCase();
  if (country && product.country !== country) return false;
  if (rank && !(product.ranks || [product.rank]).map(String).includes(rank)) return false;
  if (!query) return true;
  const searchTerms = [product.title.zh, product.title.en, product.unitName];
  for (const v of product.vehicles || []) searchTerms.push(v.unitName, v.title && v.title.zh, v.title && v.title.en);
  return searchTerms.some((s) => (s || '').toLowerCase().includes(query));
}

function renderContent() {
  const isRedeem = currentTab === 'redeem';
  $('redeemPanel').hidden = !isRedeem;
  $('grid').hidden = isRedeem;
  $('packFilters').hidden = currentTab !== 'vehicle-pack';
  if (isRedeem) return renderRedeemHelp();

  const grid = $('grid');
  grid.innerHTML = '';
  const items = state.products.filter(matchesFilters);
  if (items.length === 0) grid.innerHTML = '<div class="empty">' + WtoUi.escapeHtml(t('empty')) + '</div>';
  for (const product of items) grid.appendChild(productCard(product));
}

function productCard(product) {
  const card = document.createElement('div');
  card.className = 'card';
  card.appendChild(productCardHead(product));

  const contents = productContents(product);
  if (contents.length) {
    const list = document.createElement('ul');
    list.className = 'contents';
    for (const line of contents) list.appendChild(Object.assign(document.createElement('li'), { textContent: line }));
    card.appendChild(list);
  }

  const foot = document.createElement('div');
  foot.className = 'card-foot';
  foot.innerHTML = '<span class="price"></span><div class="buy-actions"></div>';
  foot.querySelector('.price').textContent = WtoUi.gjn(product.gjnCostCents) + ' GJN';
  const actions = foot.querySelector('.buy-actions');
  if (product.owned || !state.activeUserId) {
    actions.appendChild(Object.assign(document.createElement('button'), {
      className: 'buy', textContent: product.owned ? t('owned') : t('pickAccount'), disabled: true,
    }));
  } else {
    const gjnBtn = Object.assign(document.createElement('button'), { className: 'buy', textContent: t('buy') });
    gjnBtn.onclick = () => buy(product.id, 'gjn');
    const freeBtn = Object.assign(document.createElement('button'), { className: 'buy free', textContent: t('freeBuy') });
    freeBtn.onclick = () => buy(product.id, 'free');
    actions.append(gjnBtn, freeBtn);
  }
  card.appendChild(foot);
  return card;
}

function productCardHead(product) {
  const head = document.createElement('div');
  head.className = 'card-head';
  if (product.unitName) head.appendChild(WtoUi.iconImg('vehicle', product.unitName, 'vehicle-icon'));
  const titles = document.createElement('div');
  titles.innerHTML = '<h3 class="card-title"></h3><div class="card-sub"></div>';
  titles.querySelector('.card-title').textContent = WtoUi.text(product.title);
  if (product.country) {
    const sub = titles.querySelector('.card-sub');
    sub.appendChild(WtoUi.iconImg('flag', product.country, 'flag'));
    sub.appendChild(document.createTextNode(WtoUi.label(product.country) + ' · ' + t('rank', { rank: ROMAN[product.rank] || product.rank })));
  }
  head.appendChild(titles);
  return head;
}

function productContents(product) {
  const contents = [];
  if (product.vehicles && product.vehicles.length > 1) {
    for (const v of product.vehicles) contents.push(t('includesUnit', { name: WtoUi.text(v.title) }));
  }
  if (product.kind === 'premium-gjn') contents.push(t('premiumDays', { days: product.premiumDays }));
  else if (product.premiumDays) contents.push(t('containsPremium', { days: product.premiumDays }));
  if (product.kind === 'vehicle-pack' && product.goldIncome) contents.push(t('containsEagles', { n: WtoUi.num(product.goldIncome) }));
  if (product.kind === 'vehicle-pack' && product.silverIncome) contents.push(t('containsSilver', { n: WtoUi.num(product.silverIncome) }));
  return contents;
}

function renderRedeemHelp() {
  const list = $('redeemHelp');
  list.innerHTML = '';
  for (const line of state.redeemHelp) list.appendChild(Object.assign(document.createElement('li'), { textContent: WtoUi.text(line) }));
}

async function buy(productId, payMethod) {
  const result = await WtoUi.postJson('/store/api/buy', { userId: state.activeUserId, productId, payMethod });
  WtoUi.showNotice($('notice'), WtoUi.text(result.message), result.ok);
  await loadState(state.activeUserId);
}

async function redeem() {
  const result = await WtoUi.postJson('/store/api/redeem', { userId: state.activeUserId, code: $('codeInput').value });
  WtoUi.showNotice($('notice'), WtoUi.text(result.message), result.ok);
  if (result.ok) $('codeInput').value = '';
  await loadState(state.activeUserId);
}

$('accountSelect').onchange = (event) => {
  WtoUi.saveAccount(event.target.value);
  loadState(event.target.value);
};
$('searchInput').oninput = renderContent;
$('countryFilter').onchange = renderContent;
$('rankFilter').onchange = renderContent;
$('redeemBtn').onclick = redeem;
$('tabs').onclick = (event) => {
  const tab = event.target.closest('.tab');
  if (!tab) return;
  for (const other of document.querySelectorAll('.tab')) other.classList.toggle('active', other === tab);
  currentTab = tab.dataset.tab;
  renderContent();
};

applyStaticTexts();
WtoUi.loadLabels().then(() => loadState(WtoUi.savedAccount()));
