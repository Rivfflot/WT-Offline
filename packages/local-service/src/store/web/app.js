const COUNTRY_NAMES = {
  country_usa: '美国', country_germany: '德国', country_ussr: '苏联', country_britain: '英国',
  country_japan: '日本', country_china: '中国', country_italy: '意大利', country_france: '法国',
  country_sweden: '瑞典', country_israel: '以色列'
};

let state = { accounts: [], activeUserId: '', balance: { gjn: 0, goldenEagles: 0, silverLions: 0 }, premiumDays: 0, products: [] };
let currentTab = 'vehicle-pack';

function showNotice(text, ok) {
  const el = document.getElementById('notice');
  el.textContent = text;
  el.className = 'notice ' + (ok ? 'ok' : 'err');
}

async function loadState(userId) {
  const qs = userId ? '?userId=' + encodeURIComponent(userId) : '';
  const res = await fetch('/store/api/state' + qs);
  state = await res.json();
  renderHeader();
  populateFilters();
  renderContent();
}

function renderHeader() {
  const sel = document.getElementById('playerSelect');
  sel.innerHTML = '';
  for (const acc of state.accounts) {
    const opt = document.createElement('option');
    opt.value = acc.userId;
    opt.textContent = acc.nick + ' (' + acc.login + ')';
    if (acc.userId === state.activeUserId) opt.selected = true;
    sel.appendChild(opt);
  }
  document.getElementById('gjnVal').textContent = state.balance.gjn.toLocaleString() + ' GJN';
  document.getElementById('goldVal').textContent = state.balance.goldenEagles.toLocaleString();
  document.getElementById('silverVal').textContent = state.balance.silverLions.toLocaleString();
  document.getElementById('premVal').textContent = state.premiumDays > 0 ? ('剩余 ' + state.premiumDays + ' 天') : '未激活';
}

function populateFilters() {
  const cSel = document.getElementById('countryFilter');
  const prevC = cSel.value;
  const countries = [...new Set(state.products.filter(p => p.country).map(p => p.country))];
  cSel.innerHTML = '<option value="">全部国家</option>';
  for (const c of countries) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = COUNTRY_NAMES[c] || c;
    if (c === prevC) opt.selected = true;
    cSel.appendChild(opt);
  }
  const rSel = document.getElementById('rankFilter');
  const prevR = rSel.value;
  const ranks = [...new Set(state.products.filter(p => p.rank).map(p => p.rank))].sort((a, b) => a - b);
  rSel.innerHTML = '<option value="">全部等级</option>';
  for (const r of ranks) {
    const opt = document.createElement('option');
    opt.value = String(r);
    opt.textContent = '等级 ' + r;
    if (String(r) === prevR) opt.selected = true;
    rSel.appendChild(opt);
  }
}

function renderContent() {
  const isRedeem = currentTab === 'redeem';
  document.getElementById('redeemPanel').style.display = isRedeem ? 'block' : 'none';
  document.getElementById('grid').style.display = isRedeem ? 'none' : 'grid';
  document.getElementById('packFilters').style.display = currentTab === 'vehicle-pack' ? 'flex' : 'none';
  if (isRedeem) return;

  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const cFilter = document.getElementById('countryFilter').value;
  const rFilter = document.getElementById('rankFilter').value;
  const grid = document.getElementById('grid');
  grid.innerHTML = '';

  const items = state.products.filter(p => {
    if (p.kind !== currentTab) return false;
    if (currentTab === 'vehicle-pack') {
      if (cFilter && p.country !== cFilter) return false;
      if (rFilter && String(p.rank) !== rFilter) return false;
      if (q && !(p.titleZh.toLowerCase().includes(q) || p.titleEn.toLowerCase().includes(q) || (p.unitName || '').toLowerCase().includes(q))) return false;
    }
    return true;
  });

  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'card';
    const details = [];
    if (item.country) details.push((COUNTRY_NAMES[item.country] || item.country) + ' · 等级 ' + item.rank);
    if (item.goldIncome) details.push('包含金鹰：' + item.goldIncome.toLocaleString());
    if (item.premiumDays) details.push('包含高级账户：' + item.premiumDays + ' 天');
    card.innerHTML = '<div><h3></h3><div class="meta"></div></div><div class="card-foot"><span class="price"></span><button class="buy"></button></div>';
    card.querySelector('h3').textContent = item.titleZh;
    card.querySelector('.meta').textContent = details.join(' ｜ ');
    card.querySelector('.price').textContent = item.gjnCost + ' GJN';
    const btn = card.querySelector('button');
    if (item.owned) {
      btn.textContent = '已拥有';
      btn.disabled = true;
    } else if (!state.activeUserId) {
      btn.textContent = '请先登录游戏';
      btn.disabled = true;
    } else {
      btn.textContent = '购买';
      btn.onclick = () => buyItem(item.id);
    }
    grid.appendChild(card);
  }
}

async function buyItem(productId) {
  const res = await fetch('/store/api/buy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: state.activeUserId, productId })
  });
  const data = await res.json();
  showNotice(data.message, data.ok);
  await loadState(state.activeUserId);
}

document.getElementById('playerSelect').onchange = (e) => loadState(e.target.value);
document.getElementById('searchInput').oninput = renderContent;
document.getElementById('countryFilter').onchange = renderContent;
document.getElementById('rankFilter').onchange = renderContent;
for (const tab of document.querySelectorAll('.tab')) {
  tab.onclick = () => {
    for (const t of document.querySelectorAll('.tab')) t.classList.remove('active');
    tab.classList.add('active');
    currentTab = tab.dataset.tab;
    renderContent();
  };
}
document.getElementById('redeemBtn').onclick = async () => {
  const code = document.getElementById('codeInput').value;
  const res = await fetch('/store/api/redeem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: state.activeUserId, code })
  });
  const data = await res.json();
  showNotice(data.message, data.ok);
  if (data.ok) document.getElementById('codeInput').value = '';
  await loadState(state.activeUserId);
};

loadState('');
