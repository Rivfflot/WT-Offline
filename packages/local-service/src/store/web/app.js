// Local store page (implementation notes; layout after the official Gaijin.Net store,
// implementation notes), shown in the game's built-in browser.
// The game opens /store?item=<bundle GUID> for a gift vehicle's own pack (item_info.php `url`,
// implementation notes); the page then shows that pack's detail view.
'use strict';

const T = {
  zh: {
    store: '商店', toMarket: '交易所', eagles: '金鹰', lions: '银狮', premium: '高级账户', premiumOff: '未开通', premiumLeft: '剩余 {days} 天',
    tabPacks: '高级载具', tabEagles: '金鹰', tabPremium: '高级帐户', tabRedeem: '优惠码',
    search: '搜索礼包或载具', allCountries: '所有国家', allRanks: '所有等级', rank: '{rank} 级', sortBest: '最畅销', sortPriceAsc: '价格从低到高', sortPriceDesc: '价格从高到低',
    vehicle: '{name}', containsEagles: '{n} 金鹰', containsSilver: '{n} 银狮', containsPremium: '{days} 天高级账户',
    buy: '购买', freeBuy: '老福爷付过了', owned: '已拥有', pickAccount: '请先在右上角选择账号', redeem: '兑换', codePlaceholder: '输入兑换码',
    empty: '没有符合条件的商品', includes: '本特惠包包含', back: '‹ 返回目录', bonusTitle: 'Premium bonuses', bonusText: '高级载具获得的银狮与研发点有加成，并可直接使用。',
    footer: 'WTOffline 本地商店 · 买完关闭本窗口，机库会自动刷新', badgeOwned: '已拥有', badgeHot: '人气商品',
    cover: '封面', screenshot: '截图 {index}', video: '演示视频', videoNumber: '演示视频 {index}', videoUnavailable: '暂时无法播放官方视频。',
  },
  en: {
    store: 'Store', toMarket: 'Market', eagles: 'Golden Eagles', lions: 'Silver Lions', premium: 'Premium', premiumOff: 'inactive', premiumLeft: '{days} days left',
    tabPacks: 'Premium vehicles', tabEagles: 'Golden Eagles', tabPremium: 'Premium account', tabRedeem: 'Promo code',
    search: 'Search packs or vehicles', allCountries: 'All nations', allRanks: 'All ranks', rank: 'Rank {rank}', sortBest: 'Best-selling', sortPriceAsc: 'Price: low to high', sortPriceDesc: 'Price: high to low',
    vehicle: '{name}', containsEagles: '{n} Golden Eagles', containsSilver: '{n} Silver Lions', containsPremium: '{days} days of Premium Account',
    buy: 'Buy', freeBuy: '老福爷付过了', owned: 'Owned', pickAccount: 'Pick an account at the top right', redeem: 'Redeem', codePlaceholder: 'Enter a code',
    empty: 'Nothing matches the filters', includes: 'This pack includes', back: '‹ Back to catalog', bonusTitle: 'Premium bonuses', bonusText: 'Premium vehicles earn more Silver Lions and research points and are ready to use.',
    footer: 'WTOffline local store · close this window after buying to refresh the hangar', badgeOwned: 'Owned', badgeHot: 'Best seller',
    cover: 'Cover', screenshot: 'Screenshot {index}', video: 'Demo video', videoNumber: 'Demo video {index}', videoUnavailable: 'The official video is unavailable.',
  },
};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const t = (key, params) => WtoUi.tr(T, key, params);
const $ = (id) => document.getElementById(id);
const wantedGuid = (WtoUi.query.get('item') || '').toUpperCase();

let state = { accounts: [], activeUserId: '', balance: { gjnCents: 0, goldenEagles: 0, silverLions: 0 }, premiumDays: 0, products: [], redeemHelp: [] };
let currentTab = 'vehicle-pack';
let detailId = '';

function applyStaticTexts() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  $('searchInput').placeholder = t('search');
  $('codeInput').placeholder = t('codePlaceholder');
  $('marketLink').href = WtoUi.pageLink('/trade.gaijin.net/');
}

async function loadState(userId) {
  state = await WtoUi.getJson('/store/api/state' + (userId ? '?userId=' + encodeURIComponent(userId) : ''));
  if (userId && !state.activeUserId) { WtoUi.clearSavedAccount(); return loadState(''); }
  WtoUi.fillAccountSelect($('accountSelect'), state.accounts, state.activeUserId);
  $('gjnVal').textContent = WtoUi.gjn(state.balance.gjnCents);
  $('goldVal').textContent = WtoUi.num(state.balance.goldenEagles);
  $('silverVal').textContent = WtoUi.num(state.balance.silverLions);
  $('premVal').textContent = state.premiumDays > 0 ? t('premiumLeft', { days: state.premiumDays }) : t('premiumOff');
  if (wantedGuid && !detailId) {
    const wanted = state.products.find((p) => (p.guid || '').toUpperCase() === wantedGuid);
    if (wanted) { detailId = wanted.id; currentTab = wanted.kind; }
  }
  renderFilters();
  render();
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
  fillSelect($('rankFilter'), t('allRanks'), [...new Set(packs.flatMap((p) => p.ranks || []))].sort((a, b) => a - b), (r) => t('rank', { rank: ROMAN[r] || r }));
}

function matches(product) {
  if (product.kind !== currentTab) return false;
  if (currentTab !== 'vehicle-pack') return true;
  const query = $('searchInput').value.trim().toLowerCase();
  if ($('countryFilter').value && product.country !== $('countryFilter').value) return false;
  if ($('rankFilter').value && !(product.ranks || []).map(String).includes($('rankFilter').value)) return false;
  if (!query) return true;
  const terms = [product.title.zh, product.title.en];
  for (const v of product.vehicles || []) terms.push(v.unitName, v.title && v.title.zh, v.title && v.title.en);
  return terms.some((s) => (s || '').toLowerCase().includes(query));
}

function render() {
  stopProductVideo($('detail').querySelector('video'));
  for (const tab of document.querySelectorAll('.snav-item')) tab.classList.toggle('active', tab.dataset.tab === currentTab);
  const product = detailId && state.products.find((p) => p.id === detailId);
  $('redeemPanel').hidden = currentTab !== 'redeem';
  $('catalog').hidden = currentTab === 'redeem' || !!product;
  $('detail').hidden = !product;
  $('packFilters').hidden = currentTab !== 'vehicle-pack';
  if (currentTab === 'redeem') return renderRedeemHelp();
  if (product) return renderDetail(product);
  const items = state.products.filter(matches);
  const mode = $('sortSelect').value;
  if (mode === 'priceAsc') items.sort((a, b) => a.gjnCostCents - b.gjnCostCents);
  if (mode === 'priceDesc') items.sort((a, b) => b.gjnCostCents - a.gjnCostCents);
  const grid = $('grid');
  grid.innerHTML = '';
  if (!items.length) grid.innerHTML = '<div class="empty">' + WtoUi.escapeHtml(t('empty')) + '</div>';
  for (const item of items) grid.appendChild(productCard(item));
}

function productArtwork(product) {
  const group = product.artworkGroup ? [WtoUi.artworkUrl('group', product.artworkGroup)] : [];
  const image = product.unitName ? WtoUi.artworkUrl('vehicle', product.unitName) : WtoUi.artworkUrl('product', product.kind);
  return [...group, image];
}

function productImage(product) {
  const { cover } = WtoUi.storeMedia(product.id);
  const urls = product.unitName ? [cover, ...WtoUi.vehicleUrls(product.unitName)] : [cover];
  return WtoUi.tieredImg(urls, productArtwork(product), '');
}

function stopProductVideo(video) {
  if (!video) return;
  video.onerror = null;
  video.pause();
  video.remove();
  video.removeAttribute('src');
  video.load();
}

function showPackVideo(media, status, product, urls) {
  const player = document.createElement('video');
  player.controls = true;
  player.playsInline = true;
  player.preload = 'metadata';
  const sources = urls.filter((url) => player.canPlayType(url.endsWith('.webm') ? 'video/webm' : 'video/mp4'));
  let timer;

  function next() {
    clearTimeout(timer);
    if (player.parentNode !== media) return;
    const url = sources.shift();
    if (!url) {
      stopProductVideo(player);
      media.replaceChildren(productImage(product));
      status.textContent = t('videoUnavailable');
      status.hidden = false;
      return;
    }
    player.src = url;
    timer = setTimeout(next, 4500);
    void player.play().catch(() => {});
  }

  player.onerror = next;
  player.onloadedmetadata = () => clearTimeout(timer);
  media.replaceChildren(player);
  next();
}

function renderProductMedia(detail, product) {
  const media = detail.querySelector('.media');
  const status = detail.querySelector('.media-status');
  const toolbar = detail.querySelector('.thumbs');
  const { screenshots, videos } = WtoUi.storeMedia(product.id);
  let selected;

  function addChoice(label, show) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      stopProductVideo(media.querySelector('video'));
      selected?.setAttribute('aria-pressed', 'false');
      selected = button;
      button.setAttribute('aria-pressed', 'true');
      status.hidden = true;
      show();
    };
    toolbar.appendChild(button);
    return button;
  }

  const cover = addChoice(t('cover'), () => media.replaceChildren(productImage(product)));
  screenshots.forEach((url, index) => {
    addChoice(t('screenshot', { index: index + 1 }), () => media.replaceChildren(WtoUi.tieredImg([url], productArtwork(product), '')));
  });
  for (const vehicle of product.vehicles || []) {
    addChoice(WtoUi.text(vehicle.title), () => media.replaceChildren(WtoUi.vehicleImg(vehicle.unitName, '')));
  }
  videos.forEach((sources, index) => {
    const label = videos.length === 1 ? t('video') : t('videoNumber', { index: index + 1 });
    addChoice(label, () => showPackVideo(media, status, product, sources));
  });
  toolbar.hidden = toolbar.childElementCount <= 1;
  cover.click();
}

function contentsOf(product) {
  const lines = [];
  for (const v of product.vehicles || []) lines.push({ text: WtoUi.text(v.title), vehicle: v });
  if (product.premiumDays) lines.push({ text: t('containsPremium', { days: product.premiumDays }) });
  if (product.goldIncome) lines.push({ text: t('containsEagles', { n: WtoUi.num(product.goldIncome) }) });
  if (product.silverIncome) lines.push({ text: t('containsSilver', { n: WtoUi.num(product.silverIncome) }) });
  return lines;
}

function buyButtons(product, mainClass, freeClass) {
  const disabled = product.owned || !state.activeUserId;
  const main = Object.assign(document.createElement('button'), { className: mainClass, disabled, textContent: product.owned ? t('owned') : (state.activeUserId ? t('buy') : t('pickAccount')) });
  main.onclick = (e) => { e.stopPropagation(); buy(product.id, 'gjn'); };
  const free = Object.assign(document.createElement('button'), { className: freeClass, disabled, textContent: t('freeBuy') });
  free.onclick = (e) => { e.stopPropagation(); buy(product.id, 'free'); };
  return [main, free];
}

function productCard(product) {
  const card = document.createElement('div');
  card.className = 'pw';
  card.innerHTML = '<div class="pw-poster"></div><div class="pw-desc"><div class="pw-game">War Thunder</div><div class="pw-title"></div><div class="pw-comment"></div><ul class="pw-contents"></ul></div><div class="pw-price"></div><div class="pw-buy"></div>';
  card.querySelector('.pw-poster').appendChild(productImage(product));
  if (product.owned) card.querySelector('.pw-poster').appendChild(Object.assign(document.createElement('div'), { className: 'badge owned', textContent: t('badgeOwned') }));
  card.querySelector('.pw-title').textContent = WtoUi.text(product.title);
  if (product.country) {
    const comment = card.querySelector('.pw-comment');
    comment.appendChild(WtoUi.iconImg('flag', product.country, ''));
    comment.appendChild(document.createTextNode(WtoUi.label(product.country) + ', ' + t('rank', { rank: ROMAN[product.rank] || product.rank })));
  }
  const list = card.querySelector('.pw-contents');
  for (const line of contentsOf(product).slice(1)) list.appendChild(Object.assign(document.createElement('li'), { textContent: line.text }));
  card.querySelector('.pw-price').textContent = '$' + WtoUi.gjn(product.gjnCostCents);
  card.querySelector('.pw-buy').append(...buyButtons(product, '', ''));
  card.onclick = () => { detailId = product.id; render(); window.scrollTo(0, 0); };
  return card;
}

function renderDetail(product) {
  const detail = $('detail');
  detail.innerHTML = '<span class="back"></span><h1></h1><div class="detail-cols"><div class="detail-left"><div class="media"></div><div class="thumbs"></div><p class="media-status" role="status" hidden></p>'
    + '<h2></h2><div class="bonus"><h3></h3><div></div></div></div><div class="detail-right"><div class="buy-panel"><div class="price"></div><div class="btns"></div>'
    + '<div class="includes"><h4></h4><ul></ul></div></div></div></div>';
  detail.querySelector('.back').textContent = t('back');
  detail.querySelector('.back').onclick = () => { detailId = ''; render(); };
  detail.querySelector('h1').textContent = WtoUi.text(product.title);
  renderProductMedia(detail, product);
  detail.querySelector('.detail-left h2').textContent = product.vehicles ? product.vehicles.map((v) => WtoUi.text(v.title)).join(' / ') : WtoUi.text(product.title);
  detail.querySelector('.bonus h3').textContent = t('bonusTitle');
  detail.querySelector('.bonus div').textContent = t('bonusText');
  detail.querySelector('.bonus').hidden = product.kind !== 'vehicle-pack';
  detail.querySelector('.price').textContent = '$' + WtoUi.gjn(product.gjnCostCents) + ' (GJN)';
  detail.querySelector('.btns').append(...buyButtons(product, 'btn-main', 'btn-free'));
  detail.querySelector('.includes h4').textContent = t('includes');
  const list = detail.querySelector('.includes ul');
  for (const line of contentsOf(product)) {
    const li = document.createElement('li');
    if (line.vehicle && product.country) {
      li.appendChild(WtoUi.iconImg('flag', product.country, ''));
      li.appendChild(Object.assign(document.createElement('span'), { className: 'rank-chip', textContent: ROMAN[line.vehicle.rank] || line.vehicle.rank }));
    }
    li.appendChild(document.createTextNode(line.text));
    list.appendChild(li);
  }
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

$('accountSelect').onchange = (event) => { WtoUi.saveAccount(event.target.value); loadState(event.target.value); };
$('searchInput').oninput = render;
for (const id of ['countryFilter', 'rankFilter', 'sortSelect']) $(id).onchange = render;
$('redeemBtn').onclick = redeem;
$('tabs').onclick = (event) => {
  const tab = event.target.closest('.snav-item');
  if (!tab) return;
  currentTab = tab.dataset.tab;
  detailId = '';
  render();
};

applyStaticTexts();
Promise.all([WtoUi.loadLabels(), WtoUi.loadImageSources(true)]).then(() => loadState(WtoUi.savedAccount()));
