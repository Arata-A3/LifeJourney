// バランスの確認: node tests/sim.mjs [回数]
// 画面を使わずに人生を何度も自動で回し、寿命・お金・称号・出来事の出方を数字で出す。
// 割り振りの方針を何通りか用意し、選択肢はランダムに選ぶ。
// node tests/sim.mjs [回数] perks で想いの木をすべて開いた状態、challenge で挑戦ごとの達成率も出す。
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { console, Math, Date, structuredClone };
vm.createContext(ctx);
vm.runInContext(readFileSync(join(ROOT, 'js/life.js'), 'utf8') + '\nglobalThis.Life = Life;', ctx);
const Life = ctx.Life;
const N = +process.argv[2] || 300;
const MODE = process.argv[3] || '';
const ALL_PERKS = Object.fromEntries(Object.keys(Life.PERKS).map(k => [k, true]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// 割り振りの方針: 優先する活動の順に 1 つずつ配る
const POLICIES = {
    random: (L, list) => list.map(() => Math.random()),
    balanced: (L, list) => list.map(k => ({ study: 3, work: 4, parttime: 2, learn: 1, play: 2, social: 3, family: 3, hobby: 3, rest: 2 }[k] || 1) + Math.random()),
    worker: (L, list) => list.map(k => ({ study: 5, work: 6, parttime: 4, learn: 3, rest: 2, social: 1 }[k] || 0) + Math.random()),
    social: (L, list) => list.map(k => ({ social: 6, family: 5, play: 3, work: 3, rest: 2, study: 2 }[k] || 0) + Math.random()),
    // 見通しを見て直す: ほどほどに割り振り、お金が減る・体力が低いなら仕事・休むに移す
    smart: (L, list) => list.map(k => ({ study: 3, work: 4, parttime: 2, learn: 1, play: 2, social: 3, family: 3, hobby: 3, rest: 2 }[k] || 1) + Math.random()),
};
function allocate(L, policy) {
    const list = Life.acts(L), max = Life.points(L);
    const w = POLICIES[policy](L, list);
    const alloc = {}; list.forEach(k => { alloc[k] = 0; });
    for (let i = 0; i < max; i++) {
        // 重みの大きいものから順に、同じものに偏りすぎないように配る
        let best = -1, bi = 0;
        list.forEach((k, j) => { const s = w[j] / (1 + alloc[k] * 0.9); if (s > best) { best = s; bi = j; } });
        alloc[list[bi]]++;
    }
    L.alloc = alloc;
    if (policy === 'smart') {
        const earn = list.find(k => k === 'work' || k === 'parttime');
        for (let i = 0; i < 3; i++) {
            const f = Life.forecast(L);
            const want = L.stats.hp + (f.delta.hp || 0) < 45 ? 'rest' : (earn && L.age >= 18 && (f.delta.money || 0) < 0 && L.money < 300) ? earn : null;
            if (!want) break;
            const from = Object.keys(L.alloc).filter(k => k !== want && k !== 'rest' && k !== earn && L.alloc[k] > 0).sort((a, b) => L.alloc[b] - L.alloc[a])[0];
            if (!from) break;
            L.alloc[from]--; L.alloc[want] = (L.alloc[want] || 0) + 1;
        }
    }
    // 大切にする人: 恋の相手・連れ合い・いちばん仲のよい人
    const ppl = Life.living(L).filter(p => !['parent', 'child', 'grandchild'].includes(p.rel));
    const f = ppl.find(p => p.rel === 'partner' || p.rel === 'spouse') || ppl.filter(p => p.romance).sort((a, b) => b.bond - a.bond)[0] || ppl.sort((a, b) => b.bond - a.bond)[0];
    L.focus = f ? f.id : null;
}

function runLife(policy, challenge) {
    const L = Life.newLife('', { perks: MODE === 'perks' ? ALL_PERKS : {}, challenge });
    Life.trackPeak(L);
    const evCount = {};
    while (!L.ended) {
        allocate(L, policy);
        // 2 割の年は、自分から動く行動をランダムに 1 つ行う
        if (Math.random() < 0.2) {
            const acts = Life.actionsFor(L).filter(a => !(challenge === 'alone' && a.id === 'a_propose'));
            if (acts.length) {
                const a = pick(acts); a.text(L);
                const ok = Life.choicesOf(a, L).filter(c => c.label !== 'やめておく' && (!c.enabled || c.enabled(L)));
                if (ok.length) { pick(ok).effect(L); actCount[a.id] = (actCount[a.id] || 0) + 1; Life.fixAlloc(L); allocate(L, policy); }
            }
        }
        Life.applyYear(L);
        const cause = Life.checkDeath(L);
        if (cause) { L.ended = true; L.cause = cause; break; }
        const e = Life.pickEvent(L);
        if (e) {
            L.done[e.id] = true;
            evCount[e.id] = (evCount[e.id] || 0) + 1;
            if (e.choices) { e.text(L); const ok = Life.choicesOf(e, L).filter(c => !c.enabled || c.enabled(L)); pick(ok).effect(L); }
            else e.run(L);
        }
        Life.fixAlloc(L);
        Life.trackPeak(L);
    }
    return { L, evCount, titles: Life.titles(L), ok: Life.challengeDone(L) };
}

const actCount = {};
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const fmt = (a) => `中央 ${pct(a, 0.5)} / 10% ${pct(a, 0.1)} / 90% ${pct(a, 0.9)}`;

for (const policy of Object.keys(POLICIES)) {
    const ages = [], money = [], peakMoney = [], title = {}, ev = {}, jobs = {}, married = [], kids = [], early = [];
    let yearsTotal = 0, eventYears = 0;
    for (let i = 0; i < N; i++) {
        const { L, evCount, titles } = runLife(policy);
        ages.push(L.age); money.push(L.money); peakMoney.push(L.peak.money);
        if (L.age < 60) early.push(L.age);
        titles.forEach(t => { title[t] = (title[t] || 0) + 1; });
        for (const [k, v] of Object.entries(evCount)) { ev[k] = (ev[k] || 0) + v; eventYears += v; }
        yearsTotal += L.age - 6;
        const j = L.jobsHad && L.jobsHad.length ? Life.JOBS[L.jobsHad[L.jobsHad.length - 1]].name : 'なし';
        jobs[j] = (jobs[j] || 0) + 1;
        married.push(L.people.some(p => p.rel === 'spouse') ? 1 : 0);
        kids.push(L.people.filter(p => p.rel === 'child').length);
    }
    const share = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v / N * 100)}%`).join(', ');
    console.log(`\n=== ${policy} (${N}回) ===`);
    console.log(`寿命: ${fmt(ages)} / 60歳前に亡くなる ${Math.round(early.length / N * 100)}%`);
    console.log(`最後のお金: ${fmt(money)} / 最高: ${fmt(peakMoney)}`);
    console.log(`結婚 ${Math.round(married.reduce((a, b) => a + b, 0) / N * 100)}% / 子ども平均 ${(kids.reduce((a, b) => a + b, 0) / N).toFixed(1)}`);
    console.log(`称号: ${share(title)}`);
    console.log(`最後の仕事: ${share(jobs)}`);
    console.log(`出来事のある年 ${Math.round(eventYears / yearsTotal * 100)}%。1回の人生あたり: ` + Object.entries(ev).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join(', '));
}
console.log('行動の回数: ' + Object.entries(actCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
if (MODE === 'challenge') {
    for (const id of Object.keys(Life.CHALLENGES)) {
        const r = Object.keys(POLICIES).map(policy => {
            let ok = 0;
            for (let i = 0; i < Math.ceil(N / 3); i++) if (runLife(policy, id).ok) ok++;
            return `${policy} ${Math.round(ok / Math.ceil(N / 3) * 100)}%`;
        });
        console.log(`挑戦 ${Life.CHALLENGES[id].name}: ${r.join(', ')}`);
    }
}
