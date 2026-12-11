/* DOS Wasm X - MT-32 game catalog.
 * Depends on mt32-games.js, mt32-descs.js, mt32-sources.js and the existing
 * myApp object from script.js.  script.js itself is untouched.
 */
(function () {
    'use strict';

    var DATA = window.MT32_DATA || { games: [], count: 0 };
    var DESCS = window.MT32_DESCS || {};
    var SOURCES = (window.MT32_SOURCES && window.MT32_SOURCES.sources) || {};
    var HINTS = window.MT32_HINTS || {};
    var games = DATA.games || [];
    var byId = {};
    games.forEach(function (g) { byId[g.id] = g; });

    var CATALOG_I18N = {
        zh: {
            title: 'MT-32 遊戲目錄',
            subtitle: '點選遊戲帶入設定，選你自己的 ISO / ZIP / BIN+CUE 即可玩；也可由網路資源匯入。',
            close: '✕ 關閉', lang: 'EN',
            legal: '本目錄只包含遊戲資訊，<b>不含遊戲影像或 MT-32 ROM</b>。請使用你合法取得的遊戲檔案；正版數位版本可在 GOG 等平台購買。MT-32 ROM 由 DOS Wasm X 自行準備。',
            search: '搜尋遊戲名稱 / 內容 / 開發商',
            catAll: '全部類型', catStar: '精選', catNative: '原生 MT-32', catGm: 'GM → MT-32',
            catNew: 'New MT-32', catOld: 'Old MT-32', catCm: 'CM-Series', catIntel: 'Intelligent Mode',
            sortFeatured: '精選優先', sortTitle: '名稱 A-Z', sortTitleDesc: '名稱 Z-A', sortYear: '年份（新→舊）', sortYearAsc: '年份（舊→新）',
            showing: '顯示 {a} / {b} 款（共 {c} 款）', more: '載入更多',
            badgeNative: '原生 MT-32', badgeGm: 'GM → MT-32', badgeNew: 'New', badgeOld: 'Old',
            badgeCm: 'CM-Series', badgeIntel: 'Intelligent', badgeStar: '精選',
            pick: '本地資源匯入', remote: '網路資源匯入', info: '資訊',
            compat: '相容性備註（VOGONS 硬體資料）', tip: '遊玩提示',
            mt32Hint: 'MT-32 提示', levelOk: '可直接玩', levelManual: '需手動設定', levelLimited: '相容性有限',
            source: '資料來源：',
            sourceNote: '「GM → MT-32」表示遊戲使用 General MIDI 音軌，經 DOSBox-X 的 mididevice=mt32 由 MT-32 合成播放，並非原生 MT-32 音軌。',
            sourceNote2: '「網路資源匯入」由 chinese-dos-games-web 的外部 ZIP 庫提供（Cloudflare 代理，CORS 已開）。DOS Wasm X 不散佈遊戲影像，請尊重原作者。',
            banner: '已選擇', bannerRest: '。請挑選你自備的遊戲檔案（ISO / ZIP / BIN+CUE），模擬器會自動啟動。',
            notReady: '模擬器還在初始化，請稍一下再試。',
            remoteStarting: '正在從外部來源下載並啟動',
            mainBtn: 'MT-32 遊戲目錄'
        },
        en: {
            title: 'MT-32 Game Catalog',
            subtitle: 'Pick a game to load its settings, then choose your own ISO / ZIP / BIN+CUE to play, or import from an online source.',
            close: '✕ Close', lang: '中',
            legal: 'This catalog contains game information only. <b>No game images or MT-32 ROMs are included.</b> Use your own legally obtained files; legitimate digital copies are available on GOG and other stores. MT-32 ROMs are prepared by DOS Wasm X.',
            search: 'Search title / description / developer',
            catAll: 'All', catStar: 'Featured', catNative: 'Native MT-32', catGm: 'GM → MT-32',
            catNew: 'New MT-32', catOld: 'Old MT-32', catCm: 'CM-Series', catIntel: 'Intelligent Mode',
            sortFeatured: 'Featured first', sortTitle: 'Title A-Z', sortTitleDesc: 'Title Z-A', sortYear: 'Year (newest)', sortYearAsc: 'Year (oldest)',
            showing: 'Showing {a} / {b} games ({c} total)', more: 'Load more',
            badgeNative: 'Native MT-32', badgeGm: 'GM → MT-32', badgeNew: 'New', badgeOld: 'Old',
            badgeCm: 'CM-Series', badgeIntel: 'Intelligent', badgeStar: 'Featured',
            pick: 'Local file import', remote: 'Online source import', info: 'Info',
            compat: 'Compatibility notes (VOGONS hardware data)', tip: 'Play tip',
            mt32Hint: 'MT-32 note', levelOk: 'Ready to play', levelManual: 'Needs setup', levelLimited: 'Limited support',
            source: 'Source: ',
            sourceNote: '“GM → MT-32” means the game uses General MIDI tracks played through the MT-32 synth via mididevice=mt32, not a native MT-32 soundtrack.',
            sourceNote2: '“Online source import” uses the external ZIP library from chinese-dos-games-web (Cloudflare proxy, CORS enabled). DOS Wasm X does not distribute game images; please respect the original authors.',
            banner: 'Selected', bannerRest: '. Choose your own game file (ISO / ZIP / BIN+CUE) and the emulator will start automatically.',
            notReady: 'Emulator is still initializing, please try again shortly.',
            remoteStarting: 'Downloading from the external source and starting',
            mainBtn: 'MT-32 Games'
        }
    };

    var EXTRA_I18N = window.MT32_I18N || { zh: {}, en: {} };
    var I18N = {
        zh: Object.assign({}, EXTRA_I18N.zh, CATALOG_I18N.zh),
        en: Object.assign({}, EXTRA_I18N.en, CATALOG_I18N.en)
    };

    // Initial language: saved choice wins, otherwise follow the browser locale.
    // zh* -> Chinese; everything else (or no navigator info) -> English.
    function detectLang() {
        var saved = localStorage.getItem('mt32catalog.lang');
        if (saved === 'zh' || saved === 'en') return saved;
        var code = (navigator.languages && navigator.languages[0]) || navigator.language || '';
        return String(code).toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    }
    var lang = detectLang();

    function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.zh[key] || key; }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function applyLang() {
        document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
        document.querySelectorAll('[data-i18n]').forEach(function (el) {
            el.innerHTML = t(el.getAttribute('data-i18n'));
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
            el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
        });
        document.querySelectorAll('.lang-toggle').forEach(function (b) {
            b.textContent = t('lang');
        });
        var mainBtn = document.getElementById('btnMt32Catalog');
        if (mainBtn) mainBtn.textContent = t('mainBtn');
        render();
    }

    function setLang(l) {
        lang = l === 'en' ? 'en' : 'zh';
        localStorage.setItem('mt32catalog.lang', lang);
        applyLang();
    }

    function badges(g) {
        var out = [];
        if (g.cat === 'gm') {
            out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#7b3fa1;color:#fff;">' + t('badgeGm') + '</span>');
        } else {
            out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#1f6f8b;color:#fff;">' + t('badgeNative') + '</span>');
            if (g.nm) out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#2b6cb0;color:#fff;">' + t('badgeNew') + '</span>');
            if (g.no) out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#6b7280;color:#fff;">' + t('badgeOld') + '</span>');
            if (g.cs) out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#2f855a;color:#fff;">' + t('badgeCm') + '</span>');
            if (g.im) out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#b7791f;color:#fff;">' + t('badgeIntel') + '</span>');
        }
        if (g.star) out.push('<span class="badge" style="font-size:12px;line-height:1.4;padding:4px 8px;font-weight:600;background:#b8860b;color:#fff;">' + t('badgeStar') + '</span>');
        return out.join(' ');
    }

    // Featured tips are authored in Chinese in mt32-games.js; keep the English
    // wording here so switching to EN never leaves Chinese behind.
    var TIPS_EN = {
        'the-11th-hour': 'First-person FMV adventure; the MT-32 version has a noticeably different atmosphere from the AdLib score.',
        '1830-railroads-robber-barons': 'Railroad management sim; some sound effects distort on Old MT-32.',
        '3d-lemmings': 'Lemmings with 3D levels; some tracks were not converted for Old MT-32.',
        'the-7th-guest': 'Classic FMV puzzle game whose MT-32 score was a major selling point at the time.',
        'aces-of-the-pacific': 'WWII Pacific air combat; sound effects sound more normal on New MT-32.',
        'aces-over-europe': 'European theater air combat; sound effects sound more normal on New MT-32.',
        'betrayal-at-krondor': 'Epic RPG; simultaneous GM/SB output requires a patched version.',
        'conquests-of-the-longbow-the-legend-of-robin-hood': 'Sierra classic and a prime example of orchestral MT-32 scoring.',
        'dune-ii-the-building-of-a-dynasty': "The RTS pioneer; Westwood's MT-32 tracks sound excellent.",
        'flashback-1993': 'Cinematic platform action with an MT-32 soundtrack.',
        'gabriel-knight-sins-of-the-fathers': 'Another Sierra showcase for MT-32 music.',
        'indiana-jones-and-the-fate-of-atlantis': 'Classic LucasArts pairing of iMUSE and MT-32.',
        'king-s-quest-iv-the-perils-of-rosella': "Sierra's first game with a complete MT-32 score.",
        'king-s-quest-v-absence-makes-the-heart-go-yonder': 'A high point of Sierra adventures, with a complete MT-32 soundtrack.',
        'king-s-quest-vi-heir-today-gone-tomorrow': "Sierra's peak achievement, with a richly layered MT-32 score.",
        'lands-of-lore-the-throne-of-chaos': 'Westwood dungeon RPG with an MT-32 soundtrack.',
        'the-legend-of-kyrandia': "Westwood's signature adventure game.",
        'leisure-suit-larry-5-passionate-patti-does-a-little-undercover-work': 'Sierra comedy adventure with a jazzy MT-32 score.',
        'maniac-mansion-day-of-the-tentacle': 'Dynamic iMUSE music with MT-32 support.',
        'monkey-island-2-lechuck-s-revenge': 'The golden combination of iMUSE and MT-32.',
        'police-quest-iii-the-kindred': 'Sierra police series with a complete MT-32 soundtrack.',
        'prince-of-persia-1990': 'Classic platformer with a surprisingly beautiful MT-32 score.',
        'quest-for-glory-ii-trial-by-fire': 'A standout Sierra RPG.',
        'return-to-zork': 'FMV adventure with a complete MT-32 soundtrack.',
        'simon-the-sorcerer': 'European adventure game with an MT-32 score.',
        'space-quest-iv-roger-wilco-and-the-time-rippers': "A highlight of Sierra's comedic sci-fi series.",
        'star-wars-x-wing': 'LucasArts space combat with a complete MT-32 soundtrack.',
        'strike-commander': "Origin's air-combat game with an MT-32 score.",
        'wing-commander': "The start of Origin's space epic, with a classic MT-32 soundtrack.",
        'wing-commander-academy': 'MT-32 / LAPC-I or a compatible sound card.',
        'wing-commander-ii-vengeance-of-the-kilrathi': 'The MT-32 / CM-32L version had a dedicated soundtrack release.',
        'wing-commander-iii-heart-of-the-tiger': 'The FMV Wing Commander still retains an MT-32 audio path.',
        'wing-commander-privateer': 'Verified locally: in the installer choose General MIDI then Install Complete, then cd \\privater, priv, NEW, Launch. GM tracks are played through the MT-32 synth via mididevice=mt32.'
    };

    function tipOf(g) {
        if (!g.tip) return '';
        return lang === 'en' ? (TIPS_EN[g.id] || g.tip) : g.tip;
    }

    var LEVEL_COLOR = {
        ok: { fg: '#3fb950', bg: 'rgba(63,185,80,0.12)' },
        manual: { fg: '#d29922', bg: 'rgba(210,153,34,0.12)' },
        limited: { fg: '#f85149', bg: 'rgba(248,81,73,0.12)' }
    };

    // Player-facing MT-32 hint shown outside the collapsible compatibility
    // details, so users see it before launching an imported game.
    function hintHtml(g) {
        var h = HINTS[g.id];
        if (!h) return '';
        var c = LEVEL_COLOR[h.level] || LEVEL_COLOR.manual;
        var label = t('level' + h.level.charAt(0).toUpperCase() + h.level.slice(1));
        var text = lang === 'en' ? (h.en || h.zh) : (h.zh || h.en);
        return '<div style="margin-top:8px;padding:7px 9px;border-radius:6px;' +
            'background:' + c.bg + ';border-left:3px solid ' + c.fg + ';">' +
            '<span style="font-size:11px;font-weight:600;color:' + c.fg + ';">' +
            esc(t('mt32Hint')) + ' · ' + esc(label) + '</span>' +
            '<div style="font-size:12px;color:var(--cat-fg);line-height:1.5;margin-top:3px;">' + esc(text) + '</div>' +
            '</div>';
    }

    var GENRE_EN = {
        '冒險': 'Adventure', '冒險 / 益智': 'Adventure / Puzzle', '益智': 'Puzzle',
        '策略': 'Strategy', '即時策略': 'Real-time strategy', '飛行模擬': 'Flight sim',
        '太空模擬': 'Space sim', '太空模擬 / 交易': 'Space sim / Trading',
        'RPG': 'RPG', 'RPG / 冒險': 'RPG / Adventure', '動作': 'Action',
        '動作冒險': 'Action adventure'
    };

    function genreOf(g) {
        if (!g.genre) return '';
        return lang === 'en' ? (GENRE_EN[g.genre] || g.genre) : g.genre;
    }

    function descOf(g) {
        var d = DESCS[g.id] || {};
        var text = lang === 'en' ? d.en : (d.zh || d.en);
        if (text) return text;
        if (g.y || g.dev) {
            return lang === 'en'
                ? (g.dev ? g.dev + ', ' : '') + (g.y || '') + ' DOS game with MT-32 audio support.'
                : (g.dev ? g.dev + '，' : '') + (g.y || '') + ' 年發行，支援 MT-32 音軌。';
        }
        return '';
    }

    // Inline icons so they inherit the button text colour in both themes.
    var ICON_FOLDER = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" style="vertical-align:-2px;margin-right:5px;">' +
        '<path d="M1.5 3.2c0-.66.54-1.2 1.2-1.2h3.1l1.6 1.6h6.1c.66 0 1.2.54 1.2 1.2v8.1c0 .66-.54 1.2-1.2 1.2H2.7c-.66 0-1.2-.54-1.2-1.2V3.2Z"/></svg>';
    var ICON_GLOBE = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true" style="vertical-align:-2px;margin-right:5px;">' +
        '<circle cx="8" cy="8" r="6"/><ellipse cx="8" cy="8" rx="2.6" ry="6"/><path d="M2 8h12"/></svg>';

    function card(g) {
        var meta = [];
        if (g.y) meta.push(g.y);
        if (g.dev) meta.push(g.dev);
        if (g.genre) meta.push(genreOf(g));
        var src = SOURCES[g.id];
        var desc = descOf(g);
        var extra = [];
        if (g.n) extra.push('<div style="font-size:11px;color:var(--cat-muted);line-height:1.5;">' + esc(g.n) + '</div>');
        var tipText = tipOf(g);
        if (tipText) extra.push('<div style="font-size:12px;color:var(--cat-tip);line-height:1.5;">' + esc(t('tip')) + (lang === 'en' ? ': ' : '：') + esc(tipText) + '</div>');
        var infoUrl = 'https://www.mobygames.com/search/?q=' + encodeURIComponent(g.t);

        return '<div class="col-md-6 col-lg-4 mb-3">' +
            '<div class="card h-100" style="background:var(--cat-card-bg);border:1px solid var(--cat-card-border);color:var(--cat-fg);">' +
            '<div class="card-body d-flex flex-column">' +
            '<div class="d-flex justify-content-between align-items-start">' +
            '<h6 class="card-title mb-1" style="color:var(--cat-title);">' + esc(g.t) + '</h6>' +
            '<small style="color:var(--cat-muted);white-space:nowrap;">' + esc(meta[0] || '') + '</small>' +
            '</div>' +
            '<div class="mb-2" style="font-size:10px;">' + badges(g) + '</div>' +
            (meta.length > 1 ? '<div style="font-size:11px;color:var(--cat-muted);margin-bottom:6px;">' + esc(meta.slice(1).join(' / ')) + '</div>' : '') +
            (desc ? '<div style="font-size:13px;color:var(--cat-fg);line-height:1.55;">' + esc(desc) + '</div>' : '') +
            (src ? hintHtml(g) : '') +
            (extra.length ? '<details style="margin-top:8px;font-size:11px;"><summary style="color:var(--cat-link);cursor:pointer;">' + t('compat') + '</summary>' + extra.join('') + '</details>' : '') +
            '<div class="mt-auto pt-3 d-flex align-items-center flex-wrap" style="gap:8px;">' +
            '<button class="btn btn-sm btn-primary" onclick="window.MT32Catalog.play(\'' + g.id + '\')">' + ICON_FOLDER + ' ' + t('pick') + '</button>' +
            (src ? '<button class="btn btn-sm btn-success" onclick="window.MT32Catalog.playRemote(\'' + g.id + '\')" title="' + esc(g.t) + '">' + ICON_GLOBE + ' ' + t('remote') + '</button>' : '') +
            '<a class="btn btn-sm btn-outline-secondary" href="' + infoUrl + '" target="_blank" rel="noopener">' + t('info') + '</a>' +
            '</div></div></div></div>';
    }

    var currentCat = 'all';
    var currentSort = 'featured';
    var limit = 60;
    var lastFiltered = [];

    function filtered() {
        var q = (document.getElementById('mt32Search').value || '').trim().toLowerCase();
        var list = games.filter(function (g) {
            if (currentCat === 'star' && !g.star) return false;
            if (currentCat === 'native' && g.cat !== 'native') return false;
            if (currentCat === 'gm' && g.cat !== 'gm') return false;
            if (currentCat === 'new' && !g.nm) return false;
            if (currentCat === 'old' && !g.no) return false;
            if (currentCat === 'cm' && !g.cs) return false;
            if (currentCat === 'intelligent' && !g.im) return false;
            if (!q) return true;
            var d = DESCS[g.id] || {};
            return (g.t + ' ' + (g.n || '') + ' ' + (g.dev || '') + ' ' + (g.genre || '') + ' ' + (d.en || '') + ' ' + (d.zh || '')).toLowerCase().indexOf(q) >= 0;
        });
        if (currentSort === 'title') list.sort(function (a, b) { return a.t.localeCompare(b.t); });
        else if (currentSort === 'titleDesc') list.sort(function (a, b) { return b.t.localeCompare(a.t); });
        else if (currentSort === 'year' || currentSort === 'yearAsc') {
            // Only a small slice of the VOGONS list carries a release year, so
            // undated entries are pushed to the end in both directions instead
            // of being treated as year 0 (which would put them first when
            // sorting oldest-first).
            var dir = currentSort === 'year' ? -1 : 1;
            list.sort(function (a, b) {
                var ya = typeof a.y === 'number' ? a.y : Infinity;
                var yb = typeof b.y === 'number' ? b.y : Infinity;
                if (ya === yb) return a.t.localeCompare(b.t);
                if (ya === Infinity) return 1;
                if (yb === Infinity) return -1;
                return (ya - yb) * dir;
            });
        }
        else list.sort(function (a, b) { return (b.star || 0) - (a.star || 0) || a.t.localeCompare(b.t); });
        return list;
    }

    function render() {
        lastFiltered = filtered();
        var grid = document.getElementById('mt32Grid');
        if (!grid) return;
        var shown = lastFiltered.slice(0, limit);
        grid.innerHTML = shown.map(card).join('');
        document.getElementById('mt32Count').textContent = t('showing')
            .replace('{a}', shown.length).replace('{b}', lastFiltered.length).replace('{c}', DATA.count);
        document.getElementById('mt32More').style.display = shown.length < lastFiltered.length ? 'block' : 'none';
    }

    function open() {
        var el = document.getElementById('mt32Catalog');
        if (!el) return;
        el.style.display = 'block';
        document.body.style.overflow = 'hidden';
        applyLang();
    }

    function close() {
        var el = document.getElementById('mt32Catalog');
        if (!el) return;
        el.style.display = 'none';
        document.body.style.overflow = '';
    }

    function showBanner(g) {
        var banner = document.getElementById('mt32-selected');
        var title = document.getElementById('mt32-selected-title');
        if (!banner || !title) return;
        var lead = document.getElementById('mt32-selected-lead');
        var rest = document.getElementById('mt32-selected-rest');
        if (lead) lead.textContent = t('banner') + ' ';
        title.textContent = g.t;
        var tipText = tipOf(g);
        var h = HINTS[g.id];
        var hintText = h ? ((lang === 'en' ? (h.en || h.zh) : (h.zh || h.en))) : '';
        if (rest) {
            rest.textContent = t('bannerRest') + (tipText ? ' ' + tipText : '') +
                (hintText ? ' 【' + t('mt32Hint') + '】' + hintText : '');
        }
        banner.style.display = 'block';
    }

    function play(id) {
        var g = byId[id];
        var app = window.myApp;
        if (!app) { alert(t('notReady')); return; }
        if (!g) return;
        app.mt32Game = g;
        app.configuration.startupScript = '';
        showBanner(g);
        close();
        setTimeout(function () { app.uploadBrowse(); }, 0);
    }

    function playRemote(id) {
        var g = byId[id];
        var src = SOURCES[id];
        var app = window.myApp;
        if (!app) { alert(t('notReady')); return; }
        if (!g || !src) return;

        // A second Run() while the emulator is live fights the running instance:
        // the new ZIP is written over the mounted one and the page stops
        // responding. Reload first, then continue automatically, so switching
        // games from the catalog always ends in a clean boot.
        if (app.audioInited) {
            try { sessionStorage.setItem('mt32-autoplay', id); } catch (e) { }
            location.reload();
            return;
        }

        app.mt32Game = g;
        showBanner(g);
        close();

        // #romselect only exists when logged in (rivets rv-if), so reproduce
        // the same steps as myApp.loadRom() without relying on that element.
        setTimeout(function () {
            try {
                // Run() touches Module.FS; calling it before the wasm runtime
                // exists throws inside a dialog and nothing starts.
                if (!window.Module || !window.Module.FS) { alert(t('notReady')); return; }
                // Use an ASCII rom name so sanitizeName() produces a stable
                // target directory instead of random digits for Chinese names.
                var name = g.id + '.zip';
                app.Run();
                app.rom_name = name;
                app.base_url = src.url.substr(0, src.url.lastIndexOf('/') + 1);
                app.extractBaseName();
                // Append the documented MT-32 launch switch when the game
                // needs one (e.g. "monkey2 r", "atlantis r").
                var hint = HINTS[g.id] || {};
                var launch = src.exe ? (src.exe + (hint.args ? ' ' + hint.args : '')) : '';
                // A few archives keep the game in a single subdirectory, so the
                // launcher has to cd there first.
                if (launch && src.dir) launch = 'cd ' + src.dir + ';' + launch;
                app.configuration.startupScript = launch ? launch + ';' : '';
                // Some titles need a different DOS memory layout; the value is
                // baked into the generated dosbox.conf before the emulator runs.
                app.configuration.mem = src.mem || null;
                app.load_file(src.url);
            } catch (e) {
                alert(String(e));
            }
        }, 0);
    }

    window.MT32Catalog = {
        open: open, close: close, play: play, playRemote: playRemote, render: render,
        setLang: setLang, lang: function () { return lang; },
        toggleLang: function () { setLang(lang === 'zh' ? 'en' : 'zh'); },
        setCat: function (v) { currentCat = v; limit = 60; render(); },
        setSort: function (v) { currentSort = v; limit = 60; render(); },
        more: function () { limit += 60; render(); },
        count: DATA.count, sourceCount: Object.keys(SOURCES).length
    };

    applyLang();

    // Resume a game that was queued by playRemote() before its reload.
    (function resumeAutoplay() {
        var pending;
        try { pending = sessionStorage.getItem('mt32-autoplay'); } catch (e) { return; }
        if (!pending || !SOURCES[pending]) return;
        try { sessionStorage.removeItem('mt32-autoplay'); } catch (e) { }
        var tries = 0;
        var timer = setInterval(function () {
            if (window.Module && window.Module.FS && window.myApp && !window.myApp.audioInited) {
                clearInterval(timer);
                playRemote(pending);
            } else if (++tries > 600) {
                clearInterval(timer);
            }
        }, 200);
    })();
})();
