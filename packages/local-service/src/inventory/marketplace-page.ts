/**
 * Single-page HTML UI for the local GJN Marketplace (`/trade.gaijin.net`), supporting
 * vehicle coupons (233), skin coupons (74), attachable coupons (114), decal coupons (19),
 * and unlock/profile-icon coupons (26), including deep links `?viewitem&n=<market_hash_name>`
 * opened from in-game "Find on Marketplace" buttons.
 */
export function renderMarketplacePageHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>War Thunder Offline — 本地 GJN 交易所</title>
<style>
  :root {
    --bg: #0f141b;
    --panel: #17202b;
    --panel-alt: #1e2a38;
    --border: #2c3d52;
    --text: #e6edf5;
    --muted: #93a4b8;
    --gjn: #4cd964;
    --accent: #3b82f6;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
    background: var(--bg);
    color: var(--text);
  }
  header {
    position: sticky;
    top: 0;
    z-index: 10;
    background: rgba(15, 20, 27, 0.96);
    border-bottom: 1px solid var(--border);
    padding: 14px 24px;
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
  }
  .brand h1 { margin: 0; font-size: 19px; letter-spacing: 0.4px; }
  .brand p { margin: 3px 0 0; font-size: 12px; color: var(--muted); }
  .wallet {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }
  .pill {
    background: var(--panel-alt);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 6px 12px;
    font-size: 13px;
  }
  .pill strong.gjn { color: var(--gjn); font-size: 15px; }
  select, input, button {
    font-family: inherit;
    font-size: 13px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--panel);
    color: var(--text);
    padding: 7px 11px;
  }
  button {
    cursor: pointer;
    background: var(--accent);
    border-color: #2563eb;
    font-weight: 600;
  }
  button:hover:not(:disabled) { filter: brightness(1.1); }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  main { max-width: 1320px; margin: 0 auto; padding: 20px 24px 60px; }
  .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
  .tab { background: var(--panel); border: 1px solid var(--border); color: var(--muted); }
  .tab.active { background: var(--accent); border-color: #2563eb; color: #fff; }
  .filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; }
  .filters input { min-width: 250px; }
  #toast {
    display: none;
    margin-bottom: 14px;
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 13px;
    border: 1px solid var(--border);
  }
  #toast.ok { display: block; background: rgba(22, 163, 74, 0.18); border-color: #16a34a; color: #86efac; }
  #toast.err { display: block; background: rgba(239, 68, 68, 0.18); border-color: #ef4444; color: #fca5a5; }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(275px, 1fr));
    gap: 12px;
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 10px;
  }
  .card.highlight { border-color: var(--gjn); box-shadow: 0 0 0 1px var(--gjn); }
  .card h3 { margin: 0 0 4px; font-size: 15px; }
  .meta { font-size: 12px; color: var(--muted); }
  .badges { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
  .badge { font-size: 11px; padding: 2px 7px; border-radius: 4px; background: var(--panel-alt); color: var(--muted); }
  .badge.owned { background: rgba(76, 217, 100, 0.16); color: var(--gjn); }
  .card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 8px;
    border-top: 1px solid rgba(255,255,255,0.06);
  }
  .price { font-weight: 700; font-size: 15px; color: var(--gjn); }
  .link-btn { text-decoration: none; color: var(--muted); font-size: 13px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 6px; }
</style>
</head>
<body>
<header>
  <div class="brand">
    <h1>War Thunder Offline 本地交易所 (GJN Market)</h1>
    <p>购买的兑换券直接存入玩家外部库存并实时推送至游戏（机库 → 道具 → 库存中可直接使用兑换）</p>
  </div>
  <div class="wallet">
    <a class="link-btn" href="/store">前往礼包与金鹰商店</a>
    <select id="accountSelect" title="当前离线账号"></select>
    <div class="pill">GJN 余额：<strong class="gjn" id="balGjn">0</strong> GJN</div>
    <div class="pill">金鹰：<strong id="balGold">0</strong></div>
    <div class="pill">银狮：<strong id="balSilver">0</strong></div>
  </div>
</header>
<main>
  <div id="toast"></div>
  <div class="tabs" id="tabs">
    <button class="tab active" data-cat="all">全部兑换券</button>
    <button class="tab" data-cat="vehicle">市场载具券</button>
    <button class="tab" data-cat="skin">涂装券</button>
    <button class="tab" data-cat="attachable">3D 挂件券</button>
    <button class="tab" data-cat="decal">贴花券</button>
    <button class="tab" data-cat="unlock">头像与解锁券</button>
  </div>
  <div class="filters">
    <select id="countryFilter"><option value="">全部国家</option></select>
    <select id="classFilter">
      <option value="">全部兵种</option>
      <option value="aircraft">固定翼飞机</option>
      <option value="helicopter">直升机</option>
      <option value="tank">陆战载具</option>
      <option value="ship">远洋舰艇</option>
      <option value="boat">近岸舰艇</option>
    </select>
    <input id="searchInput" placeholder="搜索载具、涂装、挂件或编号..." />
  </div>
  <div class="grid" id="grid"></div>
</main>
<script>
const COUNTRY_LABELS = {
  country_usa: '美国', country_germany: '德国', country_ussr: '苏联', country_britain: '英国',
  country_japan: '日本', country_china: '中国', country_italy: '意大利', country_france: '法国',
  country_sweden: '瑞典', country_israel: '以色列'
};
let state = { accounts: [], currentUserId: '', balance: { gjn: 0, goldenEagles: 0, silverLions: 0 }, listings: [] };
let activeCat = 'all';
const initialParams = new URLSearchParams(location.search);
const targetHash = initialParams.get('n') || '';
if (targetHash) {
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('searchInput').value = targetHash;
  });
}

function showToast(msg, ok) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = ok ? 'ok' : 'err';
}

async function loadState(userId) {
  const q = userId ? '?userId=' + encodeURIComponent(userId) : '';
  const res = await fetch('/trade.gaijin.net/api/state' + q);
  state = await res.json();
  renderHeader();
  populateCountries();
  renderGrid();
}

function renderHeader() {
  const sel = document.getElementById('accountSelect');
  sel.innerHTML = '';
  for (const acc of state.accounts) {
    const opt = document.createElement('option');
    opt.value = acc.userId;
    opt.textContent = acc.nick + ' (' + acc.login + ')';
    if (acc.userId === state.currentUserId) opt.selected = true;
    sel.appendChild(opt);
  }
  document.getElementById('balGjn').textContent = state.balance.gjn.toLocaleString();
  document.getElementById('balGold').textContent = state.balance.goldenEagles.toLocaleString();
  document.getElementById('balSilver').textContent = state.balance.silverLions.toLocaleString();
}

function populateCountries() {
  const sel = document.getElementById('countryFilter');
  const prev = sel.value;
  const countries = [...new Set(state.listings.map(l => l.country).filter(Boolean))];
  sel.innerHTML = '<option value="">全部国家</option>';
  for (const c of countries) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = COUNTRY_LABELS[c] || c;
    if (c === prev) opt.selected = true;
    sel.appendChild(opt);
  }
}

function renderGrid() {
  const grid = document.getElementById('grid');
  const country = document.getElementById('countryFilter').value;
  const unitClass = document.getElementById('classFilter').value;
  const q = document.getElementById('searchInput').value.trim().toLowerCase();

  const filtered = state.listings.filter(item => {
    if (activeCat !== 'all' && item.category !== activeCat) return false;
    if (country && item.country !== country) return false;
    if (unitClass && item.unitClass !== unitClass) return false;
    if (q) {
      const hay = (item.title.zh + ' ' + item.title.en + ' ' + item.marketHashName + ' ' + item.itemdefId).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  grid.innerHTML = '';
  for (const item of filtered) {
    const card = document.createElement('div');
    card.className = 'card' + (targetHash && item.marketHashName === targetHash ? ' highlight' : '');
    const titleColor = item.nameColor ? '#' + item.nameColor : '#e6edf5';
    const badges = [];
    if (item.country) badges.push('<span class="badge">' + (COUNTRY_LABELS[item.country] || item.country) + '</span>');
    if (item.rank) badges.push('<span class="badge">' + item.rank + ' 级</span>');
    badges.push('<span class="badge">#' + item.itemdefId + '</span>');
    if (item.couponCount > 0) badges.push('<span class="badge owned">库存持有 x' + item.couponCount + '</span>');
    if (item.alreadyActivated) badges.push('<span class="badge owned">已激活拥有</span>');

    card.innerHTML =
      '<div>' +
        '<h3 style="color:' + titleColor + '">' + escapeHtml(item.title.zh) + '</h3>' +
        '<div class="meta">' + escapeHtml(item.title.en) + ' · ' + escapeHtml(item.subtitle.zh) + '</div>' +
        '<div class="badges">' + badges.join('') + '</div>' +
      '</div>' +
      '<div class="card-foot">' +
        '<span class="price">' + item.gjnCost + ' GJN</span>' +
        '<button data-id="' + item.itemdefId + '">购买兑换券</button>' +
      '</div>';
    card.querySelector('button').addEventListener('click', () => buyCoupon(item.itemdefId));
    grid.appendChild(card);
  }
}

async function buyCoupon(itemdefId) {
  const res = await fetch('/trade.gaijin.net/api/buy', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId: state.currentUserId, itemdefId, quantity: 1 })
  });
  const data = await res.json();
  showToast(data.message, data.ok);
  if (data.ok) await loadState(state.currentUserId);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

document.getElementById('tabs').addEventListener('click', e => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  for (const el of document.querySelectorAll('.tab')) el.classList.remove('active');
  btn.classList.add('active');
  activeCat = btn.dataset.cat;
  renderGrid();
});
document.getElementById('accountSelect').addEventListener('change', e => loadState(e.target.value));
document.getElementById('countryFilter').addEventListener('change', renderGrid);
document.getElementById('classFilter').addEventListener('change', renderGrid);
document.getElementById('searchInput').addEventListener('input', renderGrid);

loadState('');
</script>
</body>
</html>`;
}
