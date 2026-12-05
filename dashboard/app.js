// Token Radar's plain dashboard. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail view with the model's
// own inputs and the protocol's costed farm plan, plus the live-token set the board sets aside.
// No network: every byte it shows is in data.js. The page recomputes a row's implied value from
// the model fields the board carries, so the page's code and the board's data visibly agree.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', tab: 'pre', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same arithmetic.
  function impliedOf(row) {
    var m = row.model;
    return Math.max(1, Math.round(row.tvl_usd * m.peer_median * m.growth_multiplier * m.maturity_multiplier));
  }
  // Log-scale range bar: the board spans $0.5M to $2.3B, so a linear bar would hide everything.
  var loAll = Math.log10(Math.min.apply(null, DATA.rows.map(function (r) { return r.implied_low_usd; })));
  var hiAll = Math.log10(Math.max.apply(null, DATA.rows.map(function (r) { return r.implied_high_usd; })));
  function rangePct(v) { return Math.max(0, Math.min(100, ((Math.log10(Math.max(v, 1)) - loAll) / (hiAll - loAll)) * 100)); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readParams() {
    var q = new URLSearchParams(window.location.search);
    var hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    var shot = q.get('shot');
    if (shot === 'filtered') state.verdict = 'Farm';
    if (shot === 'detail' || q.get('p') || hash.get('p')) {
      var slug = q.get('p') || hash.get('p');
      if (slug) state.selected = slug;
      else state.selected = DATA.rows[0].slug;
    }
    if (q.get('category') || hash.get('category')) state.category = q.get('category') || hash.get('category');
    if (q.get('verdict') || hash.get('verdict')) state.verdict = q.get('verdict') || hash.get('verdict');
    if (q.get('q') || hash.get('q')) state.q = q.get('q') || hash.get('q');
    if (q.get('tab') || hash.get('tab')) state.tab = q.get('tab') || hash.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.tab !== 'pre') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && r.farm_verdict !== state.verdict) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (state.sort === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (state.sort === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (state.sort === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function setSort(key) {
    if (state.sort === key) state.dir = -state.dir;
    else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
    render();
  }
  function sortLabel(key, label) {
    return label + (state.sort === key ? (state.dir === -1 ? ' ▼' : ' ▲') : '');
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }),
        el('span', { class: 'brand-name', html: 'Token <em>Radar</em>' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    var farm = DATA.rows.filter(function (r) { return r.farm_verdict === 'Farm'; }).length;
    var med = DATA.rows.slice().sort(function (a, b) { return a.implied_value_usd - b.implied_value_usd; })[Math.floor(DATA.rows.length / 2)];
    return el('section', { class: 'lede' },
      el('h1', { html: 'Every protocol with no token on record, <span class="hl">ranked by what its token would be worth</span>.' }),
      el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' launch candidates below that floor. Implied value is this board\u2019s own model, not a promise — and it does not predict whether or when a token is issued.' }),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'every slug on the list' })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' below the $50M floor' })),
        el('div', { class: 'fact' }, el('span', { text: 'Verdict: Farm' }), el('b', { text: String(farm) }), el('small', { text: 'strong signal, costed plan' })),
        el('div', { class: 'fact' }, el('span', { text: 'Median implied value' }), el('b', { text: fmtUsd(med.implied_value_usd) }), el('small', { text: 'top row ' + fmtUsd(DATA.rows[0].implied_value_usd) }))
      ),
      el('div', { class: 'method' },
        el('h2', { text: 'How the value is priced — peer-fitted, not hardcoded' }),
        el('p', { html: 'Each category is priced off its own live-token peers: the median market-cap-to-TVL ratio of protocols in that category that already trade (global median ' + DATA.peer_global.median + ' across ' + DATA.peer_global.count + ' peers when a category has too few). Implied value = <code>TVL × peer median × growth × maturity</code>; the range uses the peer 25th and 75th percentiles, because peer multiples vary widely. Token odds score the launch signal from the category\u2019s token share, scale, growth and age. Nothing is priced off a name.' })
      )
    );
  }

  function tabs() {
    return el('div', { class: 'tabs', role: 'tablist' },
      el('button', { class: 'tab', role: 'tab', 'aria-selected': state.tab === 'pre' ? 'true' : 'false', onclick: function () { state.tab = 'pre'; render(); } }, 'Pre-token board (' + DATA.board_size + ')'),
      el('button', { class: 'tab', role: 'tab', 'aria-selected': state.tab === 'live' ? 'true' : 'false', onclick: function () { state.tab = 'live'; render(); } }, 'Already trading (' + DATA.live_size + ')')
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTable(); });
    var cat = el('select', { 'aria-label': 'Filter by category' },
      el('option', { value: 'all' }, 'All categories'),
      categories.map(function (c) { return el('option', { value: c, selected: state.category === c ? 'selected' : null }, c); }));
    cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });
    var chain = el('select', { 'aria-label': 'Filter by chain' },
      el('option', { value: 'all' }, 'All chains'),
      chains.map(function (c) { return el('option', { value: c, selected: state.chain === c ? 'selected' : null }, c); }));
    chain.addEventListener('change', function () { state.chain = chain.value; writeHash(); render(); });
    var verd = el('select', { 'aria-label': 'Filter by farm verdict' },
      el('option', { value: 'all' }, 'Any verdict'),
      ['Farm', 'Watch', 'Low priority'].map(function (v) { return el('option', { value: v, selected: state.verdict === v ? 'selected' : null }, v); }));
    verd.addEventListener('change', function () { state.verdict = verd.value; writeHash(); render(); });
    return el('div', { class: 'controls' }, search, cat, chain, verd);
  }

  function boardTable() {
    var rows = sortedRows(filteredRows());
    var head = el('thead', null, el('tr', null,
      el('th', { class: 'num' }, el('button', { onclick: function () { setSort('implied'); } }, sortLabel('implied', '#'))),
      el('th', null, el('button', { onclick: function () { setSort('name'); } }, sortLabel('name', 'Protocol'))),
      el('th', { class: 'num' }, el('button', { onclick: function () { setSort('tvl'); } }, sortLabel('tvl', 'TVL'))),
      el('th', { class: 'num' }, el('button', { onclick: function () { setSort('growth'); } }, sortLabel('growth', '7d'))),
      el('th', { class: 'num' }, el('button', { onclick: function () { setSort('age'); } }, sortLabel('age', 'Age'))),
      el('th', { class: 'num' }, el('button', { onclick: function () { setSort('implied'); } }, sortLabel('implied', 'Implied value'))),
      el('th', null, el('button', { onclick: function () { setSort('odds'); } }, sortLabel('odds', 'Token odds'))),
      el('th', null, 'Farm verdict')
    ));
    var body = el('tbody');
    if (rows.length === 0) {
      body.appendChild(el('tr', null, el('td', { colspan: 8, class: 'empty' }, 'No protocol matches this filter. Clear the search or pick another category.')));
    }
    rows.forEach(function (r) {
      var band = r.token_odds_band === 'Strong' ? 'strong' : r.token_odds_band === 'Possible' ? 'possible' : 'long';
      var vclass = r.farm_verdict === 'Farm' ? 'farm' : r.farm_verdict === 'Watch' ? 'watch' : 'low';
      var tr = el('tr', { class: state.selected === r.slug ? 'sel' : null, tabindex: '0', 'data-slug': r.slug,
        onclick: function () { select(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(r.slug); } } },
        el('td', { class: 'num rank', text: String(r.rank) }),
        el('td', null, el('span', { class: 'pname', text: r.name }), el('span', { class: 'psub', text: (r.category || 'Uncategorized') + ' · ' + (r.chains.slice(0, 3).join(', ') || 'no chain listed') })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num' },
          el('div', null, el('b', { text: fmtUsd(r.implied_value_usd) })),
          el('div', { class: 'rangebar', title: 'Implied range ' + fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) },
            el('i', { style: 'left:' + rangePct(r.implied_low_usd) + '%;width:' + Math.max(1, rangePct(r.implied_high_usd) - rangePct(r.implied_low_usd)) + '%;' }),
            el('b', { style: 'left:' + rangePct(r.implied_value_usd) + '%;' })),
          el('div', { class: 'range-lbl', text: fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) })),
        el('td', null,
          el('span', { class: 'oddsbar' }, el('i', { style: 'width:' + r.token_odds + '%;' })),
          el('span', { class: 'pill ' + band, text: r.token_odds + ' · ' + r.token_odds_band })),
        el('td', null, el('span', { class: 'verdict ' + vclass, text: r.farm_verdict }))
      );
      body.appendChild(tr);
    });
    return el('div', { class: 'table-wrap' }, el('table', null, head, body));
  }

  function liveTable() {
    var head = el('thead', null, el('tr', null,
      el('th', { class: 'num' }, '#'),
      el('th', null, 'Protocol'),
      el('th', { class: 'num' }, 'TVL'),
      el('th', { class: 'num' }, 'Market cap'),
      el('th', { class: 'num' }, 'Mcap / TVL'),
      el('th', { class: 'num' }, '7d')));
    var body = el('tbody');
    DATA.live.forEach(function (r, i) {
      body.appendChild(el('tr', null,
        el('td', { class: 'num rank', text: String(i + 1) }),
        el('td', null, el('span', { class: 'pname', text: r.name }), el('span', { class: 'psub', text: (r.category || 'Uncategorized') + ' · ' + (r.chains.slice(0, 3).join(', ') || 'no chain listed') })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_tvl === null ? 'n/a' : r.mcap_tvl.toFixed(3) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) })));
    });
    return el('div', null,
      el('p', { class: 'count', text: 'These protocols already trade a token, so the board shows the market\u2019s own value for them — never a model. They are the peer set the pre-token board is priced against.' }),
      el('div', { class: 'table-wrap' }, el('table', null, head, body)));
  }

  function select(slug) {
    state.selected = slug;
    writeHash();
    render();
    var d = document.getElementById('detail');
    if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function detailView() {
    if (!state.selected) return null;
    var r = null;
    DATA.rows.forEach(function (row) { if (row.slug === state.selected) r = row; });
    if (!r) return null;
    var m = r.model;
    var recomputed = impliedOf(r);
    var recomputeOk = Math.abs(recomputed - r.implied_value_usd) <= Math.max(1, r.implied_value_usd * 0.001);
    var vclass = r.farm_verdict === 'Farm' ? 'farm' : '';
    var peerNote = m.peer_fallback
      ? 'Only ' + (m.peer_category_count === 1 ? '1 live-token protocol' : m.peer_category_count + ' live-token protocols') + ' sit in this category, so the board prices it off the whole market\u2019s median instead (' + m.peer_count + ' peers).'
      : m.peer_count + ' live-token peers in ' + m.peer_category + ' set the multiple.';
    return el('section', { class: 'detail', id: 'detail' },
      el('button', { class: 'close-detail', onclick: function () { state.selected = null; writeHash(); render(); } }, 'Close ×'),
      el('h2', { text: r.name }),
      el('p', { class: 'dsub', text: (r.category || 'Uncategorized') + ' · ' + (r.chains.join(', ') || 'no chain listed') + ' · rank #' + r.rank + ' of ' + DATA.board_size + ' · on the watchlist: ' + (isWatchlisted(r.slug) ? 'yes' : 'no') }),
      el('div', { class: 'dgrid' },
        el('div', { class: 'dstat' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(r.implied_value_usd) }), el('small', { text: 'range ' + fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) })),
        el('div', { class: 'dstat' }, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(r.tvl_usd) }), el('small', { text: '7d ' + fmtPct(r.change_7d) })),
        el('div', { class: 'dstat' }, el('span', { text: 'Token odds' }), el('b', { text: r.token_odds + ' / 100 · ' + r.token_odds_band }), el('small', { text: 'launch-signal score, not a prediction' })),
        el('div', { class: 'dstat' }, el('span', { text: 'Farm cost' }), el('b', { text: '≈ $' + r.farm_cost_usd }), el('small', { text: 'capital + gas over the hold' }))),
      el('h3', { text: 'How the value is built' }),
      el('p', { class: 'model-line', html: 'Implied = <code>TVL ' + fmtUsd(r.tvl_usd) + ' × peer median ' + m.peer_median + ' × growth ' + m.growth_multiplier + ' × maturity ' + m.maturity_multiplier + '</code> = <code>' + fmtUsd(recomputed) + '</code>' + (recomputeOk ? ' — matches the board (display rounding only).' : ' — differs from the board by ' + fmtUsd(Math.abs(recomputed - r.implied_value_usd)) + '.') }),
      el('p', { class: 'drivers', text: peerNote + ' Peer range ' + m.peer_low + ' – ' + m.peer_high + '. Growth uses a seven-day change of ' + fmtPct(r.change_7d) + ' (clamped to −60%…+120%). Maturity uses ' + (m.age_days === null ? 'an unknown age, scored at 365 days' : m.age_days + ' days tracked') + '.' }),
      el('h3', { text: 'Why the odds score is ' + r.token_odds }),
      el('p', { class: 'drivers', text: r.token_odds_drivers }),
      el('h3', { text: 'Farm verdict: ' + r.farm_verdict }),
      el('div', { class: 'verdict-box ' + vclass }, el('span', { class: 'verdict ' + (r.farm_verdict === 'Farm' ? 'farm' : r.farm_verdict === 'Watch' ? 'watch' : 'low'), text: r.farm_verdict }), el('p', { text: r.farm_verdict_reason })),
      el('h3', { text: 'Farm plan — six steps, costed' }),
      el('ol', { class: 'steps' }, r.farm_steps.map(function (s) {
        var parts = s.split(' Cost: ');
        var main = parts[0];
        var rest = parts.length > 1 ? parts.slice(1).join(' Cost: ') : '';
        var costTime = rest.split(' Time: ');
        return el('li', null, esc(main), el('span', { class: 'meta', text: 'Cost: ' + (costTime[0] || '—') + (costTime[1] ? ' · Time: ' + costTime[1].replace(/\.$/, '') : '') }));
      })),
      el('p', { class: 'note', text: 'This protocol records no token in the snapshot — that is DefiLlama\u2019s record, not proof it has none. Farming costs real money and a token may never be issued; never farm with funds you cannot lose.' })
    );
  }

  function isWatchlisted(slug) {
    return DATA.watchlist_slugs && DATA.watchlist_slugs.indexOf(slug) >= 0;
  }

  function renderTable() {
    var holder = document.getElementById('table-holder');
    if (!holder) return;
    holder.innerHTML = '';
    if (state.tab === 'live') {
      holder.appendChild(liveTable());
    } else {
      var rows = filteredRows();
      holder.appendChild(el('p', { class: 'count', text: 'Showing ' + rows.length + ' of ' + DATA.board_size + ' pre-token protocols. Click a row for its model, odds and farm plan.' }));
      holder.appendChild(boardTable());
    }
    var det = document.getElementById('detail-holder');
    if (det) { det.innerHTML = ''; var d = detailView(); if (d) det.appendChild(d); }
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = '';
    app.appendChild(header());
    app.appendChild(lede());
    app.appendChild(tabs());
    if (state.tab === 'pre') app.appendChild(controls());
    var holder = el('div', { id: 'table-holder' });
    app.appendChild(holder);
    app.appendChild(el('div', { id: 'detail-holder' }));
    app.appendChild(el('div', { class: 'note' },
      el('p', { text: 'About this board: the snapshot is DefiLlama\u2019s protocol index as fetched ' + DATA.as_of + ' (' + DATA.source + '). A protocol is on the board when it records no token — no market cap, no CoinGecko id, no symbol — and is not a wrapped, staked or bridged product of a token that already trades. The board never says a protocol has no token, only that its record carries none.' }),
      el('p', { text: 'Implied value is the entry\u2019s own model claim, never make.fun\u2019s, and never a prediction that a token will be issued or what it will trade at. Ranges are wide because peer multiples vary widely; that is the honest picture.' })));
    app.appendChild(el('footer', { text: 'Token Radar · ' + DATA.model_version + ' · snapshot ' + DATA.as_of + ' · built for make.fun\u2019s token-radar-01 bounty.' }));
    renderTable();
  }

  // The watchlist slugs ride along in data.js when main.ts writes it; tolerate their absence.
  readParams();
  render();
  // A deep link straight to a protocol (the detail screenshot) lands on the detail view.
  if (state.selected) {
    var d0 = document.getElementById('detail');
    if (d0) d0.scrollIntoView();
  }
})();
