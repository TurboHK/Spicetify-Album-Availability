// NAME: Album Availability
// AUTHOR: Adapted for Spicetify from pawllo01's Spotify Album Availability 1.6.1
// DESCRIPTION: Album availability, world map, label and UPC · English / 繁體中文 / 简体中文
// SOURCE: https://github.com/pawllo01/spotify-album-availability
// VERSION: 1.3.0
(() => {
  'use strict';

  const allowSpicetifyProxy = true;
  const showWorldMap = true;
  const showMusicBrainzLookup = false;
  const markets = 'AD AE AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CG CH CI CL CM CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IS IT JM JO JP KE KG KH KI KM KN KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RW SA SB SC SE SG SI SK SL SM SN SR ST SV SZ TD TG TH TJ TL TN TO TR TT TV TW TZ UA UG US UY UZ VC VE VN VU WS XK ZA ZM ZW'.split(' ');
  const flag = Symbol.for('spicetify.album-availability.active');
  if (window[flag]) return;
  window[flag] = true;

  const cache = new Map();
  const inFlight = new Map();
  const albumUri = /^spotify:album:([A-Za-z0-9]{22})$/;
  const albumRoute = /(?:^|\/)album\/([A-Za-z0-9]{22})(?:[/?#]|$)/;
  const hostName = 'spice-album-availability';

  const labels = { en:'English', 'zh-Hant':'繁體中文', 'zh-Hans':'简体中文' };
  const messages = {
    en: {
      title:'Album Availability', language:'Language', auto:'Follow Spotify', close:'Close',
      statuses:{yes:'Available', no:'Unavailable', other:'No data'},
      map:'World map. Green means available, red means unavailable and gray means no data.',
      label:'Label', search:'Search MusicBrainz', refresh:'Refresh', retry:'Retry',
      loading:'Loading…', missing:'No region data', limited:'Rate limited', timeout:'Timed out',
      login:'Sign in again', notFound:'Album not found', failed:'Lookup failed',
      previous:'Showing previous results', stale:'Refresh failed. Showing previous results.',
      seconds:n => 'Retry in ' + n + 's', minutes:n => 'Retry in ' + n + ' min'
    },
    'zh-Hant': {
      title:'專輯上架地區', language:'介面語言', auto:'跟隨 Spotify', close:'關閉',
      statuses:{yes:'已上架', no:'未上架', other:'無資料'},
      map:'世界地圖。綠色表示已上架，紅色表示未上架，灰色表示無資料。',
      label:'廠牌', search:'在 MusicBrainz 搜尋', refresh:'重新整理', retry:'重試',
      loading:'載入中…', missing:'暫無地區資料', limited:'查詢受限', timeout:'查詢逾時',
      login:'請重新登入', notFound:'找不到專輯', failed:'查詢失敗',
      previous:'顯示上次結果', stale:'更新失敗，顯示上次結果',
      seconds:n => n + ' 秒後再試', minutes:n => n + ' 分鐘後再試'
    },
    'zh-Hans': {
      title:'专辑上架地区', language:'界面语言', auto:'跟随 Spotify', close:'关闭',
      statuses:{yes:'已上架', no:'未上架', other:'无数据'},
      map:'世界地图。绿色表示已上架，红色表示未上架，灰色表示无数据。',
      label:'厂牌', search:'在 MusicBrainz 搜索', refresh:'刷新', retry:'重试',
      loading:'加载中…', missing:'暂无地区数据', limited:'查询受限', timeout:'查询超时',
      login:'请重新登录', notFound:'找不到专辑', failed:'查询失败',
      previous:'显示上次结果', stale:'更新失败，显示上次结果',
      seconds:n => n + ' 秒后重试', minutes:n => n + ' 分钟后重试'
    }
  };

  const languageKey = 'album-availability:language';
  let preference = 'auto';
  let language, ui, names, menuItem;
  try {
    const saved = localStorage.getItem(languageKey);
    if (Object.hasOwn(labels, saved)) preference = saved;
  } catch {}

  function spotifyLanguage() {
    let locale;
    try { locale = window.Spicetify?.Locale?.getLocale?.(); } catch {}
    const tag = String(locale || document.documentElement.lang || navigator.language || 'en')
      .trim().toLowerCase().replaceAll('_','-');
    if (!/^zh(?:-|$)/.test(tag)) return 'en';
    if (tag.includes('-hans')) return 'zh-Hans';
    return /-(hant|tw|hk|mo)(-|$)/.test(tag) ? 'zh-Hant' : 'zh-Hans';
  }

  function syncLanguage(force = false) {
    const next = preference === 'auto' ? spotifyLanguage() : preference;
    if (next === language && !force) return;
    language = next;
    ui = messages[next];
    names = new Intl.DisplayNames([next, 'en'], {type:'region'});
    if (menuItem) menuItem.name = ui.title;
    document.querySelectorAll(hostName).forEach(host => host.dispatchEvent(new Event(languageKey)));
  }

  function selectLanguage(value) {
    if (value !== 'auto' && !Object.hasOwn(labels, value)) return;
    preference = value;
    try {
      if (value === 'auto') localStorage.removeItem(languageKey);
      else localStorage.setItem(languageKey, value);
    } catch {}
    syncLanguage(true);
  }

  // ContextMenu.Item accepts a complete inline SVG in its leading icon slot.
  const globeIcon = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">'
    + '<circle cx="8" cy="8" r="7.15"/><ellipse cx="8" cy="8" rx="3.15" ry="7.15"/><path d="M1 8h14"/></svg>';

  function albumGid(id) {
    const alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let value = 0n;
    for (const char of id) value = value * 62n + BigInt(alphabet.indexOf(char));
    return value.toString(16).padStart(32, '0');
  }

  function desktopUrl(id) {
    return 'https://spclient.wg.spotify.com/metadata/4/album/' + albumGid(id);
  }

  // Spotify metadata Album, ExternalId and Restriction, decoded without a protobuf runtime.
  // https://github.com/librespot-org/librespot/blob/dev/protocol/proto/metadata.proto
  function fields(bytes) {
    let pos = 0;
    const result = new Map();
    function integer() {
      let n = 0;
      for (let shift = 0; shift < 70 && pos < bytes.length; shift += 7) {
        const b = bytes[pos++];
        n += (b & 127) * (2 ** shift);
        if (!(b & 128)) return n;
      }
      throw new Error('Invalid protobuf integer');
    }
    while (pos < bytes.length) {
      const tag = integer();
      const field = Math.floor(tag / 8);
      if (!field) throw new Error('Invalid field');
      let value;
      switch (tag % 8) {
        case 0: value = integer(); break;
        case 1: pos += 8; break;
        case 2: {
          const len = integer();
          value = bytes.subarray(pos, pos + len);
          pos += len;
          break;
        }
        case 5: pos += 4; break;
        default: throw new Error('Invalid wire type');
      }
      if (pos > bytes.length) throw new Error('Truncated field');
      if (!result.has(field)) result.set(field, []);
      result.get(field).push(value);
    }
    return result;
  }

  function decodeAlbum(bytes, expectedGid) {
    const obj = fields(bytes);
    const decoder = new TextDecoder('utf-8', {fatal:true});
    const text = b => decoder.decode(b);
    const read = (record, key) => record.has(key) ? text(record.get(key)[0]) : undefined;
    const gid = obj.get(1)?.[0];
    if (!gid || Array.from(gid, n => n.toString(16).padStart(2,'0')).join('') !== expectedGid) {
      throw {status:'mismatch'};
    }
    const externalId = (obj.get(10) || []).map(bytes => {
      const record = fields(bytes);
      return {type:read(record,1), id:read(record,2)};
    });
    const restriction = (obj.get(14) || []).map(bytes => {
      const r = fields(bytes);
      return {
        countriesAllowed: read(r,2), countriesForbidden: read(r,3),
        catalogueStr: (r.get(5) || []).map(text), type: r.get(4)?.[0] ?? 0,
        catalogue: (r.get(1) || []).flatMap(v => typeof v === 'number' ? v : [...v])
      };
    });
    return {name:read(obj,2), label:read(obj,5), externalId, restriction};
  }

  // Empty desktop restrictions cannot establish worldwide availability or unavailability.
  function desktopMarkets(album) {
    const rules = album.restriction;
    if (!Array.isArray(rules) || !rules.length) return null;
    const codes = new Set();
    for (const rule of rules) {
      if (rule.type !== 0) continue;
      if (rule.catalogue.length && !rule.catalogue.some(c => c >= 0 && c <= 3)) continue;
      const allowed = rule.countriesAllowed;
      const denied = rule.countriesForbidden;
      if ((allowed == null) === (denied == null)) return null;
      const raw = allowed ?? denied;
      if (!/^(?:[A-Z]{2})+$/.test(raw)) return null;
      const list = new Set(raw.match(/../g));
      for (const code of markets) if (list.has(code) === (allowed != null)) codes.add(code);
    }
    // Check the exact release's public page before trusting a zero-market result.
    return codes.size ? {codes} : null;
  }

  // Throttle all panels for the same service, including across album changes.
  const pauses = new Map();
  function blockedUntil(service) {
    let end = pauses.get(service) || 0;
    try { end = Math.max(end, Number(sessionStorage.getItem('album-availability:wait:' + service)) || 0); }
    catch {}
    return end > Date.now() ? end : 0;
  }

  function checkPause(service) {
    const until = blockedUntil(service);
    if (until) throw {status:429, service, until};
  }

  async function request(service, url, headers, parse) {
    checkPause(service);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {
        headers, signal:controller.signal, credentials:'omit', redirect:'error',
        cache:'no-store', referrerPolicy:'no-referrer'
      });
      if (response.status === 429) {
        const retry = response.headers.get('Retry-After')?.trim();
        const end = retry && /^\d+$/.test(retry) ? Date.now() + 1000 * Number(retry) : Date.parse(retry);
        const until = Math.max(blockedUntil(service), Number.isFinite(end) && end > Date.now() ? end : Date.now() + 60000);
        pauses.set(service, until);
        try { sessionStorage.setItem('album-availability:wait:' + service, String(until)); } catch {}
        throw {status:429, service, until};
      }
      if (!response.ok) throw {status:response.status, service};
      return await parse(response);
    } catch (error) {
      if (error?.status) throw error;
      throw {status:controller.signal.aborted ? 408 : 'connection', service};
    } finally {
      clearTimeout(timer);
    }
  }

  async function desktopAlbum(id) {
    const platform = Spicetify.Platform;
    const session = platform.AuthorizationAPI?.getState?.()?.token?.accessToken;
    if (!session) throw {status:401, service:'desktop'};
    // Desktop authorization goes only to Spotify's own fixed metadata URL.
    const headers = {Authorization:'Bearer ' + session, Accept:'vnd.spotify/metadata-album'};
    if (platform.version) headers['Spotify-App-Version'] = platform.version;
    if (platform.PlatformData?.app_platform) headers['App-Platform'] = platform.PlatformData.app_platform;
    return request('desktop', desktopUrl(id), headers, async response => {
      const bytes = new Uint8Array(await response.arrayBuffer());
      const data = decodeAlbum(bytes, albumGid(id));
      return {
        name:data.name, label:data.label,
        upc:data.externalId.find(entry => entry.type?.toLowerCase() === 'upc')?.id,
        availability:desktopMarkets(data)
      };
    });
  }

  // Read only the public page header. Page content is never inserted into the DOM.
  async function pageHead(response) {
    const reader = response.body?.getReader();
    const limit = 512 * 1024;
    if (!reader) return (await response.text()).slice(0, limit);
    const decoder = new TextDecoder();
    let html = '';
    try {
      while (html.length < limit) {
        const {value, done} = await reader.read();
        if (done) break;
        const start = Math.max(0, html.length - 10);
        html += decoder.decode(value, {stream:true});
        const end = html.toLowerCase().indexOf('</head>', start);
        if (end !== -1) return html.slice(0, end + 7);
      }
      return '';
    } finally {
      reader.cancel().catch(() => {});
    }
  }

  function pageMarkets(html, url) {
    // Reject incomplete headers, a different edition and pages without an explicit list.
    const end = html.search(/<\/head>/i);
    if (end < 0) return null;
    const head = html.slice(0, end).replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
    const codes = new Set();
    let matched = false, album = false;
    for (const [tag] of head.matchAll(/<meta\b[^>]{1,2048}>/gi)) {
      const key = tag.match(/\sproperty\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
      if (!key) continue;
      const value = tag.match(/\scontent\s*=\s*["']([^"']*)["']/i)?.[1];
      if (key === 'og:url') {
        if (value !== url) return null;
        matched = true;
      } else if (key === 'og:type') {
        if (value !== 'music.album') return null;
        album = true;
      } else if (key === 'og:restrictions:country:allowed') {
        if (!/^[A-Z]{2}$/.test(value)) return null;
        codes.add(value);
      }
    }
    return matched && album && codes.size ? {codes} : null;
  }

  async function publicMarkets(id) {
    const url = 'https://open.spotify.com/album/' + id;
    const read = (service, target) => request(service, target, {Accept:'text/html'},
      async response => pageMarkets(await pageHead(response), url));
    try {
      const result = await read('page', url);
      if (result || !allowSpicetifyProxy) return result;
    } catch (error) {
      // A desktop webview can block reading the public page across origins.
      // Respect explicit rejections, missing releases and rate limits.
      if (!allowSpicetifyProxy || (error.status >= 400 && error.status < 500 && error.status !== 408)) throw error;
    }
    // The only data in the URL is a validated public Spotify album ID.
    // No Cosmos headers, cookies, referrer, account tokens or third-party scripts.
    return read('proxy', 'https://cors-proxy.spicetify.app/' + url);
  }

  function remember(id, album) {
    if (!cache.has(id) && cache.size >= 40) cache.delete(cache.keys().next().value);
    cache.set(id, {time:Date.now(), album});
    return album;
  }

  async function getAlbum(id, refresh = false) {
    if (!/^[0-9a-zA-Z]{22}$/.test(id)) throw {status:'mismatch'};
    if (inFlight.has(id)) return inFlight.get(id);
    const cached = cache.get(id);
    if (!refresh && cached && Date.now() - cached.time < (cached.album.availability ? 1800000 : 60000)) {
      return cached.album;
    }
    const job = (async () => {
      let album;
      const previous = cached?.album.availability ? cached.album : null;
      try {
        album = await desktopAlbum(id);
        if (!album.availability) album.availability = await publicMarkets(id);
        if (!album.availability && previous) return {...previous, issue:{status:'empty'}, previous:true};
        return remember(id, album);
      } catch (error) {
        if (previous) return {...previous, issue:error, previous:true};
        if (album) return {...album, issue:error};
        throw error;
      }
    })();
    inFlight.set(id, job);
    try { return await job; }
    finally { inFlight.delete(id); }
  }

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function action(label, callback) {
    const button = node('button', '', label);
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  }

  const styles = `
    :host {
      display: block;
      color: var(--spice-text, var(--text-base, #f7f7f7));
      font-family: inherit;
      --muted: var(--spice-subtext, var(--text-subdued, #b7b7b7));
      --yes: #20bc69;
      --no: #f37272;
      --other: #555b63;
      --rule: color-mix(in srgb, currentColor 13%, transparent);
      container-type: inline-size;
      user-select: text;
      -webkit-user-select: text;
    }
    * { box-sizing: border-box; }
    article { padding: 22px 0; margin: 4px 0 12px; border-top: 1px solid var(--rule); font-size: 14px; line-height: 1.5; }
    article.modal { padding: 0; margin: 0; border: 0; }
    header, .controls, .meta, summary, .legend, .key { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    header { justify-content: space-between; }
    h2 { font-size: 20px; margin: 0; font-weight: 720; overflow-wrap: anywhere; }
    .meta, .status, .legend { color: var(--muted); font-size: 13px; }
    .meta { margin-top: 6px; column-gap: 20px; overflow-wrap: anywhere; }
    .meta b { font-weight: 500; }
    a { color: inherit; text-decoration: underline; }
    .controls { margin-left: auto; gap: 8px; justify-content: flex-end; max-width: 100%; }
    .language {
      display: inline-flex; position: relative; align-items: center; gap: 8px; height: 34px;
      padding: 0 9px; border-radius: 18px; color: var(--muted); font-size: 13px; font-weight: 600;
    }
    .language::after {
      content: ""; width: 5px; height: 5px; margin: 0 2px 3px 0;
      border-right: 1.5px solid; border-bottom: 1.5px solid; transform: rotate(45deg);
    }
    .language:hover, .language:focus-within { color: inherit; background: var(--rule); }
    .language:focus-within { outline: 2px solid currentColor; outline-offset: 2px; }
    select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; font: inherit; cursor: pointer; color-scheme: dark; }
    button {
      color: inherit; font: inherit; font-weight: 600; font-size: 13px; cursor: pointer;
      border: 1px solid var(--rule); border-radius: 20px; background: transparent;
      padding: 6px 15px;
    }
    button:disabled { opacity: .65; cursor: default; }
    button:enabled:hover { border-color: currentColor; }
    .results { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; margin-top: 18px; }
    .map { background: color-mix(in srgb, currentColor 4%, transparent); border-radius: 12px; padding: 14px; align-self: start; }
    svg { display: block; width: 100%; height: auto; }
    path, circle { stroke: var(--spice-main, var(--background-base, #121212)); stroke-width: 1.35; stroke-linejoin: round; fill-rule: evenodd; }
    .yes { --status: var(--yes); } .no { --status: var(--no); } .other { --status: var(--other); }
    svg .yes, svg .no, svg .other { fill: var(--status); }
    .legend { gap: 14px; margin-bottom: 12px; }
    .key { gap: 6px; }
    .key::before, summary::before { content: ""; background: var(--status); width: 9px; height: 9px; border-radius: 50%; }
    details { border-top: 1px solid var(--rule); padding: 11px 0; }
    details:first-child { border: 0; padding-top: 0; }
    summary { list-style: none; font-weight: 650; cursor: pointer; }
    summary::-webkit-details-marker { display: none; }
    summary::after { content: ""; width: 6px; height: 6px; margin: 0 6px 3px auto; border-right: 1.5px solid; border-bottom: 1.5px solid; transform: rotate(45deg); }
    details[open] summary::after { transform: rotate(225deg); margin-bottom: -3px; }
    .count { font-variant-numeric: tabular-nums; color: var(--muted); }
    .codes { margin-top: 6px; font: 13px/1.75 ui-monospace, Consolas, monospace; color: var(--muted); overflow-wrap: anywhere; }
    [data-code] { cursor: help; }
    @container (min-width: 940px) {
      .results.withmap { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 24px; }
    }
  `;

  function describe(code, status) {
    return names.of(code) + ' (' + code + ') · ' + ui.statuses[status];
  }

  function countryList(codes, status) {
    const list = node('details', status);
    list.open = true;
    const heading = node('summary', '', ui.statuses[status]);
    heading.append(node('span', 'count', codes.length));
    const text = node('div', 'codes');
    codes.forEach((code, i) => {
      const item = node('span', '', code);
      item.title = describe(code, status);
      item.dataset.code = code;
      if (i) text.append(', ');
      text.append(item);
    });
    list.append(heading);
    if (codes.length) list.append(text);
    return list;
  }

  function worldMap(available, unavailable) {
    const wrap = node('div', 'map');
    const legend = node('div', 'legend');
    for (const [key, label] of Object.entries(ui.statuses)) {
      legend.append(node('span', 'key ' + key, label));
    }
    const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const map = svg('svg');
    map.setAttribute('viewBox', '0 0 2000 888');
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', ui.map);
    const statusOf = code => available.has(code) ? 'yes' : unavailable.has(code) ? 'no' : 'other';
    function draw(code, shape) {
      const status = statusOf(code);
      shape.setAttribute('class', status);
      if (code !== '--') {
        shape.dataset.code = code;
        const tooltip = svg('title');
        tooltip.textContent = describe(code, status);
        shape.append(tooltip);
      }
      map.append(shape);
    }
    const [shapes, dots] = mapData();
    for (const [code, d] of Object.entries(shapes)) {
      const path = svg('path');
      path.setAttribute('d', d);
      draw(code, path);
    }
    for (const [code, [x, y]] of Object.entries(dots)) {
      const dot = svg('circle');
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      dot.setAttribute('r', '4');
      draw(code, dot);
    }
    wrap.append(legend, map);
    return wrap;
  }

  function displayMarkets(article, availability) {
    const available = availability.codes;
    const unavailable = new Set(markets.filter(code => !available.has(code)));
    const layout = node('div', 'results');
    const lists = node('div');
    lists.append(countryList([...available].sort(), 'yes'), countryList([...unavailable], 'no'));
    if (showWorldMap) {
      layout.classList.add('withmap');
      layout.append(worldMap(available, unavailable));
    }
    layout.append(lists);
    article.append(layout);
  }

  function metadata(article, album) {
    const meta = node('div', 'meta');
    if (album.label) meta.append(node('b', '', ui.label + '　' + album.label));
    if (album.upc) {
      meta.append(node('b', '', 'UPC　' + album.upc));
      if (showMusicBrainzLookup) {
        const link = node('a', '', ui.search);
        link.href = 'https://musicbrainz.org/search?query=' + encodeURIComponent('barcode:' + album.upc)
          + '&type=release&limit=25&method=advanced';
        link.target = '_blank';
        link.rel = 'noreferrer noopener';
        meta.append(link);
      }
    }
    if (meta.childElementCount) article.append(meta);
  }

  function errorText(error) {
    if (error.status === 429) return ui.limited;
    if (error.status === 408) return ui.timeout;
    if (error.status === 401 && error.service === 'desktop') return ui.login;
    if (error.status === 404) return ui.notFound;
    return ui.failed;
  }

  function languagePicker() {
    const wrap = node('label', 'language');
    const current = node('span');
    current.setAttribute('aria-hidden', 'true');
    const select = node('select');
    const auto = node('option');
    auto.value = 'auto';
    select.append(auto);
    for (const [value, text] of Object.entries(labels)) {
      const option = node('option', '', text);
      option.value = option.lang = value;
      select.append(option);
    }
    select.addEventListener('change', () => selectLanguage(select.value));
    wrap.append(current, select);
    return {
      wrap,
      update() {
        current.textContent = labels[language];
        auto.textContent = ui.auto;
        select.setAttribute('aria-label', ui.language);
        select.title = preference === 'auto' ? ui.language + ' · ' + ui.auto : ui.language;
        select.value = preference;
      }
    };
  }

  function localizeModal(host) {
    const dialog = host.closest('generic-modal')?.querySelector('[role="dialog"]');
    if (!dialog?.contains(host)) return;
    const title = dialog.querySelector('.spicetify-popup-title');
    const close = dialog.querySelector('.spicetify-popup-closeBtn');
    if (title) title.textContent = ui.title;
    dialog.setAttribute('aria-label', ui.title);
    close?.setAttribute('aria-label', ui.close);
    const tooltip = close?.querySelector('title');
    if (tooltip) tooltip.textContent = ui.close;
  }

  function createPanel(id, modal = false) {
    const host = node(hostName);
    const root = host.attachShadow({mode:'open'});
    const article = node('article', modal ? 'modal' : '');
    const header = node('header');
    const heading = node('h2');
    const controls = node('div', 'controls');
    const picker = languagePicker();
    const refresh = action('', () => load(true));
    const message = node('span', 'status');
    const body = node('div');
    message.setAttribute('role', 'status');
    controls.append(picker.wrap, refresh);
    header.append(heading, controls);
    article.append(header, body);
    root.append(node('style', '', styles), article);

    let counter, album;
    function cooldown(until, previous) {
      function tick() {
        const seconds = Math.ceil((until-Date.now())/1000);
        if (seconds <= 0) {
          refresh.disabled = false;
          refresh.textContent = ui.retry;
          message.textContent = previous ? ui.previous : '';
          return;
        }
        refresh.disabled = true;
        refresh.textContent = seconds > 90 ? ui.minutes(Math.ceil(seconds/60)) : ui.seconds(seconds);
        if (host.isConnected) counter = setTimeout(tick, seconds > 90 ? 15000 : 1000);
      }
      tick();
    }

    // Language changes reuse the loaded album, including errors and retry deadlines.
    function render() {
      clearTimeout(counter);
      host.lang = language;
      host.dir = 'ltr';
      article.setAttribute('aria-label', ui.title);
      if (modal) localizeModal(host);
      heading.textContent = modal && album?.name || ui.title;
      picker.update();
      const folded = Array.from(body.querySelectorAll('details:not([open])'), el => el.className);
      body.replaceChildren();
      refresh.hidden = !album;
      refresh.disabled = false;
      controls.prepend(message);
      if (!album) {
        message.textContent = ui.loading;
        return;
      }
      metadata(body, album);
      refresh.textContent = album.availability ? ui.refresh : ui.retry;
      if (album.availability) {
        displayMarkets(body, album.availability);
        body.querySelectorAll('details').forEach(el => { el.open = !folded.includes(el.className); });
      }
      if (album.issue) {
        message.textContent = album.previous ? ui.stale : errorText(album.issue);
        if (album.issue.until) cooldown(album.issue.until, album.previous);
      } else if (!album.availability) {
        message.textContent = ui.missing;
      } else {
        message.remove();
      }
    }

    async function load(force) {
      album = null;
      render();
      try { album = await getAlbum(id, force); }
      catch (error) { album = {issue:error}; }
      render();
    }

    host.addEventListener(languageKey, render);
    load(false);
    return host;
  }

  function install(api) {
    syncLanguage();
    const localeObserver = new MutationObserver(() => syncLanguage());
    localeObserver.observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
    // Spicetify.Locale may finish initializing after History.
    if (!api.Locale?.getLocale) {
      let attempts = 0;
      const wait = setInterval(() => {
        if (api.Locale?.getLocale || ++attempts >= 20) {
          clearInterval(wait);
          syncLanguage();
        }
      }, 500);
    }
    const history = api.Platform.History;
    let current = null;
    let panel = null;
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (!panel?.isConnected && !frame) frame = requestAnimationFrame(mount);
    });

    function mount() {
      frame = 0;
      if (!current || panel?.isConnected) return;
      const page = document.querySelector('[data-testid="album-page"]');
      if (!page) return;
      // Place after tracks and copyright, before other releases by the artist.
      const content = page.querySelector('[data-testid="tracklist"]')?.closest('.contentSpacing');
      const target = (content && page.contains(content)) ? content : page.querySelector(':scope > .contentSpacing');
      if (!panel) panel = createPanel(current);
      panel.classList.toggle('contentSpacing', !target);
      (target || page).append(panel);
    }

    function navigate() {
      syncLanguage();
      const id = albumRoute.exec(history.location?.pathname || '')?.[1] || null;
      if (id === current) return;
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      panel?.remove();
      panel = null;
      current = id;
      if (!id) return;
      observer.observe(document.body, { childList: true, subtree: true });
      frame = requestAnimationFrame(mount);
    }

    history.listen(navigate);
    navigate();

    // Alternate entry point when the desktop layout changes or an album is off-page.
    if (api.ContextMenu?.Item && api.PopupModal?.display) {
      const getId = uris => uris?.length === 1 && albumUri.exec(uris[0])?.[1];
      menuItem = new api.ContextMenu.Item(ui.title, uris => {
        const id = getId(uris);
        if (id) {
          const content = createPanel(id, true);
          api.PopupModal.display({title:ui.title, content, isLarge:true});
          localizeModal(content);
        }
      }, uris => Boolean(getId(uris)), globeIcon);
      menuItem.register();
    }
  }

  function start() {
    const api = window.Spicetify;
    if (!document.body || !api?.Platform?.History?.listen || !api.Platform.AuthorizationAPI?.getState) {
      setTimeout(start, 350);
      return;
    }
    install(api);
  }

  // Simplified Equal Earth outlines from Natural Earth 1:50m, public domain.
  // https://www.naturalearthdata.com/ — no external map scripts or tile requests.
  function mapData() {
    return [{"--":"M1266,406 1267,419 1262,430 1256,430 1240,423 1232,411 1235,404 1241,412 1245,412 1249,409 1253,410 1257,407ZM1170,238 1164,238 1165,236 1168,237 1172,234ZM1386,238 1383,234 1389,236Z","AE":"M1294,303 1296,307 1295,309 1293,307 1294,314 1292,314 1292,323 1289,324 1277,322 1271,312 1272,314 1283,314 1286,312 1293,300Z","AF":"M1329,223 1335,224 1337,226 1341,223 1343,225 1343,222 1347,221 1347,216 1349,216 1351,220 1353,220 1353,224 1356,228 1362,223 1370,224 1367,227 1358,227 1355,230 1354,232 1358,236 1356,242 1358,245 1352,245 1355,249 1351,255 1352,261 1347,260 1344,262 1346,263 1345,264 1341,264 1339,266 1340,274 1330,277 1321,277 1313,274 1316,265 1315,263 1310,262 1306,252 1307,248 1305,248 1304,245 1306,243 1306,235 1312,238 1314,237 1315,233 1321,230 1321,224 1324,224 1324,222Z","AL":"M1093,194 1092,193 1094,190 1096,190 1099,194 1099,199 1102,202 1099,208 1097,208 1097,206 1094,204Z","AM":"M1218,208 1212,205 1210,199 1217,198 1220,200 1220,203 1223,205 1222,207 1227,209 1226,210 1228,211 1228,213 1226,214 1223,209 1222,210Z","AO":"M1072,523 1068,526 1069,529 1067,532 1067,524 1069,522ZM1130,569 1130,585 1119,585 1118,606 1119,611 1125,618 1124,619 1110,621 1102,620 1099,617 1075,617 1070,613 1069,615 1063,616 1063,605 1065,604 1068,588 1075,576 1075,567 1071,557 1073,551 1067,534 1072,532 1091,533 1091,537 1096,549 1106,548 1106,544 1110,540 1113,540 1113,543 1119,543 1119,560 1121,563 1121,572 1123,570 1126,571Z","AR":"M705,707 704,720 706,726 706,736 711,738 715,742 714,746 718,748 719,752 717,759 714,762 702,765 694,764 697,768 698,777 696,779 692,779 686,776 685,777 688,785 691,787 693,787 692,786 694,785 696,788 694,790 693,788 689,789 693,790 690,794 691,803 686,804 684,809 690,815 695,816 695,820 697,820 692,827 693,832 690,833 688,831 688,833 691,834 689,834 689,839 691,840 690,842 692,842 696,846 690,844 679,844 676,841 675,837 671,837 666,831 668,822 666,821 667,813 664,807 665,804 660,802 664,802 664,800 660,799 660,796 655,789 654,785 656,785 653,781 650,769 652,762 647,752 647,749 649,747 649,743 647,741 649,734 647,730 648,728 645,727 645,724 642,720 643,719 640,716 640,708 642,707 639,701 640,693 642,691 642,686 645,685 642,681 642,671 640,670 640,668 641,666 646,664 645,655 649,648 651,650 658,651 660,655 661,650 667,650 680,663 685,664 694,671 695,670 699,674 696,683 697,684 695,686 696,687 707,689 708,687 711,688 715,681 714,675 718,675 721,684 718,688 715,689 715,691 712,692ZM702,860 696,848 704,855 717,859 712,861Z","AT":"M1044,161 1051,161 1054,159 1060,160 1059,156 1063,154 1063,152 1065,154 1068,153 1068,151 1078,153 1077,155 1079,157 1079,159 1076,158 1077,160 1074,165 1069,165 1068,167 1058,165 1056,163 1057,162 1046,164 1044,163Z","AU":"M1778,577 1777,595 1781,594 1784,598 1784,618 1782,622 1782,628 1792,636 1792,653 1795,651 1796,654 1797,652 1795,661 1800,669 1800,677 1795,688 1793,698 1782,713 1772,724 1767,726 1756,737 1740,756 1736,758 1728,758 1720,763 1717,763 1717,766 1714,763 1715,760 1711,762 1714,758 1704,764 1702,764 1700,761 1695,761 1694,759 1692,759 1691,754 1694,751 1694,743 1696,741 1690,743 1694,739 1695,734 1689,740 1685,741 1696,730 1699,723 1694,729 1687,732 1680,739 1678,736 1680,737 1681,734 1681,727 1679,727 1679,724 1681,723 1679,720 1672,719 1670,716 1657,717 1647,721 1639,721 1630,725 1622,732 1603,732 1599,736 1594,737 1590,740 1581,738 1581,735 1578,734 1580,729 1582,730 1587,723 1589,718 1589,709 1592,702 1591,679 1592,678 1593,682 1594,675 1593,679 1595,678 1594,680 1596,680 1596,665 1600,660 1601,654 1605,648 1604,653 1608,648 1613,646 1620,640 1626,640 1635,635 1637,636 1647,632 1652,624 1656,622 1655,618 1657,614 1662,610 1663,617 1666,613 1664,610 1665,608 1671,609 1671,603 1673,601 1674,603 1674,600 1677,600 1676,597 1679,594 1679,596 1681,596 1682,592 1685,593 1686,590 1690,592 1691,596 1693,597 1691,602 1693,598 1697,598 1697,600 1698,598 1700,600 1701,596 1699,595 1706,587 1705,585 1707,584 1707,582 1709,582 1709,580 1710,581 1713,578 1719,580 1721,578 1721,575 1717,573 1718,571 1721,574 1723,573 1723,575 1725,576 1730,578 1732,577 1733,579 1738,576 1737,579 1739,581 1742,577 1743,580 1740,583 1741,584 1736,587 1736,592 1731,597 1731,599 1737,604 1737,606 1741,608 1743,612 1747,613 1747,615 1751,619 1755,618 1765,600 1766,589 1768,584 1770,583 1769,580 1775,568 1777,571 1776,577ZM1750,611 1748,612 1751,609 1752,610ZM1740,591 1741,590 1741,593 1737,594 1738,591ZM1709,575 1710,576 1707,576 1708,573ZM1710,573 1714,571 1715,572 1715,574 1711,577 1709,575 1709,571ZM1686,744 1689,745 1680,745 1687,743ZM1702,777 1706,779 1714,777 1717,778 1705,792 1705,790 1703,791 1704,789 1699,794 1694,794 1696,793 1694,792 1694,790 1695,787 1697,787 1698,780 1701,776ZM1721,770 1721,773 1719,773 1719,771Z","AZ":"M1218,209 1223,209 1226,213 1223,213ZM1240,216 1239,217 1235,214 1236,210 1234,208 1228,213 1228,211 1226,210 1227,209 1222,207 1223,205 1220,203 1221,201 1217,198 1219,197 1225,199 1222,196 1224,194 1231,199 1234,195 1241,203 1245,204 1241,205 1241,212 1239,214Z","BA":"M1091,176 1090,179 1093,181 1091,181 1093,184 1090,184 1091,186 1090,185 1088,187 1088,190 1079,183 1074,174 1077,175 1079,173Z","BD":"M1472,328 1468,318 1466,317 1466,312 1462,310 1463,306 1466,305 1460,301 1460,296 1464,299 1464,297 1465,300 1468,299 1470,305 1472,306 1483,306 1485,308 1484,312 1480,314 1480,317 1482,321 1484,321 1484,316 1486,317 1492,333 1489,333 1491,337 1484,323 1483,322 1481,324 1478,321 1477,317 1476,318 1478,319 1477,321 1479,325 1478,330 1478,327 1476,328 1476,325 1475,330 1474,326 1473,331ZM1481,328 1479,328 1480,325 1478,322 1481,325Z","BE":"M1019,137 1023,137 1026,139 1025,141 1028,141 1029,144 1026,145 1027,148 1022,147 1022,144 1021,146 1019,146 1018,143 1017,144 1011,139Z","BF":"M1005,408 985,408 985,419 983,416 978,416 976,418 972,413 970,413 970,407 972,404 971,402 976,399 977,391 979,390 982,392 984,386 986,384 989,385 989,383 996,378 1001,379 1002,386 1007,391 1005,391 1005,393 1008,396 1012,396 1011,399 1013,402 1011,405 1007,405Z","BG":"M1135,194 1129,193 1125,196 1126,198 1119,198 1118,196 1111,198 1111,195 1107,192 1109,185 1107,185 1106,181 1109,180 1108,182 1115,183 1123,183 1127,180 1132,181 1136,183 1133,186 1132,191Z","BI":"M1168,507 1167,511 1169,511 1169,513 1164,521 1161,522 1159,508 1163,510 1164,506Z","BJ":"M1009,443 1009,422 1007,415 1004,413 1004,410 1005,407 1007,405 1011,405 1013,399 1016,398 1020,403 1019,405 1021,412 1019,413 1020,415 1017,419 1017,422 1015,422 1015,442Z","BN":"M1631,453 1632,457 1630,455ZM1630,453 1628,459 1625,455 1627,455 1629,452Z","BO":"M627,617 626,615 629,611 629,608 627,608 626,605 627,601 625,599 628,593 626,590 627,581 621,570 627,571 637,562 644,561 644,572 650,579 650,581 655,581 657,583 658,582 660,585 664,586 665,589 669,588 672,590 675,600 673,600 676,608 686,609 686,615 689,618 690,617 692,622 690,633 692,635 690,636 690,634 684,630 672,632 669,638 668,651 661,650 660,655 658,651 651,650 649,648 646,654 642,656 635,641 636,640 634,639 635,631 631,628 630,621 628,621Z","BR":"M633,480 635,483 640,482 641,484 642,481 648,478 649,474 652,473 652,471 649,471 648,462 645,457 656,462 656,459 660,459 663,456 666,456 668,450 671,450 670,455 673,456 674,460 671,466 671,472 674,478 677,480 679,480 680,477 682,478 686,474 693,475 693,470 698,470 701,473 710,473 718,457 721,471 722,474 726,477 726,481 718,490 715,499 711,500 715,501 721,496 723,504 729,502 728,509 730,503 735,500 735,495 742,494 745,497 751,499 751,502 753,500 756,503 754,506 757,506 755,508 755,513 757,507 758,510 762,507 768,510 770,509 772,511 781,510 789,516 796,525 800,527 806,527 810,541 810,548 805,561 804,560 804,563 796,573 797,574 793,584 791,584 790,582 789,583 790,586 788,589 790,601 790,619 787,626 788,632 783,641 783,650 779,652 778,656 772,655 772,657 764,657 765,659 755,664 749,670 748,674 745,673 747,675 746,682 748,686 748,696 744,701 741,713 735,720 741,710 741,707 738,708 737,706 738,711 737,710 737,713 735,715 734,727 731,731 729,727 731,724 727,719 718,714 716,711 714,713 714,711 708,706 705,707 712,692 720,686 720,679 717,674 714,675 715,664 712,662 711,664 708,663 705,652 701,650 693,650 693,642 690,637 692,635 690,633 692,622 690,617 689,618 686,615 686,609 676,608 673,600 675,600 673,591 669,588 665,589 664,586 660,585 658,582 657,583 655,581 650,581 650,579 644,572 644,561 637,562 627,571 617,571 615,567 615,559 611,563 607,563 606,559 601,558 602,555 598,551 596,546 596,541 600,537 599,533 601,527 606,522 617,520 619,496 615,490 615,486 617,484 620,484 620,481 617,481 617,476 626,476 626,474 628,476 630,473ZM728,491 734,491 732,499 730,499 730,501 728,500 728,502 722,502 722,491ZM727,487 726,489 724,489 724,487ZM723,488 722,489 724,485ZM716,500 716,495 719,493 719,497Z","BS":"M592,313 591,316 590,313ZM597,301 596,300 598,296 597,294 595,294 598,295ZM612,334 611,336 608,336ZM592,309 591,312 588,310 590,306ZM591,295 594,296 589,297 589,295ZM607,327 610,323 610,325ZM605,322 603,320 603,317Z","BT":"M1475,288 1479,293 1477,295 1464,295 1461,292 1465,284 1471,287 1474,286Z","BW":"M1135,619 1139,631 1142,635 1145,636 1145,639 1147,639 1148,646 1154,648 1155,651 1149,654 1147,658 1143,660 1141,666 1136,669 1133,676 1127,676 1123,673 1120,673 1118,679 1113,684 1108,684 1107,682 1109,677 1105,669 1105,657 1106,650 1111,650 1112,623 1125,621 1127,624Z","BY":"M1141,133 1137,134 1137,138 1130,136 1124,137 1116,134 1111,134 1105,136 1106,137 1105,133 1103,133 1106,130 1103,123 1108,123 1111,121 1113,122 1111,121 1112,118 1115,117 1116,116 1114,115 1116,113 1119,113 1120,111 1126,112 1127,114 1131,113 1134,115 1134,119 1139,124 1144,126 1142,128 1138,127Z","BZ":"M522,358 524,358 526,354 528,355 525,367 521,372 519,372Z","CA":"M420,122 422,123 418,125 425,122 419,127 416,127 417,123ZM419,127 419,129 417,129 418,132 416,133 415,130ZM427,142 433,143 435,155 428,153 431,150 427,152 427,149 424,149 427,147 424,146 424,144 422,145 422,143 426,142 423,143 422,141 425,140ZM441,113 442,112 437,109 440,100 438,95 439,93 425,97 427,96 425,92 427,90 419,90 449,66 473,50 479,50 489,53 488,52 498,49 499,50 496,51 518,48 497,53 500,53 506,50 509,51 520,49 527,46 527,49 529,51 537,48 533,51 547,49 555,52 568,53 568,55 560,56 561,57 581,56 586,59 583,60 585,63 585,61 588,60 588,57 600,53 596,55 588,54 599,52 602,53 602,56 608,57 626,56 628,58 630,57 626,56 627,54 634,55 632,56 636,55 631,58 634,60 629,60 630,62 630,60 635,59 635,57 637,56 647,54 647,52 643,53 650,50 644,50 641,47 645,46 643,45 646,43 655,41 658,43 657,45 660,48 657,47 656,48 658,48 653,50 661,50 658,51 659,53 657,55 664,51 668,52 668,54 664,56 665,59 675,55 676,53 680,53 679,52 681,52 679,51 681,49 691,49 692,50 690,50 694,52 691,52 693,53 692,54 687,54 689,55 689,59 678,63 676,63 677,62 675,60 672,60 674,60 675,63 664,62 666,64 660,67 655,67 650,64 644,64 659,68 650,73 643,72 640,75 632,74 629,72 628,74 634,74 637,75 637,77 629,78 630,79 626,81 624,80 620,84 610,89 604,96 605,98 603,100 610,98 608,106 605,107 616,106 622,108 624,112 630,114 632,116 630,117 643,117 637,128 638,132 636,133 640,135 640,138 637,139 642,138 643,141 642,139 645,136 647,137 646,138 648,137 648,135 652,132 651,130 654,124 653,119 662,117 673,110 675,102 671,98 677,95 677,93 680,93 679,91 682,88 679,88 682,87 684,85 684,81 688,79 698,82 704,80 706,82 705,83 707,83 706,84 709,84 707,85 708,86 713,88 716,87 713,89 713,91 708,92 712,93 710,94 711,96 709,98 706,98 714,98 713,101 709,102 712,102 714,99 715,100 713,101 715,100 715,102 721,98 723,98 723,100 724,97 727,97 726,96 728,94 729,95 728,93 731,93 730,92 734,90 732,92 734,91 734,95 736,96 733,97 736,96 735,97 737,98 733,100 737,100 733,102 739,102 738,104 735,104 738,105 738,109 733,108 737,110 735,111 737,111 737,113 740,113 740,115 737,117 742,116 743,117 741,118 743,116 746,119 750,119 749,121 737,124 734,127 747,122 745,122 749,122 750,124 747,125 748,126 752,124 754,125 754,128 750,131 753,131 751,132 753,133 745,137 737,138 730,144 699,144 694,149 686,151 681,156 674,154 679,157 673,162 659,168 658,170 652,172 653,173 645,176 635,183 626,183 624,184 622,189 610,192 602,196 601,193 610,184 613,173 609,170 610,168 608,169 609,166 606,166 606,163 594,155 590,157 579,157 574,153 567,153 568,149 566,151 438,151 441,149 439,149 441,147 439,149 437,148 440,144 437,147 435,145 439,140 435,143 432,143 430,142 433,141 430,141 432,141 432,139 427,139 431,136 434,136 429,137 431,133 436,132 436,134 436,131 439,129 429,135 429,133 434,129 432,129 432,125 434,124 437,127 435,126 435,124 437,123 429,127 428,124 434,122 431,121 441,115 440,114 436,117ZM624,22 625,23 611,23ZM620,23 623,23 618,24 620,24 619,25 609,25 611,23ZM600,25 591,28 588,28 590,27 589,26 581,29 570,29 573,27 586,25ZM621,28 630,29 621,32 614,31 606,33 594,32 608,31 585,31 595,30 588,30 597,29 591,29 598,28 595,28 597,27 607,28 608,30 617,30 615,29 617,28 615,27 620,26 622,27ZM585,39 595,38 597,39 593,40 597,40 604,38 606,39 604,42 608,42 608,39 610,37 616,37 619,38 617,41 618,43 615,44 616,46 622,47 624,49 614,49 613,51 618,51 613,53 606,53 600,50 584,54 572,54 571,53 573,51 563,50 564,48 571,47 586,47 564,45 577,43 565,42 570,39 589,37ZM573,34 583,34 586,36 563,40 558,43 551,44 546,44 546,42 541,41 557,35 556,33ZM769,13 796,15 769,16 783,16 739,20 746,21 732,21 745,22 738,22 742,23 735,24 731,23 730,25 716,25 729,26 723,28 694,28 691,27 692,26 687,27 699,25 696,24 711,25 716,23 710,25 705,24 711,23 708,23 709,22 699,23 703,21 721,21 711,21 715,21 707,19 708,18 728,20 720,18 742,16 708,18 720,17 698,17 707,16 693,16 694,15ZM671,24 678,24 667,24ZM669,31 666,33 659,31 658,32 661,30ZM642,35 652,36 644,38 650,39 647,42 640,42 638,44 633,40 628,39 631,37 633,39 639,38 638,37 640,37 635,36ZM667,67 673,68 677,70 677,72 675,73 681,74 675,75 670,72 660,77 658,77 659,74 653,75 655,73 658,73 659,70 664,66 668,65ZM659,27 658,29 656,29 658,30 655,31 645,31 651,29 638,30 645,29 643,28 645,28 643,28 644,27 649,29 652,28 648,27ZM648,20 657,21 659,22 657,23 659,23 653,24 640,22 646,22 640,21 641,20ZM691,17 710,20 701,22 699,21 696,23 683,23 682,22 685,22 678,21 689,20 673,19 681,18 674,18 677,18 676,17 687,17 684,16ZM672,26 688,28 680,28 687,29 684,30 715,29 719,30 716,32 719,32 675,33 675,28 663,27ZM670,22 674,23 663,23 664,21ZM668,34 677,35 667,39 662,38 658,41 653,41 657,35 660,36 660,34ZM636,50 637,49 641,53 631,54 625,52 631,51 633,49ZM715,169 714,171 716,171 718,167 721,169 718,171 712,171 714,167 720,163 718,168ZM685,174 683,174 683,169 686,162 681,162 680,160 672,168 671,171 665,173 664,175 649,175 654,173 659,168 673,163 683,155 696,150 705,150 707,152 705,152 705,155 700,157 693,157 702,159 697,162 700,163 699,167 702,168 702,170 711,170 710,171 714,173 700,178 698,177 689,184 686,182 689,177 697,173 698,175 703,173 695,173 699,170 698,169 691,174 690,172 689,174ZM752,137 749,138 750,139 743,145 742,148 745,145 749,145 745,148 749,148 748,151 752,148 756,149 754,152 752,152 754,152 754,154 752,155 757,153 752,157 753,159 757,156 755,158 755,160 757,158 757,160 754,165 751,165 752,162 749,164 751,158 743,164 741,163 747,159 741,160 743,158 741,158 738,160 727,160 727,157 733,154 729,154 735,151 735,149 744,139 750,136ZM681,45 687,45 690,43 687,42 689,40 693,41 690,40 690,38 695,38 692,37 703,35 707,35 710,38 705,41 713,40 713,42 713,40 718,40 715,39 727,39 722,42 729,41 725,42 727,42 724,44 727,42 730,42 728,43 731,44 733,42 738,43 732,45 740,44 734,46 733,47 736,46 734,48 740,45 747,46 739,48 748,47 749,49 741,50 750,51 742,51 740,52 745,52 739,53 747,54 746,56 749,55 746,57 756,57 755,59 752,59 758,59 755,61 762,60 763,62 758,62 759,64 757,64 756,66 753,65 750,69 748,68 749,67 746,68 745,66 750,63 744,64 745,63 744,64 742,62 737,62 739,64 738,65 733,63 738,67 736,67 739,70 743,70 741,71 743,71 742,72 740,72 744,74 742,76 741,74 740,78 738,79 735,77 734,78 730,74 730,76 726,74 727,77 732,79 733,81 732,83 730,83 713,77 715,74 712,74 713,73 712,74 710,72 711,70 707,71 708,70 705,69 705,71 692,71 692,69 697,67 702,67 704,69 703,67 713,66 711,64 712,63 723,59 722,55 720,55 721,53 711,53 716,51 714,49 712,50 713,49 708,46 706,46 707,48 705,49 692,49 671,47 670,45 679,45 671,43 671,41 674,41 673,40 678,37 686,35 696,35 687,38 685,42 688,43ZM718,151 713,150 708,146 713,146 719,149ZM703,166 711,166 708,169 706,169 707,167 702,167 701,164 704,163 702,164ZM671,78 661,81 665,78ZM679,80 680,81 678,83 674,83 675,81ZM713,55 715,56 711,59 705,59 706,56ZM715,36 723,36 725,38 712,39 711,37 709,37 710,35ZM643,130 638,128 642,127ZM662,111 656,113 660,109 659,111 661,109ZM637,26 634,24 637,24ZM620,38 616,36 625,36ZM637,27 640,28 635,28ZM584,30 580,30 588,28ZM430,123 427,124 429,122ZM432,129 428,132 430,131 429,129 431,127 433,127ZM714,161 713,162 717,159ZM719,91 718,90 721,89ZM717,80 714,78 716,78ZM719,57 716,56 721,56ZM689,75 689,77 686,76ZM648,35 644,35 651,34ZM674,65 676,65 673,66 674,65 672,64ZM670,57 669,56 672,55ZM687,27 685,26 688,26ZM632,31 629,31 634,30Z","CD":"M1168,549 1158,551 1158,554 1155,557 1156,568 1154,575 1158,580 1160,581 1160,579 1162,579 1161,588 1158,588 1154,581 1149,579 1148,574 1146,577 1141,577 1138,575 1138,572 1132,573 1133,571 1131,569 1126,571 1123,570 1121,572 1121,563 1119,560 1119,543 1113,543 1113,540 1110,540 1107,542 1106,548 1096,549 1091,537 1091,533 1067,533 1069,529 1068,526 1070,524 1072,523 1074,525 1075,522 1079,521 1079,525 1081,525 1089,515 1089,505 1092,498 1096,495 1098,489 1099,474 1102,466 1102,457 1107,451 1118,458 1123,458 1125,454 1128,455 1133,452 1139,452 1139,450 1147,452 1150,451 1155,457 1160,457 1161,455 1163,455 1169,462 1169,471 1172,473 1164,483 1162,500 1160,502 1160,506 1158,507 1161,519 1161,535 1166,542Z","CF":"M1132,425 1132,427 1136,429 1138,431 1138,434 1143,438 1150,451 1147,452 1139,450 1139,452 1136,453 1133,452 1128,455 1125,454 1123,458 1113,456 1109,451 1107,451 1102,457 1102,463 1091,463 1089,472 1088,467 1084,463 1082,459 1083,457 1080,452 1079,443 1081,443 1083,435 1085,433 1087,434 1090,431 1092,433 1096,430 1101,430 1104,426 1103,423 1111,422 1118,414 1118,411 1122,408 1124,408 1128,414 1128,424Z","CG":"M1061,518 1063,515 1065,516 1065,511 1063,509 1064,506 1068,506 1068,503 1070,503 1072,507 1074,507 1075,505 1076,507 1078,507 1079,492 1076,491 1076,487 1079,484 1079,481 1078,479 1072,480 1073,473 1081,473 1088,477 1091,463 1101,462 1102,466 1099,474 1098,489 1096,495 1092,498 1089,505 1088,517 1081,525 1079,525 1078,521 1075,522 1074,525 1069,522 1066,526Z","CH":"M1044,160 1044,163 1048,163 1049,165 1047,165 1047,168 1044,166 1042,170 1039,166 1037,169 1033,170 1032,166 1028,168 1032,160 1040,159 1039,158Z","CI":"M956,414 958,412 962,414 964,413 964,410 966,410 966,414 970,412 976,418 978,416 983,416 986,423 986,430 982,439 985,451 983,451 983,449 982,451 970,451 962,454 959,457 959,446 956,442 955,443 953,441 955,437 954,433 956,432 955,426 958,427Z","CL":"M623,623 626,622 625,619 627,617 628,621 630,621 631,628 635,631 634,639 636,640 635,641 638,645 641,655 645,655 646,657 646,664 641,666 640,668 640,670 642,671 642,681 645,684 642,686 642,691 640,693 639,701 642,706 640,708 640,716 643,719 642,720 645,724 645,727 648,728 647,730 649,734 647,741 649,743 649,747 647,749 647,752 652,762 650,769 653,781 656,785 654,785 655,789 658,792 660,799 664,800 664,802 660,802 665,804 664,807 667,813 666,821 668,822 666,831 671,837 674,836 679,844 695,845 696,846 692,845 691,847 687,848 689,854 681,852 684,852 686,849 684,848 683,850 681,850 681,852 678,851 678,848 680,849 683,847 678,847 678,850 674,849 676,847 672,848 670,845 678,845 677,846 678,845 676,844 676,842 673,841 676,843 672,844 668,839 664,839 662,837 664,836 663,835 665,835 668,838 668,835 667,837 663,834 665,833 663,830 665,830 662,827 662,830 660,826 661,824 659,824 657,821 663,822 660,819 660,821 656,820 656,818 658,819 656,818 656,814 652,814 651,812 649,813 650,815 648,814 651,810 649,808 653,808 653,805 653,811 656,808 657,812 654,806 658,805 655,804 657,800 653,798 654,796 651,786 653,786 652,784 650,784 652,781 645,783 646,782 642,778 642,767 636,756 636,754 638,754 637,743 639,730 637,726 638,723 633,711 634,705 631,698 632,680 630,676 631,672 628,660 628,644ZM696,848 702,860 687,858 694,858 690,856 690,853 693,857 699,858 692,854 695,852 694,851 691,852 689,850 689,848 691,849 692,847ZM710,861 705,862 704,860ZM649,793 646,792 644,783 648,785 647,788 650,790ZM661,828 662,833 660,829 660,832 657,831 657,825 659,825ZM671,849 678,852 669,848ZM659,824 657,825 654,821 655,820ZM679,852 684,854 683,856 676,853ZM666,842 668,846 665,843ZM698,860 703,860 707,864 702,863 701,861 700,863 697,861ZM688,855 690,857 686,857 684,855ZM652,799 651,801 654,805 652,805 648,801 650,798ZM656,802 654,802 654,799 657,800ZM657,826 655,828 655,826ZM666,840 663,842 663,840ZM661,834 659,835 659,833ZM652,807 650,807 650,804Z","CM":"M1047,454 1049,445 1055,437 1059,437 1061,441 1063,440 1067,427 1070,424 1070,420 1072,419 1073,412 1076,406 1079,405 1079,398 1077,398 1076,393 1079,393 1082,401 1082,411 1085,415 1078,415 1076,418 1083,426 1085,431 1079,445 1080,452 1083,457 1082,459 1088,467 1089,476 1088,477 1084,474 1073,472 1054,473 1055,466 1053,463 1054,462 1052,461 1053,459 1049,459 1049,455 1047,454 1047,456Z","CN":"M1573,332 1565,329 1563,325 1564,323 1558,322 1556,319 1553,320 1553,323 1550,323 1550,325 1548,323 1546,323 1545,325 1542,323 1540,326 1538,325 1537,327 1541,334 1537,334 1536,330 1534,332 1531,332 1529,328 1525,328 1525,321 1521,319 1519,315 1520,313 1513,315 1514,313 1512,311 1512,305 1513,306 1513,303 1515,302 1515,297 1512,289 1510,290 1508,285 1505,283 1504,285 1500,283 1498,284 1499,281 1497,279 1496,280 1494,276 1492,279 1487,277 1484,282 1481,282 1479,288 1475,288 1474,286 1471,287 1465,284 1461,291 1460,286 1454,288 1450,286 1445,287 1443,284 1440,284 1440,282 1438,283 1434,278 1426,275 1421,270 1417,270 1416,272 1409,266 1406,266 1403,263 1402,264 1401,260 1398,257 1398,255 1401,257 1402,254 1397,248 1397,243 1394,242 1390,236 1379,233 1377,228 1374,226 1369,226 1368,225 1371,223 1368,217 1366,215 1363,216 1359,210 1360,206 1363,203 1366,202 1367,204 1371,204 1371,200 1377,200 1379,196 1385,193 1383,190 1385,188 1383,187 1385,186 1380,181 1379,176 1376,176 1383,173 1388,174 1385,171 1384,162 1393,164 1396,163 1393,155 1397,153 1397,150 1400,150 1403,154 1415,158 1423,164 1425,168 1424,171 1427,174 1440,175 1449,180 1451,179 1451,181 1453,181 1460,189 1487,190 1490,193 1499,195 1502,194 1503,196 1506,196 1511,192 1524,191 1528,188 1528,185 1531,182 1526,179 1526,175 1535,177 1538,172 1540,173 1544,171 1543,167 1546,167 1546,165 1557,165 1555,162 1546,157 1542,157 1541,159 1532,158 1529,146 1536,148 1540,145 1537,140 1537,133 1531,130 1532,127 1543,125 1550,128 1555,128 1575,144 1577,144 1580,148 1586,148 1597,152 1604,159 1611,159 1611,157 1614,155 1619,156 1621,158 1620,161 1624,167 1624,172 1626,174 1624,175 1619,173 1617,177 1625,185 1626,188 1623,189 1625,190 1620,187 1621,191 1615,194 1618,197 1613,197 1610,195 1610,199 1605,204 1605,207 1597,210 1596,214 1593,213 1595,212 1595,210 1592,210 1593,203 1589,200 1586,201 1585,205 1582,207 1582,212 1576,211 1576,215 1580,218 1585,218 1590,225 1593,225 1593,221 1595,220 1607,224 1606,227 1604,226 1600,228 1600,232 1598,231 1599,233 1597,240 1604,243 1612,252 1612,254 1621,261 1613,258 1611,259 1618,261 1623,266 1620,270 1616,271 1619,272 1622,270 1627,273 1625,276 1628,276 1628,279 1626,279 1628,280 1627,282 1629,284 1626,284 1625,286 1625,296 1624,294 1622,295 1625,297 1624,300 1622,300 1625,300 1626,305 1623,304 1625,306 1623,306 1623,310 1619,311 1620,314 1618,315 1618,317 1616,317 1615,322 1614,321 1612,323 1606,323 1606,325 1602,325 1599,321 1600,320 1598,322 1601,326 1600,328 1598,328 1599,329 1595,329 1596,330 1593,330 1592,332 1589,332 1587,334 1586,333 1585,336 1587,337 1588,341 1585,341 1583,332 1581,331 1579,333 1579,331 1575,330 1576,329ZM1591,343 1591,352 1588,355 1583,354 1580,348 1582,344 1587,342Z","CO":"M613,402 609,403 604,409 600,421 603,422 603,425 605,427 604,434 606,437 615,437 620,444 631,443 628,450 628,458 631,464 628,468 630,469 633,477 632,480 630,473 628,476 626,474 626,476 617,476 617,481 620,481 620,484 617,484 615,486 615,490 619,496 617,520 615,519 615,517 612,517 616,509 614,507 612,507 611,505 600,507 596,498 592,496 592,493 588,489 585,489 583,486 575,486 575,484 568,480 566,477 568,475 569,476 569,471 574,468 577,460 575,458 577,454 575,448 577,447 577,440 574,436 575,432 576,433 578,431 577,426 578,425 580,428 580,431 580,425 584,423 586,419 588,419 587,417 589,411 593,407 596,408 595,410 597,405 601,406 611,397 614,399Z","CR":"M550,418 548,418 549,423 547,425 547,429 546,426 544,425 544,427 543,425 544,422 538,418 539,417 536,413 537,417 536,418 533,416 533,408 536,407 541,408 542,410 545,409 548,417Z","CU":"M568,320 578,322 581,326 589,329 593,334 598,335 597,338 598,337 605,340 605,342 586,344 590,339 585,338 582,331 580,332 575,330 574,328 567,327 566,325 568,324 562,324 559,327 550,330 555,324 561,321ZM562,331 559,332 560,329 562,329Z","CV":"M865,365 864,364 866,363Z","CY":"M1164,238 1171,239 1165,242 1162,239Z","CZ":"M1086,148 1078,153 1068,151 1068,153 1065,154 1059,150 1055,144 1065,140 1064,139 1066,141 1069,140 1074,142 1073,143 1075,145 1077,144 1076,143 1080,144Z","DE":"M1044,160 1040,158 1037,160 1035,159 1037,151 1029,149 1029,143 1026,140 1028,139 1027,135 1031,133 1031,125 1043,125 1039,123 1038,118 1042,118 1044,119 1043,120 1048,121 1047,123 1053,122 1055,120 1060,122 1061,124 1063,124 1064,127 1062,129 1065,131 1065,135 1067,137 1067,141 1064,139 1065,140 1055,144 1057,146 1056,147 1063,152 1063,154 1059,156 1060,160ZM1060,121 1058,122 1057,120 1059,119Z","DJ":"M1235,404 1234,408 1227,408 1229,398 1232,398 1232,396 1234,395 1236,400 1231,404Z","DK":"M1054,113 1052,119 1047,114 1049,114 1049,112 1050,114 1051,112ZM1042,118 1038,118 1035,114 1035,109 1037,110 1039,107 1036,109 1035,108 1045,103 1044,109 1046,109 1047,111 1044,111 1044,113 1041,115ZM1046,114 1047,117 1043,117 1043,115ZM1049,118 1051,119 1048,119Z","DO":"M615,357 617,345 619,343 627,345 627,347 630,348 628,349 634,352 632,356 631,354 619,355 617,360Z","DZ":"M1042,226 1042,238 1041,242 1038,245 1038,249 1046,258 1049,271 1048,273 1051,278 1051,296 1049,300 1054,311 1056,310 1061,312 1063,318 1040,336 1031,347 1017,350 1016,343 1010,341 1006,337 1006,335 990,320 955,291 955,281 963,275 966,276 967,274 972,273 976,268 981,266 980,262 985,260 985,258 994,258 995,256 992,253 991,241 989,238 992,238 995,234 1000,233 1005,229 1019,226 1024,226 1026,228 1030,227 1031,225 1037,225 1039,227Z","EC":"M587,490 585,490 587,496 583,505 573,511 571,515 570,514 568,525 566,526 562,521 559,522 563,507 562,504 562,508 561,506 560,509 556,506 556,496 558,496 558,492 561,488 560,483 567,480 567,478 574,483 575,486 583,486ZM504,495 503,493 505,493ZM499,489 502,495 500,497 498,496 500,493 497,489Z","EE":"M1116,104 1111,104 1106,101 1103,102 1103,100 1100,100 1098,98 1098,96 1101,94 1117,94 1115,97 1117,102ZM1095,99 1098,99 1093,102 1092,99ZM1096,98 1092,97 1095,96Z","EG":"M1195,328 1132,328 1129,278 1127,274 1128,261 1146,265 1148,267 1157,262 1156,263 1163,262 1164,263 1163,262 1162,264 1164,265 1175,264 1180,276 1177,288 1171,282 1171,279 1167,273 1166,275 1168,277 1168,280 1174,287 1177,296 1188,315 1188,322Z","EH":"M954,289 955,300 937,300 937,318 933,319 930,323 931,333 910,333 909,337 910,332 922,332 922,329 925,326 926,318 935,308 937,300 939,300 941,294 954,293Z","ER":"M1198,384 1198,367 1199,364 1201,364 1201,362 1204,361 1207,357 1214,377 1215,378 1215,375 1216,378 1219,379 1234,395 1232,396 1232,398 1230,397 1222,386 1215,382 1212,383 1211,381 1210,383 1207,383 1207,381 1205,380 1203,385 1202,383Z","ES":"M1015,208 1017,208 1015,211 1013,209 1012,210 1015,206ZM991,185 997,189 1004,188 1007,191 1016,191 1016,194 1003,201 1004,202 998,209 1001,215 997,217 996,222 993,222 990,227 981,227 974,229 973,232 971,232 968,228 969,226 968,227 966,224 963,224 963,221 966,218 964,216 966,212 963,208 966,208 967,199 970,196 968,194 957,194 958,190 956,186 961,185 961,183ZM916,284 915,286 913,285 917,282ZM927,285 925,286 928,281 929,282ZM920,285 919,288 918,286Z","ET":"M1193,448 1189,438 1184,432 1180,430 1181,427 1186,426 1187,409 1190,409 1192,398 1196,395 1197,386 1201,383 1203,385 1205,380 1207,381 1207,383 1210,383 1211,381 1212,383 1215,382 1222,386 1230,397 1227,403 1227,408 1234,408 1232,411 1233,414 1240,423 1256,430 1262,430 1246,453 1241,452 1235,457 1230,458 1230,460 1226,460 1223,457 1217,463 1212,463 1202,456 1197,456 1196,450Z","FI":"M1094,65 1089,55 1078,52 1082,51 1084,53 1094,54 1097,52 1097,49 1104,48 1110,50 1107,53 1109,53 1108,55 1114,57 1112,61 1116,63 1116,69 1121,72 1119,74 1127,78 1122,84 1114,89 1107,89 1095,93 1095,91 1093,92 1093,90 1088,89 1088,84 1085,80 1087,76 1088,77 1092,73 1094,73 1097,69 1100,69 1099,66Z","FJ":"M1969,608 1966,610 1966,612 1968,610 1967,612 1960,614 1960,611ZM1957,616 1957,622 1950,622 1953,617Z","FK":"M736,840 742,842 739,845 736,844 736,846ZM730,841 734,840 735,842 730,845 729,844 731,842 730,843 731,842 729,840Z","FR":"M1045,189 1046,193 1045,197 1043,197 1041,191 1045,189 1045,187ZM1035,159 1032,160 1028,168 1032,166 1032,171 1034,173 1031,175 1033,176 1032,179 1036,180 1036,183 1029,187 1018,184 1015,187 1015,191 1009,191 1004,188 997,189 991,185 994,181 995,172 997,175 997,173 994,171 995,167 990,164 991,161 992,162 988,161 989,160 987,159 978,157 980,156 979,155 981,155 978,154 984,152 988,154 994,153 991,147 994,147 995,149 1002,149 1000,148 1006,145 1007,141 1011,139 1017,144 1018,143 1019,146 1021,146 1022,144 1022,147 1024,148 1029,148 1031,150 1037,151ZM1296,645 1293,643 1295,641 1297,643ZM671,382 670,383 669,380ZM668,371 667,369 669,370ZM700,472 702,471 704,464 701,453 705,446 714,452 713,454 715,454 715,457 716,455 717,459 710,473Z","GA":"M1073,473 1072,480 1078,479 1079,481 1079,484 1076,487 1076,491 1079,492 1078,507 1076,507 1076,505 1072,507 1071,504 1068,503 1068,506 1064,506 1063,509 1065,511 1065,516 1063,515 1061,518 1053,507 1055,507 1053,507 1053,505 1051,504 1052,503 1050,499 1051,501 1052,500 1050,499 1048,493 1050,494 1051,492 1051,486 1052,488 1055,488 1051,485 1053,485 1053,481 1062,482 1062,472Z","GB":"M988,136 977,136 977,134 982,132 982,129 979,129 985,126 988,127 988,122 985,122 984,120 987,118 978,119 980,115 979,111 975,116 976,110 978,108 974,108 976,108 975,105 976,102 979,101 979,99 987,99 982,104 992,103 990,108 986,110 989,111 984,112 993,114 994,119 1000,122 999,123 1001,125 997,124 1001,126 1002,128 1000,129 1008,130 1008,132 1005,134 1006,135 1003,135 1004,137 1002,137 1006,137 1006,139 1002,141 994,140 991,142 987,141 983,144 980,143 974,145 981,138 985,139 989,135ZM995,89 996,90 994,92 995,91 993,90ZM975,110 973,111 973,109ZM974,100 970,103 970,101 972,101 971,100ZM974,104 976,106 975,107 971,105 973,103ZM973,122 966,122 965,120 968,117 973,116 975,118 974,119 976,119 976,121 974,123Z","GE":"M1210,199 1206,196 1200,197 1201,194 1198,189 1190,184 1204,186 1209,190 1219,190 1219,193 1223,194 1222,196 1225,198 1222,199 1218,197 1216,199Z","GH":"M1000,407 1000,411 1002,413 1001,419 1003,420 1002,425 1004,427 1003,439 1006,445 1001,446 989,454 983,451 985,451 985,447 983,446 982,439 986,430 984,410 985,408Z","GL":"M901,13 914,13 894,13 928,14 900,15 929,15 922,17 945,15 962,16 932,19 935,19 935,21 930,21 925,24 933,24 929,25 937,26 921,27 932,29 932,31 921,31 926,31 925,33 928,31 932,33 920,34 927,36 917,37 909,35 911,36 901,37 914,36 920,38 919,41 913,40 911,38 903,39 910,38 911,39 908,40 918,41 920,42 917,43 920,43 920,47 917,47 917,45 916,47 914,47 911,46 911,44 901,42 906,44 895,45 897,45 892,47 917,48 898,54 883,55 884,56 878,54 878,56 873,57 868,62 861,62 862,64 854,66 852,65 856,63 852,63 854,63 852,65 850,64 851,65 849,66 843,66 845,67 843,68 839,68 841,69 841,71 835,72 839,72 839,74 835,77 831,77 833,78 831,79 827,79 830,80 829,83 827,83 828,84 825,88 819,89 822,90 821,92 818,92 819,93 816,92 818,90 815,92 813,90 816,89 811,89 813,86 802,88 804,87 800,86 799,84 800,82 802,82 799,82 800,81 797,80 800,77 797,78 795,75 795,73 801,72 795,72 798,70 803,70 801,70 800,68 800,70 798,70 799,69 794,72 794,67 801,65 795,67 792,66 793,64 803,61 792,64 792,62 798,61 794,60 794,58 806,58 795,58 798,55 806,55 798,54 807,54 807,52 811,52 808,51 813,48 798,46 804,45 812,47 810,46 811,45 809,45 812,45 811,44 805,44 811,42 804,43 806,42 804,40 805,42 796,43 801,40 797,40 802,38 799,38 801,37 799,36 800,34 796,34 800,33 794,31 794,29 757,28 763,27 753,26 771,24 760,25 750,23 761,21 776,21 783,19 773,18 789,16 794,17 795,15 810,16 802,15 819,14 821,16 823,14 862,14 846,14 847,13ZM803,48 806,50 795,50 796,48 798,48 796,47ZM850,15 842,14 851,14ZM906,45 903,47 896,47 898,45ZM937,30 938,32 933,31Z","GM":"M910,389 916,389 919,387 922,390 924,389 925,391 923,392 918,389 914,392 909,393 909,390 916,390 911,391Z","GN":"M944,426 942,428 942,420 939,415 932,416 929,422 927,422 928,421 925,419 926,417 924,414 921,413 920,408 918,409 920,404 925,403 925,396 932,398 937,397 939,401 940,399 942,401 944,399 948,400 949,397 951,397 952,403 954,405 953,408 955,408 955,412 957,413 956,420 958,422 958,427 955,426 956,432 952,432 952,435 950,436 948,434 948,427Z","GQ":"M1048,461 1048,465 1046,465ZM1062,473 1062,482 1052,481 1054,472Z","GR":"M1115,213 1119,215 1119,218 1121,219 1115,214 1112,214 1114,212ZM1129,211 1130,213 1128,213 1128,211 1126,212 1128,210ZM1139,233 1138,230 1140,229ZM1119,235 1132,238 1124,239 1118,237ZM1127,195 1128,198 1126,202 1122,200 1118,200 1117,202 1115,201 1116,204 1118,204 1115,204 1117,206 1114,205 1115,207 1111,204 1111,202 1110,203 1110,206 1114,211 1112,211 1113,212 1111,214 1118,217 1119,220 1118,221 1114,219 1114,222 1116,223 1112,223 1115,229 1113,227 1111,229 1109,225 1108,227 1107,222 1104,220 1107,217 1112,219 1114,218 1110,216 1104,217 1102,214 1104,213 1099,211 1097,208 1099,208 1099,206 1101,205 1101,201 1105,201 1106,199 1118,196 1119,198 1126,198 1125,196Z","GS":"M838,855 844,858 844,860 834,855Z","GT":"M502,382 502,377 505,372 513,371 513,368 509,363 512,361 512,358 522,358 519,372 523,372 524,374 518,379 518,382 512,388 507,387Z","GW":"M909,398 926,396 926,398 924,399 925,403 920,404 918,408 916,406 916,404 918,404 916,402 918,401 913,402 914,401Z","GY":"M667,451 664,444 665,440 670,438 670,436 668,436 668,433 672,430 673,426 680,433 679,442 681,438 687,443 687,451 683,453 682,459 684,464 686,464 686,468 690,475 686,474 682,478 680,477 679,480 674,478 671,472 671,466 674,460 673,456 670,455 671,450Z","HK":"M1603,325 1604,324 1605,326 1602,326Z","HN":"M551,379 540,381 541,382 536,387 534,386 533,388 530,388 529,393 524,390 525,387 521,387 517,383 518,379 526,372 545,372 548,376 546,376 549,376Z","HR":"M1064,172 1072,172 1071,171 1073,170 1073,168 1078,166 1082,170 1088,169 1089,173 1091,174 1090,176 1088,176 1087,174 1074,174 1076,179 1079,183 1082,184 1084,188 1079,184 1073,182 1073,179 1068,173 1065,176ZM1088,190 1089,191 1081,187Z","HT":"M617,345 615,357 614,355 606,355 604,357 601,354 603,352 610,354 613,353 611,349 612,347 608,345 610,343Z","HU":"M1101,155 1105,157 1102,159 1099,167 1097,168 1082,170 1075,164 1077,160 1076,158 1086,158 1094,154Z","ID":"M1535,478 1537,485 1533,478ZM1544,502 1542,501 1542,496 1544,498ZM1637,553 1636,555 1632,554 1634,554 1635,550 1637,550ZM1631,549 1632,551 1629,554 1625,550ZM1582,501 1584,507 1586,508 1585,512 1581,510 1580,505 1577,504 1579,500 1580,502 1580,500ZM1675,523 1675,528 1672,531 1671,530 1674,521ZM1672,528 1670,529 1670,525 1672,523ZM1594,462 1592,460 1593,458ZM1594,511 1593,513 1590,513 1591,508 1593,508ZM1743,494 1746,494 1748,498 1746,498ZM1743,501 1751,502 1747,503ZM1718,489 1721,491 1715,491 1716,489ZM1705,474 1703,472 1705,470ZM1703,501 1699,502 1700,499ZM1692,502 1693,503 1688,503ZM1686,502 1688,503 1682,503 1683,501ZM1717,548 1717,544 1720,542ZM1693,546 1691,548 1687,548 1688,546ZM1680,549 1683,549 1683,551 1679,551ZM1719,499 1717,498 1717,496 1719,496ZM1529,450 1534,450 1539,459 1547,465 1550,471 1554,475 1554,472 1556,476 1560,478 1561,482 1566,485 1563,487 1568,485 1570,489 1568,490 1568,495 1573,497 1573,502 1575,504 1574,508 1578,506 1582,512 1580,516 1581,518 1579,532 1577,530 1573,530 1573,533 1557,513 1553,505 1551,495 1548,492 1547,488 1544,486 1542,476 1538,472 1536,472 1536,469 1523,454 1521,448 1523,447ZM1670,553 1664,555 1654,554 1654,552 1657,550 1660,550 1662,552 1666,551 1668,553 1671,550 1670,549 1672,549ZM1654,558 1658,562 1658,564 1656,565 1652,561 1649,561 1650,558ZM1646,550 1649,550 1650,554 1646,553 1640,556 1637,555 1639,551 1645,553 1643,549ZM1685,482 1683,486 1679,487 1677,487 1676,485 1660,486 1659,494 1662,499 1665,499 1667,495 1669,496 1677,493 1677,497 1675,495 1668,503 1666,503 1671,510 1670,516 1672,517 1672,519 1674,519 1674,521 1670,522 1669,525 1667,525 1667,519 1663,515 1664,509 1661,509 1659,530 1654,530 1656,519 1655,515 1652,515 1652,508 1654,507 1655,498 1657,494 1658,495 1657,489 1659,483 1662,483 1664,479 1667,481 1672,481 1674,483 1680,483 1686,476 1687,479ZM1588,533 1589,535 1593,535 1594,539 1604,540 1606,536 1608,538 1616,540 1616,545 1625,546 1626,553 1625,554 1618,550 1605,550 1597,546 1592,547 1586,544 1582,544 1583,541 1581,540 1576,540 1576,538 1577,539 1579,537 1580,533ZM1602,474 1601,476 1606,483 1609,481 1614,482 1617,477 1620,477 1624,480 1625,478 1629,478 1630,472 1632,471 1631,468 1634,464 1634,458 1644,458 1646,462 1642,462 1648,471 1648,473 1646,474 1653,482 1649,483 1647,481 1645,486 1645,495 1642,498 1641,497 1638,502 1638,505 1640,506 1638,508 1636,516 1628,520 1627,513 1624,515 1623,512 1622,513 1620,511 1620,513 1613,515 1613,510 1609,512 1607,510 1605,511 1603,503 1604,498 1600,495 1600,489 1598,486 1598,478ZM1701,483 1706,477 1704,484 1707,487 1702,486 1702,491 1705,496 1701,491 1699,481 1700,475 1703,473 1703,478 1700,482ZM1712,510 1715,511 1718,515 1717,518 1713,514 1704,514 1703,512 1701,515 1703,510ZM1696,512 1698,516 1692,516 1691,512ZM1682,555 1683,556 1680,562 1673,565 1674,560 1676,558 1678,559ZM1738,531 1738,535 1736,536 1734,533 1737,529ZM1736,537 1734,540 1734,535ZM1757,550 1752,551 1754,545 1757,543 1760,546ZM1773,508 1772,535 1769,556 1765,550 1766,547 1764,549 1758,549 1760,547 1759,542 1761,542 1759,542 1758,540 1760,540 1756,529 1745,522 1741,522 1738,519 1739,518 1734,517 1734,512 1731,518 1728,519 1729,515 1726,511 1724,511 1724,509 1728,510 1730,507 1734,508 1735,505 1726,506 1724,504 1724,501 1720,499 1719,500 1719,498 1720,495 1724,494 1725,492 1735,494 1737,499 1736,506 1738,510 1739,508 1741,514 1743,514 1748,506 1752,505 1752,503 1756,500 1764,505ZM1558,474 1557,476 1556,474ZM1565,483 1562,482 1563,481ZM1574,480 1574,483 1572,481ZM1623,541 1616,541 1624,540ZM1700,491 1700,494 1702,494 1701,496 1699,494ZM1727,532 1726,533 1726,530ZM1715,501 1716,504 1713,504 1712,503ZM1548,506 1546,506 1546,504ZM1529,472 1525,469 1526,467ZM1676,498 1678,498 1678,500 1676,501 1676,499 1674,501 1674,498ZM1660,536 1659,537 1659,532ZM1638,518 1636,519 1637,513ZM1669,569 1672,566 1672,568ZM1677,550 1673,552 1674,550Z","IE":"M969,117 965,121 970,121 971,123 973,122 972,133 967,133 965,135 956,137 957,136 955,136 957,135 954,135 956,134 954,133 957,133 956,131 961,130 956,131 961,127 956,126 958,124 956,121 963,122 962,121 965,119 962,119 965,116 967,116 967,118 967,116 970,116Z","IL":"M1181,249 1182,253 1180,254 1180,256 1178,256 1178,263 1181,262 1179,276 1175,263 1177,253Z","IN":"M1359,315 1362,315 1361,312 1373,312 1373,309 1369,302 1366,301 1366,297 1363,296 1361,292 1364,286 1366,288 1372,287 1373,281 1376,279 1377,273 1379,272 1381,266 1379,260 1383,258 1374,251 1374,245 1372,245 1371,241 1373,240 1381,242 1383,240 1384,241 1388,236 1390,236 1392,240 1397,243 1397,248 1402,254 1401,257 1398,255 1402,262 1401,263 1409,266 1411,269 1416,271 1413,274 1413,281 1429,290 1437,290 1443,295 1446,294 1447,296 1459,298 1456,287 1460,286 1462,291 1461,292 1464,295 1477,295 1479,293 1475,288 1479,288 1481,282 1484,282 1487,277 1492,279 1494,276 1496,278 1495,279 1499,281 1498,284 1500,283 1504,285 1503,290 1505,292 1504,293 1503,291 1500,291 1495,297 1497,300 1495,304 1496,311 1495,315 1491,314 1493,320 1492,329 1491,327 1490,329 1486,317 1484,316 1484,321 1482,321 1480,317 1480,314 1484,312 1485,308 1483,306 1472,306 1470,305 1468,299 1465,300 1464,297 1464,299 1460,296 1460,301 1466,305 1463,306 1462,310 1467,314 1466,317 1470,322 1472,331 1470,331 1470,328 1470,331 1467,331 1467,327 1465,326 1467,328 1461,333 1463,338 1461,342 1454,345 1456,345 1451,354 1442,364 1443,367 1438,369 1436,373 1433,373 1432,378 1435,390 1434,388 1435,397 1433,406 1434,405 1435,413 1432,413 1430,419 1433,421 1428,422 1425,429 1422,429 1418,424 1412,405 1408,400 1403,384 1397,374 1390,349 1389,350 1390,348 1387,344 1388,338 1385,332 1388,330 1385,331 1385,327 1382,327 1383,334 1377,338 1375,337 1365,327 1365,325 1371,325 1372,321 1368,323 1363,321 1360,317 1362,315 1360,317Z","IQ":"M1210,225 1211,223 1219,224 1219,226 1222,225 1224,230 1227,233 1231,234 1231,238 1228,242 1229,246 1230,248 1232,248 1233,253 1236,253 1243,259 1243,265 1246,267 1249,273 1242,272 1240,279 1230,278 1215,265 1205,259 1198,257 1196,250 1204,243 1206,243 1207,240 1205,229 1207,229Z","IR":"M1266,223 1270,223 1272,219 1277,219 1279,217 1288,222 1293,222 1299,228 1304,228 1306,234 1306,243 1304,245 1305,248 1307,248 1306,252 1310,262 1315,263 1316,265 1313,274 1320,283 1325,285 1326,292 1329,292 1329,296 1325,296 1325,298 1323,299 1322,307 1317,304 1313,305 1300,302 1295,292 1289,293 1285,297 1280,295 1265,285 1264,281 1257,271 1254,272 1251,269 1251,272 1249,273 1246,267 1243,265 1243,259 1236,253 1233,253 1232,248 1230,248 1228,242 1231,238 1231,234 1227,233 1224,230 1222,224 1218,220 1218,216 1215,210 1217,210 1218,208 1220,211 1226,214 1234,208 1236,210 1235,214 1239,217 1240,216 1243,222 1248,223 1253,227 1268,227Z","IS":"M940,63 944,63 941,64 943,64 943,66 947,66 947,68 941,72 936,72 934,74 929,74 926,76 916,73 910,74 915,70 913,71 912,69 905,69 915,67 904,66 908,66 909,65 907,65 909,63 913,65 911,64 913,63 910,63 911,62 917,64 916,67 920,66 921,64 924,65 927,63 930,65 929,64 933,63 936,64 936,62Z","IT":"M1033,169 1037,169 1039,166 1042,170 1043,166 1047,168 1047,165 1049,166 1048,164 1056,162 1058,165 1064,166 1062,168 1064,168 1063,170 1065,171 1062,170 1057,173 1059,175 1058,179 1071,193 1078,194 1077,197 1084,200 1090,205 1090,207 1088,207 1087,204 1082,203 1080,208 1084,210 1084,213 1081,214 1079,220 1077,220 1079,214 1077,207 1072,205 1072,202 1069,202 1070,201 1068,201 1066,198 1061,197 1055,191 1053,191 1050,188 1048,181 1040,179 1036,183 1036,180 1032,179 1033,176 1031,174 1034,173 1032,171ZM1077,218 1075,221 1075,228 1061,221 1062,218ZM1047,201 1047,212 1044,211 1044,213 1042,213 1040,200 1042,201 1045,198Z","JM":"M586,354 591,356 591,358 588,357 586,359 580,355 583,353Z","JO":"M1181,254 1187,257 1196,250 1198,257 1200,257 1188,262 1195,269 1192,273 1189,273 1186,278 1180,277Z","JP":"M1681,180 1686,182 1687,179 1692,186 1694,185 1690,188 1687,188 1688,194 1679,190 1672,190 1674,193 1679,195 1676,195 1676,197 1674,197 1674,195 1669,191 1670,187 1668,185 1673,185 1667,175 1664,173 1666,172ZM1662,248 1665,248 1665,250 1668,252 1670,261 1670,263 1668,263 1668,266 1666,261 1665,262 1667,265 1664,264 1662,254 1658,251 1661,254 1658,255 1656,253 1658,252 1655,251 1658,246ZM1676,244 1679,247 1678,251 1674,249 1672,254 1669,249 1667,250 1669,248 1669,245 1672,246 1673,243ZM1681,198 1682,197 1694,211 1693,213 1695,217 1693,218 1698,225 1699,231 1703,234 1701,235 1702,238 1701,240 1699,234 1699,238 1696,237 1697,241 1694,238 1694,242 1688,242 1689,241 1686,241 1685,238 1685,241 1688,243 1686,244 1685,249 1679,244 1680,241 1676,240 1668,244 1665,243 1666,247 1663,245 1659,246 1658,243 1660,243 1664,235 1669,236 1675,234 1678,236 1678,227 1676,223 1678,222 1677,225 1679,227 1684,225 1685,223 1685,213 1682,207 1680,207 1680,204 1678,203 1679,200 1677,199 1678,198 1680,201 1683,201 1679,197ZM1668,296 1666,297 1666,300 1666,295 1667,296 1667,294Z","KE":"M1186,496 1186,488 1192,477 1191,468 1186,458 1193,448 1196,450 1197,456 1202,456 1212,463 1217,463 1223,457 1226,460 1230,460 1225,468 1225,495 1228,502 1224,504 1225,505 1223,508 1221,508 1215,524 1206,515 1207,512 1204,509Z","KG":"M1345,205 1349,205 1354,201 1347,199 1345,196 1345,199 1338,197 1339,194 1342,193 1340,192 1340,189 1343,188 1351,191 1352,186 1358,188 1376,188 1380,191 1385,192 1379,196 1377,200 1371,200 1371,204 1367,204 1366,202 1363,203 1360,206 1360,210 1350,211 1349,209 1345,210 1337,208 1337,206 1338,207 1339,205 1343,207Z","KH":"M1581,381 1580,384 1583,390 1584,397 1580,401 1578,401 1578,403 1575,403 1578,409 1573,408 1569,412 1565,410 1564,412 1564,407 1561,409 1561,405 1554,389 1559,383 1567,383 1574,387 1573,383 1576,382 1578,384Z","KP":"M1630,215 1630,217 1625,217 1624,221 1619,219 1618,221 1614,218 1614,216 1616,215 1613,214 1612,209 1605,207 1605,204 1610,199 1610,195 1613,197 1618,197 1615,194 1621,191 1620,187 1626,191 1624,193 1624,196 1628,201 1621,208 1623,210 1622,211Z","KR":"M1624,221 1624,218 1630,217 1630,215 1641,225 1647,237 1643,238 1644,240 1640,239 1640,242 1638,242 1638,240 1637,243 1635,243 1633,241 1635,240 1632,239 1632,233 1628,228 1626,228 1626,226 1629,226ZM1639,251 1637,250 1641,249Z","KW":"M1250,283 1246,283 1245,280 1240,279 1242,272 1245,272 1248,275 1246,277 1250,281Z","KZ":"M1340,192 1334,196 1332,202 1330,202 1329,199 1322,199 1320,194 1317,194 1316,188 1314,188 1309,183 1294,184 1284,176 1276,172 1272,172 1263,175 1270,198 1267,198 1259,191 1255,192 1252,195 1251,188 1247,188 1239,179 1237,179 1238,177 1243,178 1240,176 1241,173 1250,173 1247,172 1247,164 1241,164 1237,162 1229,167 1226,166 1225,164 1227,164 1223,159 1218,159 1217,156 1213,154 1214,143 1218,146 1221,146 1219,142 1227,135 1229,137 1240,137 1245,142 1245,140 1252,142 1252,140 1255,139 1262,139 1268,143 1270,142 1270,140 1273,142 1276,140 1276,138 1267,134 1271,132 1269,131 1270,128 1274,128 1269,127 1270,125 1268,125 1268,123 1296,118 1295,117 1299,115 1303,117 1306,116 1310,120 1310,122 1315,121 1317,123 1323,123 1322,126 1327,126 1327,124 1335,120 1334,123 1348,130 1360,141 1361,138 1366,141 1376,140 1385,145 1387,148 1394,147 1393,148 1398,150 1396,151 1397,153 1393,155 1396,163 1393,164 1384,162 1385,171 1388,174 1383,173 1376,175 1379,176 1380,181 1385,186 1383,187 1385,188 1383,189 1385,192 1380,191 1376,188 1358,188 1354,186 1351,187 1352,191 1343,188 1340,189Z","LA":"M1540,326 1544,329 1544,331 1546,330 1546,334 1549,337 1556,337 1556,340 1559,341 1559,344 1555,345 1555,348 1563,352 1563,355 1579,372 1578,374 1581,377 1581,381 1578,384 1576,382 1573,383 1574,387 1572,385 1569,385 1570,374 1565,370 1562,360 1557,355 1553,354 1551,358 1546,356 1543,361 1541,360 1541,348 1539,345 1536,346 1536,342 1534,340 1533,341 1533,337 1535,337 1534,335 1536,332 1537,334 1541,334 1537,327 1538,325Z","LB":"M1181,241 1183,241 1182,242 1184,245 1178,252 1179,244Z","LK":"M1436,417 1440,420 1448,435 1447,442 1442,445 1439,445 1437,440 1435,429 1436,428 1436,430 1437,418 1439,419Z","LR":"M937,438 942,432 944,426 947,426 949,431 948,434 951,436 952,432 954,433 955,437 953,441 955,443 956,442 959,446 959,457 950,452Z","LS":"M1147,706 1144,708 1144,710 1142,710 1139,704 1146,696 1151,699 1150,704Z","LT":"M1099,121 1098,117 1092,116 1090,112 1091,111 1107,110 1115,114 1114,116 1116,116 1112,118 1111,121 1113,122 1111,121 1108,123 1103,123Z","LU":"M1028,145 1029,149 1026,148 1026,145Z","LV":"M1115,114 1107,110 1093,110 1090,112 1090,108 1094,103 1102,107 1104,106 1103,102 1106,101 1111,104 1118,105 1118,108 1121,111Z","LY":"M1049,271 1052,269 1052,261 1059,256 1058,251 1065,254 1069,253 1077,256 1080,263 1089,265 1097,271 1099,271 1103,266 1101,260 1102,257 1107,254 1113,253 1116,254 1118,258 1127,259 1133,343 1128,343 1128,346 1125,345 1084,318 1075,324 1071,320 1063,318 1061,312 1056,310 1054,311 1049,300 1051,296 1051,278 1048,273Z","MA":"M989,238 991,241 992,253 995,256 994,258 985,258 985,260 980,262 981,266 976,268 972,273 967,274 966,276 963,275 955,281 955,292 950,294 941,294 939,300 937,300 935,308 931,311 930,315 927,316 922,332 910,333 910,329 914,324 917,316 916,317 916,315 922,309 924,299 929,296 934,286 941,284 949,275 951,270 949,268 953,255 966,245 970,234 974,233 974,236 978,238 985,236 986,238Z","MD":"M1122,155 1127,154 1134,157 1134,160 1137,161 1140,167 1135,166 1135,169 1133,171 1134,172 1132,172 1131,164Z","ME":"M1091,184 1097,188 1095,191 1093,191 1093,194 1088,191 1088,187 1090,185 1091,186Z","MG":"M1269,581 1271,585 1272,604 1270,606 1269,602 1268,603 1268,612 1265,616 1264,625 1247,671 1236,675 1231,671 1229,666 1229,649 1237,636 1236,617 1239,612 1239,608 1242,608 1246,605 1250,606 1253,601 1254,603 1256,597 1256,599 1259,597 1259,590 1264,587 1267,578Z","MK":"M1103,192 1107,191 1111,195 1111,198 1106,199 1105,201 1101,201 1099,199 1099,194Z","ML":"M938,398 938,393 935,390 934,383 934,380 936,380 936,376 938,374 941,378 942,376 948,376 949,374 970,375 971,373 969,364 965,307 975,307 1002,331 1010,341 1017,344 1017,350 1023,349 1023,366 1021,374 1019,376 1007,377 1005,379 996,378 990,382 989,385 986,384 984,386 984,389 982,389 982,392 979,390 977,391 976,399 971,402 972,404 970,407 970,412 968,412 967,414 966,410 964,410 964,413 962,414 959,412 956,414 957,413 955,412 955,408 953,408 954,405 952,403 951,397 949,397 948,400 944,399 942,401 941,399 939,401Z","MM":"M1533,340 1529,340 1530,342 1528,342 1528,344 1523,344 1523,353 1521,353 1526,362 1529,364 1530,368 1532,368 1532,376 1530,377 1530,379 1536,386 1537,393 1540,398 1541,403 1537,415 1537,402 1536,403 1535,393 1532,386 1531,389 1530,381 1527,377 1526,367 1524,368 1520,361 1521,366 1519,368 1517,366 1518,369 1514,374 1513,371 1513,373 1511,372 1511,370 1510,372 1510,368 1509,371 1507,371 1508,360 1502,348 1502,351 1499,347 1502,348 1502,346 1499,344 1500,343 1496,342 1497,344 1496,341 1495,340 1495,342 1495,340 1493,339 1494,341 1491,338 1489,333 1490,332 1492,334 1490,329 1491,327 1492,329 1493,327 1491,314 1495,315 1496,311 1495,304 1497,300 1495,297 1500,291 1503,291 1504,293 1505,292 1503,290 1504,283 1508,285 1510,290 1512,289 1515,297 1515,302 1513,303 1513,306 1512,305 1512,311 1514,313 1513,315 1520,313 1519,315 1521,319 1525,321 1525,328 1529,328 1531,332 1534,332 1536,330Z","MN":"M1400,150 1402,148 1406,148 1408,144 1412,143 1415,140 1419,142 1425,142 1430,146 1435,145 1442,147 1444,144 1439,140 1440,133 1456,137 1465,144 1469,145 1473,143 1481,143 1493,149 1499,150 1513,148 1516,144 1522,146 1527,145 1529,146 1532,158 1541,159 1542,157 1546,157 1555,162 1557,165 1546,165 1546,167 1543,167 1544,171 1540,173 1538,172 1535,177 1526,175 1526,179 1531,182 1528,185 1527,189 1524,191 1514,191 1507,194 1506,196 1503,196 1502,194 1499,195 1490,193 1487,190 1460,189 1453,181 1451,181 1451,179 1449,180 1440,175 1427,174 1424,171 1425,168 1423,164 1420,163 1417,159 1403,154Z","MR":"M934,380 929,375 928,371 926,371 923,367 912,368 911,373 911,367 914,360 914,352 912,348 914,341 910,335 909,337 909,335 910,333 931,333 930,323 933,319 937,318 937,300 955,300 955,291 975,307 965,307 969,364 971,373 970,375 949,374 948,376 942,376 941,378 938,374 936,376 936,380Z","MU":"M1307,639 1305,639 1307,635Z","MW":"M1180,592 1178,592 1177,590 1179,582 1182,580 1181,569 1183,567 1183,564 1181,563 1182,561 1180,560 1180,558 1182,560 1186,559 1188,562 1188,571 1190,574 1188,574 1187,577 1187,588 1190,589 1194,597 1193,607 1190,608 1189,615 1185,608 1187,597 1186,595 1182,596Z","MX":"M406,255 419,254 417,256 433,264 448,264 449,260 458,261 463,268 463,276 467,279 469,279 475,273 479,274 482,283 481,285 484,289 483,297 493,301 485,316 482,328 484,331 483,334 482,328 483,338 488,351 487,352 489,352 488,351 493,353 494,356 503,354 505,352 508,352 510,354 518,343 520,335 532,331 539,332 539,336 532,345 533,348 530,354 529,355 529,351 524,358 512,358 512,361 509,362 513,368 513,371 506,371 502,377 502,382 492,369 494,371 490,370 491,369 489,368 488,369 490,370 481,374 473,372 469,368 458,363 454,357 446,355 444,350 439,347 437,340 440,339 439,337 442,333 440,329 441,324 437,314 433,310 434,307 431,305 431,303 430,304 431,302 428,303 431,297 426,291 427,287 424,287 424,284 422,282 421,267 423,264 415,260 412,274 417,283 416,289 418,296 418,294 419,295 419,313 420,314 421,312 423,317 423,320 419,322 419,317 412,308 414,299 411,294 408,295 404,289 404,287 408,287 408,289 410,285 410,281 405,273ZM417,279 415,276 417,277ZM421,279 420,281 420,278 422,278Z","MY":"M1548,441 1551,441 1553,443 1553,447 1556,445 1558,446 1560,443 1561,446 1565,449 1567,453 1567,467 1570,470 1572,479 1571,477 1568,479 1556,468 1556,465 1551,457ZM1644,458 1634,458 1634,464 1631,468 1632,471 1630,472 1629,478 1625,478 1624,480 1620,477 1617,477 1614,482 1609,481 1606,483 1601,476 1602,474 1603,476 1606,476 1610,479 1610,471 1611,472 1612,468 1620,466 1625,455 1629,459 1630,453 1632,457 1632,449 1635,448 1639,437 1639,440 1641,438 1644,441 1643,446 1646,444 1646,447 1649,446 1649,448 1653,449 1653,451 1648,452 1650,457Z","MZ":"M1165,652 1172,645 1176,635 1175,627 1177,624 1177,612 1175,610 1172,610 1171,608 1164,606 1163,599 1180,592 1182,596 1186,595 1187,600 1185,608 1189,615 1189,610 1193,607 1194,597 1190,589 1187,588 1188,574 1193,575 1195,573 1197,575 1204,575 1206,574 1206,572 1210,573 1218,569 1220,566 1221,571 1219,585 1221,598 1219,600 1219,603 1210,614 1205,615 1198,620 1196,625 1190,629 1189,632 1186,634 1185,633 1187,653 1188,650 1186,662 1187,664 1185,668 1171,675 1171,684 1167,684 1168,664Z","NA":"M1125,618 1133,617 1135,619 1127,624 1125,621 1112,623 1111,650 1106,650 1105,657 1103,695 1099,698 1093,698 1088,692 1085,696 1079,687 1078,671 1076,665 1077,655 1071,642 1067,628 1064,624 1063,616 1069,615 1070,613 1075,617 1099,617 1102,620 1110,621 1116,621Z","NC":"M1874,637 1876,637 1879,641 1879,644 1884,650 1883,652 1880,651 1880,649 1875,644ZM1889,644 1888,640 1890,640Z","NE":"M1074,388 1072,388 1068,393 1063,391 1055,391 1052,395 1047,394 1044,391 1037,393 1034,388 1025,388 1022,390 1020,403 1016,398 1014,398 1013,401 1011,399 1012,396 1008,396 1005,393 1005,391 1007,391 1003,388 1001,379 1019,376 1021,374 1023,366 1023,349 1031,347 1040,336 1063,318 1071,320 1075,324 1079,321 1080,331 1085,340 1083,365 1076,375 1073,383Z","NG":"M1074,388 1077,398 1079,398 1079,405 1076,406 1073,412 1072,419 1070,420 1070,424 1067,427 1063,440 1061,441 1059,437 1055,437 1049,445 1048,452 1047,454 1045,453 1046,455 1042,456 1039,454 1038,457 1037,454 1038,457 1032,457 1029,451 1030,449 1028,448 1030,447 1028,448 1027,444 1024,442 1019,442 1021,440 1015,442 1015,422 1017,422 1017,419 1020,415 1019,413 1021,412 1019,403 1022,390 1030,387 1034,388 1037,393 1044,391 1047,394 1052,395 1055,391 1063,391 1068,393 1072,388Z","NI":"M551,379 549,380 550,385 547,391 547,398 547,395 545,400 545,409 542,410 541,408 534,407 530,403 525,393 529,393 530,388 533,388 534,386 536,387 541,382 540,381Z","NL":"M1027,141 1025,141 1026,139 1023,137 1015,137 1019,137 1018,134 1021,129 1026,126 1030,126 1032,127 1032,129 1030,130 1031,133 1027,135Z","NO":"M1078,52 1076,52 1076,55 1069,54 1069,56 1064,56 1062,58 1063,60 1060,63 1056,64 1057,67 1054,70 1056,71 1056,73 1049,74 1049,83 1053,85 1052,87 1050,87 1052,91 1049,92 1049,97 1045,96 1044,93 1043,97 1040,96 1035,101 1030,102 1023,99 1023,97 1027,97 1025,97 1025,95 1027,94 1021,96 1022,93 1026,93 1024,92 1029,89 1025,90 1021,94 1021,92 1023,91 1021,89 1023,88 1021,89 1020,87 1031,86 1021,86 1020,85 1022,85 1020,83 1027,83 1023,83 1021,81 1027,80 1025,79 1033,79 1027,79 1030,77 1035,78 1033,77 1035,76 1033,75 1040,76 1045,74 1038,74 1046,69 1044,69 1050,68 1051,67 1047,67 1050,64 1054,63 1051,63 1051,61 1059,59 1055,59 1056,58 1060,59 1058,58 1059,57 1056,57 1059,55 1062,56 1062,54 1067,54 1062,54 1066,53 1068,50 1071,51 1070,50 1074,50 1076,48 1076,51 1079,48 1082,49 1079,47 1087,48 1090,45 1095,45 1093,46 1094,48 1097,45 1099,45 1099,47 1102,44 1104,44 1105,45 1103,46 1105,47 1106,45 1113,46 1115,47 1107,48 1116,50 1108,52 1110,50 1102,48 1097,49 1097,52 1094,54 1084,53 1082,51ZM1087,46 1088,47 1085,47ZM1057,52 1058,54 1054,53ZM1072,48 1068,50 1071,47ZM1065,50 1068,51 1063,52ZM1060,54 1062,53 1059,55 1054,55 1058,54 1058,52 1061,51ZM1074,22 1086,24 1072,25 1075,24 1069,22ZM1071,18 1092,19 1082,21 1061,19ZM1057,19 1073,22 1066,22 1063,23 1063,25 1056,27 1048,24 1059,24 1047,23 1059,22 1052,21 1049,23 1044,23 1039,21 1042,21 1041,20 1036,20 1051,19 1056,21 1054,19Z","NP":"M1457,287 1459,298 1447,296 1446,294 1443,295 1437,290 1429,290 1413,281 1413,274 1415,271 1417,272 1417,270 1421,270 1426,275 1434,278 1438,283 1440,282 1440,284 1443,284 1445,287Z","NZ":"M1835,780 1842,778 1840,778 1839,780 1841,778 1842,779 1840,779 1842,779 1834,786 1822,792 1820,794 1821,793 1821,796 1817,795 1816,797 1810,798 1799,808 1787,813 1783,813 1782,810 1777,810 1780,809 1778,808 1781,808 1782,805 1785,805 1784,804 1792,801 1797,797 1817,790 1823,784 1839,775 1836,776 1837,778ZM1780,814 1779,816 1775,817 1779,813ZM1868,739 1869,738 1872,741 1868,750 1866,751 1868,752 1868,754 1872,749 1869,757 1872,759 1878,756 1881,757 1870,767 1867,766 1863,768 1863,770 1857,775 1844,782 1844,780 1842,780 1851,774 1852,771 1850,771 1849,767 1856,764 1863,757 1864,753 1866,753 1864,752 1865,749 1867,749 1867,745 1866,748 1865,747 1866,743 1868,742 1866,742 1867,736 1869,735ZM164,795 164,798 163,796 161,796Z","OM":"M1286,367 1278,350 1293,343 1295,328 1291,321 1292,314 1294,314 1293,307 1294,309 1296,307 1297,311 1301,315 1309,317 1317,327 1311,340 1309,338 1309,350 1305,351 1302,357 1297,358 1296,364 1291,364Z","PA":"M578,425 578,431 576,433 575,432 574,436 572,428 575,428 574,426 572,427 568,422 560,429 563,434 559,436 557,431 556,433 554,429 547,429 547,425 549,423 548,418 550,418 552,421 551,422 554,422 555,424 558,424 567,418 571,419Z","PE":"M616,520 606,522 601,527 599,533 600,537 596,541 596,546 598,551 602,555 601,558 606,559 607,563 611,563 615,559 616,570 621,570 626,578 626,590 628,593 625,599 627,601 626,605 627,608 629,608 629,611 626,615 627,618 625,619 625,623 622,623 617,619 615,615 602,608 589,596 587,593 587,587 578,572 568,548 566,547 562,538 556,534 557,529 554,524 554,521 560,514 559,522 562,521 566,526 568,525 570,514 571,515 573,511 583,505 587,496 585,490 587,489 592,493 592,496 596,498 600,507 611,505 616,509 612,517 615,517Z","PF":"M199,619 200,620 197,618 198,617Z","PG":"M1838,524 1835,515 1827,510 1827,508 1833,512 1839,519ZM1833,521 1835,521 1833,529 1824,535 1820,536 1812,531 1813,529 1821,530 1822,526 1822,530 1825,530 1831,525 1831,520ZM1769,556 1773,523 1773,508 1775,508 1778,511 1792,517 1795,521 1797,521 1799,525 1798,529 1802,530 1805,533 1808,533 1809,539 1804,539 1805,545 1809,549 1810,555 1814,556 1815,560 1818,560 1816,562 1818,564 1822,564 1819,565 1820,567 1818,568 1816,565 1805,563 1801,557 1802,556 1800,556 1798,549 1792,547 1792,545 1786,546 1786,544 1786,548 1784,548 1784,550 1777,549 1778,551 1782,552 1783,554 1781,556 1778,558ZM1810,532 1809,530 1811,530ZM1823,563 1824,562 1824,564 1822,563 1822,561ZM1807,503 1809,504 1804,505ZM1825,509 1823,507 1825,507ZM1821,558 1823,559 1822,561 1820,560ZM1833,555 1835,557 1833,557ZM1835,574 1834,575 1833,572ZM1853,538 1852,540 1849,538 1847,529 1849,530Z","PH":"M1648,353 1652,355 1654,355 1654,353 1655,354 1655,359 1658,363 1658,370 1655,371 1655,377 1659,386 1661,387 1661,385 1664,384 1666,388 1667,386 1670,387 1669,389 1671,393 1673,393 1673,396 1672,394 1668,393 1667,390 1663,387 1665,391 1664,392 1659,386 1657,389 1653,387 1652,384 1654,382 1651,380 1651,383 1648,379 1645,372 1645,369 1648,371 1645,353ZM1641,427 1641,423 1644,421 1649,412 1650,405 1652,412 1647,416 1646,421ZM1666,403 1670,405 1664,412 1664,403 1662,402 1663,401ZM1672,422 1667,418 1670,408 1672,408ZM1677,405 1680,406 1680,410 1682,412 1681,415 1679,409 1677,409 1676,404ZM1680,397 1682,399 1681,401 1684,408 1680,406 1679,402 1675,399 1674,396ZM1654,390 1657,390 1659,392 1658,399 1652,389ZM1687,420 1691,428 1692,436 1690,438 1690,442 1690,439 1687,435 1686,440 1688,446 1686,448 1686,444 1684,446 1679,442 1679,434 1676,431 1675,434 1673,432 1669,432 1668,438 1667,431 1674,425 1676,426 1676,430 1679,425 1681,426 1681,423 1683,424 1683,422 1685,422 1684,417ZM1673,419 1672,415 1675,406ZM1652,399 1653,401 1651,400 1651,398ZM1679,417 1675,418 1676,414 1678,414ZM1659,450 1656,452 1657,450ZM1668,442 1666,440 1668,439ZM1660,389 1662,391 1661,392ZM1663,398 1663,400 1662,396ZM1672,399 1674,402 1671,399 1669,401 1669,396ZM1673,389 1672,385 1674,388Z","PK":"M1383,234 1386,238 1384,241 1371,241 1372,245 1374,245 1374,251 1379,256 1383,257 1379,260 1381,265 1379,272 1377,273 1376,279 1373,281 1372,287 1366,288 1364,286 1361,292 1361,294 1366,297 1366,301 1369,302 1373,309 1373,312 1361,312 1362,315 1356,316 1347,303 1346,304 1348,304 1339,306 1335,304 1332,305 1333,306 1322,306 1323,299 1325,298 1325,296 1329,296 1329,292 1326,292 1325,285 1320,283 1313,274 1321,277 1330,277 1340,274 1339,266 1341,264 1345,264 1346,263 1344,262 1347,260 1352,261 1351,255 1355,250 1352,245 1358,245 1356,242 1358,236 1354,232 1358,227 1367,227 1369,225 1374,226 1377,228 1379,233Z","PL":"M1106,137 1109,142 1104,146 1104,151 1100,149 1086,149 1080,144 1076,143 1077,144 1075,145 1073,143 1074,142 1067,140 1065,131 1062,129 1064,127 1064,124 1062,123 1069,122 1078,118 1082,119 1080,119 1081,121 1101,121 1103,122 1106,129 1103,132 1105,133Z","PR":"M646,354 649,355 647,357 640,357 641,353Z","PS":"M1180,256 1181,262 1178,263 1178,256Z","PT":"M958,194 968,194 970,196 967,199 966,208 963,208 966,212 964,215 966,218 963,221 963,225 961,226 955,225 957,221 957,216 955,215 957,212 954,215 954,210 958,202ZM874,220 876,221 873,221Z","PY":"M690,636 693,642 693,650 701,650 705,652 708,663 711,664 712,662 715,664 715,681 711,688 708,687 707,689 696,687 695,686 697,684 696,683 699,674 685,664 680,663 668,651 669,638 672,632 684,630 690,634Z","QA":"M1269,310 1266,309 1267,299 1270,304Z","RO":"M1132,172 1135,174 1138,172 1139,173 1139,176 1136,175 1136,183 1128,180 1124,181 1123,183 1115,183 1108,182 1109,180 1106,179 1107,177 1102,177 1100,175 1101,174 1098,173 1094,168 1099,167 1102,159 1106,156 1116,159 1123,155 1131,164Z","RS":"M1101,176 1104,178 1107,177 1106,183 1107,185 1109,185 1107,192 1103,192 1104,189 1102,189 1100,186 1096,188 1091,185 1093,184 1091,181 1093,181 1090,179 1091,176 1089,176 1091,173 1089,173 1088,169 1094,168 1098,173 1101,174Z","RU":"M323,52 325,53 324,55 326,54 331,57 325,63 333,59 335,60 332,61 339,60 339,63 341,64 335,66 326,66 327,67 319,69 320,70 316,72 309,69 312,67 311,66 303,66 309,63 303,63 300,66 294,68ZM1626,192 1623,189 1626,188 1625,185 1617,177 1619,173 1624,175 1626,174 1624,172 1624,167 1620,161 1621,158 1619,156 1614,155 1611,157 1611,159 1604,159 1597,152 1586,148 1580,148 1577,144 1575,144 1560,131 1552,127 1550,128 1543,125 1532,127 1531,130 1537,133 1537,140 1540,144 1536,148 1532,148 1527,145 1522,146 1516,144 1513,148 1499,150 1493,149 1481,143 1473,143 1469,145 1465,144 1456,137 1440,133 1439,140 1444,144 1442,147 1435,145 1430,146 1425,142 1419,142 1415,140 1412,143 1408,144 1406,148 1402,148 1398,151 1393,148 1394,147 1387,148 1385,145 1376,140 1366,141 1361,138 1360,141 1348,130 1334,123 1335,120 1327,124 1327,126 1322,126 1323,123 1317,123 1315,121 1310,122 1310,120 1306,116 1303,117 1298,115 1295,117 1296,118 1268,123 1268,125 1270,125 1269,127 1274,128 1270,128 1269,131 1271,132 1267,134 1276,138 1276,140 1273,142 1270,140 1270,142 1268,143 1262,139 1255,139 1252,140 1252,142 1245,140 1245,142 1240,137 1229,137 1227,135 1219,142 1221,146 1218,146 1214,143 1213,154 1216,155 1218,159 1223,159 1227,164 1225,165 1229,167 1227,168 1228,170 1227,169 1225,171 1222,171 1222,176 1220,178 1226,184 1226,182 1226,187 1233,194 1230,199 1224,194 1219,193 1219,190 1209,190 1204,186 1197,186 1194,184 1190,185 1183,179 1180,179 1172,174 1173,172 1177,173 1177,169 1180,168 1176,165 1182,163 1181,161 1177,162 1177,159 1183,158 1183,152 1181,151 1183,149 1178,146 1172,146 1169,143 1160,143 1159,139 1153,138 1152,136 1154,135 1150,132 1144,132 1142,134 1138,127 1142,128 1144,126 1139,124 1134,119 1134,115 1131,113 1127,114 1126,112 1121,112 1121,110 1118,108 1118,105 1116,104 1117,102 1115,97 1117,95 1116,93 1125,92 1120,91 1117,88 1114,89 1122,84 1127,78 1119,74 1121,72 1116,69 1117,65 1112,61 1114,57 1108,55 1109,53 1107,52 1116,50 1115,49 1120,49 1119,48 1123,49 1120,50 1125,50 1125,52 1135,51 1158,58 1159,61 1152,64 1137,63 1122,59 1130,62 1129,63 1135,64 1135,67 1138,71 1149,74 1151,73 1150,71 1144,70 1145,68 1159,70 1155,67 1158,64 1161,64 1163,62 1171,64 1172,61 1168,59 1168,55 1164,53 1174,54 1178,56 1172,58 1177,61 1183,60 1183,58 1186,56 1187,57 1194,54 1199,55 1200,54 1198,54 1201,52 1205,52 1203,52 1204,54 1202,55 1208,55 1211,53 1216,54 1219,52 1223,52 1223,54 1226,55 1226,53 1229,53 1225,50 1226,49 1237,49 1260,55 1260,52 1251,49 1250,50 1250,47 1245,44 1249,43 1251,38 1262,38 1265,41 1264,43 1269,45 1274,53 1279,54 1279,57 1275,60 1276,61 1266,61 1271,63 1280,63 1284,60 1285,57 1281,53 1285,52 1289,52 1294,57 1302,58 1296,57 1293,52 1278,52 1277,50 1275,50 1275,46 1268,43 1270,41 1273,41 1270,38 1273,38 1278,44 1291,45 1278,42 1285,41 1282,40 1305,42 1303,45 1305,47 1305,45 1307,45 1307,47 1309,48 1310,46 1307,45 1306,42 1292,39 1289,36 1312,35 1308,36 1313,37 1309,36 1314,35 1306,34 1311,33 1305,32 1330,29 1326,28 1350,29 1345,27 1355,27 1351,26 1356,24 1367,25 1362,26 1373,26 1371,27 1393,27 1400,30 1395,29 1401,30 1380,38 1397,36 1393,35 1394,34 1406,35 1410,39 1412,39 1410,39 1410,37 1408,36 1413,35 1427,36 1426,37 1431,38 1445,38 1443,36 1447,35 1455,37 1466,37 1465,38 1468,38 1466,39 1469,39 1471,41 1464,40 1471,42 1472,41 1473,43 1484,46 1484,41 1489,43 1513,43 1509,41 1510,40 1506,40 1511,39 1508,38 1512,38 1531,40 1524,40 1526,41 1534,40 1530,40 1532,41 1529,41 1530,42 1534,42 1535,40 1542,40 1559,45 1589,45 1596,49 1608,52 1608,54 1609,52 1606,50 1609,49 1628,49 1643,53 1634,48 1659,49 1678,52 1706,68 1705,70 1699,70 1696,68 1692,68 1697,69 1688,70 1694,69 1703,72 1705,71 1712,74 1711,75 1713,76 1714,75 1723,79 1723,81 1712,78 1714,80 1704,85 1706,86 1705,85 1705,88 1702,90 1705,92 1696,89 1690,89 1688,90 1688,93 1685,89 1682,91 1683,93 1680,91 1677,92 1683,102 1690,103 1691,106 1698,109 1700,112 1697,111 1697,109 1697,114 1705,119 1700,120 1699,122 1706,128 1699,128 1704,132 1704,140 1672,116 1666,109 1666,105 1663,103 1667,102 1668,100 1667,89 1671,87 1669,87 1669,85 1667,85 1663,81 1667,80 1658,80 1664,84 1660,84 1660,88 1658,89 1651,83 1639,83 1639,93 1647,96 1633,97 1631,96 1634,95 1623,93 1618,94 1620,95 1609,94 1609,96 1593,96 1593,103 1590,107 1591,112 1587,118 1596,120 1599,124 1601,124 1599,122 1601,121 1600,122 1603,123 1603,125 1606,125 1607,123 1608,126 1605,121 1610,121 1623,127 1621,128 1630,134 1630,138 1641,151 1642,164 1644,167 1642,185 1637,189 1632,188 1630,185 1629,187 1628,185 1627,190 1625,189ZM1160,17 1164,18 1151,18ZM1169,17 1174,17 1164,19 1158,18ZM1237,28 1213,31 1214,32 1212,33 1210,32 1208,33 1209,34 1206,34 1207,35 1205,35 1205,37 1195,37 1193,35 1200,33 1197,33 1200,32 1197,31 1211,28 1240,26ZM1199,37 1203,37 1201,39 1203,42 1213,46 1201,46 1197,45 1199,44 1197,43 1188,42 1191,41 1192,39 1190,38 1193,38 1192,37ZM1324,17 1330,17 1320,19 1309,18 1319,16ZM1330,18 1339,19 1337,20 1341,21 1316,20ZM1350,20 1361,22 1342,23 1345,20ZM1492,29 1495,30 1495,28 1498,28 1512,30 1504,31 1500,29 1507,32 1494,33 1483,31 1484,30 1482,29ZM1518,30 1533,32 1521,32 1515,30ZM1660,45 1658,45 1658,43 1663,45ZM1622,121 1661,152 1662,153 1655,149 1652,150 1655,157 1666,164 1670,169 1667,166 1662,165 1664,168 1663,169 1639,140 1624,127 1627,126ZM345,43 348,44 337,45 339,43ZM1189,51 1187,53 1183,53 1181,51ZM1184,17 1194,17 1182,17ZM1195,16 1194,15 1199,15ZM1509,35 1517,37 1502,36ZM1598,117 1599,119 1596,119 1596,116ZM1686,99 1684,97 1685,96 1688,97ZM1724,118 1725,119 1717,116ZM1704,144 1701,144 1703,143 1702,141ZM1701,171 1700,169 1702,168ZM1697,173 1694,179 1694,173 1698,172ZM1690,178 1692,178 1690,182 1691,183ZM1255,37 1253,38 1252,36 1258,37ZM1282,40 1279,40 1284,39ZM1288,39 1284,38 1286,37ZM1225,49 1220,49 1217,47ZM1091,116 1089,118 1092,118 1092,116 1098,117 1099,121 1085,120ZM1157,168 1162,169 1166,173 1172,173 1171,175 1167,174 1159,179 1158,174 1152,173Z","RW":"M1162,499 1165,500 1166,497 1169,499 1169,507 1164,506 1163,510 1158,508Z","SA":"M1278,350 1260,354 1257,357 1255,364 1253,365 1251,362 1249,363 1243,361 1232,361 1232,367 1230,369 1230,366 1220,352 1218,345 1211,340 1203,316 1197,312 1193,302 1184,288 1180,285 1179,286 1180,277 1186,278 1189,273 1192,273 1195,269 1188,262 1199,258 1205,259 1215,265 1230,278 1243,279 1246,281 1246,283 1251,283 1253,288 1262,297 1262,300 1261,299 1266,309 1270,310 1271,314 1277,322 1289,324 1292,323 1295,328 1293,343Z","SB":"M1862,550 1862,553 1860,550 1859,551 1860,548ZM1871,557 1872,559 1875,559 1876,562 1871,561ZM1873,552 1866,545 1868,545 1873,550ZM1861,543 1860,544 1856,538ZM1878,550 1880,560 1877,555ZM1881,566 1883,566 1884,569 1879,567 1880,566 1878,565 1880,564Z","SD":"M1186,419 1185,414 1182,410 1180,410 1180,399 1178,399 1178,401 1174,401 1176,403 1176,408 1170,417 1163,413 1157,420 1153,420 1152,418 1145,419 1140,412 1136,414 1134,423 1132,425 1128,424 1129,417 1124,409 1125,405 1123,404 1122,397 1118,394 1120,392 1120,386 1122,385 1121,381 1124,378 1124,374 1129,374 1128,343 1133,343 1132,328 1195,328 1198,334 1197,336 1200,351 1207,357 1204,361 1201,362 1201,364 1199,364 1196,395 1192,398 1190,409 1187,409Z","SE":"M1081,103 1077,107 1077,104 1079,102ZM1071,111 1070,109 1073,105ZM1048,97 1049,92 1052,91 1050,87 1053,86 1049,83 1050,81 1048,76 1050,73 1056,73 1056,71 1054,70 1057,67 1056,64 1060,63 1063,60 1062,58 1064,56 1069,56 1069,54 1076,55 1076,52 1089,55 1094,65 1087,65 1083,69 1085,71 1083,72 1083,74 1080,74 1078,76 1077,75 1072,78 1072,80 1070,80 1071,89 1074,89 1079,93 1076,94 1075,95 1077,96 1073,98 1068,98 1071,99 1069,111 1063,111 1061,113 1062,115 1056,115 1056,113 1053,111 1055,111 1055,109 1047,100 1047,96Z","SI":"M1077,166 1073,168 1073,170 1071,171 1072,172 1064,172 1064,168 1062,168 1063,166 1068,167 1069,165 1074,164 1076,164Z","SK":"M1103,151 1101,155 1094,154 1086,158 1080,158 1077,155 1078,152 1081,152 1084,148 1089,148 1090,150 1100,149Z","SL":"M944,426 942,432 937,438 929,430 928,426 929,427 930,425 928,426 929,423 927,422 929,422 932,416 939,415 942,420 942,428Z","SN":"M934,380 935,390 938,393 938,398 932,398 929,396 917,396 909,398 911,396 909,396 909,392 914,392 918,389 923,392 925,391 924,389 922,390 919,387 916,389 910,389 907,381 905,381 909,377 912,368 923,367 926,371 928,371 929,375Z","SO":"M1228,502 1225,495 1225,468 1230,458 1235,457 1241,452 1246,453 1264,427 1267,419 1266,406 1276,401 1278,402 1278,412 1280,412 1277,413 1275,426 1272,430 1272,434 1263,456 1253,471 1246,476 1234,490Z","SR":"M703,449 701,453 704,462 702,471 700,472 698,470 693,470 693,475 690,475 686,468 686,464 684,464 682,459 683,453 687,451 686,448 688,445 694,447 694,445 702,445 704,446Z","SS":"M1186,458 1184,461 1181,460 1176,463 1175,461 1170,461 1169,463 1163,455 1161,455 1160,457 1153,456 1149,450 1149,447 1145,444 1143,438 1138,434 1138,431 1132,427 1132,424 1135,421 1136,414 1141,412 1145,419 1152,418 1153,420 1157,420 1163,413 1170,417 1176,408 1176,403 1174,401 1178,401 1178,399 1180,399 1180,410 1182,410 1185,414 1186,419 1186,426 1181,427 1180,431 1186,434 1193,448Z","SV":"M517,383 521,387 525,387 524,392 519,391 520,392 512,388Z","SY":"M1179,233 1182,231 1182,227 1186,228 1190,226 1192,228 1196,228 1201,225 1210,225 1207,229 1205,229 1207,240 1206,243 1204,243 1187,257 1181,254 1181,247 1183,247 1184,244 1182,242 1183,241 1180,240Z","SZ":"M1167,677 1166,687 1163,687 1160,681 1164,676 1166,678Z","TD":"M1128,346 1129,374 1124,374 1124,378 1121,381 1122,385 1120,386 1120,392 1118,394 1119,396 1121,395 1125,408 1120,409 1118,411 1118,414 1111,422 1104,422 1104,426 1101,430 1096,430 1092,433 1090,431 1085,434 1083,426 1076,418 1078,415 1085,415 1082,411 1081,397 1079,393 1076,393 1073,385 1076,375 1083,365 1084,355 1085,340 1080,331 1079,321 1084,318 1086,319Z","TF":"M1315,828 1322,828 1317,829 1319,831 1312,831 1314,826 1316,825Z","TG":"M1005,408 1004,413 1007,415 1009,422 1008,437 1010,443 1007,444 1003,439 1004,427 1002,425 1003,420 1001,419 1002,413 1000,411 1000,407Z","TH":"M1533,340 1536,342 1536,346 1539,345 1541,348 1542,361 1546,356 1551,358 1553,354 1555,354 1562,360 1563,367 1570,374 1569,384 1559,383 1554,389 1559,403 1553,396 1547,396 1547,390 1542,390 1543,400 1540,417 1541,421 1545,420 1550,436 1549,433 1547,433 1549,436 1555,438 1559,443 1558,446 1556,445 1554,447 1553,443 1551,441 1548,441 1541,430 1538,427 1537,429 1536,427 1538,409 1541,402 1537,393 1537,388 1530,379 1530,377 1532,376 1532,368 1530,368 1529,364 1526,362 1521,353 1523,353 1523,344 1528,344 1528,342 1530,342 1529,340Z","TJ":"M1335,225 1336,218 1334,216 1334,213 1331,213 1329,209 1334,209 1334,205 1337,205 1335,203 1336,201 1338,202 1340,200 1343,202 1341,204 1345,205 1343,207 1340,205 1338,207 1337,206 1338,209 1349,209 1350,211 1360,210 1361,214 1363,216 1366,215 1371,223 1362,223 1356,228 1353,224 1353,220 1351,220 1349,216 1347,216 1347,221 1343,222 1343,225 1341,223 1338,226Z","TL":"M1682,559 1682,554 1684,552 1691,552 1693,550 1695,551ZM1676,558 1679,557 1678,559Z","TM":"M1270,198 1275,198 1274,194 1277,193 1277,191 1280,192 1278,189 1281,189 1284,192 1288,192 1290,198 1298,198 1307,209 1323,218 1324,217 1328,219 1329,223 1324,222 1324,224 1321,224 1321,230 1315,233 1315,236 1312,238 1305,234 1304,228 1299,228 1293,222 1288,222 1279,217 1277,219 1272,219 1270,223 1266,223 1263,211 1260,211 1259,210 1261,208 1259,206 1258,208 1256,205 1256,200 1260,202 1263,202 1265,200 1258,193 1254,194 1255,199 1252,195 1255,192 1259,191 1267,198Z","TN":"M1058,251 1059,256 1052,261 1052,269 1049,271 1046,258 1038,249 1038,245 1041,242 1042,238 1041,229 1045,224 1048,223 1051,227 1055,225 1052,232 1056,237 1051,243 1051,247 1054,249 1056,248 1056,250Z","TR":"M1200,197 1206,196 1211,200 1212,205 1218,208 1215,211 1218,216 1218,220 1222,225 1219,226 1219,224 1211,223 1210,225 1201,225 1196,228 1192,228 1190,226 1186,228 1182,227 1182,231 1180,233 1178,230 1180,228 1179,226 1177,228 1172,227 1165,232 1162,232 1160,229 1155,227 1152,227 1151,231 1146,231 1141,227 1136,228 1140,225 1135,226 1136,224 1134,222 1134,219 1129,218 1129,215 1131,217 1133,216 1131,215 1131,209 1127,210 1127,206 1130,204 1141,204 1140,202 1145,201 1142,201 1140,199 1151,199 1155,195 1160,193 1169,193 1169,195 1173,195 1175,198 1183,200 1195,200ZM1135,194 1140,198 1140,200 1133,200 1127,206 1127,204 1130,203 1126,202 1128,198 1127,195 1129,193Z","TT":"M668,414 663,415 665,413 664,410 669,409Z","TW":"M1640,324 1640,329 1633,320 1633,311 1636,305 1639,307 1640,311Z","TZ":"M1216,535 1216,537 1214,535 1215,531ZM1180,558 1174,556 1168,551 1166,542 1161,535 1161,522 1164,521 1169,513 1169,511 1167,511 1167,508 1169,506 1169,499 1167,497 1169,496 1186,496 1207,512 1206,515 1215,524 1212,534 1216,540 1216,563 1218,563 1220,567 1210,573 1206,572 1206,574 1204,575 1197,575 1195,573 1193,575 1188,571 1189,567 1186,559 1182,560Z","UA":"M1177,162 1174,162 1171,165 1167,165 1163,168 1164,166 1164,171 1160,168 1156,169 1148,167 1149,166 1147,166 1151,165 1150,166 1147,162 1148,165 1147,164 1143,166 1141,170 1139,170 1139,173 1138,172 1135,174 1132,172 1134,172 1133,171 1135,169 1135,166 1140,166 1137,161 1134,160 1134,157 1125,154 1115,159 1113,157 1111,158 1101,155 1104,151 1104,146 1109,142 1105,136 1116,134 1124,137 1130,136 1137,138 1136,136 1139,133 1143,134 1144,132 1150,132 1154,135 1152,136 1153,138 1159,139 1160,143 1169,143 1172,146 1178,146 1183,149 1181,151 1183,152 1183,158 1177,159Z","UG":"M1186,496 1169,496 1166,497 1165,500 1162,499 1164,483 1172,473 1169,471 1170,461 1175,461 1176,463 1181,460 1184,461 1186,458 1189,462 1192,477 1186,488Z","US":"M317,75 322,74 323,76 326,76 320,78 318,75 314,76 316,74ZM316,90 312,93 309,92ZM354,103 356,104 352,104 343,108 345,107 343,107 344,105 348,105 350,104 350,102 355,102ZM441,113 433,119 432,117 435,116 437,112 430,115 434,111 436,111 434,110 435,107 433,106 435,103 436,104 436,102 438,102 435,103 435,101 438,99 435,101 434,100 437,95 432,101 429,100 432,96 431,98 427,97 429,99 425,101 423,99 423,96 419,94 423,92 422,94 424,92 404,92 405,91 403,90 406,89 401,90 400,89 402,89 398,88 402,86 394,86 391,89 388,89 391,90 386,92 383,91 371,96 367,95 373,94 374,93 371,93 379,88 389,88 387,86 392,85 385,85 370,91 369,90 369,92 357,96 359,97 356,99 321,110 320,112 319,111 303,116 303,114 298,117 296,116 295,118 291,118 303,113 310,113 311,111 324,108 346,96 337,99 337,97 340,97 339,96 333,100 333,97 331,98 331,96 321,99 325,97 326,96 324,96 327,95 330,90 335,88 324,93 321,93 320,89 325,87 326,88 324,89 328,89 330,87 326,88 324,87 326,86 323,85 338,79 336,79 337,78 359,75 363,72 362,71 367,70 363,69 358,71 347,71 344,70 346,69 345,68 349,67 345,67 345,65 358,64 357,63 361,62 368,62 364,64 376,63 373,63 374,60 376,60 374,62 381,62 376,62 378,60 372,60 373,58 368,55 369,54 368,55 388,51 398,47 397,48 408,47 410,45 412,46 424,43 427,44 424,45 438,45 436,46 438,46 437,47 447,46 453,48 469,48 473,50 449,66 419,90 427,90 425,91 427,95 425,97 439,93 438,95 440,100 437,109 440,110 440,112 442,112ZM291,118 281,121 286,118ZM433,112 430,112 434,110ZM435,115 429,117 436,112ZM432,107 432,109 431,108 430,110 428,110 430,107ZM423,118 424,119 422,119 424,116ZM427,105 427,107 422,111 424,109 423,107 425,107 422,107 423,105ZM433,101 435,101 434,104 433,102 433,104 428,107ZM429,101 428,102 431,101 430,103 428,103 429,104 427,103 424,105 425,101ZM428,110 430,113 429,115 427,115 429,115 428,118 425,119 426,117 424,116 426,114 424,113 427,113 425,112ZM429,108 424,112 426,108ZM360,100 361,101 354,101 359,99ZM261,126 252,129 262,125ZM270,123 272,123 269,124 270,125 261,127ZM228,133 230,134 226,134ZM222,134 220,134 227,132ZM1763,128 1767,129 1764,130 1762,129ZM168,350 168,344 170,343 170,341 174,346ZM168,336 171,337 168,338ZM163,332 162,334 161,331ZM156,329 154,329 154,327 157,327ZM649,175 664,175 665,173 671,171 672,168 680,160 681,162 686,162 683,169 683,174 685,174 685,176 679,179 677,178 676,180 676,178 674,178 673,181 666,183 660,191 661,195 664,194 663,193 663,196 660,197 660,195 657,197 657,195 655,198 648,198 642,201 643,198 643,200 640,202 640,207 634,213 631,210 635,206 631,209 632,216 624,225 627,220 627,217 625,216 627,215 626,213 630,209 625,212 624,219 622,216 621,217 623,213 620,217 624,219 623,221 621,218 623,222 622,224 621,222 622,226 621,224 618,224 623,226 623,233 623,228 623,231 618,231 618,233 621,232 620,234 622,233 622,235 619,237 618,235 615,235 617,238 614,238 617,240 612,241 608,246 608,244 607,246 602,247 600,251 600,249 596,254 595,253 594,255 591,255 592,256 590,256 590,258 586,261 585,265 584,264 583,266 582,274 584,283 583,287 583,281 583,296 579,306 575,306 575,301 573,300 574,295 573,296 573,294 571,293 573,287 571,287 574,280 569,272 561,275 561,271 557,270 559,269 553,269 552,271 549,271 550,268 548,270 538,270 536,272 541,272 541,274 539,274 539,277 541,277 541,279 539,280 537,276 535,279 535,277 532,279 529,274 525,276 518,273 517,275 512,277 514,276 512,276 513,274 509,280 503,283 504,282 501,281 502,283 495,287 494,291 493,290 493,301 491,301 483,297 484,289 481,285 482,283 479,274 475,273 469,279 467,279 463,276 463,268 458,261 449,260 448,264 433,264 417,256 419,254 406,255 407,252 405,247 403,247 404,246 400,243 394,242 396,239 394,230 396,227 395,222 396,220 397,223 397,219 402,219 394,219 396,218 394,213 397,208 396,204 401,199 406,187 411,183 420,170 422,168 425,168 422,167 426,163 424,163 426,161 426,157 428,155 434,157 436,156 431,160 432,161 436,157 434,161 430,162 435,161 440,151 566,151 568,149 567,153 574,153 579,157 590,157 594,155 606,163 606,166 609,166 608,169 610,168 609,170 613,173 610,184 601,193 602,196 610,192 622,189 624,184 626,183 635,183 645,176ZM649,200 653,200 641,203 644,200 651,199Z","UY":"M731,731 730,735 725,739 718,739 711,735 710,736 705,731 706,725 704,720 704,707 708,706 714,711 714,713 716,711 718,714 727,719 731,724 729,726Z","UZ":"M1340,192 1342,193 1340,193 1338,197 1345,199 1345,196 1347,199 1354,201 1349,205 1341,204 1343,202 1341,200 1338,202 1336,201 1335,203 1337,205 1334,205 1334,209 1329,209 1331,213 1334,213 1334,216 1336,218 1335,225 1329,223 1328,219 1321,217 1304,207 1298,198 1290,198 1288,192 1284,192 1281,189 1278,189 1280,192 1277,191 1277,193 1274,194 1275,198 1270,198 1263,175 1276,172 1289,179 1294,184 1309,183 1314,188 1316,188 1317,194 1320,194 1322,199 1329,199 1330,202 1332,202 1333,197Z","VE":"M653,407 652,409 650,408ZM672,426 672,430 668,433 668,436 670,436 670,438 666,439 664,444 668,453 666,454 666,456 663,456 660,459 656,459 656,462 645,457 648,462 649,471 652,471 652,473 649,474 648,478 643,480 640,484 640,482 634,482 632,473 628,468 631,464 628,458 628,450 631,443 620,444 617,438 606,437 604,434 605,427 603,425 603,422 600,420 602,418 604,409 609,403 613,402 609,403 610,412 607,417 609,422 612,421 613,416 611,413 611,408 619,404 620,405 621,403 618,403 620,399 621,404 624,404 628,407 629,412 640,411 642,414 647,415 653,412 650,411 652,410 663,410 657,411 660,417 662,415 663,418 665,416 668,419 666,426 664,426Z","VN":"M1573,332 1570,334 1570,336 1567,336 1568,337 1565,343 1565,351 1571,357 1570,359 1588,377 1594,396 1592,396 1593,405 1585,412 1583,412 1582,410 1582,412 1580,412 1582,414 1581,416 1578,414 1581,418 1580,419 1577,415 1579,420 1572,426 1573,415 1570,414 1569,411 1571,411 1571,409 1573,408 1578,409 1575,403 1578,403 1578,401 1580,401 1582,398 1583,399 1584,397 1583,390 1580,384 1581,377 1578,374 1579,372 1563,355 1563,352 1555,348 1555,345 1559,344 1559,341 1556,340 1556,337 1549,337 1546,334 1546,330 1544,331 1544,329 1540,325 1541,323 1544,325 1548,323 1550,325 1550,323 1553,323 1553,320 1556,319 1558,322 1564,323 1563,325 1565,329Z","VU":"M1901,598 1900,600 1902,599 1902,603 1899,604 1899,598ZM1902,607 1903,610 1901,611 1900,607ZM1904,618 1903,620 1902,618Z","WS":"M67,588 68,591 66,591 64,588Z","XK":"M1097,188 1098,186 1100,186 1102,189 1104,189 1104,191 1099,195 1096,190Z","YE":"M1286,367 1281,370 1281,375 1265,382 1263,386 1249,390 1244,395 1236,396 1232,379 1230,377 1232,361 1243,361 1249,363 1251,362 1253,365 1255,364 1255,361 1260,354 1278,350ZM1292,396 1296,397 1289,397 1290,395Z","ZA":"M1155,651 1166,653 1166,660 1168,664 1167,678 1164,676 1161,679 1160,683 1163,687 1166,687 1167,683 1171,684 1167,696 1161,701 1155,712 1147,721 1134,731 1129,731 1129,733 1126,732 1125,734 1119,732 1112,733 1109,735 1104,735 1100,738 1098,738 1095,733 1093,733 1093,735 1093,731 1090,726 1093,723 1093,717 1085,696 1087,695 1087,693 1089,692 1090,696 1093,698 1099,698 1103,695 1105,669 1109,677 1107,683 1113,684 1118,679 1120,673 1123,673 1127,676 1133,676 1136,669 1141,666 1143,660 1147,658 1149,654ZM1147,706 1151,702 1151,699 1148,696 1143,698 1139,703 1142,710 1144,710 1144,708Z","ZM":"M1164,604 1159,604 1156,606 1155,610 1149,614 1145,621 1136,620 1133,617 1125,618 1119,611 1118,606 1119,585 1130,585 1131,569 1133,571 1132,573 1138,572 1138,575 1141,577 1146,577 1148,574 1149,579 1154,581 1158,588 1161,588 1162,579 1160,579 1160,581 1158,580 1154,575 1156,568 1155,557 1158,554 1158,551 1168,549 1170,553 1180,558 1183,567 1181,569 1182,580 1179,582 1177,589 1178,592 1180,592 1163,599Z","ZW":"M1165,652 1155,651 1154,648 1148,646 1147,639 1145,639 1145,636 1141,634 1135,621 1135,619 1139,621 1145,621 1149,614 1155,610 1156,606 1159,604 1164,604 1164,606 1171,608 1172,610 1175,610 1177,612 1177,624 1175,627 1176,635 1172,645Z"},{"VU":[1900,602],"FM":[1865,438],"MH":[1936,437],"PR":[644,355],"TT":[669,408],"TO":[70,644],"TL":[1687,554],"SZ":[1164,681],"SG":[1570,479],"SC":[1304,524],"ST":[1039,482],"SM":[1059,182],"WS":[66,589],"VC":[668,393],"LC":[670,387],"KN":[663,362],"QA":[1268,306],"PW":[1736,433],"CW":[626,400],"NR":[1916,493],"ME":[1091,189],"MC":[1035,183],"MU":[1307,637],"MT":[1072,233],"MV":[1403,458],"LU":[1028,147],"LI":[1044,162],"LB":[1181,245],"XK":[1100,190],"KI":[136,476],"JM":[586,356],"PS":[1179,259],"GD":[665,400],"GM":[919,389],"DM":[669,375],"CY":[1166,239],"KM":[1235,575],"MO":[1601,328],"HK":[1603,325],"CV":[872,378],"BN":[1628,456],"BB":[677,392],"BH":[1264,300],"BS":[598,297],"AG":[668,362],"AD":[1007,190],"TV":[1978,552]}];
  }

  start();
})();

