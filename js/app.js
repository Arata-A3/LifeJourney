// 画面の描画と操作、セーブ
'use strict';

const APP_VERSION = '0.5';
const SAVE_KEY = 'lifejourney_save';
const SAVE_VERSION = 1;
const DIALOG_GUARD_MS = 400;

const ICON_PATHS = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M20 19v3H6.5"/>',
    tree: '<path d="M12 22v-8"/><path d="M12 14c-4 0-7-2.5-7-6 3 0 7 1.5 7 6z"/><path d="M12 12c0-4 3-7 7-7 0 4-3 7-7 7z"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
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
// book: 図鑑（出会った出来事・称号・仕事・生まれ・挑戦）。legacy: 次の人生に使える想い。birth: 選んでいる生まれ。perks: 開いた想いの木
const DEFAULT_GAME = { saveVersion: SAVE_VERSION, lastVersion: '', settings: { appearance: 'dark' }, life: null, history: [], book: {}, legacy: 0, birth: {}, perks: {} };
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
    game.book = p.book && typeof p.book === 'object' ? p.book : {};
    game.legacy = Number.isFinite(p.legacy) ? p.legacy : 0;
    game.birth = p.birth && typeof p.birth === 'object' ? p.birth : {};
    game.perks = p.perks && typeof p.perks === 'object' ? p.perks : {};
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

// ---- 図鑑 ----
// 初めて出会ったものを図鑑に記す。今の人生で見つけた数も数える
function note(kind, id) {
    const b = game.book[kind] || (game.book[kind] = {});
    if (b[id]) return;
    b[id] = true;
    if (game.life) game.life.finds = (game.life.finds || 0) + 1;
}
const has = (kind, id) => !!(game.book[kind] && game.book[kind][id]);
function bookSection(title, items) {
    const got = items.filter(x => x.got).length;
    return `<div class="book-sec"><h3><span>${title}</span><span>${got} / ${items.length}</span></h3>
        <div class="book-list">${items.map(x => x.got ? `<span>${esc(x.name)}</span>` : '<span class="no">？？？</span>').join('')}</div></div>`;
}
function openBook() {
    const seen = new Set();
    const events = Life.EVENTS.map(e => ({ name: Life.eventName(e), got: has('events', e.id) }))
        .filter(x => { if (seen.has(x.name)) return false; seen.add(x.name); return true; });
    $('book-body').innerHTML =
        bookSection('称号', Life.TITLES.map(t => ({ name: t.name, got: has('titles', t.id) }))) +
        bookSection('仕事', Object.entries(Life.JOBS).map(([id, j]) => ({ name: j.name, got: has('jobs', id) }))) +
        bookSection('生まれた家', Object.entries(Life.HOMES).map(([id, h]) => ({ name: h.name, got: has('homes', id) }))) +
        bookSection('性格', Object.entries(Life.TRAITS).map(([id, t]) => ({ name: t.name, got: has('traits', id) }))) +
        bookSection('果たした挑戦', Object.entries(Life.CHALLENGES).map(([id, c]) => ({ name: c.name, got: has('challenges', id) }))) +
        bookSection('出来事', events);
    openDialog($('book-dialog'));
}

// ---- 生まれを選ぶ ----
const HOME_COST = { rich: 3, normal: 1, modest: 1 };
const TRAIT_COST = 2;
const BONUS = { hp: '体力', int: '知力', heart: '心', charm: '魅力' };
const BONUS_COST = 2, BONUS_VALUE = 8;
function birthCost(b) {
    return (b.home ? HOME_COST[b.home] || 0 : 0) + (b.trait ? TRAIT_COST : 0) + (b.bonus ? BONUS_COST : 0);
}
let birthDraft = {};
function renderBirthDialog() {
    const b = birthDraft;
    // 挑戦「貧しさからの出発」では家を選べない
    const fixedHome = b.challenge === 'rags';
    if (fixedHome) b.home = null;
    const chip = (group, id, label, cost, ok) =>
        `<button type="button" data-g="${group}" data-v="${id}" class="${(b[group] || '') === id ? 'on' : ''}" ${ok ? '' : 'disabled'}>${esc(label)}${cost ? `<span class="cost">${cost}</span>` : ''}</button>`;
    const group = (title, inner, hint) => `<div class="sub">${title}</div><div class="chips">${inner}</div>${hint ? `<div class="hint">${hint}</div>` : ''}`;
    $('birth-groups').innerHTML =
        group('生まれた家', chip('home', '', 'おまかせ', 0, !fixedHome) + Object.entries(Life.HOMES).map(([id, h]) => has('homes', id) ? chip('home', id, h.name, HOME_COST[id], !fixedHome) : chip('home', id, '？？？', 0, false)).join(''), fixedHome ? 'この挑戦では、つつましい家に生まれます。' : '') +
        group('性格', chip('trait', '', 'おまかせ', 0, true) + Object.entries(Life.TRAITS).map(([id, t]) => has('traits', id) ? chip('trait', id, t.name, TRAIT_COST, true) : chip('trait', id, '？？？', 0, false)).join('')) +
        group('引き継ぐ力', chip('bonus', '', 'なし', 0, true) + Object.entries(BONUS).map(([k, n]) => chip('bonus', k, `${n} +${BONUS_VALUE}`, BONUS_COST, true)).join('')) +
        group('挑戦', chip('challenge', '', 'なし', 0, true) + Object.entries(Life.CHALLENGES).map(([id, c]) => chip('challenge', id, c.name, 0, true)).join(''), challengeHint(b.challenge));
    const cost = birthCost(b);
    $('birth-cost').textContent = `使う想い ${cost} / いまの想い ${game.legacy}`;
    $('btn-birth-ok').disabled = cost > game.legacy;
}
function challengeHint(id) {
    const c = Life.CHALLENGES[id];
    if (!c) return '挑戦を選ぶと、しばりのある人生になります。目標を果たすと、想いを多く受け取れます。';
    const got = has('challenges', id);
    return `しばり: ${esc(c.rule)}<br>目標: ${esc(c.goal)}<br>` + (got
        ? `果たすと想い +${c.reward}。力「${esc(c.boon.name)}」はもう得ている`
        : `初めて果たすと、ずっと効く力「${esc(c.boon.name)}」: ${esc(c.boon.desc)}。あわせて想い +${c.reward}`);
}
function openBirth() {
    birthDraft = { ...game.birth };
    renderBirthDialog();
    openDialog($('birth-dialog'));
}
function birthSummary() {
    const b = game.birth;
    const parts = [b.challenge && Life.CHALLENGES[b.challenge] && `挑戦「${Life.CHALLENGES[b.challenge].name}」`, b.home && Life.HOMES[b.home].name, b.trait && Life.TRAITS[b.trait].name, b.bonus && `${BONUS[b.bonus]} +${BONUS_VALUE}`].filter(Boolean);
    return parts.length ? parts.join('・') : 'おまかせ';
}

// ---- 想いの木 ----
const perkCount = () => Object.keys(game.perks).filter(k => game.perks[k]).length;
function perkState(id) {
    const p = Life.PERKS[id];
    if (game.perks[id]) return 'own';
    if (p.req && !game.perks[p.req]) return 'lock';
    if (p.reqCount && perkCount() < p.reqCount) return 'lock';
    return game.legacy >= p.cost ? 'open' : 'poor';
}
function renderTree() {
    const branches = {};
    for (const [id, p] of Object.entries(Life.PERKS)) (branches[p.branch] || (branches[p.branch] = [])).push(id);
    $('tree-left').textContent = `いまの想い ${game.legacy}`;
    $('tree-body').innerHTML = Object.entries(branches).map(([name, ids]) => `<div class="book-sec"><h3><span>${name}</span></h3><div class="tree-row">${ids.map(id => {
        const p = Life.PERKS[id], st = perkState(id);
        const need = st === 'lock' ? (p.req ? `「${Life.PERKS[p.req].name}」を開くと` : `ほかを ${p.reqCount} つ開くと`) : st === 'own' ? '開いた' : `想い ${p.cost}`;
        return `<button type="button" class="perk ${st}" data-perk="${id}" ${st === 'open' ? '' : 'aria-disabled="true"'}><b>${esc(p.name)}</b><span>${esc(p.desc)}</span><em>${need}</em></button>`;
    }).join('')}</div></div>`).join('') +
        `<div class="book-sec"><h3><span>挑戦で得る力</span></h3><div class="tree-row">${Object.entries(Life.CHALLENGES).map(([id, c]) => {
            const got = has('challenges', id);
            return `<div class="perk ${got ? 'own' : 'lock'}"><b>${esc(c.boon.name)}</b><span>${esc(c.boon.desc)}</span><em>${got ? '得た' : `挑戦「${esc(c.name)}」を果たすと`}</em></div>`;
        }).join('')}</div></div>`;
}
function openTree() { renderTree(); openDialog($('tree-dialog')); }
function onTreeClick(e) {
    const b = e.target.closest('button[data-perk]');
    if (!b) return;
    const id = b.dataset.perk, p = Life.PERKS[id], st = perkState(id);
    if (st === 'own') return;
    if (st === 'lock') { toast('先に、ほかの力を開いてください'); return; }
    if (st === 'poor') { toast(`想いが足りません。あと ${p.cost - game.legacy}`); return; }
    if (!confirm(`想いを ${p.cost} 使って「${p.name}」を開きますか。次の人生から、ずっと効きます`)) return;
    game.legacy -= p.cost;
    game.perks[id] = true;
    saveGame();
    renderTree();
    renderTitle();
}

// ---- はじめの画面 ----
function renderTitle() {
    show('screen-title');
    const L = game.life;
    $('btn-continue').hidden = !(L && !L.ended);
    if (!$('name-input').value) $('name-input').value = Life.pick(Life.NAMES);
    if (birthCost(game.birth) > game.legacy) game.birth = {};
    $('birth-summary').textContent = birthSummary();
    $('legacy-badge').textContent = `想い ${game.legacy}`;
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
    renderChallenge(L);
    renderStats(L);
    renderAlloc(L);
    renderActions(L);
    renderPeople($('people'), L, true);
    renderRecent(L);
}

function renderChallenge(L) {
    const c = Life.challengeOf(L);
    $('challenge-card').hidden = !c;
    if (!c) return;
    const ok = Life.challengeDone(L);
    $('challenge-body').innerHTML = `<div class="ch-name">${esc(c.name)}</div><div class="hint">目標: ${esc(c.goal)}<br>しばり: ${esc(c.rule)}</div><div class="ch-prog${ok ? ' ok' : ''}">${esc(c.progress(L))}${ok ? '・果たした' : ''}</div>`;
}
const actsLeft = (L) => Life.actionLimit(L) - (L.actAge === L.age ? (L.actN || 0) : 0);
function renderActions(L) {
    const left = actsLeft(L), acted = left <= 0;
    const badge = $('act-left');
    badge.textContent = acted ? 'この一年は動いた' : `あと ${left}`;
    badge.classList.toggle('zero', acted);
    $('act-hint').textContent = `1 年に ${Life.actionLimit(L)} つ、自分で決めて行えます。`;
    const list = Life.actionsFor(L);
    $('actions').innerHTML = list.length
        ? list.map(a => `<button type="button" data-aid="${a.id}" ${acted ? 'disabled' : ''}>${esc(a.label)}</button>`).join('')
        : '<span class="empty">今はできることがない。</span>';
}
async function onActionClick(e) {
    const b = e.target.closest('button[data-aid]');
    const L = game.life;
    if (!b || busy || actsLeft(L) <= 0) return;
    const a = Life.ACTIONS.find(x => x.id === b.dataset.aid);
    if (!a) return;
    busy = true;
    try {
        const result = await showChoice(a, L);
        if (result == null) return;
        L.actN = (L.actAge === L.age ? (L.actN || 0) : 0) + 1;
        L.actAge = L.age;
        L.log.push({ age: L.age, text: result });
        if (L.log.length > 40) L.log = L.log.slice(-40);
        if (L.job) note('jobs', L.job.id);
        Life.fixAlloc(L);
        Life.trackPeak(L);
        lastDelta = {};
        saveGame();
        renderLife();
    } finally {
        busy = false;
    }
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
    renderForecast(L);
}
// この割り振りで 1 年過ごしたときの見通し
function renderForecast(L) {
    const f = Life.forecast(L);
    const keys = ['hp', 'int', 'heart', 'charm', 'skill'].filter(k => f.delta[k] && (k !== 'skill' || L.age >= 16));
    const chip = (label, v, text) => `<span class="fc ${v > 0 ? 'up' : 'down'}">${label} ${v > 0 ? '+' : ''}${text}</span>`;
    const items = keys.map(k => chip(Life.STAT_LABELS[k], f.delta[k], f.delta[k]));
    if (f.delta.money) items.push(chip('お金', f.delta.money, formatMoney(f.delta.money).replace('-', '')));
    $('forecast').innerHTML = `<div class="fc-head">この割り振りでの見通し</div><div class="fc-list">${items.join('') || '<span class="empty">大きな変化はない</span>'}</div>` +
        f.warn.map(w => `<div class="fc-warn">${esc(w)}</div>`).join('');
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
            note('events', e.id);
            if (e.choices) {
                const result = await showChoice(e, L);
                L.yearLog.unshift(result);
            } else {
                L.yearLog.unshift(e.run(L));
            }
        }
        if (L.job) note('jobs', L.job.id);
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
        const choices = Life.choicesOf(e, L);
        box.innerHTML = choices.map((c, i) => {
            const ok = !c.enabled || c.enabled(L);
            const odds = ok && c.odds ? `<span class="odds">見込み ${Math.round(c.odds(L) * 100)}%</span>` : '';
            return `<button type="button" class="choice" data-i="${i}" ${ok ? '' : 'disabled'}>${esc(c.label)}${odds}${ok ? '' : `<span class="need">${esc(c.need || '')}</span>`}</button>`;
        }).join('');
        box.onclick = (ev) => {
            const b = ev.target.closest('button.choice');
            if (!b || b.disabled) return;
            if (b.dataset.done) { box.onclick = null; dlg.close(); resolve(box.dataset.result); return; }
            const result = choices[+b.dataset.i].effect(L);
            if (result == null) { box.onclick = null; dlg.close(); resolve(null); return; }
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
    const ids = Life.titleIds(L);
    ids.forEach(id => note('titles', id));
    L.challengeOk = Life.challengeDone(L);
    L.boonNew = L.challengeOk && !has('challenges', L.challenge);
    if (L.challengeOk) note('challenges', L.challenge);
    L.legacyGot = Math.floor(L.age / 10) + ids.filter(id => id !== 'free').length * 2 + Math.min(10, L.finds || 0) + (L.challengeOk ? Life.challengeOf(L).reward : 0);
    // 挑戦「想いに頼らない」の力: 受け取る想い +25%
    if (L.boons && L.boons.pure) L.legacyGot = Math.round(L.legacyGot * 1.25);
    game.legacy += L.legacyGot;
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
    const c = Life.challengeOf(L);
    const ch = c ? (L.challengeOk ? `挑戦「${c.name}」を果たした。想い +${c.reward}。${L.boonNew ? `ずっと効く力「${c.boon.name}」を得た。${c.boon.desc}。` : ''}` : `挑戦「${c.name}」は果たせなかった。`) : '';
    $('end-legacy').textContent = (ch ? ch + ' ' : '') + (L.legacyGot ? `想いを ${L.legacyGot} 受け取った。いまの想いは ${game.legacy}。想いの木や、次の人生の生まれに使えます。` : '');
    $('end-road').innerHTML = L.milestones.map(m => `<li><span class="ag">${m.age}歳</span>${esc(m.text)}</li>`).join('');
    renderPeople($('end-people'), L, false);
}

// ---- 生まれる ----
function startLife() {
    const name = $('name-input').value.trim() || Life.pick(Life.NAMES);
    if (game.life && !game.life.ended && !confirm('今の人生の続きは消えます。新しく生まれますか')) return;
    const b = birthCost(game.birth) <= game.legacy ? game.birth : {};
    game.legacy -= birthCost(b);
    game.life = Life.newLife(name, { home: b.home, trait: b.trait, bonus: b.bonus ? { [b.bonus]: BONUS_VALUE } : {}, perks: game.perks, boons: game.book.challenges || {}, challenge: b.challenge });
    game.birth = {};
    note('homes', game.life.origin.home);
    note('traits', game.life.origin.trait);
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
    $('actions').addEventListener('click', onActionClick);
    $('btn-book').addEventListener('click', openBook);
    $('btn-tree').addEventListener('click', openTree);
    $('tree-body').addEventListener('click', onTreeClick);
    $('btn-birth').addEventListener('click', openBirth);
    $('birth-groups').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-g]');
        if (!b || b.disabled) return;
        birthDraft[b.dataset.g] = b.dataset.v || null;
        renderBirthDialog();
    });
    $('btn-birth-ok').addEventListener('click', () => {
        if (birthCost(birthDraft) > game.legacy) return;
        game.birth = { ...birthDraft };
        saveGame();
        $('birth-dialog').close();
        renderTitle();
    });
    for (const id of ['birth-dialog', 'book-dialog', 'tree-dialog']) {
        const d = $(id);
        d.querySelector('[data-close]').addEventListener('click', () => d.close());
        d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
        guardDialog(d);
    }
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
