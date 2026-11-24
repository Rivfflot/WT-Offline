/**
 * Single-page HTML interface for the local web store (/store, implementation notes;
 * implementation notes section G). All dynamic data comes from /store/api/* as JSON.
 */
export function renderStorePageHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>War Thunder Offline — 本地商店</title>
<style>
  :root {
    --bg: #11161c;
    --panel: #19212b;
    --panel-alt: #212b38;
    --border: #2e3b4d;
    --text: #e6edf5;
    --muted: #93a3b5;
    --accent: #e09f3e;
    --accent-hover: #f0b354;
    --ok: #3ea66b;
    --err: #d9534f;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", "Microsoft YaHei", system-ui, sans-serif;
    background: var(--bg);
    color: var(--text);
  }
  header {
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    padding: 14px 24px;
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
  }
  .brand { font-size: 18px; font-weight: 700; letter-spacing: 0.3px; }
  .brand span { color: var(--accent); font-size: 13px; margin-left: 8px; font-weight: 500; }
  .wallet {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }
  .pill {
    background: var(--panel-alt);
    border: 1px solid var(--border);
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 13px;
  }
  .pill strong { color: var(--accent); font-size: 15px; margin-left: 4px; }
  select, input {
    background: var(--panel-alt);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 7px 11px;
    font-size: 14px;
  }
  main { max-width: 1240px; margin: 0 auto; padding: 20px 24px 48px; }
  .tabs { display: flex; gap: 8px; margin-bottom: 18px; flex-wrap: wrap; }
  .tab {
    background: var(--panel);
    color: var(--muted);
    border: 1px solid var(--border);
    padding: 9px 16px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
  }
  .tab.active { background: var(--accent); color: #11161c; border-color: var(--accent); }
  .filters { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
  .notice {
    padding: 10px 14px;
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: 14px;
    display: none;
  }
  .notice.ok { display: block; background: rgba(62, 166, 107, 0.18); border: 1px solid var(--ok); }
  .notice.err { display: block; background: rgba(217, 83, 79, 0.18); border: 1px solid var(--err); }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(265px, 1fr));
    gap: 14px;
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 15px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
  }
  .card h3 { margin: 0 0 6px; font-size: 16px; }
  .meta { color: var(--muted); font-size: 12.5px; line-height: 1.5; }
  .card-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 4px; }
  .price { font-size: 17px; font-weight: 700; color: var(--accent); }
  button.buy {
    background: var(--accent);
    color: #11161c;
    border: none;
    border-radius: 6px;
    padding: 8px 14px;
    font-weight: 700;
    cursor: pointer;
    font-size: 13.5px;
  }
  button.buy:hover:not(:disabled) { background: var(--accent-hover); }
  button.buy:disabled { background: var(--border); color: var(--muted); cursor: default; }
  .redeem-box {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 20px;
    max-width: 600px;
  }
  .redeem-row { display: flex; gap: 10px; margin: 12px 0 16px; }
  .redeem-row input { flex: 1; }
  .hint { color: var(--muted); font-size: 13px; line-height: 1.6; }
  code { background: var(--panel-alt); padding: 2px 6px; border-radius: 4px; color: var(--accent); }
</style>
</head>
<body>
<header>
  <div class="brand">WAR THUNDER OFFLINE <span>本地商店 · 切回游戏窗口自动同步档案</span></div>
  <div class="wallet">
    <select id="playerSelect" title="当前账号"></select>
    <div class="pill">GJN 余额 <strong id="gjnVal">0</strong></div>
    <div class="pill">金鹰 <strong id="goldVal">0</strong></div>
    <div class="pill">银狮 <strong id="silverVal">0</strong></div>
    <div class="pill">高级账户 <strong id="premVal">未激活</strong></div>
  </div>
</header>
<main>
  <div id="notice" class="notice"></div>
  <div class="tabs">
    <button class="tab active" data-tab="vehicle-pack">礼包载具</button>
    <button class="tab" data-tab="premium-gjn">高级账户</button>
    <button class="tab" data-tab="eagles">金鹰充值</button>
    <button class="tab" data-tab="redeem">兑换码</button>
  </div>
  <div id="packFilters" class="filters">
    <input id="searchInput" type="search" placeholder="搜索载具名称或代号…" style="min-width:220px">
    <select id="countryFilter"><option value="">全部国家</option></select>
    <select id="rankFilter"><option value="">全部等级</option></select>
  </div>
  <div id="grid" class="grid"></div>
  <div id="redeemPanel" class="redeem-box" style="display:none">
    <h3 style="margin-top:0">激活兑换码</h3>
    <div class="redeem-row">
      <input id="codeInput" type="text" placeholder="输入兑换码，例如 PREMIUM-30D">
      <button id="redeemBtn" class="buy">立即兑换</button>
    </div>
    <div class="hint">
      内置离线兑换码：<br>
      · 高级账户天数：<code>PREMIUM-1D</code>、<code>PREMIUM-7D</code>、<code>PREMIUM-30D</code>、<code>PREMIUM-90D</code>、<code>PREMIUM-365D</code>（或任意 <code>PREMIUM-&lt;天数&gt;D</code>）<br>
      · GJN 充值码：<code>WTO-GJN-100</code>、<code>WTO-GJN-1000</code>（或 <code>GJN-&lt;数量&gt;</code>）<br>
      · 新手礼包（每存档一次）：<code>WTO-STARTER</code>（7 天高级账户 + 1,000 金鹰 + 100 GJN）
    </div>
  </div>
</main>
<script>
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
</script>
</body>
</html>`;
}
