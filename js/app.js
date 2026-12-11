// 画面の描画と操作、セーブ
'use strict';

const APP_VERSION = '0.2';
const SAVE_KEY = 'lifejourney_save';
const SAVE_VERSION = 1;
const DIALOG_GUARD_MS = 400;

const ICON_PATHS = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
};
function icon(name) {
    return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}
function fillIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- セーブ ----
const DEFAULT_GAME = { saveVersion: SAVE_VERSION, lastVersion: '', settings: { appearance: 'dark' }, life: null, history: [] };
let game = structuredClone(DEFAULT_GAME);
let resetting = false;
let hadSave = false;

function saveGame() {
    if (resetting) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch (err) { console.error(err); }
}
function loadGame() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (err) { console.error(err); }
    game = structuredClone(DEFAULT_GAME);
    if (!raw) return;
    hadSave = true;
    let p;
    try {
        p = JSON.parse(raw);
        if (!p || typeof p !== 'object') throw new Error('invalid save');
    } catch (err) {
        try { localStorage.setItem(SAVE_KEY + '_corrupted', raw); } catch (e) { }
        setTimeout(() => toast('記録が読めなかったため、はじめからにしました'), 0);
        return;
    }
    game.settings = { ...DEFAULT_GAME.settings, ...(p.settings || {}) };
    game.history = Array.isArray(p.history) ? p.history : [];
    game.lastVersion = p.lastVersion || '';
    game.life = p.life && typeof p.life === 'object' && p.life.stats ? p.life : null;
    game.saveVersion = SAVE_VERSION;
}
setInterval(saveGame, 10000);
window.addEventListener('beforeunload', saveGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });

// ---- 明るさ ----
function applyAppearance() {
    const a = game.settings.appearance;
    if (a === 'light' || a === 'dark') document.documentElement.dataset.theme = a;
    else delete document.documentElement.dataset.theme;
    document.querySelectorAll('#appearance button').forEach(b => b.classList.toggle('on', b.dataset.v === a));
    requestAnimationFrame(() => {
        const c = getComputedStyle(document.documentElement).getPropertyValue('--bg1').trim();
        document.querySelector('meta[name="theme-color"]').setAttribute('content', c);
    });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyAppearance);

// ---- 通知 ----
let toastTimer = 0;
function toast(text, ms = 2600) {
    const t = $('toast');
    t.textContent = text;
    try { t.hidePopover(); t.showPopover(); } catch (e) { t.style.position = 'fixed'; t.hidden = false; }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { try { t.hidePopover(); } catch (e) { t.hidden = true; } }, ms);
}

// ---- 画面の切り替え ----
function show(id) {
    ['screen-title', 'screen-life', 'screen-end'].forEach(s => { $(s).hidden = s !== id; });
    window.scrollTo(0, 0);
}

function formatMoney(m) {
    const sign = m < 0 ? '-' : '';
    m = Math.abs(Math.round(m));
    if (m >= 10000) {
        const oku = Math.floor(m / 10000), man = m % 10000;
        return `${sign}${oku}億${man ? man.toLocaleString() + '万' : ''}円`;
    }
    return `${sign}${m.toLocaleString()}万円`;
}

// ---- はじめの画面 ----
function renderTitle() {
    show('screen-title');
    const L = game.life;
    $('btn-continue').hidden = !(L && !L.ended);
    if (!$('name-input').value) $('name-input').value = Life.pick(Life.NAMES);
    const list = game.history.slice().reverse();
    $('history-card').hidden = list.length === 0;
    $('history-list').innerHTML = list.map(h =>
        `<li><span>${esc(h.name)}・${h.age}歳</span><span class="t">${esc((h.titles || [])[0] || '')}</span></li>`).join('');
}

// ---- 人生の画面 ----
let lastDelta = {};
const STAT_COLORS = { hp: 'var(--c-hp)', int: 'var(--c-int)', heart: 'var(--c-heart)', charm: 'var(--c-charm)', skill: 'var(--c-skill)' };
const REL_COLORS = { parent: 'var(--c-rest)', sibling: 'var(--c-rest)', friend: 'var(--c-int)', partner: 'var(--c-charm)', spouse: 'var(--c-charm)', child: 'var(--accent)', grandchild: 'var(--accent)' };

function renderLife() {
    const L = game.life;
    show('screen-life');
    $('age-num').textContent = L.age;
    $('stage').textContent = Life.stage(L);
    const sp = Life.partner(L);
    $('who').textContent = L.name + (sp ? `・${sp.rel === 'spouse' ? '夫婦' : '恋人'}の${sp.name}と` : '');
    renderTimeline($('timeline'), L);
    renderStats(L);
    renderAlloc(L);
    renderPeople($('people'), L, true);
    renderRecent(L);
}

function renderTimeline(el, L) {
    const span = Math.max(90, L.age + 5);
    const pos = (age) => (age / span * 100).toFixed(2) + '%';
    const ages = [...new Set(L.milestones.map(m => m.age))];
    el.innerHTML = `<div class="tl">
        <div class="tl-line"></div>
        <div class="tl-lit" style="width:${pos(L.age)}"></div>
        ${ages.map(a => `<div class="tl-dot" style="left:${pos(a)}"></div>`).join('')}
        ${L.ended ? '' : `<div class="tl-now" style="left:${pos(L.age)}"></div><div class="tl-label" style="left:${pos(L.age)}">いま</div>`}
        ${[0, 20, 40, 60, 80].map(a => `<div class="tl-tick" style="left:${pos(a)}">${a}</div>`).join('')}
    </div>`;
}

function renderStats(L) {
    const keys = ['hp', 'int', 'heart', 'charm'].concat(L.age >= 16 ? ['skill'] : []);
    const d = (k) => lastDelta[k] ? `<span class="delta ${lastDelta[k] > 0 ? 'up' : 'down'}">${lastDelta[k] > 0 ? '+' : ''}${lastDelta[k]}</span>` : '';
    $('stats').innerHTML = keys.map(k =>
        `<span>${Life.STAT_LABELS[k]}</span><div class="bar"><i style="width:${L.stats[k]}%;background:${STAT_COLORS[k]}"></i></div><span class="num">${Math.round(L.stats[k])}</span>`
    ).join('') + `<span>お金</span><span class="money">${formatMoney(L.money)}${d('money')}</span>`;
    // 変化は数の右ではなく名前の横に出す（数の枠を動かさない）
    const labels = $('stats').querySelectorAll(':scope > span:not(.num):not(.money)');
    keys.forEach((k, i) => { if (lastDelta[k]) labels[i].insertAdjacentHTML('beforeend', d(k)); });
}

function renderAlloc(L) {
    const max = Life.points(L), left = max - Life.used(L);
    const badge = $('left');
    badge.textContent = left > 0 ? `あと ${left}` : 'すべて決めた';
    badge.classList.toggle('zero', left === 0);
    $('alloc').innerHTML = Life.acts(L).map(k => {
        const a = Life.ACTS[k], v = L.alloc[k] || 0;
        const dots = Array.from({ length: max }, (_, i) =>
            `<button type="button" class="${i < v ? 'on' : ''}" data-act="${k}" data-n="${i + 1}" aria-label="${a.label} ${i + 1}"></button>`).join('');
        return `<div class="alloc" style="--c:var(--c-${a.color})"><span>${a.label}</span><div class="dots">${dots}</div></div>`;
    }).join('');
}

function onAllocClick(e) {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const L = game.life, k = b.dataset.act, n = +b.dataset.n;
    const cur = L.alloc[k] || 0;
    const left = Life.points(L) - Life.used(L);
    let next = n === cur ? n - 1 : n;
    if (next > cur + left) {
        next = cur + left;
        if (next === cur) { toast('時間が足りません。ほかの時間を減らしてください'); return; }
    }
    L.alloc[k] = next;
    renderAlloc(L);
    saveGame();
}

function personOrder(p) { return { spouse: 0, partner: 0, child: 1, grandchild: 2, parent: 3, sibling: 3, friend: 4 }[p.rel] ?? 5; }
function renderPeople(el, L, clickable) {
    const list = Life.living(L).sort((a, b) => personOrder(a) - personOrder(b) || b.bond - a.bond);
    if (!list.length) { el.innerHTML = '<span class="empty">今はひとり。人づきあいで出会いが生まれます。</span>'; return; }
    el.innerHTML = list.map(p => {
        const initial = { 'お母さん': '母', 'お父さん': '父', 'お兄ちゃん': '兄', 'お姉ちゃん': '姉' }[p.name] || p.name[0];
        const focus = clickable && L.focus === p.id;
        return `<${clickable ? 'button type="button"' : 'div'} class="person${focus ? ' focus' : ''}" data-id="${p.id}">
            <span class="av" style="background:${REL_COLORS[p.rel] || 'var(--muted)'}">${esc(initial)}</span>
            <span><span class="nm">${esc(p.name)}${focus ? ` <span class="star">${icon('star')}</span>` : ''}</span>
            <span class="rl">${Life.relLabel(p)}<span class="bd"><i style="width:${p.bond}%"></i></span></span></span>
        </${clickable ? 'button' : 'div'}>`;
    }).join('');
}

function onPeopleClick(e) {
    const b = e.target.closest('.person[data-id]');
    if (!b) return;
    const L = game.life;
    L.focus = L.focus === b.dataset.id ? null : b.dataset.id;
    renderPeople($('people'), L, true);
    saveGame();
}

function renderRecent(L) {
    const items = L.log.slice(-6).reverse();
    $('recent').innerHTML = items.length ? items.map(it =>
        `<div class="${it.age === L.age ? 'fade-in' : 'old'}"><span class="ag">${it.age}歳</span>${esc(it.text)}</div>`).join('')
        : '<span class="empty">まだ何も起きていない。</span>';
}

// ---- 1 年を過ごす ----
let busy = false;
async function passYear() {
    if (busy || !game.life || game.life.ended) return;
    busy = true;
    $('btn-year').disabled = true;
    try {
        const L = game.life;
        L.yearLog = [];
        lastDelta = Life.applyYear(L);
        const cause = Life.checkDeath(L);
        if (cause) { flushLog(L); endLife(cause); return; }
        const e = Life.pickEvent(L);
        if (e) {
            L.done[e.id] = true;
            if (e.choices) {
                const result = await showChoice(e, L);
                L.yearLog.unshift(result);
            } else {
                L.yearLog.unshift(e.run(L));
            }
        }
        Life.fixAlloc(L);
        Life.trackPeak(L);
        flushLog(L);
        saveGame();
        renderLife();
        if (!Object.keys(lastDelta).length && !L.yearLog.length) toast('おだやかな一年だった');
    } finally {
        busy = false;
        $('btn-year').disabled = false;
    }
}
function flushLog(L) {
    L.yearLog.filter(Boolean).forEach(text => L.log.push({ age: L.age, text }));
    if (L.log.length > 40) L.log = L.log.slice(-40);
    L.yearLog = [];
}

// 出来事のダイアログ。選んだ結果の文を返す
let dialogOpenedAt = 0;
function openDialog(dlg) {
    dialogOpenedAt = performance.now();
    if (!dlg.open) dlg.showModal();
}
function showChoice(e, L) {
    const dlg = $('event-dialog');
    return new Promise((resolve) => {
        $('ev-age').textContent = `${L.age}歳`;
        $('ev-title').textContent = e.title || '出来事';
        $('ev-text').textContent = e.text(L);
        const box = $('ev-choices');
        box.innerHTML = e.choices.map((c, i) => {
            const ok = !c.enabled || c.enabled(L);
            return `<button type="button" class="choice" data-i="${i}" ${ok ? '' : 'disabled'}>${esc(c.label)}${ok ? '' : `<span class="need">${esc(c.need || '')}</span>`}</button>`;
        }).join('');
        box.onclick = (ev) => {
            const b = ev.target.closest('button.choice');
            if (!b || b.disabled) return;
            if (b.dataset.done) { box.onclick = null; dlg.close(); resolve(box.dataset.result); return; }
            const result = e.choices[+b.dataset.i].effect(L);
            box.dataset.result = result;
            $('ev-text').textContent = result;
            box.innerHTML = '<button type="button" class="choice primary" data-done="1">つづける</button>';
            dialogOpenedAt = performance.now();
        };
        openDialog(dlg);
    });
}

// ---- 人生の終わり ----
function endLife(cause) {
    const L = game.life;
    L.ended = true;
    L.cause = cause;
    L.milestones.push({ age: L.age, text: '旅立った' });
    L.titles = Life.titles(L);
    game.history.push({ name: L.name, age: L.age, titles: L.titles, cause, date: new Date().toISOString().slice(0, 10) });
    if (game.history.length > 30) game.history = game.history.slice(-30);
    saveGame();
    renderEnd();
}
function renderEnd() {
    const L = game.life;
    show('screen-end');
    $('end-name').textContent = `${L.name}の人生`;
    $('end-age').textContent = L.age;
    $('end-cause').textContent = L.cause + '。';
    $('end-titles').innerHTML = (L.titles || []).map(t => `<span>${esc(t)}</span>`).join('');
    $('end-road').innerHTML = L.milestones.map(m => `<li><span class="ag">${m.age}歳</span>${esc(m.text)}</li>`).join('');
    renderPeople($('end-people'), L, false);
}

// ---- 生まれる ----
function startLife() {
    const name = $('name-input').value.trim() || Life.pick(Life.NAMES);
    if (game.life && !game.life.ended && !confirm('今の人生の続きは消えます。新しく生まれますか')) return;
    game.life = Life.newLife(name);
    lastDelta = {};
    flushLog(game.life);
    Life.trackPeak(game.life);
    saveGame();
    renderLife();
}

// ---- 設定 ----
function openSettings() {
    applyAppearance();
    $('btn-giveup').hidden = !(game.life && !game.life.ended);
    openDialog($('settings-dialog'));
}

// ダイアログを開いた直後のタップを受け付けない
function guardDialog(dlg) {
    const stop = (e) => {
        const ms = window.__ljGuardMs ?? DIALOG_GUARD_MS;
        if (performance.now() - dialogOpenedAt < ms) { e.preventDefault(); e.stopPropagation(); }
    };
    ['pointerdown', 'pointerup', 'click'].forEach(t => dlg.addEventListener(t, stop, true));
}

function init() {
    fillIcons();
    loadGame();
    applyAppearance();

    $('version').textContent = 'v' + APP_VERSION;
    if (window.VersionHistory) VersionHistory.attach($('version'), 'version.json');
    if (hadSave && game.lastVersion && game.lastVersion !== APP_VERSION) {
        fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => {
            const h = (v.history || [])[0];
            if (h) toast(`v${h.version} に更新しました。${(h.changes || []).join('、')}`, 5000);
        }).catch(() => { });
    }
    game.lastVersion = APP_VERSION;

    $('btn-reroll').addEventListener('click', () => { $('name-input').value = Life.pick(Life.NAMES); });
    $('btn-born').addEventListener('click', startLife);
    $('btn-continue').addEventListener('click', () => { if (game.life) game.life.ended ? renderEnd() : renderLife(); });
    $('btn-year').addEventListener('click', passYear);
    $('alloc').addEventListener('click', onAllocClick);
    $('people').addEventListener('click', onPeopleClick);
    $('btn-again').addEventListener('click', () => { $('name-input').value = Life.pick(Life.NAMES); renderTitle(); });
    $('btn-settings').addEventListener('click', openSettings);

    const sd = $('settings-dialog');
    sd.querySelector('[data-close]').addEventListener('click', () => sd.close());
    sd.addEventListener('click', (e) => { if (e.target === sd) sd.close(); });
    $('appearance').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        game.settings.appearance = b.dataset.v;
        applyAppearance();
        saveGame();
    });
    $('btn-giveup').addEventListener('click', () => {
        if (!confirm('今の人生を終えて、はじめの画面に戻りますか')) return;
        game.life = null;
        saveGame();
        sd.close();
        renderTitle();
    });
    $('btn-wipe').addEventListener('click', () => {
        if (!confirm('これまでの人生の記録と、今の人生をすべて消しますか。元には戻せません')) return;
        resetting = true;
        [SAVE_KEY, SAVE_KEY + '_corrupted'].forEach(k => localStorage.removeItem(k));
        location.reload();
    });
    guardDialog($('event-dialog'));
    guardDialog(sd);
    $('event-dialog').addEventListener('cancel', (e) => e.preventDefault());

    if (game.life && !game.life.ended) renderLife();
    else if (game.life && game.life.ended) renderEnd();
    else renderTitle();
    saveGame();

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
        navigator.serviceWorker.register('sw.js').catch(err => console.error(err));
    }
}

init();
