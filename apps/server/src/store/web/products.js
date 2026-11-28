// Presentation of store products shared by the catalog, detail view, and checkout.
'use strict';

const FEATURED_PACKS = ['wto_pack_fa_18d_late', 'wto_pack_us_stingray_2', 'wto_pack_cn_ztz_96b', 'wto_pack_f-4s'];

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function storeButton(className, text) {
  const button = makeElement('button', className, text);
  button.type = 'button';
  return button;
}

function storePrice(cents) {
  return WtoUi.gjn(cents) + ' GJN';
}

function rankLabel(rank) {
  return t('rank', { rank: ROMAN[rank] || rank });
}

const LOCAL_STORE_MEDIA_PREFIX = '/_wto/ui/store-media/';
const PUBLIC_STORE_CDN = 'https://static-store.gaijin.net/';

function storeImageCandidates(localUrl) {
  if (!localUrl) return [];
  if (!localUrl.startsWith(LOCAL_STORE_MEDIA_PREFIX)) return [localUrl];
  return [localUrl, PUBLIC_STORE_CDN + localUrl.slice(LOCAL_STORE_MEDIA_PREFIX.length)];
}

function productArtwork(product) {
  const image = product.unitName ? WtoUi.artworkUrl('vehicle', product.unitName) : WtoUi.artworkUrl('product', product.kind);
  const fallbacks = product.artworkGroup ? [WtoUi.artworkUrl('group', product.artworkGroup), image] : [image];
  if (product.unitName) fallbacks.push('/_wto/ui/vehicle/' + encodeURIComponent(product.unitName) + '.svg');
  return fallbacks;
}

function productImage(product, className = '') {
  const { cover } = WtoUi.storeMedia(product.id);
  const candidates = storeImageCandidates(cover);
  const urls = product.unitName ? [...candidates, ...WtoUi.vehicleUrls(product.unitName)] : candidates;
  return WtoUi.tieredImg(urls, productArtwork(product), className);
}

function productScreenshot(product, url, className = '') {
  return WtoUi.tieredImg(storeImageCandidates(url), productArtwork(product), className);
}

function vehicleMeta(vehicle) {
  const meta = makeElement('span', 'product-meta');
  if (vehicle.country) {
    meta.append(WtoUi.iconImg('flag', vehicle.country, ''), makeElement('span', '', WtoUi.label(vehicle.country)));
  }
  if (vehicle.rank) meta.append(makeElement('span', 'rank', rankLabel(vehicle.rank)));
  return meta;
}

function productRewards(product) {
  const rewards = [];
  if (product.premiumDays) rewards.push(t('containsPremium', { days: product.premiumDays }));
  if (product.goldIncome) rewards.push(t('containsEagles', { n: WtoUi.num(product.goldIncome) }));
  if (product.silverIncome) rewards.push(t('containsSilver', { n: WtoUi.num(product.silverIncome) }));
  return rewards;
}

function productCard(product, checkout, openProduct) {
  const card = makeElement('article', 'product-card');
  const open = storeButton('product-open');
  const art = makeElement('span', 'product-art');
  art.append(productImage(product));
  if (WtoUi.storeOrder('bestSellers').includes(product.id)) {
    art.append(makeElement('span', 'product-badge', t('bestSeller')));
  }
  const info = makeElement('span', 'product-info');
  info.append(makeElement('span', 'product-title', WtoUi.text(product.title)));
  if (product.unitName) {
    info.append(vehicleMeta(product));
    const rewards = productRewards(product);
    if (rewards.length) info.append(makeElement('span', 'product-rewards', rewards.join(' · ')));
  }
  open.append(art, info);
  open.onclick = () => openProduct(product);

  const actions = makeElement('div', 'card-actions');
  actions.append(...checkout.productButtons(product, ''));
  card.append(open, makeElement('div', 'card-price', storePrice(product.gjnCostCents)), actions);
  return card;
}

function recommendedPacks(products) {
  return FEATURED_PACKS.map((id) => products.find((product) => product.id === id)).filter(Boolean);
}

function recommendationTile(product, openProduct) {
  const tile = storeButton('recommendation-tile');
  const copy = makeElement('span', 'recommendation-copy');
  copy.append(makeElement('strong', '', WtoUi.text(product.title)), makeElement('span', '', storePrice(product.gjnCostCents)));
  tile.append(productImage(product), copy);
  tile.onclick = () => openProduct(product);
  return tile;
}

function featuredBanner(lead, openProduct) {
  const hero = storeButton('featured-hero');
  const { screenshots } = WtoUi.storeMedia(lead.id);
  const image = screenshots.length ? productScreenshot(lead, screenshots[0]) : productImage(lead);
  image.loading = 'eager';
  const copy = makeElement('span', 'featured-copy');
  copy.append(
    makeElement('span', 'featured-label', t('featured')),
    makeElement('strong', 'featured-title', WtoUi.text(lead.title)),
    vehicleMeta(lead),
    makeElement('span', 'featured-link', t('viewPack') + ' →'),
  );
  hero.append(image, copy);
  hero.onclick = () => openProduct(lead);
  return hero;
}

function renderPackDetail(root, product, checkout, products, openProduct, backToCatalog) {
  const autoplay = !root.firstElementChild || root.dataset.productId !== product.id;
  root.dataset.productId = product.id;
  root.innerHTML = '<header class="detail-head"><button type="button" class="back"></button><h1 tabindex="-1"></h1><div class="detail-meta"></div></header>'
    + '<div class="detail-grid"><div class="detail-main"><section class="gallery"></section><section class="bonus" hidden></section></div>'
    + '<aside><div class="buy-panel"><div class="detail-price"></div><div class="detail-actions"></div><div class="includes"></div></div>'
    + '<section class="detail-recommendations" hidden></section></aside></div>';
  const back = root.querySelector('.back');
  back.textContent = '‹ ' + t('back');
  back.onclick = backToCatalog;
  root.querySelector('h1').textContent = WtoUi.text(product.title);
  if (product.unitName) root.querySelector('.detail-meta').append(vehicleMeta(product));
  mountStoreGallery(root.querySelector('.gallery'), product, autoplay);

  const price = root.querySelector('.detail-price');
  price.append(makeElement('span', '', t('packPrice')), makeElement('strong', '', storePrice(product.gjnCostCents)));
  root.querySelector('.detail-actions').append(...checkout.productButtons(product, 'detail'));
  renderPackContents(root.querySelector('.includes'), product);
  if (product.kind !== 'vehicle-pack') return;

  renderPremiumBonus(root.querySelector('.bonus'), product);
  const related = recommendedPacks(products).filter((item) => item.id !== product.id).slice(0, 2);
  if (related.length) {
    const section = root.querySelector('.detail-recommendations');
    section.hidden = false;
    section.append(makeElement('h2', '', t('related')), ...related.map((item) => recommendationTile(item, openProduct)));
  }
}

function renderPackContents(root, product) {
  const list = makeElement('ul', '');
  for (const vehicle of product.vehicles || []) {
    const item = makeElement('li', 'included-vehicle');
    item.append(
      WtoUi.tieredImg([], [WtoUi.artworkUrl('vehicle', vehicle.unitName)], 'included-art'),
    );
    const vehicleText = makeElement('div', '');
    vehicleText.append(makeElement('strong', '', WtoUi.text(vehicle.title)), vehicleMeta(vehicle));
    item.append(vehicleText);
    list.append(item);
  }
  for (const reward of productRewards(product)) list.append(makeElement('li', 'included-reward', reward));
  root.append(makeElement('h2', '', t('includes')), list);
}

function renderPremiumBonus(root, product) {
  const art = WtoUi.tieredImg([], productArtwork(product), 'bonus-art');
  const copy = makeElement('div', 'bonus-copy');
  copy.append(makeElement('h2', '', t('bonusTitle')), makeElement('p', '', t('bonusText')));
  root.hidden = false;
  root.replaceChildren(art, copy);
}
