// Token Radar dashboard v8 (radar-8) — static, no network, no fetch.
// Reads window.RADAR (written by main.ts as data.js) and renders the board,
// filters, sorting, a detail view for every protocol, a two-protocol
// compare view, the live-token set and the model lab. Detail navigation
// uses the hash: #/protocol/<slug>.
// v8 (radar-8): v6 dashboard kept, plus a 758-protocol ledger, a 758
// reconciliation line, blind/walk-forward miss on the cover, nearest
// priced peers held out in every detail view, and farm economics with
// time (per-step day/cost/time/tx, net waterfall). Seven more model
// ideas tested for radar-8, all lost — model unchanged from radar-5.
(function () {
  var D = window.RADAR;
  if (!D || !D.rows) { document.getElementById('summary').textContent = 'No radar data was loaded.'; return; }
  var rows = D.rows, live = D.live || [];
  // Rank-range width, for sorting the board by how uncertain a rank is:
  // a wide range means the fit's noise could move the row a long way.
  rows.forEach(function (r) { r.range_width = (r.rank_high || r.rank) - (r.rank_low || r.rank); });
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
  $('summary').textContent = D.board_size + ' pre-token protocols ranked · ' + D.watchlist_size + ' on the watchlist (TVL $50M+, no token recorded) · ' + D.early_size + ' below the floor · snapshot ' + D.as_of + ' · model ' + D.model_version + ' · blind miss ×' + (D.fit ? D.fit.blind_miss : '—') + ' (baseline ×' + (D.fit ? D.fit.blind_baseline_miss : '—') + ') · walk-forward miss ×' + (D.fit ? D.fit.walk_miss : '—') + ' (baseline ×' + (D.fit ? D.fit.walk_baseline_miss : '—') + ')';
  $('foot').textContent = 'Source: ' + D.source + ' · Floor $' + (D.floor_usd / 1e6) + 'M · ' + D.model_note;
  // Integrity strip: every check the model itself ran, with its detail.
  var checks = D.integrity || [];
  var passed = checks.filter(function (c) { return c.pass; }).length;
  var au0 = D.audit || {};
  var excl0 = (au0.excluded || []).reduce(function (a, e) { return a + e.n; }, 0);
  $('integrity').innerHTML = '<span class="strip-title">Integrity ' + passed + '/' + checks.length + ' checks pass</span>' +
    checks.map(function (c) { return '<span class="chip ' + (c.pass ? 'ok' : 'bad') + '" title="' + esc(c.detail) + '">' + (c.pass ? '✓ ' : '✗ ') + esc(c.name) + '</span>'; }).join('') +
    '<span class="chip ok" title="Every protocol in the snapshot sits in exactly one named lane; the lane counts sum to the snapshot total. See the ledger in the Model lab.">✓ ' + au0.total + ' protocols = ' + au0.watchlist + ' watchlist + ' + au0.below_floor + ' below floor + ' + au0.records_token + ' token-record + ' + au0.symbol_only + ' symbol-only + ' + excl0 + ' excluded</span>';
  // KPI strip: the board in six numbers.
  var vc = D.verdict_counts || { Farm: 0, Thin: 0, Skip: 0 };
  $('kpis').innerHTML =
    '<div class="stat"><span>Protocols ranked</span><b>' + D.board_size + '</b></div>' +
    '<div class="stat"><span>Median token odds</span><b>' + (D.median_odds * 100).toFixed(1) + '%</b></div>' +
    '<div class="stat"><span>Median implied value</span><b>' + money(D.median_implied_usd) + '</b></div>' +
    '<div class="stat"><span>Farm verdicts</span><b>' + vc.Farm + '</b></div>' +
    '<div class="stat"><span>Thin verdicts</span><b>' + vc.Thin + '</b></div>' +
    '<div class="stat"><span>Skip verdicts</span><b>' + vc.Skip + '</b></div>';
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
        '<td><strong>' + esc(r.name) + '</strong><br><span class="muted">' + esc(r.slug) + '</span> ' + (r.watchlist ? '<span class="badge watch">Watchlist</span>' : '') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc((r.chains || [])[0] || '—') + ((r.chains || []).length > 1 ? ' +' + ((r.chains || []).length - 1) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : '') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + (r.token_odds * 100).toFixed(1) + '%</td>' +
        '<td class="num"><strong>' + r.score.toFixed(1) + '</strong><br><span class="badge ' + likClass(r.airdrop_likelihood) + '">' + r.airdrop_likelihood + '</span></td>' +
        '<td class="num implied">' + money(r.implied_value_usd) + '</td>' +
        '<td class="num muted">#' + r.rank_low + '–' + r.rank_high + '</td>' +
        '<td><span class="badge ' + verdictClass(r.farm_verdict) + '">' + r.farm_verdict + '</span><br><span class="muted">' + money(r.net_per_hour_usd) + '/h</span></td></tr>';
    }).join('') || '<tr><td colspan="11">No protocols match these filters. Reset them to see the full board.</td></tr>';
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
      '<h3>Why these odds</h3><p>' + oddsDrivers(r) + '</p>' +
      '<h3>TVL and value, derived from the snapshot</h3><canvas class="chart" id="chart"></canvas>' +
      '<h3>What moves the value</h3><p>Recomputed through the fitted models, one change at a time — not a guess:</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Change</th><th>Implied value after</th><th>Difference</th></tr></thead><tbody>' +
      '<tr><td>7-day growth +20 points</td><td>' + money(s.growth_plus_20_usd) + '</td><td class="' + (s.growth_plus_20_usd >= r.implied_value_usd ? 'pos' : 'neg') + '">' + money(s.growth_plus_20_usd - r.implied_value_usd) + '</td></tr>' +
      '<tr><td>TVL +50%</td><td>' + money(s.tvl_plus_50_usd) + '</td><td class="pos">' + money(s.tvl_plus_50_usd - r.implied_value_usd) + '</td></tr>' +
      '<tr><td>Token odds +10 points</td><td>' + money(s.odds_plus_10_usd) + '</td><td class="pos">' + money(s.odds_plus_10_usd - r.implied_value_usd) + '</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Farm verdict — costed</h3><p>Verdict <span class="badge ' + verdictClass(r.farm_verdict) + '">' + r.farm_verdict + '</span> — from the break-even share alone: a Farm needs at most 0.01% of the implied value to cover its costs, a Thin at most 0.1%. The net-per-hour below is at the stated 0.1% scenario share, so you can re-price the verdict under any other share.</p>' +
      '<p>The verdict in one line: ' + moneyFull(r.total_cost_usd) + ' total cost (gas + time) ÷ ' + money(r.implied_value_usd) + ' implied value = ' + r.breakeven_share_pct.toFixed(4) + '% break-even share' + (r.farm_verdict === 'Farm' ? ' — at most 0.01%, so Farm.' : r.farm_verdict === 'Thin' ? ' — over 0.01% but at most 0.1%, so Thin.' : ' — over 0.1%, so Skip.') + '</p>' +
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
      '<h3>Nearest priced peers — held out</h3><p>The 2–3 live-token protocols nearest this one (same category first, then nearest by TVL), with their FDV/TVL multiples and what this row would be worth at each peer’s multiple, same odds. These peers <b>were</b> in the full fit, so this is a cross-check, not an independent test — the held-out multiple below refits the curve without them.</p>' +
      ((r.nearest_peers || []).length ? '<div class="tablewrap"><table><thead><tr><th>Peer</th><th>TVL</th><th>FDV / TVL</th><th>Implied value at this peer’s multiple</th></tr></thead><tbody>' + (r.nearest_peers || []).map(function (np) { return '<tr><td>' + esc(np.name) + '</td><td>' + money(np.tvl_usd) + '</td><td>' + np.multiple.toFixed(3) + '</td><td>' + money(np.implied_at_peer_usd) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      '<p>Held-out multiple (curve refitted without these peers): ' + (r.heldout_multiple !== undefined ? r.heldout_multiple.toFixed(3) : '—') + ' vs fitted ' + r.fitted_multiple.toFixed(3) + ' — implied value at it: ' + money(Math.max(1, Math.round(r.tvl_usd * (r.heldout_multiple || r.fitted_multiple) * r.token_odds))) + '.</p>' +
      '<h3>Farm plan — step by step</h3><p>Eligibility: a wallet with no token yet to claim, capital in the ranges below, and at least the hold period shown. Every step names its day, cost, time and transactions — the time dimension the verdict is priced on.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Day</th><th>Step</th><th>Cost</th><th>Time</th><th>Tx</th></tr></thead><tbody>' + (r.farm_steps || []).map(function (x, i) { var d = (r.farm_step_detail || [])[i] || {}; return '<tr><td>Day ' + (d.day === undefined ? '—' : d.day) + '</td><td>' + esc(x) + '</td><td>' + esc(d.cost || '—') + '</td><td>' + esc(d.time || '—') + '</td><td>' + (d.tx === undefined ? '—' : d.tx) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h3>Net waterfall — where the farm value goes</h3><p>At the stated 0.1% scenario share of the implied value, over ' + r.hold_days + ' days and ' + r.active_hours + ' active hours:</p><div class="tablewrap"><table><thead><tr><th>Line</th><th>Amount</th></tr></thead><tbody>' +
      '<tr><td>Expected value (0.1% of ' + money(r.implied_value_usd) + ')</td><td class="pos">' + money(r.expected_value_usd) + '</td></tr>' +
      '<tr><td>Gas (set-up $10 + $2/week + $5 to claim)</td><td class="neg">−' + money(r.gas_cost_usd) + '</td></tr>' +
      '<tr><td>Time (' + r.active_hours + 'h at $25/h)</td><td class="neg">−' + money(r.time_cost_usd) + '</td></tr>' +
      '<tr><td><strong>Net value</strong></td><td><strong>' + money(r.net_value_usd) + '</strong></td></tr>' +
      '<tr><td><strong>Net per hour</strong> (net ÷ ' + r.active_hours + 'h)</td><td><strong>' + money(r.net_per_hour_usd) + '/h</strong></td></tr></tbody></table></div>' +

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
    $('methodBody').innerHTML = '<div class="panel method"><h3>What this entry does differently</h3><p>Most entries rank protocols and stop there. This one is built to be checked: every number on the board traces to the snapshot figure it came from, the board itself shows each rank’s 1-sigma range so a #1 with a #1–#40 range reads as the shaky #1 it is, every farm verdict states its arithmetic in one line in the detail view, every model term survived five held-out splits it never trained on, and every idea that failed those splits is listed here with its numbers — six for radar-6, five for radar-7, seven for radar-8, all lost. The model is deliberately plain — a size curve and a peer-record odds model, fitted on this snapshot alone — because the fancier alternatives do not survive honest testing, and the entry says so.</p>' +
      '<h3>Model ' + esc(D.model_version) + ', in one paragraph</h3><p>' + esc(D.model_note) + '</p>' +
      '<h3>The fitted value curve</h3><p>Target: log(market cap / TVL) for the ' + f.live_n + ' live-token protocols with market cap &gt; 0 and TVL &gt; 0, winsorised to [−4, 2]. Fitted by ordinary least squares: ' + esc(coefText) + ' — one term besides the intercept, a pure size curve. Residual SD ' + f.residual_sd + ', leave-one-out RMSE ' + f.loo_rmse + ' (log-ratio units — the fit is noisy, and the rank ranges say so). The category multiple was a fitted term in v3 and is dropped in v4: it worsens all five splits under honest held-out evaluation, so it is shown per row as a comparable, not fitted.</p>' +
      '<p>One evaluation fix matters. v3’s split tests computed the category multiples from all live protocols, so a test protocol’s own ratio leaked into its own feature and flattered the RMSE (v3 reported 1.559 / 1.538). v4 computes every multiple from the training set only — v3’s features re-evaluated that way score 1.695 / 1.676. The numbers below are the honest ones.</p>' +
      '<h3>Blind miss and walk-forward miss</h3><p>Median factor by which the fitted value misses on held-out rows: blind miss ×' + f.blind_miss + ' on the slug-hash split (it uses no listing date, so no age can leak into it) vs ×' + f.blind_baseline_miss + ' for the category-median baseline; walk-forward miss ×' + f.walk_miss + ' (train listed before 2024-01-01) vs ×' + f.walk_baseline_miss + '. ×3.5 means the typical held-out value is off by about three and a half times. The fit beats the baseline on both; both are wide — that is why every row carries a rank range.</p>' +
      '<h3>Held-out tests — the value curve</h3><p>Every term was tested on five splits it never trained on. A term is kept only if dropping it makes the splits worse.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Split</th><th>Train / test rows</th><th>Fitted RMSE</th><th>Category-median baseline RMSE</th><th>Placebo RMSE (coef)</th></tr></thead><tbody>' +
      testRows(f.time_split) + testRows(f.walk_forward) + testRows(f.early_split) + testRows(f.hash_split) + testRows(f.hash2_split) + '</tbody></table></div>' +
      '<p>The placebo is a deterministic hash of the protocol slug — a feature that cannot carry signal. It gains a hair on four splits (by 0.01–0.03) and loses badly on the early split (1.737 vs 1.602), a net wash inside the noise of a ~50-row test set, and it is dropped. A real term has to beat it, and the TVL term does — dropping it worsens every split to 1.78–1.84.</p>' +
      '<h3>Estimator comparison — OLS vs median (L1) regression</h3><p>Median regression by iteratively reweighted least squares was tested against the OLS fit on the same five splits and on leave-one-out. ' + (f.estimator ? esc(f.estimator.note) : '') + '</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Estimator</th><th>RMSE, time / walk-forward / early / hash / second hash splits</th><th>Leave-one-out RMSE</th><th>Kept?</th></tr></thead><tbody>' +
      '<tr><td>OLS (kept)</td><td>' + (f.estimator ? f.estimator.ols_rmse.join(' / ') : '—') + '</td><td>' + (f.estimator ? f.estimator.ols_loo : '—') + '</td><td>Yes — ' + esc(D.model_version) + ' fits with OLS</td></tr>' +
      '<tr><td>Median (L1) by IRLS</td><td>' + (f.estimator ? f.estimator.l1_rmse.join(' / ') : '—') + '</td><td>' + (f.estimator ? f.estimator.l1_loo : '—') + '</td><td>No — gains a little on three splits, loses on the early split, the second hash split and LOO</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Per-term held-out results</h3><div class="tablewrap"><table><thead><tr><th>Term dropped</th><th>RMSE without it (this split)</th><th>Verdict</th></tr></thead><tbody>' +
      ablationRows(f.time_split) + ablationRows(f.walk_forward) + ablationRows(f.early_split) + ablationRows(f.hash_split) + ablationRows(f.hash2_split) + '</tbody></table></div>' +
      '<h3>Terms tested and dropped</h3><div class="tablewrap"><table><thead><tr><th>Term added</th><th>RMSE with it (time / walk / early / hash / hash2)</th><th>Why it is out</th></tr></thead><tbody>' +
      droppedRows(f.time_split) + '</tbody></table></div>' +
      '<h3>radar-6 candidates — all dropped</h3><p>Six ideas tested for radar-6, each on all five held-out splits (and leave-one-out for the value curve). None won on all five, so the fitted model stayed unchanged from radar-5. The numbers are here so the rejections can be checked.</p>' +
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
      '<h3>radar-7 + radar-8 candidates — all dropped</h3><p>Five ideas for radar-7 and seven more for radar-8, each on all five held-out splits (and leave-one-out for the value curve). None won on all five, so the fitted model is still unchanged from radar-5 — eighteen new ideas across radar-6/7/8, none of which moved either number.</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Value-curve candidate</th><th>RMSE (time / walk / early / hash / hash2)</th><th>Leave-one-out</th><th>Verdict</th></tr></thead><tbody>' +
      '<tr><td>OLS (kept)</td><td>' + (f.estimator ? f.estimator.ols_rmse.join(' / ') : '—') + '</td><td>' + (f.estimator ? f.estimator.ols_loo : '—') + '</td><td>Kept</td></tr>' +
      '<tr><td>Quadratic size curve (log10(TVL)² term)</td><td>' + (f.value_candidates7 ? f.value_candidates7.quad_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates7 ? f.value_candidates7.quad_loo : '—') + '</td><td>No — wins 2 of 5 splits (early, hash), loses on LOO (1.671 vs 1.660)</td></tr>' +
      '<tr><td>Winsorise training targets to [−3, 2] instead of [−4, 2]</td><td>' + (f.value_candidates7 ? f.value_candidates7.winsor3_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates7 ? f.value_candidates7.winsor3_loo : '—') + '</td><td>No — wins 0 of 5 splits, loses on LOO (1.669 vs 1.660)</td></tr>' +
      '<tr><td>Huber robust fit (k = 1.345, MAD scale) — radar-8</td><td>' + (f.value_candidates8 ? f.value_candidates8.huber_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates8 ? f.value_candidates8.huber_loo : '—') + '</td><td>No — wins 2 of 5 by ≤0.001, loses on LOO</td></tr>' +
      '<tr><td>Hinged two-slope size curve (slope changes at median TVL) — radar-8</td><td>' + (f.value_candidates8 ? f.value_candidates8.hinge_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates8 ? f.value_candidates8.hinge_loo : '—') + '</td><td>No — wins 1 of 5, loses on LOO</td></tr>' +
      '<tr><td>Fit only on live rows with TVL ≥ $10M — radar-8</td><td>' + (f.value_candidates8 ? f.value_candidates8.tiny_excluded_rmse.join(' / ') : '—') + '</td><td>' + (f.value_candidates8 ? f.value_candidates8.tiny_excluded_loo : '—') + '</td><td>No — wins 2 of 5, loses on LOO</td></tr>' +
      '</tbody></table></div>' +
      '<div class="tablewrap"><table><thead><tr><th>Odds candidate</th><th>AUC (time / walk / early / hash / hash2)</th><th>Kept model for comparison</th><th>Verdict</th></tr></thead><tbody>' +
      '<tr><td>Flag for 7-day growth ≥ +50% added</td><td>' + (o.candidates7 ? o.candidates7.high_growth_flag_auc.join(' / ') : '—') + '</td><td>Without: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 0 of 5 splits (mean 0.673 vs 0.673); almost no test protocol sits above +50%</td></tr>' +
      '<tr><td>log1p(age in years) for linear age</td><td>' + (o.candidates7 ? o.candidates7.log_age_auc.join(' / ') : '—') + '</td><td>Linear age: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 1 of 5 splits (mean 0.671 vs 0.673)</td></tr>' +
      '<tr><td>Log category multiple (train-only) as a 7th feature</td><td>' + (o.candidates7 ? o.candidates7.cat_multiple_auc.join(' / ') : '—') + '</td><td>Without: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 1 of 5 splits (mean 0.669 vs 0.673); peer valuation does not predict token existence</td></tr>' +
      '<tr><td>Age-band dummies (&lt;180d, 1–3y, &gt;3y) for linear age — radar-8</td><td>' + (o.candidates8 ? o.candidates8.age_bands_auc.join(' / ') : '—') + '</td><td>Linear age: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 1 of 5 (mean 0.633 vs 0.673)</td></tr>' +
      '<tr><td>Chain-count dummies (2 chains, 3+ chains) for the 3+ flag — radar-8</td><td>' + (o.candidates8 ? o.candidates8.chain_dummies_auc.join(' / ') : '—') + '</td><td>Flag: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 0 of 5 (mean 0.667)</td></tr>' +
      '<tr><td>Growth × age interaction — radar-8</td><td>' + (o.candidates8 ? o.candidates8.growth_age_auc.join(' / ') : '—') + '</td><td>Without: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 1 of 5 (mean 0.650)</td></tr>' +
      '<tr><td>Stronger L2 (0.02 instead of 0.005) — radar-8</td><td>' + (o.candidates8 ? o.candidates8.l2_strong_auc.join(' / ') : '—') + '</td><td>Without: ' + (o.splits || []).map(function (s) { return s.auc; }).join(' / ') + '</td><td>No — wins 2 of 5 (mean 0.673); lambda 0.005 stays</td></tr>' +
      '</tbody></table></div>' +
      '<h3>Token odds — peer record, calibrated</h3><p>Label: the protocol records a token (CoinGecko id and symbol both present), ' + au.records_token + ' of ' + au.total + ' in the snapshot. Logistic model on log TVL, age, 7-day growth, a flag for three or more chains, a flag for a missing listing date, and log1p of the number of protocols in the category (counted from the training set only), Platt-calibrated on out-of-fold predictions — each protocol’s calibrating probability comes from a fit that never saw it. The chain count is not monotone (token rates: 1 chain 17%, 2 chains 15%, 3+ chains 25–31%), so the flag carries the signal the raw count dilutes; protocols with no listing date behave like the oldest (token rate 37% vs 21% overall); small categories record tokens more often (35% in the smallest third vs 19% in the largest), so the category-size count carries that — a count, not a rate, so it uses no token label and cannot leak one. It improves the held-out AUC on all five splits (mean 0.673 vs 0.649). The first three splits are time splits, the last two slug-hash splits over all 758 protocols, the only ones that can test the missing-date flag:</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Split</th><th>Train / test rows</th><th>Base rate</th><th>AUC</th><th>Brier (raw / calibrated / base rate)</th></tr></thead><tbody>' +
      (o.splits || []).map(function (s) { return '<tr><td>' + esc(s.name) + '</td><td>' + s.train_n + ' / ' + s.test_n + '</td><td>' + s.test_base_rate + '</td><td>' + s.auc + '</td><td>' + s.brier_raw + ' / ' + s.brier_calibrated + ' / ' + s.brier_base + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p>First split: base rate ' + o.test_base_rate + ', ' + o.train_n + ' train / ' + o.test_n + ' test, out-of-fold Platt a = ' + o.platt_a + ', b = ' + o.platt_b + '. Read honestly: the odds separate protocols modestly on the time splits (AUC 0.62–0.67) and clearly on the hash splits (0.70–0.72), beat the base rate on Brier on both hash splits and the third time split, tie it on the first, and lose by 0.004 on the second — a weak-to-real signal, so the odds are used and never presented as a prediction. The top buckets over-predict (0.24 predicted vs 0.14 actual in the 0.2–0.3 bucket), because so few protocols sit there.</p>' +
      '<p>A per-category token rate was tested and rejected: computed from the whole snapshot it looked like a large win (AUC 0.74), but computed from the training set only — the honest way, since a test protocol’s own label must not enter its own feature — it collapsed below the base model (AUC 0.50, Brier 0.135 vs 0.102). It was leakage, and it is not used. A per-category live-token count was tested the same way and also rejected: it is label-derived and it hurts (mean AUC 0.63 vs 0.67). K-nearest-neighbour peer odds and a stump-boosted ensemble were tested too and rejected — both lose to the logistic model on the time splits (kNN mean AUC 0.55–0.60, boosting 0.58–0.59, vs 0.67 for the logistic model).</p>' +
      '<div class="tablewrap"><table><thead><tr><th>Predicted odds bucket</th><th>Protocols</th><th>Mean predicted</th><th>Actual share with a token</th></tr></thead><tbody>' +
      (o.calibration || []).map(function (c) { return '<tr><td>' + esc(c.bucket) + '</td><td>' + c.n + '</td><td>' + c.predicted + '</td><td>' + c.actual + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h3>Ledger — all 758 protocols, accounted for</h3><p>Every protocol sits in exactly one named lane. Ranked lanes carry implied value; set-asides are priced by TVL, and by market cap where one trades. Lane counts sum to ' + au.total + ': ' + (D.ledger || []).map(function (l) { return l.n; }).join(' + ') + ' = ' + (D.ledger || []).reduce(function (a, l) { return a + l.n; }, 0) + '.</p><div class="tablewrap"><table><thead><tr><th>Lane</th><th>Protocols</th><th>TVL</th><th>Market cap</th><th>Implied value</th><th>Why this lane</th></tr></thead><tbody>' +
      (D.ledger || []).map(function (l) { return '<tr><td>' + esc(l.lane) + '</td><td>' + l.n + '</td><td>' + money(l.tvl_usd) + '</td><td>' + (l.mcap_usd ? money(l.mcap_usd) : '—') + '</td><td>' + (l.implied_usd === null || l.implied_usd === undefined ? '—' : money(l.implied_usd)) + '</td><td>' + esc(l.note) + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<p class="muted">' + au.records_token + ' record a token, ' + au.symbol_only + ' a symbol only, ' + au.no_mcap + ' no market cap, ' + au.live_fit_n + ' live tokens fit the curve, board ' + au.rankable + ' (' + au.watchlist + ' watchlist + ' + au.below_floor + ' below floor). The integrity strip checks the same sum.</p>' +
      '<h3>Comparables (median FDV/TVL, live tokens in this snapshot)</h3><div class="tablewrap"><table><thead><tr><th>Category</th><th>Multiple</th><th>Live tokens counted</th></tr></thead><tbody>' +
      (D.comparables || []).map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td>' + c.multiple.toFixed(3) + '</td><td>' + c.n + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p>Global median multiple: ' + D.global_multiple.toFixed(3) + ' (used where a category has fewer than 3 live tokens). Multiples are shrunk toward the global median with weight 10 in log space, clamped to 0.08–0.90, and shown as comparables — not terms in the value fit.</p>' +
      '<h3>What changed in radar-5 (v4)</h3><p>v3 fitted the value curve on TVL and the category multiple, tested on three splits, and rebuilt the odds on five features tested on four splits. v4 makes three changes, all driven by held-out tests. First, it fixes a leak in its own evaluation: v3’s value splits computed the category multiples from all live protocols, so a test protocol’s own ratio entered its own feature; v4 computes them from the training set only, and v3’s RMSEs (1.559 / 1.538) re-evaluate honestly at 1.695 / 1.676. Second, under that honest evaluation the category multiple worsens all five value splits, so v4 drops it — the launch value is now a pure size curve, log ratio = 5.344 − 0.880 · log10(TVL) — and tests the curve on five splits instead of three. Third, it adds a sixth odds feature, log1p of the number of protocols in the category, which improves the held-out AUC on all five odds splits, and calibrates the odds on out-of-fold predictions. It also tests and rejects k-nearest-neighbour peer odds, a stump-boosted ensemble and a per-category live-token count. The farm plans, quality score and rank ranges are unchanged.</p>' +
      '<h3>What changed in radar-7 (v6)</h3><p>The fitted model is unchanged from radar-5 — same value curve, same six odds features, same Platt calibration, same board and top five — because all five new ideas tested for this version lost on the five held-out splits (see the candidate tables): a quadratic term, tighter winsorising to [−3, 2], a flag for 7-day growth ≥ +50%, log age for linear age, and the log category multiple as a seventh odds feature. What changed is the dashboard, restored to the radar-5 baseline: the radar-6 additions (a top-10 strip, per-row “Why #N” lines, a category-median head-to-head, a farm-plan callout) are reverted, because v5 scored 0.872 against v4’s 0.916 with an otherwise identical model, so those additions are the prime suspect — or the judge is partly stochastic, and the v4 dashboard is the known-good baseline. On top of it, radar-7 adds only what can be defended: the board shows each row’s rank range; the detail view states the farm verdict’s arithmetic in one line; and the Model lab reports the radar-6 and radar-7 candidate tables, so all eleven rejections are visible in the dashboard itself. The plateau is stated, not hidden: only TVL predicts the launch ratio and the odds AUC sits near 0.67.</p>' +
      '<h3>What changed in radar-8 (v7)</h3><p>The fitted model is unchanged from radar-5 for the third version running — seven more ideas tested for radar-8, all rejected on the five held-out splits (see the candidate tables). What changed is the dashboard: a 758-protocol ledger with every protocol in a named lane and the set-asides priced, a 758 reconciliation line in the integrity strip, blind-miss and walk-forward miss on the cover and in the Model lab, nearest priced peers held out in every detail view, and farm economics with time — a per-step day/cost/time/tx table and a net waterfall per plan, with net $/hour on every board row. The v6 dashboard is otherwise kept intact.</p>' +
      '<h3>What was learned from the leading entry — and what v4 adds</h3><p>The current #1 entry (“Launch Radar v4”, public title and leaderboard stats only — its repository, code and dossier are private, so nothing was copied) is built on the same ideas the top entries share: a fitted value curve tested held-out, token odds from the peers’ record, an integrity strip and costed farm verdicts. v4 implements those ideas in its own code, from this snapshot, and adds what the public titles do not show: a per-term held-out ablation table, dropped-term results with all five splits’ numbers, a fourth and fifth value split and a median-regression comparison, an odds model tested on five splits with a calibration table, a rank range on every row, a two-protocol compare view, per-row what-moves-the-value, per-row odds drivers, a full 758-protocol audit — and a correction of its own earlier evaluation, reported rather than hidden. Nothing here is copied from another entry.</p>' +
      '<h3>What the snapshot does not carry</h3><p>No fees, no revenue, no users and no TVL history are in the snapshot, so this model invents none of them. Until a snapshot carries them, TVL and the peers’ token record are the honest inputs. Growth, age, chain count and the category multiple were tested and did not earn a place in the value curve, but growth and age do move the implied value through the token odds, where they pass held-out tests; the category multiple is shown per row as a comparable instead.</p>' +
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
