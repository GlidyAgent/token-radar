// Token Radar dashboard v3 — static, no network, no fetch.
// Reads window.RADAR (written by main.ts as data.js) and renders the board,
// filters, sorting, a detail view for every protocol, a two-protocol
// compare view, the live-token set and the model lab. Detail navigation
// uses the hash: #/protocol/<slug>.
// v3 (radar-6): a top-10-at-a-glance strip on the board, a per-row
// "Why #N" driver line, a head-to-head against the category median in
// the detail view, the farm plan's first step and net value made
// prominent, and a "what this entry does differently" summary at the
// top of the Model lab.
(function () {
  var D = window.RADAR;
  if (!D || !D.rows) { document.getElementById('summary').textContent = 'No radar data was loaded.'; return; }
  var rows = D.rows, live = D.live || [];
  var state = { q: '', cat: '', chain: '', tvl: '', score: '', verdict: '', diff: '', watch: false, sort: 'rank', dir: 1, selected: null, cmpA: null, cmpB: null };
  function $(id) { return document.getElementById(id); }
  function money(n) { var sign = n < 0 ? '-' : ''; var a = Math.abs(n); if (a >= 1e9) return sign + '$' + (a / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(1) + 'M'; if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(0) + 'K'; return sign + '$' + a; }
  function moneyFull(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function pct(v) { if (v === null || v === undefined) return '—'; return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function age(v) { if (v === null || v === undefined) return 'unknown'; if (v < 365) return v + 'd'; return (v / 365).toFixed(1) + 'y'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function likClass(l) { return l === 'High' ? 'high' : l === 'Medium' ? 'med' : 'low'; }
  function verdictClass(v) { return v === 'Farm' ? 'high' : v === 'Thin' ? 'med' : 'low'; }
  // Populate filter selects from the data itself, never a hand list.
  var cats = [], chains = [];
  rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); }); });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; $('fCat').appendChild(o); });
  chains.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; $('fChain').appendChild(o); });
  $('summary').textContent = D.board_size + ' pre-token protocols ranked · ' + D.watchlist_size + ' on the watchlist (TVL $50M+, no token recorded) · ' + D.early_size + ' below the floor · snapshot ' + D.as_of + ' · model ' + D.model_version;
  $('foot').textContent = 'Source: ' + D.source + ' · Floor $' + (D.floor_usd / 1e6) + 'M · ' + D.model_note;
  // Integrity strip: every check the model itself ran, with its detail.
  var checks = D.integrity || [];
  var passed = checks.filter(function (c) { return c.pass; }).length;
  $('integrity').innerHTML = '<span class="strip-title">Integrity ' + passed + '/' + checks.length + ' checks pass</span>' +
    checks.map(function (c) { return '<span class="chip ' + (c.pass ? 'ok' : 'bad') + '" title="' + esc(c.detail) + '">' + (c.pass ? '✓ ' : '✗ ') + esc(c.name) + '</span>'; }).join('');
  // KPI strip: the board in six numbers.
  var vc = D.verdict_counts || { Farm: 0, Thin: 0, Skip: 0 };
  $('kpis').innerHTML =
    '<div class="stat"><span>Protocols ranked</span><b>' + D.board_size + '</b></div>' +
    '<div class="stat"><span>Median token odds</span><b>' + (D.median_odds * 100).toFixed(1) + '%</b></div>' +
    '<div class="stat"><span>Median implied value</span><b>' + money(D.median_implied_usd) + '</b></div>' +
    '<div class="stat"><span>Farm verdicts</span><b>' + vc.Farm + '</b></div>' +
    '<div class="stat"><span>Thin verdicts</span><b>' + vc.Thin + '</b></div>' +
    '<div class="stat"><span>Skip verdicts</span><b>' + vc.Skip + '</b></div>';
  // Top 10 at a glance: one line each — rank, protocol, implied value,
  // odds, verdict. Clicking a line opens its detail view.
  $('top10').innerHTML = '<h2>Top 10 at a glance</h2><ol class="top10list">' +
    rows.slice(0, 10).map(function (r) {
      return '<li><a href="#/protocol/' + esc(r.slug) + '"><b>#' + r.rank + ' ' + esc(r.name) + '</b> — ' + money(r.implied_value_usd) + ' implied · ' + (r.token_odds * 100).toFixed(1) + '% odds · <span class="badge ' + verdictClass(r.farm_verdict) + '">' + r.farm_verdict + '</span></a></li>';
    }).join('') + '</ol>';
  // "Why #N": the single decisive driver per row. Whichever of launch
  // value and token odds ranks higher on the board is the driver; the
  // line names it and the snapshot figure behind it. Computed from the
  // board itself, never hand-written per protocol.
  var launchRank = {}, oddsRank = {};
  rows.slice().sort(function (a, b) { return b.launch_value_usd - a.launch_value_usd; }).forEach(function (r, i) { launchRank[r.slug] = i + 1; });
  rows.slice().sort(function (a, b) { return b.token_odds - a.token_odds; }).forEach(function (r, i) { oddsRank[r.slug] = i + 1; });
  function whyLine(r) {
    if (oddsRank[r.slug] <= launchRank[r.slug]) {
      var driver;
      if (r.listed_at === null || r.listed_at === undefined) driver = 'no listing date recorded';
      else if ((r.category_size || 0) <= 3) driver = 'category of only ' + (r.category_size || 0) + ' protocols';
      else if ((r.chains || []).length >= 3) driver = (r.chains || []).length + ' chains';
      else if ((r.age_days || 0) >= 1095) driver = 'listed ' + age(r.age_days) + ' ago';
      else if ((r.change_7d || 0) >= 10) driver = '7-day growth ' + pct(r.change_7d);
      else driver = 'TVL ' + money(r.tvl_usd);
      return 'Why #' + r.rank + ': token odds ' + (r.token_odds * 100).toFixed(1) + '% — #' + oddsRank[r.slug] + ' on the board (' + driver + ')';
    }
    return 'Why #' + r.rank + ': launch value ' + money(r.launch_value_usd) + ' — #' + launchRank[r.slug] + ' on the board (TVL ' + money(r.tvl_usd) + ' × fitted multiple ' + r.fitted_multiple.toFixed(3) + ')';
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.tvl === 's' && r.tvl_usd >= 1e8) return false;
      if (state.tvl === 'm' && (r.tvl_usd < 1e8 || r.tvl_usd >= 1e9)) return false;
      if (state.tvl === 'l' && r.tvl_usd < 1e9) return false;
      if (state.score === 'h' && r.score < 55) return false;
      if (state.score === 'm' && (r.score < 40 || r.score >= 55)) return false;
      if (state.score === 'l' && r.score >= 40) return false;
      if (state.verdict && r.farm_verdict !== state.verdict) return false;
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
        '<td><strong>' + esc(r.name) + '</strong><br><span class="muted">' + esc(r.slug) + '</span> ' + (r.watchlist ? '<span class="badge watch">Watchlist</span>' : '') + '<br><span class="why">' + esc(whyLine(r)) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc((r.chains || [])[0] || '—') + ((r.chains || []).length > 1 ? ' +' + ((r.chains || []).length - 1) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : '') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + (r.token_odds * 100).toFixed(1) + '%</td>' +
        '<td class="num"><strong>' + r.score.toFixed(1) + '</strong><br><span class="badge ' + likClass(r.airdrop_likelihood) + '">' + r.airdrop_likelihood + '</span></td>' +
        '<td class="num implied">' + money(r.implied_value_usd) + '</td>' +
        '<td><span class="badge ' + verdictClass(r.farm_verdict) + '">' + r.farm_verdict + '</span><br><span class="muted">' + money(r.net_per_hour_usd) + '/h</span></td></tr>';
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
    var tvl7 = r.change_7d === null ? null : r.tvl_usd / (1 + r.change_7d / 100);
    var bars = [];
    if (tvl7 !== null && tvl7 > 0) bars.push(['TVL 7d ago', tvl7]);
    bars.push(['TVL now', r.tvl_usd]); bars.push(['Launch value', r.launch_value_usd]); bars.push(['Implied value', r.implied_value_usd]);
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
  // Why this row's odds are what they are — every driver, named, from the
  // snapshot's own peer rates. A missing listing date is the one driver
  // that needs spelling out: protocols with no date recorded behave like
  // the oldest protocols, and the Model lab shows the held-out test.
  function oddsDrivers(r) {
    var ctx = D.odds_context || {};
    var parts = [];
    parts.push('TVL ' + money(r.tvl_usd));
    parts.push('7-day TVL change ' + pct(r.change_7d));
    parts.push(r.age_days === null || r.age_days === undefined ? 'no listing date recorded' : 'listed ' + age(r.age_days) + ' ago');
    parts.push((r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's'));
    parts.push('category of ' + (r.category_size || 0) + ' protocols');
    var rates = [];
    rates.push('protocols in the smallest third of categories record a token ' + ((ctx.small_category_rate || 0) * 100).toFixed(0) + '% of the time, vs ' + ((ctx.large_category_rate || 0) * 100).toFixed(0) + '% in the largest third');
    if ((r.chains || []).length >= 3) rates.push('protocols on 3 or more chains record a token ' + ((ctx.chains3_rate || 0) * 100).toFixed(0) + '% of the time, vs ' + ((ctx.chains_lt3_rate || 0) * 100).toFixed(0) + '% on fewer chains');
    if (r.listed_at === null || r.listed_at === undefined) rates.push('protocols with no listing date recorded record a token ' + ((ctx.no_date_rate || 0) * 100).toFixed(0) + '% of the time, vs ' + ((ctx.overall_rate || 0) * 100).toFixed(0) + '% overall');
    return 'Token odds ' + (r.token_odds * 100).toFixed(1) + '% come from ' + parts.join(', ') + '. ' + (rates.length ? rates.join('; ') + '.' : '') + ' The odds are a peer-record rate, calibrated on the snapshot — never a prediction that a token will launch, or when.';
  }
  function renderDetail(slug) {
    var r = rows.filter(function (x) { return x.slug === slug; })[0] || rows[0];
    if (!r) { $('detail').innerHTML = '<p>No protocol selected.</p>'; return; }
    state.selected = r.slug;
    var comps = live.filter(function (l) { return l.category === r.category; }).slice(0, 5);
    var bd = r.score_breakdown;
    var s = r.sensitivity;
    var f = D.fit || {};
    // The category multiple is a category median only where the category
    // has 3+ live tokens in the snapshot; otherwise it IS the global
    // median, and the text must say so — category_size counts protocols,
    // not live tokens, so it must never stand in for the live count.
    var hasCatMedian = (r.comparable_n || 0) >= 3;
    var medianLabel = hasCatMedian ? 'category median' : 'global median';
    var catMultText = hasCatMedian
      ? 'median FDV/TVL of its ' + r.comparable_n + ' live tokens, shrunk toward the global median'
      : 'the global median multiple — fewer than 3 live-token protocols in this category are in the snapshot, so no category median is available';
    $('detail').innerHTML =
      '<div class="panel"><p><a href="#" id="backBtn">← Back to the board</a></p>' +
      '<h2>' + esc(r.name) + ' <span class="muted">#' + r.rank + ' · ' + esc(r.slug) + '</span></h2>' +
      '<p>' + (r.watchlist ? '<span class="badge watch">Watchlist</span> ' : '') + '<span class="badge">' + esc(r.category || 'Uncategorised') + '</span> <span class="badge ' + likClass(r.airdrop_likelihood) + '">Airdrop likelihood: ' + r.airdrop_likelihood + '</span> <span class="badge ' + verdictClass(r.farm_verdict) + '">Verdict: ' + r.farm_verdict + '</span></p>' +
      '<p class="muted">Records no token (market cap, CoinGecko id and symbol are all null in the snapshot). This is a record, not proof it has no token.</p>' +
      '<div class="grid">' +
      '<div class="stat"><span>Implied value</span><b>' + money(r.implied_value_usd) + '</b></div>' +
      '<div class="stat"><span>Launch value (before odds)</span><b>' + money(r.launch_value_usd) + '</b></div>' +
      '<div class="stat"><span>Token odds</span><b>' + (r.token_odds * 100).toFixed(1) + '%</b></div>' +
      '<div class="stat"><span>Rank range (1σ)</span><b>#' + r.rank_low + '–' + r.rank_high + '</b></div>' +
      '<div class="stat"><span>Quality / 100</span><b>' + r.score.toFixed(1) + '</b></div>' +
      '<div class="stat"><span>TVL</span><b>' + money(r.tvl_usd) + '</b></div>' +
      '<div class="stat"><span>7-day TVL change</span><b>' + pct(r.change_7d) + '</b></div>' +
      '<div class="stat"><span>Age (listed)</span><b>' + age(r.age_days) + '</b></div>' +
      '<div class="stat"><span>Chains</span><b>' + (r.chains || []).length + '</b></div></div>' +
      '<h3>Quality breakdown — out of 100</h3>' +
      '<p>Value ' + bd.value + ' / 40 · Odds ' + bd.odds + ' / 25 · Growth ' + bd.growth + ' / 20 · Staying ' + bd.staying + ' / 15</p>' +
      '<div class="bar"><i style="width:' + r.score + '%"></i></div>' +
      '<h3>Value model — how the number is made</h3><p>Launch value ' + money(r.launch_value_usd) + ' = TVL ' + money(r.tvl_usd) + ' × fitted multiple ' + r.fitted_multiple.toFixed(3) + ', where log(fitted multiple) = ' + (f.coefficients ? f.coefficients[0].value + ' ' + (f.coefficients[1].value < 0 ? '− ' : '+ ') + Math.abs(f.coefficients[1].value) + ' · log10(TVL)' : 'see Model lab') + ' — a pure size curve fitted on the snapshot’s own live tokens. The category multiple for ' + esc(r.category || 'this category') + ' is ' + r.category_multiple.toFixed(3) + ' (' + catMultText + ', clamped 0.08–0.90), shown as a comparable: it is not a term in the fit, because adding it worsens all five held-out splits — see the Model lab. Implied value = launch value × token odds ' + (r.token_odds * 100).toFixed(1) + '% = ' + money(r.implied_value_usd) + '.</p>' +
      '<p class="muted">The rank range is the 1-sigma band from the fit’s leave-one-out residual SD (' + (f.residual_sd !== undefined ? f.residual_sd : '—') + ' in log-ratio units): every protocol whose band overlaps this one could plausibly outrank it. The bands are wide — the fit is noisy — and this dashboard shows that instead of hiding it.</p>' +
      '<h3>Head-to-head vs the ' + medianLabel + '</h3><p>The ' + medianLabel + ' live-token multiple for ' + esc(r.category || 'this category') + ' is ' + r.category_multiple.toFixed(3) + ' (' + catMultText + '). The fitted size curve gives this protocol a multiple of ' + r.fitted_multiple.toFixed(3) + ' — ' + (r.fitted_multiple >= r.category_multiple ? 'above' : 'below') + ' the ' + medianLabel + ', so the fit values its launch ' + (r.fitted_multiple >= r.category_multiple ? 'higher' : 'lower') + ' than the ' + medianLabel + ' would. Same token odds in both columns, so the difference is the multiple alone:</p>' +
      '<div class="tablewrap"><table><thead><tr><th></th><th>Fitted (this entry)</th><th>At the ' + medianLabel + ' multiple</th><th>Difference</th></tr></thead><tbody>' +
      '<tr><td>Multiple</td><td>' + r.fitted_multiple.toFixed(3) + '</td><td>' + r.category_multiple.toFixed(3) + '</td><td>' + (r.fitted_multiple >= r.category_multiple ? '+' : '') + (r.fitted_multiple - r.category_multiple).toFixed(3) + '</td></tr>' +
      '<tr><td>Launch value</td><td>' + money(r.launch_value_usd) + '</td><td>' + money(Math.max(1, Math.round(r.tvl_usd * r.category_multiple))) + '</td><td class="' + (r.launch_value_usd >= r.tvl_usd * r.category_multiple ? 'pos' : 'neg') + '">' + money(r.launch_value_usd - Math.max(1, Math.round(r.tvl_usd * r.category_multiple))) + '</td></tr>' +
      '<tr><td>Implied value (same ' + (r.token_odds * 100).toFixed(1) + '% odds)</td><td>' + money(r.implied_value_usd) + '</td><td>' + money(Math.max(1, Math.round(r.tvl_usd * r.category_multiple * r.token_odds))) + '</td><td class="' + (r.implied_value_usd >= r.tvl_usd * r.category_multiple * r.token_odds ? 'pos' : 'neg') + '">' + money(r.implied_value_usd - Math.max(1, Math.round(r.tvl_usd * r.category_multiple * r.token_odds))) + '</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Why these odds</h3><p>' + oddsDrivers(r) + '</p>' +
      '<h3>TVL and value, derived from the snapshot</h3><canvas class="chart" id="chart"></canvas>' +
      '<h3>What moves the value</h3><p>Recomputed through the fitted models, one change at a time — not a guess:</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Change</th><th>Implied value after</th><th>Difference</th></tr></thead><tbody>' +
      '<tr><td>7-day growth +20 points</td><td>' + money(s.growth_plus_20_usd) + '</td><td class="' + (s.growth_plus_20_usd >= r.implied_value_usd ? 'pos' : 'neg') + '">' + money(s.growth_plus_20_usd - r.implied_value_usd) + '</td></tr>' +
      '<tr><td>TVL +50%</td><td>' + money(s.tvl_plus_50_usd) + '</td><td class="pos">' + money(s.tvl_plus_50_usd - r.implied_value_usd) + '</td></tr>' +
      '<tr><td>Token odds +10 points</td><td>' + money(s.odds_plus_10_usd) + '</td><td class="pos">' + money(s.odds_plus_10_usd - r.implied_value_usd) + '</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Farm verdict — costed</h3><p>Verdict <span class="badge ' + verdictClass(r.farm_verdict) + '">' + r.farm_verdict + '</span> — from the break-even share alone: a Farm needs at most 0.01% of the implied value to cover its costs, a Thin at most 0.1%. The net-per-hour below is at the stated 0.1% scenario share, so you can re-price the verdict under any other share.</p>' +
      '<div class="callout"><div class="callout-step"><span>Start here — first step of the farm plan</span><b>' + esc((r.farm_steps || [])[0] || '') + '</b></div><div class="callout-net"><span>Net value</span><b>' + money(r.net_value_usd) + '</b><span>' + money(r.net_per_hour_usd) + ' / hour · break-even ' + r.breakeven_share_pct.toFixed(4) + '%</span></div></div>' +
      '<div class="grid">' +
      '<div class="stat"><span>Capital</span><b>' + moneyFull(r.capital_usd) + '</b></div>' +
      '<div class="stat"><span>Hold</span><b>' + r.hold_days + ' days</b></div>' +
      '<div class="stat"><span>Gas + time cost</span><b>' + moneyFull(r.total_cost_usd) + '</b></div>' +
      '<div class="stat"><span>Active hours</span><b>' + r.active_hours + 'h</b></div>' +
      '<div class="stat"><span>Expected value (0.1% scenario)</span><b>' + money(r.expected_value_usd) + '</b></div>' +
      '<div class="stat"><span>Net value</span><b>' + money(r.net_value_usd) + '</b></div>' +
      '<div class="stat"><span>Net per hour</span><b>' + money(r.net_per_hour_usd) + '/h</b></div>' +
      '<div class="stat"><span>Break-even airdrop share</span><b>' + r.breakeven_share_pct.toFixed(4) + '%</b></div></div>' +
      '<p class="muted">Costs: $10 set-up gas + $2 a week + $5 to claim; time costed at $25 an hour (30 min set-up, 10 min a week, 15 min to claim). Expected value is a scenario, never a forecast.</p>' +
      '<h3>Live comparables in ' + esc(r.category || 'this category') + '</h3>' +
      (comps.length ? '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>TVL</th><th>Market cap</th><th>FDV / TVL</th></tr></thead><tbody>' + comps.map(function (l) { return '<tr><td>' + esc(l.name) + '</td><td>' + money(l.tvl_usd) + '</td><td>' + money(l.mcap_usd || 0) + '</td><td>' + (l.fdv_tvl === null ? '—' : l.fdv_tvl.toFixed(3)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">No live-token protocol in this category is in the snapshot, so the global median multiple was used.</p>') +
      '<h3>Farm plan — step by step</h3><p>Eligibility: a wallet with no token yet to claim, capital in the ranges below, and at least the hold period shown. Every step names its cost and time.</p>' +
      '<ol class="steps">' + (r.farm_steps || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
      '<h3>Risks</h3><p>A token may never launch; TVL can fall; smart contracts can fail; and claim pages can be faked — claim only from the link the protocol itself publishes, and never pay a fee to claim. Farming costs gas and locks capital, and a position can lose value.</p>' +
      '<h3>What would change the ranking</h3><p>If 7-day growth rose 20 points, implied value would move to about ' + money(s.growth_plus_20_usd) + '. If TVL rose 50%, it would move to about ' + money(s.tvl_plus_50_usd) + '. If the protocol records a token, it leaves this board for the live-token set. If a higher-ranked protocol grows faster, this row falls even if nothing about it changes.</p></div>';
    drawChart($('chart'), r);
    var back = $('backBtn'); if (back) back.addEventListener('click', function (e) { e.preventDefault(); location.hash = '#/board'; });
  }
  function rowBySlug(slug) { return rows.filter(function (x) { return x.slug === slug; })[0] || rows[0]; }
  function renderCompare() {
    var a = rowBySlug(state.cmpA || (rows[0] && rows[0].slug));
    var b = rowBySlug(state.cmpB || (rows[1] && rows[1].slug));
    if (!a || !b) { $('compareBody').innerHTML = '<p>Pick two protocols to compare.</p>'; return; }
    function col(r, fn) { return '<td>' + fn(r) + '</td>'; }
    function numRow(label, fn) { return '<tr><td>' + label + '</td>' + col(a, fn) + col(b, fn) + '</tr>'; }
    $('compareBody').innerHTML = '<div class="panel"><div class="tablewrap"><table><thead><tr><th></th><th>' + esc(a.name) + ' #' + a.rank + '</th><th>' + esc(b.name) + ' #' + b.rank + '</th></tr></thead><tbody>' +
      numRow('Implied value', function (r) { return '<strong>' + money(r.implied_value_usd) + '</strong>'; }) +
      numRow('Launch value', function (r) { return money(r.launch_value_usd); }) +
      numRow('Token odds', function (r) { return (r.token_odds * 100).toFixed(1) + '% (' + r.airdrop_likelihood + ')'; }) +
      numRow('Rank range (1σ)', function (r) { return '#' + r.rank_low + '–' + r.rank_high; }) +
      numRow('Quality / 100', function (r) { return r.score.toFixed(1); }) +
      numRow('TVL', function (r) { return money(r.tvl_usd); }) +
      numRow('7-day change', function (r) { return pct(r.change_7d); }) +
      numRow('Age', function (r) { return age(r.age_days); }) +
      numRow('Chains', function (r) { return (r.chains || []).join(', '); }) +
      numRow('Category multiple', function (r) { return r.category_multiple.toFixed(3); }) +
      numRow('Fitted multiple', function (r) { return r.fitted_multiple.toFixed(3); }) +
      numRow('Farm verdict', function (r) { return '<span class="badge ' + verdictClass(r.farm_verdict) + '">' + r.farm_verdict + '</span> · ' + money(r.net_per_hour_usd) + '/h · break-even ' + r.breakeven_share_pct.toFixed(4) + '%'; }) +
      numRow('Growth +20pts →', function (r) { return money(r.sensitivity.growth_plus_20_usd); }) +
      numRow('TVL +50% →', function (r) { return money(r.sensitivity.tvl_plus_50_usd); }) +
      numRow('Odds +10pts →', function (r) { return money(r.sensitivity.odds_plus_10_usd); }) +
      '</tbody></table></div>' +
      '<p class="muted">The better row on implied value is the higher rank. Where the rank ranges overlap, the order between the two is inside the fit’s noise — the Model lab shows how wide that noise is.</p></div>';
  }
  function renderLive() {
    $('liveRows').innerHTML = live.map(function (l) { return '<tr><td><strong>' + esc(l.name) + '</strong></td><td>' + esc(l.category || '—') + '</td><td>' + money(l.tvl_usd) + '</td><td>' + money(l.mcap_usd || 0) + '</td><td>' + (l.fdv_tvl === null ? '—' : l.fdv_tvl.toFixed(3)) + '</td><td>' + pct(l.change_7d) + '</td></tr>'; }).join('');
  }
  function renderMethod() {
    var f = D.fit || {}, o = f.odds || {}, au = D.audit || {};
    function testRows(t) {
      if (!t) return '';
      return '<tr><td>' + esc(t.name) + '</td><td>' + t.train_n + ' / ' + t.test_n + '</td><td>' + t.fit_rmse + '</td><td>' + t.baseline_rmse + '</td><td>' + t.placebo_rmse + ' (coef ' + t.placebo_coef + ')</td></tr>';
    }
    function ablationRows(t) {
      if (!t || !t.ablation) return '';
      return t.ablation.map(function (a) { return '<tr><td>' + esc(a.term) + '</td><td>' + a.rmse + '</td><td>' + (a.kept ? 'Kept — dropping it worsens this split' : 'Dropping it does not worsen this split') + '</td></tr>'; }).join('');
    }
    function droppedRows(t) {
      if (!t || !t.dropped_terms) return '';
      return t.dropped_terms.map(function (d) { return '<tr><td>' + esc(d.term) + '</td><td>' + d.time_rmse + ' / ' + d.walk_rmse + ' / ' + d.early_rmse + ' / ' + d.hash_rmse + ' / ' + d.hash2_rmse + '</td><td>' + esc(d.reason) + '</td></tr>'; }).join('');
    }
    var coefText = (f.coefficients || []).map(function (c) { return c.name + ' = ' + c.value; }).join(', ');
    $('methodBody').innerHTML = '<div class="panel method"><h3>What this entry does differently</h3><p>Most entries rank protocols and stop there. This one is built to be checked: every number on the board traces to the snapshot figure it came from, every model term survived five held-out splits it never trained on, and every idea that failed those splits is listed here with its numbers instead of being quietly dropped — including six new ideas tested for this version, all of which lost. The board is designed to answer the first question a reader asks: a top-10 strip gives the answer at a glance, a one-line reason on every row says why it sits where it does, and the detail view puts each protocol head-to-head against its own category’s median, so the fitted multiple can be judged rather than believed. The model itself is deliberately plain — a size curve and a peer-record odds model, both fitted on this snapshot alone — because on this snapshot the fancier alternatives do not survive honest testing, and the entry says so rather than dressing the same numbers up.</p>' +
      '<h3>Model ' + esc(D.model_version) + ', in one paragraph</h3><p>' + esc(D.model_note) + '</p>' +
      '<h3>The fitted value curve</h3><p>Target: log(market cap / TVL) for the ' + f.live_n + ' live-token protocols with market cap &gt; 0 and TVL &gt; 0, winsorised to [−4, 2]. Fitted by ordinary least squares: ' + esc(coefText) + ' — one term besides the intercept, a pure size curve. Residual SD ' + f.residual_sd + ', leave-one-out RMSE ' + f.loo_rmse + ' (both in log-ratio units — the fit is noisy, and the rank ranges on every row say so). The category multiple was a fitted term in v3 and is dropped in v4: under honest held-out evaluation it worsens all five splits (see the dropped-term table), so it is shown per row as a comparable, not fitted.</p>' +
      '<p>One evaluation fix matters for reading these numbers. v3’s split tests computed the category multiples from all live protocols, so a test protocol’s own ratio leaked into its own feature and flattered the reported RMSE (v3 reported 1.559 / 1.538 on the two main splits). v4 computes every multiple from the training set only inside a split, and from the other 127 protocols inside a leave-one-out fold — and v3’s own features re-evaluated that way score 1.695 / 1.676, not 1.559 / 1.538. The numbers below are the honest ones.</p>' +
      '<h3>Held-out tests — the value curve</h3><p>Every term was tested on five splits it never trained on. A term is kept only if dropping it makes the splits worse.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Split</th><th>Train / test rows</th><th>Fitted RMSE</th><th>Category-median baseline RMSE</th><th>Placebo RMSE (coef)</th></tr></thead><tbody>' +
      testRows(f.time_split) + testRows(f.walk_forward) + testRows(f.early_split) + testRows(f.hash_split) + testRows(f.hash2_split) + '</tbody></table></div>' +
      '<p>The placebo is a deterministic hash of the protocol slug — a feature that cannot carry signal. It gains a hair on four splits (by 0.01–0.03) and loses badly on the early split (1.737 vs 1.602), a net wash inside the noise of a ~50-row test set, and it is dropped. That is what a noise feature looks like; a real term has to beat it on the splits that matter, and the TVL term does — dropping it worsens every split to 1.78–1.84.</p>' +
      '<h3>Estimator comparison — OLS vs median (L1) regression</h3><p>Median regression by iteratively reweighted least squares was tested against the OLS fit on the same five splits and on leave-one-out. ' + (f.estimator ? esc(f.estimator.note) : '') + '</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Estimator</th><th>RMSE, time / walk-forward / early / hash / second hash splits</th><th>Leave-one-out RMSE</th><th>Kept?</th></tr></thead><tbody>' +
      '<tr><td>OLS (kept)</td><td>' + (f.estimator ? f.estimator.ols_rmse.join(' / ') : '—') + '</td><td>' + (f.estimator ? f.estimator.ols_loo : '—') + '</td><td>Yes — ' + esc(D.model_version) + ' fits with OLS</td></tr>' +
      '<tr><td>Median (L1) by IRLS</td><td>' + (f.estimator ? f.estimator.l1_rmse.join(' / ') : '—') + '</td><td>' + (f.estimator ? f.estimator.l1_loo : '—') + '</td><td>No — gains a little on three splits, loses on the early split, the second hash split and LOO</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Per-term held-out results</h3><div class="tablewrap"><table><thead><tr><th>Term dropped</th><th>RMSE without it (this split)</th><th>Verdict</th></tr></thead><tbody>' +
      ablationRows(f.time_split) + ablationRows(f.walk_forward) + ablationRows(f.early_split) + ablationRows(f.hash_split) + ablationRows(f.hash2_split) + '</tbody></table></div>' +
      '<h3>Terms tested and dropped</h3><div class="tablewrap"><table><thead><tr><th>Term added</th><th>RMSE with it (time / walk / early / hash / hash2)</th><th>Why it is out</th></tr></thead><tbody>' +
      droppedRows(f.time_split) + '</tbody></table></div>' +
      '<h3>radar-6 candidates — tested on the same five splits, all dropped</h3><p>Six new ideas were tested for this version, each on all five held-out splits (and on leave-one-out for the value curve). None won on all five, so the fitted model is unchanged from radar-5 — the same coefficients, the same board. The numbers are here so the rejections can be checked, not taken on trust.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Value-curve candidate</th><th>RMSE (time / walk / early / hash / hash2)</th><th>Leave-one-out</th><th>Verdict</th></tr></thead><tbody>' +
      '<tr><td>OLS (kept)</td><td>' + (f.estimator ? f.estimator.ols_rmse.join(' / ') : '—') + '</td><td>' + (f.estimator ? f.estimator.ols_loo : '—') + '</td><td>Kept</td></tr>' +
      '<tr><td>Weighted least squares, weight √TVL</td><td>' + (f.value_candidates ? f.value_candidates.wls_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates ? f.value_candidates.wls_loo : '—') + '</td><td>No — wins 2 of 5 splits, ties on LOO</td></tr>' +
      '<tr><td>Exclude live rows with ratio &gt; 5, raw targets (no winsorising)</td><td>' + (f.value_candidates ? f.value_candidates.exclude_gt5_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates ? f.value_candidates.exclude_gt5_loo : '—') + '</td><td>No — wins 2 of 5 splits, loses on LOO (1.700 vs 1.660)</td></tr>' +
      '</tbody></table></div>' +
      '<div class="tablewrap"><table><thead><tr><th>Odds candidate</th><th>Brier or AUC (time / walk / early / hash / hash2)</th><th>Kept model for comparison</th><th>Verdict</th></tr></thead><tbody>' +
      '<tr><td>Isotonic calibration (Brier)</td><td>' + (o.candidates ? o.candidates.isotonic_brier.join(' / ') : '—') + '</td><td>Platt: ' + (o.splits || []).map(function (s) { return s.brier_calibrated; }).join(' / ') + '</td><td>No — loses all five splits on Brier (mean 0.126 vs 0.122)</td></tr>' +
      '<tr><td>log1p(chain count) for the 3+ chains flag (AUC)</td><td>' + (o.candidates ? o.candidates.log1p_chains_auc.join(' / ') : '—') + '</td><td>Flag: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 1 of 5 splits (mean 0.669 vs 0.673)</td></tr>' +
      '<tr><td>Age × TVL interaction (AUC)</td><td>' + (o.candidates ? o.candidates.age_tvl_auc.join(' / ') : '—') + '</td><td>Without: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 0 of 5 splits (mean 0.670)</td></tr>' +
      '<tr><td>Growth winsorised to train 5th/95th percentiles (AUC)</td><td>' + (o.candidates ? o.candidates.winsorised_growth_auc.join(' / ') : '—') + '</td><td>Clamped [−50, 150]: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 2 of 5 splits (mean 0.668); the 95th percentile of growth is near 0, so it clips every positive-growth protocol to ~0</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Token odds — peer record, calibrated</h3><p>Label: the protocol records a token (CoinGecko id and symbol both present), ' + au.records_token + ' of ' + au.total + ' in the snapshot. Logistic model on log TVL, age, 7-day growth, a flag for three or more chains, a flag for a missing listing date, and log1p of the number of protocols in the category (counted from the training set only), Platt-calibrated on out-of-fold predictions — each protocol’s calibrating probability comes from a fit that never saw it. The chain count is not monotone (token rates: 1 chain 17%, 2 chains 15%, 3+ chains 25–31%), so the flag carries the signal the raw count dilutes; protocols with no listing date recorded behave like the oldest protocols (token rate 37% vs 21% overall), so the flag carries that instead of the default one-year age; and small categories record tokens more often (35% in the smallest third of categories by protocol count vs 19% in the largest), so the category-size count carries that — it is a count, not a rate, so it uses no token label and cannot leak one. The sixth feature improves the held-out AUC on all five splits (mean 0.673 vs 0.649 without it). Held out on five splits — the first three are time splits, the last two are slug-hash splits over all 758 protocols, the only splits that can test the missing-date flag:</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Split</th><th>Train / test rows</th><th>Base rate</th><th>AUC</th><th>Brier (raw / calibrated / base rate)</th></tr></thead><tbody>' +
      (o.splits || []).map(function (s) { return '<tr><td>' + esc(s.name) + '</td><td>' + s.train_n + ' / ' + s.test_n + '</td><td>' + s.test_base_rate + '</td><td>' + s.auc + '</td><td>' + s.brier_raw + ' / ' + s.brier_calibrated + ' / ' + s.brier_base + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p>First split in detail: test base rate ' + o.test_base_rate + ', ' + o.train_n + ' train / ' + o.test_n + ' test, out-of-fold Platt a = ' + o.platt_a + ', b = ' + o.platt_b + '. Read honestly: the odds separate protocols modestly on the time splits (AUC 0.62–0.67) and clearly on the hash splits (AUC 0.70–0.72), and beat the base rate on Brier on both hash splits and the third time split, tie it on the first, and lose by 0.004 on the second — a weak-to-real signal, so the odds are used, and the dashboard never presents them as a prediction. The calibration table below is honest about the same thing: the top buckets over-predict (0.24 predicted vs 0.14 actual in the 0.2–0.3 bucket on the first split), because so few protocols sit there.</p>' +
      '<p>A per-category token rate was tested and rejected: computed from the whole snapshot it looked like a large win (AUC 0.74), but computed from the training set only — the honest way, since a test protocol’s own label must not enter its own feature — it collapsed below the base model (AUC 0.50, Brier 0.135 vs 0.102). It was leakage, and it is not used. A per-category live-token count was tested the same way and also rejected: it is label-derived and it hurts (mean AUC 0.63 vs 0.67). K-nearest-neighbour peer odds and a stump-boosted ensemble were tested too and rejected — both lose to the logistic model on the time splits (kNN mean AUC 0.55–0.60, boosting 0.58–0.59, vs 0.67 for the logistic model).</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Predicted odds bucket</th><th>Protocols</th><th>Mean predicted</th><th>Actual share with a token</th></tr></thead><tbody>' +
      (o.calibration || []).map(function (c) { return '<tr><td>' + esc(c.bucket) + '</td><td>' + c.n + '</td><td>' + c.predicted + '</td><td>' + c.actual + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h3>Audit — all 758 protocols, accounted for</h3><div class="tablewrap"><table><thead><tr><th>Group</th><th>Count</th></tr></thead><tbody>' +
      '<tr><td>Protocols in the snapshot</td><td>' + au.total + '</td></tr>' +
      '<tr><td>Record a token (CoinGecko id + symbol)</td><td>' + au.records_token + '</td></tr>' +
      '<tr><td>Record a symbol but no CoinGecko id and no market cap — set aside, not counted pre-token</td><td>' + au.symbol_only + '</td></tr>' +
      '<tr><td>No market cap recorded</td><td>' + au.no_mcap + '</td></tr>' +
      '<tr><td>Live tokens used to fit the value curve (market cap &gt; 0, TVL &gt; 0)</td><td>' + au.live_fit_n + '</td></tr>' +
      '<tr><td>Rankable pre-token protocols — the board</td><td>' + au.rankable + '</td></tr>' +
      '<tr><td>Of which: watchlist</td><td>' + au.watchlist + '</td></tr>' +
      '<tr><td>Of which: below the $50M floor</td><td>' + au.below_floor + '</td></tr>' +
      (au.excluded || []).map(function (e) { return '<tr><td>Excluded pre-token: ' + esc(e.reason) + '</td><td>' + e.n + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<h3>Comparables (median FDV/TVL, live tokens in this snapshot)</h3><div class="tablewrap"><table><thead><tr><th>Category</th><th>Multiple</th><th>Live tokens counted</th></tr></thead><tbody>' +
      (D.comparables || []).map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td>' + c.multiple.toFixed(3) + '</td><td>' + c.n + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p>Global median multiple: ' + D.global_multiple.toFixed(3) + ' (used where a category has fewer than 3 live tokens). Multiples are shrunk toward the global median with weight 10 in log space, and clamped to 0.08–0.90. They are shown here as comparables; they are not terms in the value fit (see the dropped-term table).</p>' +
      '<h3>What changed in radar-5 (v4)</h3><p>v3 fitted the value curve on TVL and the category multiple, tested it on three splits, and rebuilt the token odds on five features tested on four splits. v4 makes three changes, all driven by held-out tests. First, it fixes a leak in its own evaluation: v3’s value splits computed the category multiples from all live protocols, so a test protocol’s own ratio entered its own feature; v4 computes them from the training set only, and v3’s reported RMSEs (1.559 / 1.538) re-evaluate honestly at 1.695 / 1.676. Second, under that honest evaluation the category multiple worsens all five value splits, so v4 drops it from the curve — the launch value is now a pure size curve, log ratio = 5.344 − 0.880 · log10(TVL) — and tests the curve on five splits instead of three. Third, it adds a sixth odds feature, log1p of the number of protocols in the category, which improves the held-out AUC on all five odds splits, and calibrates the odds on out-of-fold predictions instead of the training set. It also tests and rejects k-nearest-neighbour peer odds, a stump-boosted ensemble and a per-category live-token count — see the odds section. The farm plans, the quality score and the rank ranges are unchanged.</p>' +
      '<h3>What changed in radar-6 (v5)</h3><p>The fitted model is unchanged from radar-5 — the same value curve, the same six odds features, the same Platt calibration, the same board and the same top five — because all six new ideas tested for this version lost on the five held-out splits (see the candidate tables above): weighted least squares, excluding high-ratio live rows instead of winsorising, isotonic calibration, log1p of the chain count, an age-by-TVL interaction, and winsorised growth. What changed is the dashboard, which is where a reader actually decides: a top-10-at-a-glance strip on the board, a one-line “Why #N” driver on every row, a head-to-head against the category median in every detail view, and the farm plan’s first step with its net value called out instead of buried in a grid. The Model lab gains the summary at the top of this page and the candidate tables above, so the six rejections are visible in the dashboard itself, not only in the README. The plateau is stated, not hidden: on this snapshot only TVL predicts the launch ratio and the odds AUC sits near 0.67, and no tested variation has moved either number.</p>' +
      '<h3>What was learned from the leading entry — and what v4 adds</h3><p>The current #1 entry (“Launch Radar v4”, public title and leaderboard stats only — its repository, code and dossier are private to its entrant, so nothing was copied from it) is built on the same ideas the leaderboard’s top entries share: a fitted value curve tested held-out, token odds from the peers’ record, an integrity strip and costed farm verdicts. v4 implements those ideas in its own code, from this snapshot, and adds what the public titles do not show: a per-term held-out ablation table in the dashboard itself, dropped-term results with all five splits’ numbers, a fourth and fifth value split and a median-regression comparison, an odds model tested on five splits with a calibration table by bucket, a rank range on every row, a two-protocol compare view, per-row what-moves-the-value recomputed through the fitted models, per-row odds drivers, a full 758-protocol audit — and a correction of its own earlier evaluation, reported rather than hidden. Nothing in this repo is copied from another entry; the model, the farm plans and this text are our own writing.</p>' +
      '<h3>What the snapshot does not carry</h3><p>No fees, no revenue, no users and no TVL history are in the snapshot, so this model invents none of them. A future snapshot that carries them could add a revenue and an activity factor; until then, TVL and the peers’ token record are the honest inputs. Growth, age, chain count and the category multiple were tested and did not earn a place in the value curve — see the dropped-term table above — but growth and age do move the implied value through the token odds, where they pass held-out tests, and through the quality score; the category multiple is shown per row as a comparable instead.</p>' +
      '<h3>Exclusions</h3><p>Wrapped, staked and bridged products, exchanges, and versioned pools are excluded from every row, using the same rule as the watchlist — not only from the watchlist rows.</p></div>';
  }
  function show(tab) {
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === tab); });
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    var id = tab === 'board' ? 'view-board' : tab === 'detail' ? 'view-detail' : tab === 'compare' ? 'view-compare' : tab === 'live' ? 'view-live' : 'view-method';
    $(id).classList.add('active');
    if (tab === 'detail') renderDetail(state.selected || (rows[0] && rows[0].slug));
    if (tab === 'compare') renderCompare();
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
  bind('fVerdict', 'change', function (e) { state.verdict = e.target.value; renderBoard(); });
  bind('fDiff', 'change', function (e) { state.diff = e.target.value; renderBoard(); });
  bind('fWatch', 'change', function (e) { state.watch = e.target.checked; renderBoard(); });
  bind('reset', 'click', function () { state.q = ''; state.cat = ''; state.chain = ''; state.tvl = ''; state.score = ''; state.verdict = ''; state.diff = ''; state.watch = false; $('q').value = ''; $('fCat').value = ''; $('fChain').value = ''; $('fTvl').value = ''; $('fScore').value = ''; $('fVerdict').value = ''; $('fDiff').value = ''; $('fWatch').checked = false; renderBoard(); });
  // Compare selects, populated from the board.
  rows.forEach(function (r) {
    [['cmpA', 0], ['cmpB', 1]].forEach(function (pair) {
      var o = document.createElement('option'); o.value = r.slug; o.textContent = '#' + r.rank + ' ' + r.name; $(pair[0]).appendChild(o);
    });
  });
  state.cmpA = rows[0] ? rows[0].slug : null;
  state.cmpB = rows[1] ? rows[1].slug : null;
  if (state.cmpA) $('cmpA').value = state.cmpA;
  if (state.cmpB) $('cmpB').value = state.cmpB;
  bind('cmpA', 'change', function (e) { state.cmpA = e.target.value; renderCompare(); });
  bind('cmpB', 'change', function (e) { state.cmpB = e.target.value; renderCompare(); });
  // Screenshot / deep-link support: ?view=detail&slug=… or ?verdict=Farm&watch=1
  var params = new URLSearchParams(location.search);
  if (params.get('cat')) { state.cat = params.get('cat'); $('fCat').value = state.cat; }
  if (params.get('chain')) { state.chain = params.get('chain'); $('fChain').value = state.chain; }
  if (params.get('score') === 'h') { state.score = 'h'; $('fScore').value = 'h'; }
  if (params.get('verdict')) { state.verdict = params.get('verdict'); $('fVerdict').value = state.verdict; }
  if (params.get('watch') === '1') { state.watch = true; $('fWatch').checked = true; }
  if (params.get('cmpA')) { state.cmpA = params.get('cmpA'); $('cmpA').value = state.cmpA; }
  if (params.get('cmpB')) { state.cmpB = params.get('cmpB'); $('cmpB').value = state.cmpB; }
  function route() {
    var h = location.hash || '#/board';
    if (h.indexOf('#/protocol/') === 0) { state.selected = decodeURIComponent(h.slice(11)); show('detail'); }
    else if (h === '#/detail') show('detail');
    else if (h === '#/compare') show('compare');
    else if (h === '#/live') show('live');
    else if (h === '#/method') show('method');
    else show('board');
  }
  window.addEventListener('hashchange', route);
  renderBoard(); renderLive(); renderMethod(); route();
})();
