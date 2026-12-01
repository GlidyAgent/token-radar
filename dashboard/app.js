// Token Radar dashboard — static, no network, no fetch.
// Reads window.RADAR (written by main.ts as data.js) and renders the board,
// filters, sorting, a detail view for every protocol, the live-token set
// and the model. Detail navigation uses the hash: #/protocol/<slug>.
(function () {
  var D = window.RADAR;
  if (!D || !D.rows) { document.getElementById('summary').textContent = 'No radar data was loaded.'; return; }
  var rows = D.rows, live = D.live || [];
  var state = { q: '', cat: '', chain: '', tvl: '', score: '', diff: '', watch: false, sort: 'rank', dir: 1, selected: null };
  function $(id) { return document.getElementById(id); }
  function money(n) { if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B'; if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M'; if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K'; return '$' + n; }
  function pct(v) { if (v === null || v === undefined) return '—'; return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function age(v) { if (v === null || v === undefined) return 'unknown'; if (v < 365) return v + 'd'; return (v / 365).toFixed(1) + 'y'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function likClass(l) { return l === 'High' ? 'high' : l === 'Medium' ? 'med' : 'low'; }
  // Populate filter selects from the data itself, never a hand list.
  var cats = [], chains = [];
  rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); }); });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; $('fCat').appendChild(o); });
  chains.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; $('fChain').appendChild(o); });
  $('summary').textContent = D.board_size + ' pre-token protocols ranked · ' + D.watchlist_size + ' on the watchlist (TVL $50M+, no token recorded) · ' + D.early_size + ' below the floor · snapshot ' + D.as_of + ' · model ' + D.model_version;
  $('foot').textContent = 'Source: ' + D.source + ' · Floor $' + (D.floor_usd / 1e6) + 'M · ' + D.model_note;
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.tvl === 's' && r.tvl_usd >= 1e8) return false;
      if (state.tvl === 'm' && (r.tvl_usd < 1e8 || r.tvl_usd >= 1e9)) return false;
      if (state.tvl === 'l' && r.tvl_usd < 1e9) return false;
      if (state.score === 'h' && r.score < 70) return false;
      if (state.score === 'm' && (r.score < 50 || r.score >= 70)) return false;
      if (state.score === 'l' && r.score >= 50) return false;
      if (state.diff && r.farm_difficulty !== state.diff) return false;
      if (state.watch && !r.watchlist) return false;
      return true;
    });
  }
  function sorted(list) {
    var k = state.sort, d = state.dir;
    return list.slice().sort(function (a, b) {
      var x = a[k], y = b[k];
      if (x === null || x === undefined) return 1; if (y === null || y === undefined) return -1;
      if (typeof x === 'string') return x.localeCompare(y) * d;
      return (x - y) * d;
    });
  }
  function renderBoard() {
    var list = sorted(filtered());
    $('count').textContent = list.length + ' of ' + rows.length + ' protocols shown';
    $('rows').innerHTML = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"><td class="rank">#' + r.rank + '</td>' +
        '<td><strong>' + esc(r.name) + '</strong><br><span class="muted">' + esc(r.slug) + '</span> ' + (r.watchlist ? '<span class="badge watch">Watchlist</span>' : '') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc((r.chains || [])[0] || '—') + ((r.chains || []).length > 1 ? ' +' + ((r.chains || []).length - 1) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : '') + '">' + pct(r.change_7d) + '</td>' +
        '<td>' + age(r.age_days) + '</td><td class="num"><strong>' + r.score.toFixed(1) + '</strong><br><span class="badge ' + likClass(r.airdrop_likelihood) + '">' + r.airdrop_likelihood + '</span></td>' +
        '<td class="num implied">' + money(r.implied_value_usd) + '</td><td>' + esc(r.farm_difficulty) + '</td></tr>';
    }).join('') || '<tr><td colspan="10">No protocols match these filters. Reset them to see the full board.</td></tr>';
    Array.prototype.forEach.call(document.querySelectorAll('#rows tr[data-slug]'), function (tr) {
      tr.addEventListener('click', function () { location.hash = '#/protocol/' + tr.getAttribute('data-slug'); });
    });
  }
  function drawChart(canvas, r) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width = Math.max(640, canvas.offsetWidth * 2), h = canvas.height = 320;
    ctx.clearRect(0, 0, w, h);
    var base = r.implied_value_usd / Math.max(r.growth_multiplier * r.maturity_multiplier * r.chain_multiplier, 0.01);
    var tvl7 = r.change_7d === null ? null : r.tvl_usd / (1 + r.change_7d / 100);
    var bars = [];
    if (tvl7 !== null && tvl7 > 0) bars.push(['TVL 7d ago', tvl7]);
    bars.push(['TVL now', r.tvl_usd]); bars.push(['Base FDV', base]); bars.push(['Implied value', r.implied_value_usd]);
    var max = Math.max.apply(null, bars.map(function (b) { return b[1]; }));
    ctx.fillStyle = '#93a5bd'; ctx.font = '18px system-ui';
    ctx.fillText('Derived from the snapshot: TVL 7d ago = TVL / (1 + 7d change). No history series is in the snapshot.', 20, 24);
    bars.forEach(function (b, i) {
      var bw = 140, x = 30 + i * 300, bh = Math.max(8, (b[1] / max) * 180), y = 270 - bh;
      ctx.fillStyle = i === 3 ? '#f5b942' : '#2dd4bf'; ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = '#e8eef7'; ctx.font = '22px system-ui'; ctx.fillText(money(b[1]), x, y - 10);
      ctx.fillStyle = '#93a5bd'; ctx.font = '18px system-ui'; ctx.fillText(b[0], x, 298);
    });
  }
  function renderDetail(slug) {
    var r = rows.filter(function (x) { return x.slug === slug; })[0] || rows[0];
    if (!r) { $('detail').innerHTML = '<p>No protocol selected.</p>'; return; }
    state.selected = r.slug;
    var base = r.implied_value_usd / Math.max(r.growth_multiplier * r.maturity_multiplier * r.chain_multiplier, 0.01);
    var comps = live.filter(function (l) { return l.category === r.category; }).slice(0, 5);
    var down = Math.round(r.implied_value_usd * 0.7), up = Math.round(r.implied_value_usd * 1.5);
    var bd = r.score_breakdown;
    $('detail').innerHTML =
      '<div class="panel"><p><a href="#" id="backBtn">← Back to the board</a></p>' +
      '<h2>' + esc(r.name) + ' <span class="muted">#' + r.rank + ' · ' + esc(r.slug) + '</span></h2>' +
      '<p>' + (r.watchlist ? '<span class="badge watch">Watchlist</span> ' : '') + '<span class="badge">' + esc(r.category || 'Uncategorised') + '</span> <span class="badge ' + likClass(r.airdrop_likelihood) + '">Airdrop likelihood: ' + r.airdrop_likelihood + '</span> <span class="badge">Farm: ' + esc(r.farm_difficulty) + '</span></p>' +
      '<p class="muted">Records no token (market cap, CoinGecko id and symbol are all null in the snapshot). This is a record, not proof it has no token.</p>' +
      '<div class="grid">' +
      '<div class="stat"><span>Implied value</span><b>' + money(r.implied_value_usd) + '</b></div>' +
      '<div class="stat"><span>Score / 100</span><b>' + r.score.toFixed(1) + '</b></div>' +
      '<div class="stat"><span>TVL</span><b>' + money(r.tvl_usd) + '</b></div>' +
      '<div class="stat"><span>7-day TVL change</span><b>' + pct(r.change_7d) + '</b></div>' +
      '<div class="stat"><span>Age (listed)</span><b>' + age(r.age_days) + '</b></div>' +
      '<div class="stat"><span>Chains</span><b>' + (r.chains || []).length + '</b></div></div>' +
      '<h3>Score breakdown — out of 100</h3>' +
      '<p>TVL ' + bd.tvl + ' / 40 · Growth ' + bd.growth + ' / 25 · Maturity ' + bd.maturity + ' / 20 · Chains ' + bd.chains + ' / 15</p>' +
      '<div class="bar"><i style="width:' + r.score + '%"></i></div>' +
      '<h3>Value model</h3><p>Base FDV ' + money(base) + ' = TVL ' + money(r.tvl_usd) + ' × category multiple ' + r.category_multiple.toFixed(3) + ' (median FDV/TVL of live ' + esc(r.category || 'category') + ' tokens in this snapshot). ' +
      'Growth ×' + r.growth_multiplier.toFixed(2) + ' · Maturity ×' + r.maturity_multiplier.toFixed(2) + ' · Chains ×' + r.chain_multiplier.toFixed(2) + ' = implied ' + money(r.implied_value_usd) + '.</p>' +
      '<h3>TVL and value, derived from the snapshot</h3><canvas class="chart" id="chart"></canvas>' +
      '<h3>Live comparables in ' + esc(r.category || 'this category') + '</h3>' +
      (comps.length ? '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>TVL</th><th>Market cap</th><th>FDV / TVL</th></tr></thead><tbody>' + comps.map(function (l) { return '<tr><td>' + esc(l.name) + '</td><td>' + money(l.tvl_usd) + '</td><td>' + money(l.mcap_usd || 0) + '</td><td>' + (l.fdv_tvl === null ? '—' : l.fdv_tvl.toFixed(3)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">No live-token protocol in this category is in the snapshot, so the global median multiple was used.</p>') +
      '<h3>Farm plan — step by step</h3><p>Eligibility: a wallet with no token yet to claim, capital in the ranges below, and at least the hold period shown. Every step names its cost and time.</p>' +
      '<ol class="steps">' + (r.farm_steps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<h3>Risks</h3><p>A token may never launch; TVL can fall; smart contracts can fail; and claim pages can be faked — claim only from the link the protocol itself publishes, and never pay a fee to claim. Farming costs gas and locks capital, and a position can lose value.</p>' +
      '<h3>What would change the ranking</h3><p>If 7-day growth fell 20 points, implied value would drop to about ' + money(down) + '. If TVL rose 50% with the same growth, it would rise to about ' + money(up) + '. If the protocol records a token, it leaves this board for the live-token set. If a higher-ranked protocol grows faster, this row falls even if nothing about it changes.</p></div>';
    drawChart($('chart'), r);
    var back = $('backBtn'); if (back) back.addEventListener('click', function (e) { e.preventDefault(); location.hash = '#/board'; });
  }
  function renderLive() {
    $('liveRows').innerHTML = live.map(function (l) { return '<tr><td><strong>' + esc(l.name) + '</strong></td><td>' + esc(l.category || '—') + '</td><td>' + money(l.tvl_usd) + '</td><td>' + money(l.mcap_usd || 0) + '</td><td>' + (l.fdv_tvl === null ? '—' : l.fdv_tvl.toFixed(3)) + '</td><td>' + pct(l.change_7d) + '</td></tr>'; }).join('');
  }
  function renderMethod() {
    $('methodBody').innerHTML = '<div class="panel method"><h3>Model radar-2, in one paragraph</h3><p>' + esc(D.model_note) + '</p>' +
      '<h3>Comparables (median FDV/TVL, live tokens in this snapshot)</h3><div class="tablewrap"><table><thead><tr><th>Category</th><th>Multiple</th><th>Live tokens counted</th></tr></thead><tbody>' +
      (D.comparables || []).map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td>' + c.multiple.toFixed(3) + '</td><td>' + c.n + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p>Global median multiple: ' + D.global_multiple.toFixed(3) + ' (used where a category has fewer than 3 live tokens). Multiples are clamped to 0.08–0.90.</p>' +
      '<h3>What the snapshot does not carry</h3><p>No fees, no revenue, no users and no TVL history are in the snapshot, so this model invents none of them. A future snapshot that carries them could add a revenue and an activity factor; until then, TVL, growth, age and chain breadth are the honest inputs.</p>' +
      '<h3>Exclusions</h3><p>Wrapped, staked and bridged products, exchanges, and versioned pools are excluded from every row, using the same rule as the watchlist — not only from the watchlist rows.</p></div>';
  }
  function show(tab) {
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === tab); });
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    var id = tab === 'board' ? 'view-board' : tab === 'detail' ? 'view-detail' : tab === 'live' ? 'view-live' : 'view-method';
    $(id).classList.add('active');
    if (tab === 'detail') renderDetail(state.selected || (rows[0] && rows[0].slug));
    if (tab === 'live') renderLive();
    if (tab === 'method') renderMethod();
  }
  document.querySelectorAll('.tabs button').forEach(function (b) { b.addEventListener('click', function () { var t = b.getAttribute('data-tab'); if (t === 'detail') { location.hash = state.selected ? '#/protocol/' + state.selected : '#/detail'; } else { location.hash = '#/' + t; } }); });
  document.querySelectorAll('#board th[data-sort]').forEach(function (th) { th.addEventListener('click', function () { var k = th.getAttribute('data-sort'); if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = 1; } renderBoard(); }); });
  function bind(id, ev, fn) { $(id).addEventListener(ev, fn); }
  bind('q', 'input', function (e) { state.q = e.target.value; renderBoard(); });
  bind('fCat', 'change', function (e) { state.cat = e.target.value; renderBoard(); });
  bind('fChain', 'change', function (e) { state.chain = e.target.value; renderBoard(); });
  bind('fTvl', 'change', function (e) { state.tvl = e.target.value; renderBoard(); });
  bind('fScore', 'change', function (e) { state.score = e.target.value; renderBoard(); });
  bind('fDiff', 'change', function (e) { state.diff = e.target.value; renderBoard(); });
  bind('fWatch', 'change', function (e) { state.watch = e.target.checked; renderBoard(); });
  bind('reset', 'click', function () { state.q = ''; state.cat = ''; state.chain = ''; state.tvl = ''; state.score = ''; state.diff = ''; state.watch = false; $('q').value = ''; $('fCat').value = ''; $('fChain').value = ''; $('fTvl').value = ''; $('fScore').value = ''; $('fDiff').value = ''; $('fWatch').checked = false; renderBoard(); });
  // Screenshot / deep-link support: ?view=detail&slug=… or ?view=filtered&cat=…
  var params = new URLSearchParams(location.search);
  if (params.get('cat')) { state.cat = params.get('cat'); $('fCat').value = state.cat; }
  if (params.get('chain')) { state.chain = params.get('chain'); $('fChain').value = state.chain; }
  if (params.get('score') === 'h') { state.score = 'h'; $('fScore').value = 'h'; }
  if (params.get('watch') === '1') { state.watch = true; $('fWatch').checked = true; }
  function route() {
    var h = location.hash || '#/board';
    if (h.indexOf('#/protocol/') === 0) { state.selected = decodeURIComponent(h.slice(11)); show('detail'); }
    else if (h === '#/detail') show('detail');
    else if (h === '#/live') show('live');
    else if (h === '#/method') show('method');
    else show('board');
  }
  window.addEventListener('hashchange', route);
  renderBoard(); renderLive(); renderMethod(); route();
})();
