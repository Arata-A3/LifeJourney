// 自動テスト: node tests/run.mjs [スクリーンショットの保存先]
// 小さな HTTP サーバーとヘッドレス Chrome（DevTools プロトコル）で、実際に画面を操作して確かめる。
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2] || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' });
    res.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_BASE = `http://127.0.0.1:${server.address().port}/`;

const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'lj-'))}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let targets;
for (let i = 0; i < 60; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.length) break; } catch { }
    await sleep(200);
}
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let mid = 0; const waits = new Map(); const errors = [];
ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description).join(' '));
});
const send = (method, params = {}) => new Promise(r => { const i = ++mid; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error'); return r.result.result.value; };
await send('Page.enable'); await send('Runtime.enable');

let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'OK ' : 'NG '} ${name}${info ? ' ' + info : ''}`); if (!ok) failed++; };
async function size(w, h) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }); }
async function open(hashSetup = null) {
    await send('Page.navigate', { url: 'about:blank' }); await sleep(200);
    await send('Page.navigate', { url: URL_BASE }); await sleep(800);
    if (hashSetup) { await ev(hashSetup); await send('Page.navigate', { url: 'about:blank' }); await sleep(200); await send('Page.navigate', { url: URL_BASE }); await sleep(800); }
}
// 本物のマウス入力で、要素の真ん中を押す
async function click(sel) {
    const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:'center'}); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    if (!r) throw new Error('not found: ' + sel);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await sleep(60);
}
async function shot(name, full = false) {
    if (!SHOTS) return;
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    writeFileSync(join(SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64'));
}
// 出来事のダイアログが開いていたら、押せる最初の選択肢を選んで閉じる
async function resolveDialogs() {
    for (let i = 0; i < 3; i++) {
        const open = await ev(`document.getElementById('event-dialog').open`);
        if (!open) return;
        await ev(`window.__ljGuardMs = 0`);
        await click('#ev-choices button.choice:not(:disabled)');
        await click('#ev-choices button.choice');
    }
}

try {
    // 1. はじめの画面
    await size(390, 844);
    await open(`resetting = true; localStorage.clear()`);
    check('はじめの画面が出る', await ev(`!document.getElementById('screen-title').hidden`));
    check('版の表示', await ev(`document.getElementById('version').textContent`) === 'v' + await ev('APP_VERSION'));
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const ver = await ev('APP_VERSION');
    const vs = [...html.matchAll(/\?v=([\d.]+)/g)].map(m => m[1]);
    check('読み込みの ?v= が APP_VERSION とそろう', vs.length > 0 && vs.every(v => v === ver), vs.join(','));
    const vj = JSON.parse(readFileSync(join(ROOT, 'version.json'), 'utf8'));
    check('version.json の版が APP_VERSION とそろう', vj.version === ver);
    await shot('01-title');

    // 2. 生まれる
    await ev(`document.getElementById('name-input').value = 'テスト'`);
    await click('#btn-born');
    check('人生の画面に移る', await ev(`!document.getElementById('screen-life').hidden`));
    check('6歳から始まる', await ev(`document.getElementById('age-num').textContent`) === '6');
    await shot('02-life-6', true);

    // 3. 割り振り: 点を押すと増え、同じ点をもう一度押すと減る
    await click('.dots button[data-act="study"][data-n="1"]');
    check('使っている点をもう一度押すと減る', await ev(`game.life.alloc.study`) === 0);
    await click('.dots button[data-act="rest"][data-n="2"]');
    check('空いた分だけ増やせる', await ev(`game.life.alloc.rest`) === 1);
    await click('.dots button[data-act="rest"][data-n="3"]');
    check('空きがないと増えない', await ev(`game.life.alloc.rest`) === 1);
    check('割り振りが上限を超えない', await ev(`Life.used(game.life) <= Life.points(game.life)`));
    check('見通しが出る', await ev(`document.querySelectorAll('#forecast .fc').length`) >= 1);

    // 4. 大切にする人を選ぶ
    await click('#people .person');
    check('人を押すと大切にする人になる', await ev(`!!game.life.focus && !!document.querySelector('#people .person.focus')`));

    // 5. 一年ずつ進める（出来事は最初の選択肢）
    let sawDialog = false;
    for (let y = 0; y < 12; y++) {
        await click('#btn-year');
        await sleep(30);
        if (await ev(`document.getElementById('event-dialog').open`)) {
            if (!sawDialog) { sawDialog = true; await shot('03-event'); }
            await resolveDialogs();
        }
    }
    check('年が進む', await ev(`game.life.age`) >= 18, 'age=' + await ev(`game.life.age`));
    check('13歳の部活などの選択が出た', sawDialog);
    await shot('04-life-18', true);

    // 5b. 自分から動く: やめておくなら何も起きず、行えば今年はもう動けない
    await ev(`window.__ljGuardMs = 0`);
    check('自分から動く行動が並ぶ', await ev(`document.querySelectorAll('#actions button[data-aid]').length`) >= 2);
    await click('#actions button[data-aid="a_lesson"]'); await sleep(150);
    await ev(`[...document.querySelectorAll('#ev-choices .choice')].find(b => b.textContent === 'やめておく').click()`); await sleep(150);
    check('やめておくと、まだ動ける', await ev(`actsLeft(game.life) === 1 && !document.getElementById('event-dialog').open`));
    await ev(`game.life.money = 500`);
    await click('#actions button[data-aid="a_lesson"]'); await sleep(150);
    await ev(`document.querySelector('#ev-choices .choice:not(:disabled)').click()`); await sleep(150);
    await ev(`document.querySelector('#ev-choices .choice.primary').click()`); await sleep(150);
    check('行うと、この一年はもう動けない', await ev(`actsLeft(game.life) === 0 && document.querySelector('#actions button[data-aid]').disabled`));
    check('行った結果が出来事に残る', await ev(`document.querySelector('#recent div').textContent.includes('通いはじめた')`));

    // 6. 再読み込みしても続きから
    const ageBefore = await ev(`game.life.age`);
    await send('Page.reload'); await sleep(800);
    check('読み込み直しても同じ年齢から続く', await ev(`game.life.age`) === ageBefore && await ev(`!document.getElementById('screen-life').hidden`));

    // 7. 人生の終わりまで進める
    for (let y = 0; y < 120 && !(await ev(`!document.getElementById('screen-end').hidden`)); y++) {
        await ev(`window.__ljGuardMs = 0`);
        await click('#btn-year');
        await resolveDialogs();
    }
    check('人生の終わりの画面が出る', await ev(`!document.getElementById('screen-end').hidden`));
    check('歩んだ道が並ぶ', await ev(`document.querySelectorAll('#end-road li').length`) >= 5);
    check('記録に残る', await ev(`game.history.length`) === 1);
    check('想いを受け取る', await ev(`game.legacy`) > 0 && await ev(`document.getElementById('end-legacy').textContent.includes('想い')`));
    check('図鑑に記される', await ev(`Object.keys(game.book.events || {}).length`) > 3 && await ev(`Object.keys(game.book.titles || {}).length`) >= 1);
    await shot('05-end', true);

    // 8. もう一度生きる → はじめの画面に記録が出る
    await click('#btn-again');
    check('もう一度生きるで、はじめの画面', await ev(`!document.getElementById('screen-title').hidden && !document.getElementById('history-card').hidden`));

    // 8b. 図鑑と、生まれを選ぶ
    await click('#btn-book'); await sleep(150);
    check('図鑑が開く', await ev(`document.getElementById('book-dialog').open && document.querySelectorAll('#book-body .book-sec').length === 6`));
    await shot('06-book');
    await ev(`document.getElementById('book-dialog').close()`);
    const legacy = await ev(`game.legacy`), home = await ev(`game.life.origin.home`);
    await click('#btn-birth'); await sleep(150);
    await ev(`document.querySelector('#birth-groups button[data-g="bonus"][data-v="int"]').click()`);
    await ev(`document.querySelector('#birth-groups button[data-g="home"][data-v="${home}"]').click()`);
    check('一度生きた家だけ選べる', await ev(`document.querySelectorAll('#birth-groups button[data-g="home"]:disabled').length`) === 2);
    await shot('07-birth');
    await click('#btn-birth-ok'); await sleep(150);
    check('選んだ生まれが出る', await ev(`document.getElementById('birth-summary').textContent.includes('知力')`));
    await click('#btn-born'); await sleep(200);
    await ev(`window.__ljGuardMs = 0`); await resolveDialogs();
    check('選んだ生まれで生まれ、想いが減る', await ev(`game.life.origin.home`) === home && await ev(`game.legacy`) === legacy - 2 - ({ rich: 3, normal: 1, modest: 1 })[home]);
    await click('#btn-settings'); await sleep(150);
    await ev(`confirm = () => true; document.getElementById('btn-giveup').click()`); await sleep(150);

    // 8c. 想いの木と挑戦
    await ev(`game.legacy = 20; game.book.challenges = { frail: true }; renderTitle()`);
    await click('#btn-tree'); await sleep(150);
    await ev(`confirm = () => true; document.querySelector('#tree-body button[data-perk="body1"]').click()`); await sleep(100);
    check('想いの木で力を開ける', await ev(`game.perks.body1 === true && game.legacy === 17`));
    check('先のものは開けない', await ev(`document.querySelector('#tree-body button[data-perk="body3"]').classList.contains('lock')`));
    await shot('07b-tree');
    await ev(`document.getElementById('tree-dialog').close()`);
    await click('#btn-birth'); await sleep(150);
    await ev(`document.querySelector('#birth-groups button[data-g="challenge"][data-v="rags"]').click()`);
    check('貧しさの挑戦では家を選べない', await ev(`document.querySelectorAll('#birth-groups button[data-g="home"]:disabled').length`) === 4);
    await shot('07c-challenge');
    await click('#btn-birth-ok'); await sleep(150);
    await click('#btn-born'); await sleep(200);
    await ev(`window.__ljGuardMs = 0`); await resolveDialogs();
    check('挑戦の人生になる', await ev(`game.life.challenge === 'rags' && game.life.origin.home === 'modest' && game.life.perks.body1 && !document.getElementById('challenge-card').hidden`));
    check('果たした挑戦の力が効く', await ev(`game.life.boons.frail === true`));
    await shot('07d-life-challenge', true);
    await click('#btn-settings'); await sleep(150);
    await ev(`confirm = () => true; document.getElementById('btn-giveup').click()`); await sleep(150);

    // 9. 壊れた記録でも起動できる
    await open(`resetting = true; localStorage.setItem('lifejourney_save', '{壊れた')`);
    check('壊れた記録でも起動する', await ev(`!document.getElementById('screen-title').hidden`) && await ev(`localStorage.getItem('lifejourney_save_corrupted') !== null`));

    // 10. 明るさ「朝」と、狭い画面・PC
    await open(`resetting = true; localStorage.clear()`);
    await click('#btn-born');
    await ev(`window.__ljGuardMs = 0`);
    await click('#btn-settings');
    await click('#appearance button[data-v="light"]');
    check('朝にすると明るい色になる', await ev(`document.documentElement.dataset.theme`) === 'light');
    await shot('06-settings-light');
    await ev(`document.getElementById('settings-dialog').close()`);
    await shot('07-life-light', true);
    await size(360, 640);
    check('360px で横にはみ出さない', await ev(`document.documentElement.scrollWidth <= 360`));
    await shot('08-life-360');
    await size(1366, 768);
    await shot('09-pc');

    // 11. 画面とコードに絵文字・括弧の説明がない
    const texts = ['index.html', 'js/app.js', 'js/life.js'].map(f => readFileSync(join(ROOT, f), 'utf8')).join('\n');
    const emoji = [...new Set(texts.match(/\p{Extended_Pictographic}/gu) || [])];
    check('絵文字がない', emoji.length === 0, emoji.join(''));
    const uiStrings = [...texts.matchAll(/(['`])((?:(?!\1).)*?[\u3040-\u30ff\u4e00-\u9fff](?:(?!\1).)*?)\1/g)].map(m => m[2]).filter(s => /[（(]/.test(s) && /[（]/.test(s));
    check('画面の文に全角の括弧がない', uiStrings.length === 0, uiStrings.slice(0, 3).join(' / '));

    check('ページのエラーがない', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
    console.log('NG  テストが途中で止まった', err.message);
    failed++;
} finally {
    ws.close(); chrome.kill(); server.close();
}
console.log(failed ? `\n${failed} 件失敗` : '\nすべて通過');
process.exit(failed ? 1 : 0);
