// 人生の計算（画面に依存しない部分）: 能力・時間の割り振り・人・出来事・寿命
'use strict';

const Life = (() => {
    const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
    // 見通しの計算中（det）は、運の要素を真ん中の値にする
    let det = false;
    const rand = (a, b) => det ? (a + b) / 2 : a + Math.random() * (b - a);
    const randInt = (a, b) => Math.floor(rand(a, b + 1));
    const chance = (p) => !det && Math.random() < p;
    // v + rand(lo, hi) >= need となる見込み
    const oddsOf = (v, lo, hi, need) => clamp((v + hi - need) / (hi - lo), 0, 1);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    const STAT_LABELS = { hp: '体力', int: '知力', heart: '心', charm: '魅力', skill: '仕事の腕' };

    const NAMES = ['ハル', 'ソラ', 'ミナト', 'アオイ', 'ユウ', 'リン', 'カナタ', 'ヒナタ', 'ツムギ', 'レン', 'ナギ', 'ミオ', 'イツキ', 'サク', 'ルイ', 'コハク'];
    const FRIEND_NAMES = ['ケンタ', 'ユイ', 'ショウ', 'マイ', 'ダイチ', 'サキ', 'タクミ', 'ナナ', 'リョウ', 'ミユ', 'コウ', 'アヤ', 'ジン', 'エマ', 'トモ', 'ノア', 'ヨウ', 'メイ', 'シン', 'カホ', 'ゴウ', 'リサ', 'テツ', 'ハナ'];
    const CHILD_NAMES = ['ヒカリ', 'ユウキ', 'アカリ', 'ソウ', 'ミツキ', 'ハルト', 'ココ', 'リク', 'スズ', 'アサヒ'];

    // 活動。per は 1 マスあたりの効果
    const ACTS = {
        study: { label: '勉強', color: 'int' },
        play: { label: '遊び', color: 'play' },
        social: { label: '人づきあい', color: 'heart' },
        rest: { label: '休む', color: 'rest' },
        parttime: { label: 'アルバイト', color: 'money' },
        work: { label: '仕事', color: 'money' },
        learn: { label: '学び', color: 'int' },
        family: { label: '家族', color: 'heart' },
        hobby: { label: '趣味', color: 'play' },
        side: { label: '副業', color: 'money' },
    };

    // 仕事。growth: 1 マスで伸びる仕事の腕、mood: 1 マスで減る心（負なら増える）、luck: 収入の波が大きい
    // req を満たすと就ける。cost は始めるのにかかるお金。label は選択肢の文、done は年表に残す文
    const JOBS = {
        office: { name: '会社員', rate: 100, label: '会社員になる', done: '会社に就職した' },
        civil: { name: '公務員', rate: 88, growth: 2.0, mood: 0.3, label: '公務員になる', done: '公務員になった', req: L => L.stats.int >= 50, need: '知力 50 から' },
        research: { name: '研究者', rate: 90, label: '研究者になる', done: '研究の道に進んだ', req: L => hasDegree(L) && L.stats.int >= 65, need: '大学を出て、知力 65 から' },
        teacher: { name: '先生', rate: 85, mood: -0.2, label: '先生になる', done: '先生になった', req: L => hasDegree(L) && L.stats.int >= 50, need: '大学を出て、知力 50 から' },
        craft: { name: '職人', rate: 80, growth: 3.4, label: '職人になる', done: '職人の弟子になった', req: L => L.flags.vocational || L.stats.skill >= 25, need: '専門学校を出るか、仕事の腕 25 から' },
        cook: { name: '料理人', rate: 72, growth: 3.0, mood: 0.2, label: '料理人になる', done: '料理人の道に入った', req: L => L.flags.vocational || L.stats.skill >= 20, need: '専門学校を出るか、仕事の腕 20 から' },
        care: { name: '看護・介護の仕事', rate: 85, mood: -0.3, label: '看護・介護の仕事に就く', done: '看護・介護の仕事に就いた', req: L => L.flags.vocational || L.stats.int >= 50, need: '専門学校を出るか、知力 50 から' },
        artist: { name: '表現の仕事', rate: 45, mood: -0.3, luck: true, label: '絵や音楽で生きる', done: '表現の道を選んだ' },
        shop: { name: '自分の店', rate: 75, cost: 300, label: '自分の店を開く', done: '自分の店を開いた', req: L => L.money >= 300, need: 'お金 300万円 から' },
        founder: { name: '自分の会社', rate: 70, mood: 0.8, luck: true, cost: 500, label: '会社を起こす', done: '会社を起こした', req: L => L.money >= 500 && L.stats.int >= 55, need: 'お金 500万円 と知力 55 から' },
    };
    // 大学を出ている、またはこの年に卒業する
    const hasDegree = (L) => L.flags.degree || (L.flags.student && L.flags.school === '大学生' && L.flags.gradAge && L.age >= L.flags.gradAge);
    // 仕事を選ぶ選択肢。except の仕事は出さない
    function jobChoices(except) {
        return Object.keys(JOBS).filter(id => id !== except).map(id => ({
            label: JOBS[id].label, need: JOBS[id].need,
            enabled: L => !JOBS[id].req || JOBS[id].req(L),
            effect: L => takeJob(L, id),
        }));
    }

    // 生まれた家の暮らし向き
    const HOMES = {
        rich: { name: 'ゆとりのある家', stats: { int: 6, charm: 3 } },
        normal: { name: 'ふつうの家', stats: { heart: 3 } },
        modest: { name: 'つつましい家', stats: { hp: 5, heart: 4 } },
    };
    // 生まれ持った性格。study: 勉強・学びの伸び、work: 仕事の腕の伸び、heartBase: 心が落ち着く値、social: 大切にする人へのきずなの伸び、meet: 知り合いのできやすさ
    const TRAITS = {
        hard: { name: 'がんばり屋', study: 1.15, work: 1.15, heartBase: 52 },
        calm: { name: 'のんびり屋', heartBase: 62 },
        friendly: { name: '人なつこい', social: 8.5, meet: 0.24, stats: { charm: 5 } },
        curious: { name: '好奇心旺盛', study: 1.1, stats: { int: 5 } },
    };
    const traitOf = (L) => TRAITS[L.origin && L.origin.trait] || {};

    // 想いの木: 想いで開く、ずっと続く強化。req: 先に開くもの、reqCount: 開いている数
    const PERKS = {
        body1: { branch: '体', name: '丈夫な体', desc: '生まれたときの体力 +6', cost: 3 },
        body2: { branch: '体', name: '養生', desc: '休むで戻る体力 +25%', cost: 5, req: 'body1' },
        body3: { branch: '体', name: '長寿', desc: '年をとってから病に倒れる見込み -20%', cost: 8, req: 'body2' },
        mind1: { branch: '学び', name: '学ぶ楽しさ', desc: '勉強・学びの伸び +10%', cost: 3 },
        mind2: { branch: '学び', name: '衰えない頭', desc: '大人になってからの知力の衰えが半分', cost: 5, req: 'mind1' },
        mind3: { branch: '学び', name: 'ひらめき', desc: '試験に受かる見込みが上がる', cost: 8, req: 'mind2' },
        bond1: { branch: '人', name: '人の縁', desc: '知り合いができやすい', cost: 3 },
        bond2: { branch: '人', name: '深いきずな', desc: 'きずなが薄れにくい', cost: 5, req: 'bond1' },
        bond3: { branch: '人', name: '想いが届く', desc: '告白・結婚の申し込みがうまくいきやすい', cost: 8, req: 'bond2' },
        work1: { branch: '仕事', name: '手に職', desc: '仕事の腕の伸び +10%', cost: 3 },
        work2: { branch: '仕事', name: '商才', desc: '仕事の収入 +10%', cost: 6, req: 'work1' },
        work3: { branch: '仕事', name: '門出の資金', desc: '18 歳のとき、家族から 200万円 を受け取る', cost: 8, req: 'work2' },
        time1: { branch: '時間', name: 'ゆとりの一年', desc: '13〜64 歳の時間が 1 マス増える', cost: 12, reqCount: 4 },
        time2: { branch: '時間', name: '二つめの一歩', desc: '自分から動く行動が 1 年に 2 つになる', cost: 12, reqCount: 7 },
    };
    const perk = (L, id) => !!(L.perks && L.perks[id]);
    const actionLimit = (L) => perk(L, 'time2') ? 2 : 1;

    // 挑戦: しばりのある人生。目標を果たすと想いを多く受け取り、初めて果たすと boon の力がずっと効く
    const CHALLENGES = {
        rags: { boon: { name: 'たたき上げ', desc: '暮らしにかかるお金 -10%' }, name: '貧しさからの出発', rule: 'つつましい家に生まれ、暮らしにかかるお金が 2 割増える', goal: 'お金を 3000万円 ためる', reward: 10, test: L => (L.peak.money || 0) >= 3000, progress: L => `いちばん多いとき ${Math.round(L.peak.money || 0)}万円 / 3000万円` },
        busy: { boon: { name: '段取り上手', desc: '休みなしの年に削られる体力と心が半分' }, name: '時間の足りない人生', rule: '毎年の時間が 1 マス少ない', goal: '称号を 3 つ得る', reward: 10, test: L => titleIds(L).filter(t => t !== 'free').length >= 3, progress: L => `いまの称号 ${titleIds(L).filter(t => t !== 'free').length} / 3` },
        frail: { boon: { name: '病に負けない', desc: '病院にかかるお金が半分、年をとってから病に倒れる見込み -10%' }, name: '体の弱い生まれ', rule: '生まれたときの体力が 20 低い', goal: '80 歳まで生きる', reward: 10, test: L => L.age >= 80, progress: L => `${L.age} / 80 歳` },
        alone: { boon: { name: '人を大切にする', desc: '人づきあいで伸びるきずな +15%' }, name: 'ひとりの道', rule: '結婚しない', goal: '5 人とのきずなを 75 以上にする', reward: 8, test: L => living(L).filter(p => p.bond >= 75).length >= 5, progress: L => `きずな 75 以上 ${living(L).filter(p => p.bond >= 75).length} / 5 人` },
        bigfamily: { boon: { name: 'にぎやかな家', desc: '子どもにかかるお金 -20%、家族の時間の効き目 +25%' }, name: '大家族', rule: '子ども 1 人にかかるお金が倍になる', goal: '子ども 3 人と、孫 1 人に恵まれる', reward: 8, test: L => L.people.filter(p => p.rel === 'child').length >= 3 && L.people.some(p => p.rel === 'grandchild'), progress: L => `子ども ${L.people.filter(p => p.rel === 'child').length} / 3 人・孫 ${L.people.filter(p => p.rel === 'grandchild').length} / 1 人` },
        pure: { boon: { name: '自分の足で', desc: '人生の終わりに受け取る想い +25%' }, name: '想いに頼らない', rule: '想いの木と、挑戦で得た力を使わない', goal: '称号を 4 つ得る', reward: 12, test: L => titleIds(L).filter(t => t !== 'free').length >= 4, progress: L => `いまの称号 ${titleIds(L).filter(t => t !== 'free').length} / 4` },
    };
    const boon = (L, id) => !!(L.boons && L.boons[id]);
    const challengeOf = (L) => CHALLENGES[L.challenge] || null;
    const challengeDone = (L) => { const c = challengeOf(L); return !!c && !!safe(() => c.test(L)); };

    // ---- 人生をつくる ----
    let nextId = 1;
    // opts: { home, trait, bonus: { 能力: 値 }, perks: { 想いの木: true }, boons: { 果たした挑戦: true }, challenge }。指定がなければランダム
    function newLife(name, opts = {}) {
        const momAge = randInt(26, 36), dadAge = momAge + randInt(-2, 4);
        const L = {
            name: name || pick(NAMES),
            age: 6,
            stats: { hp: randInt(55, 70), int: randInt(15, 30), heart: randInt(55, 70), charm: randInt(20, 40), skill: 0 },
            money: 0,
            alloc: { study: 1, play: 2, social: 1, rest: 0 },
            focus: null,
            people: [],
            job: null,
            flags: { student: true, school: '小学生' },
            done: {},
            milestones: [],
            log: [],
            yearLog: [],
            ended: false,
            cause: '',
            peak: {},
            seen: {},
            challenge: CHALLENGES[opts.challenge] ? opts.challenge : null,
        };
        L.perks = L.challenge === 'pure' ? {} : { ...(opts.perks || {}) };
        L.boons = L.challenge === 'pure' ? {} : { ...(opts.boons || {}) };
        if (L.challenge === 'rags') opts = { ...opts, home: 'modest' };
        addPerson(L, { name: 'お母さん', rel: 'parent', bond: 75, age: momAge + 6 });
        addPerson(L, { name: 'お父さん', rel: 'parent', bond: 65, age: dadAge + 6 });
        // 生まれ: 家の暮らし向き・性格・きょうだい
        const home = HOMES[opts.home] ? opts.home : pick(Object.keys(HOMES)), trait = TRAITS[opts.trait] ? opts.trait : pick(Object.keys(TRAITS));
        L.origin = { home, trait };
        for (const [k, v] of Object.entries({ ...HOMES[home].stats })) L.stats[k] = clamp(L.stats[k] + v);
        for (const [k, v] of Object.entries({ ...(TRAITS[trait].stats || {}) })) L.stats[k] = clamp(L.stats[k] + v);
        for (const [k, v] of Object.entries(opts.bonus || {})) L.stats[k] = clamp(L.stats[k] + v);
        if (perk(L, 'body1')) L.stats.hp = clamp(L.stats.hp + 6);
        if (L.challenge === 'frail') L.stats.hp = clamp(L.stats.hp - 20);
        const r = Math.random();
        let sib = null;
        if (r < 0.3) sib = addPerson(L, { name: pick(['お兄ちゃん', 'お姉ちゃん']), rel: 'sibling', bond: 55, age: 6 + randInt(2, 5) });
        else if (r < 0.65) sib = addPerson(L, { name: pick(CHILD_NAMES), rel: 'sibling', bond: 60, age: 6 - randInt(2, 4) });
        const f = addPerson(L, { name: pickFriendName(L), rel: 'friend', bond: 35, age: 6 });
        mile(L, 0, `${L.name}が${HOMES[home].name}に生まれた`);
        mile(L, 6, '小学校に入学した');
        const sibText = !sib ? 'ひとりっ子として' : sib.age > 6 ? `${sib.name}の下の子として` : `下に${sib.name}がいる上の子として`;
        L.yearLog = [`${HOMES[home].name}に、${sibText}育った。まわりからは「${TRAITS[trait].name}」と言われる。`, `小学校に入学した。となりの席の${f.name}と仲よくなった。`];
        return L;
    }

    function addPerson(L, p) {
        const person = { id: 'p' + Date.now().toString(36) + (nextId++), bond: 30, alive: true, romance: false, ...p };
        if (person.rel === 'friend' && p.romance === undefined) person.romance = chance(0.5);
        L.people.push(person);
        return person;
    }
    function pickFriendName(L) {
        const used = new Set(L.people.map(p => p.name).concat(L.name));
        const free = FRIEND_NAMES.filter(n => !used.has(n));
        return free.length ? pick(free) : pick(FRIEND_NAMES) + randInt(2, 9);
    }
    const living = (L) => L.people.filter(p => p.alive && !p.gone);
    const friends = (L) => living(L).filter(p => p.rel === 'friend');
    const partner = (L) => living(L).find(p => p.rel === 'partner' || p.rel === 'spouse');
    const children = (L) => living(L).filter(p => p.rel === 'child');
    const parents = (L) => living(L).filter(p => p.rel === 'parent');
    const siblings = (L) => living(L).filter(p => p.rel === 'sibling');
    const relLabel = (p) => ({ parent: '家族', sibling: 'きょうだい', friend: p.bond >= 80 ? '親友' : p.bond >= 45 ? '友だち' : '知り合い', partner: '恋人', spouse: '夫婦', child: '子ども', grandchild: '孫' }[p.rel] || '');

    function mile(L, age, text) { L.milestones.push({ age, text }); }
    function log(L, text) { L.yearLog.push(text); }
    function add(L, key, v) {
        if (key === 'money') { L.money = Math.round(L.money + v); return; }
        // 知力・魅力・仕事の腕は、高くなるほど伸びにくい
        if (v > 0 && (key === 'int' || key === 'charm' || key === 'skill')) v *= Math.max(0.03, 1 - L.stats[key] / 100);
        L.stats[key] = clamp(L.stats[key] + v);
    }
    function bond(p, v) { p.bond = clamp(p.bond + v); }

    // ---- 段階と活動 ----
    function stage(L) {
        if (L.flags.retired) return '退職後';
        if (L.flags.student) return L.flags.school;
        if (L.job) return JOBS[L.job.id].name;
        return '仕事を探している';
    }
    function points(L) {
        let n = L.age < 13 ? 4 : L.age < 23 ? 5 : L.age < 65 ? 6 : L.age < 75 ? 5 : 4;
        if (perk(L, 'time1') && L.age >= 13 && L.age < 65) n++;
        if (L.challenge === 'busy') n--;
        return n;
    }
    function acts(L) {
        if (L.age < 13) return ['study', 'play', 'social', 'rest'];
        if (L.flags.student) return L.age >= 16 ? ['study', 'play', 'social', 'parttime', 'rest'] : ['study', 'play', 'social', 'rest'];
        const hasFamily = !!partner(L) || children(L).length > 0;
        if (L.flags.retired) return ['hobby', 'learn', 'social', ...(hasFamily ? ['family'] : []), 'rest'];
        return [L.job ? 'work' : 'parttime', ...(L.job && L.flags.side ? ['side'] : []), 'learn', 'play', 'social', ...(hasFamily ? ['family'] : []), 'rest'];
    }
    // 活動の種類が変わったら、割り振りを今の段階に合わせ直す
    function fixAlloc(L) {
        const list = acts(L), max = points(L);
        const next = {};
        list.forEach(k => { next[k] = L.alloc[k] || 0; });
        if (L.alloc.parttime && list.includes('work')) next.work = (next.work || 0) + L.alloc.parttime;
        if (L.alloc.work && list.includes('hobby')) next.hobby = (next.hobby || 0) + L.alloc.work;
        if (L.alloc.study && list.includes('learn')) next.learn = (next.learn || 0) + L.alloc.study;
        let sum = Object.values(next).reduce((a, b) => a + b, 0);
        for (const k of [...list].reverse()) {
            while (sum > max && next[k] > 0) { next[k]--; sum--; }
        }
        L.alloc = next;
    }
    const used = (L) => Object.values(L.alloc).reduce((a, b) => a + b, 0);

    // ---- 1 年を過ごす ----
    const PAY = 0.85;
    const DECAY = { int: 0.8, charm: 0.4, charmOld: 0.8, skill: 1.5 };
    const childCost = (L) => (L.challenge === 'bigfamily' ? 100 : 50) * (boon(L, 'bigfamily') ? 0.8 : 1);
    function applyYear(L) {
        const before = { ...L.stats, money: L.money };
        const a = L.alloc, child = L.age < 13, T = traitOf(L);
        const n = (k) => a[k] || 0;
        const studyRate = (T.study || 1) * (perk(L, 'mind1') ? 1.1 : 1);

        add(L, 'int', n('study') * (child ? 3 : 2.6) * studyRate);
        add(L, 'heart', -n('study') * (child ? 0.3 : 0.6));
        add(L, 'heart', n('play') * (child ? 3 : 2.4));
        add(L, 'hp', n('play') * (child ? 1 : 0.3));
        add(L, 'charm', n('play') * 0.6);
        if (!child && L.age >= 18) add(L, 'money', -n('play') * 15);
        add(L, 'hp', n('rest') * 2.6 * (perk(L, 'body2') ? 1.25 : 1));
        add(L, 'heart', n('rest') * 1);
        add(L, 'money', n('parttime') * (L.flags.student ? 25 : 45));
        add(L, 'skill', n('parttime') * 1);
        add(L, 'hp', -n('parttime') * 0.6);
        add(L, 'int', n('learn') * 2 * studyRate);
        add(L, 'skill', n('learn') * 1);
        add(L, 'heart', n('hobby') * 3);
        add(L, 'charm', n('hobby') * 0.5);
        const homeRate = boon(L, 'bigfamily') ? 1.25 : 1;
        add(L, 'heart', n('family') * 1.5 * homeRate);
        add(L, 'charm', n('social') * 0.8);

        if (L.job) {
            const job = JOBS[L.job.id] || JOBS.office, w = n('work');
            add(L, 'skill', w * (job.growth || 2.4) * (T.work || 1) * (perk(L, 'work1') ? 1.1 : 1));
            if (L.job.id === 'research') add(L, 'int', w * 1);
            add(L, 'hp', -w * 1.2);
            add(L, 'heart', -w * (job.mood ?? 0.6));
            let pay = w * job.rate * PAY * (0.55 + L.stats.skill / 130) * (1 + Math.min(0.6, L.job.bonus || 0)) * (perk(L, 'work2') ? 1.1 : 1);
            if (L.job.id === 'artist') pay *= rand(0.4, 1.8) * (1 + L.stats.skill / 60);
            if (L.job.id === 'founder') pay *= rand(0.2, 2.0) * (1 + L.stats.skill / 70);
            add(L, 'money', pay);
            add(L, 'money', n('side') * 35 * (0.6 + L.stats.skill / 150));
            add(L, 'skill', n('side') * 0.8);
            add(L, 'hp', -n('side') * 0.8);
        }

        // 人づきあい: 大切にする人に多く、ほかの友だちに少し
        const fr = living(L).filter(p => !['parent', 'sibling', 'child', 'grandchild'].includes(p.rel));
        const focus = living(L).find(p => p.id === L.focus);
        const fade = perk(L, 'bond2') ? 0.5 : 1;
        fr.forEach(p => bond(p, n('social') * (p === focus ? 0 : 2) - (p.rel === 'friend' ? 3 : 2) * fade));
        if (focus) bond(focus, n('social') * (T.social || 7) * (boon(L, 'alone') ? 1.15 : 1));
        living(L).filter(p => ['parent', 'sibling', 'child', 'grandchild', 'spouse', 'partner'].includes(p.rel))
            .forEach(p => bond(p, n('family') * 4 * homeRate + (L.age < 18 && (p.rel === 'parent' || p.rel === 'sibling') ? 1 : -fade)));
        for (let i = 0; i < n('social'); i++) {
            if (friends(L).length < 7 && chance((T.meet || 0.16) * (perk(L, 'bond1') ? 1.4 : 1))) meet(L);
        }

        // 年齢による変化
        if (L.age < 20) add(L, 'hp', 1.2);
        else if (L.age >= 75) add(L, 'hp', -2.6);
        else if (L.age >= 60) add(L, 'hp', -1.6);
        else if (L.age >= 40) add(L, 'hp', -0.8);
        add(L, 'heart', ((T.heartBase || 55) - L.stats.heart) * 0.06);
        // 使わない力は衰える
        if (L.age >= 25) {
            add(L, 'int', -DECAY.int * (perk(L, 'mind2') ? 0.5 : 1));
            add(L, 'charm', -(L.age >= 40 ? DECAY.charmOld : DECAY.charm));
        }
        if (!L.flags.student && !L.flags.retired && L.age >= 18 && !n('work')) add(L, 'skill', -DECAY.skill);
        const busy = n('study') + n('work') + n('parttime');
        if (busy >= 4 && n('rest') === 0 && L.age >= 13) {
            const worn = boon(L, 'busy') ? 1.5 : 3;
            add(L, 'hp', -worn); add(L, 'heart', -worn);
            log(L, '休む間もなく走りつづけた一年だった。');
        }

        // お金: 暮らしにかかる分と、退職後の年金
        if (L.age >= 18 && !L.flags.student) {
            let cost = (L.flags.retired ? 140 : 160) + children(L).filter(c => c.age < 22).length * childCost(L) + (L.pet ? 10 : 0) - (L.flags.house ? 30 : 0);
            if (L.challenge === 'rags') cost *= 1.2;
            if (boon(L, 'rags')) cost *= 0.9;
            // 体が弱ると、病院にかかるお金がかさむ
            if (L.stats.hp < 40) cost += (40 - L.stats.hp) * (boon(L, 'frail') ? 1 : 2);
            // お金に困っている年は、暮らしを切りつめる
            add(L, 'money', -cost * (L.money < 0 ? 0.75 : 1));
            if (L.flags.retired) add(L, 'money', 140 + Math.min(80, L.stats.skill));
        } else {
            add(L, 'money', L.age < 13 ? 1 : 3);
        }
        if (L.money < 0) { add(L, 'heart', -6); add(L, 'hp', -1); log(L, 'お金のやりくりに苦しんだ。'); }
        if (L.age === 17 && perk(L, 'work3')) { add(L, 'money', 200); log(L, '家族から、これからのためにと 200万円 を渡された。'); }

        // 人の年齢
        L.people.forEach(p => { if (p.alive) p.age++; });
        L.age++;

        const delta = {};
        for (const k of Object.keys(before)) {
            const d = (k === 'money' ? L.money : L.stats[k]) - before[k];
            if (Math.abs(d) >= 0.5) delta[k] = Math.round(d);
        }
        return delta;
    }

    // 今の割り振りで 1 年過ごしたときの見通し（運の要素は真ん中の値）
    function forecast(L) {
        const C = structuredClone(L);
        det = true;
        let delta;
        try { delta = applyYear(C); } finally { det = false; }
        const warn = [];
        if (C.yearLog.some(t => t.includes('休む間もなく'))) warn.push('休みがないと、体力と心が大きく削られる');
        if (C.money < 0) warn.push('お金が足りなくなる。心と体力が削られる');
        if (C.stats.hp < 40 && C.age >= 18) warn.push('体力が低いと、病院にかかるお金がかさむ');
        if (C.stats.hp < 15) warn.push('体力が低く、命にかかわる');
        return { delta, warn };
    }

    function meet(L) {
        const where = L.age < 13 ? 'クラス' : L.flags.student ? '学校' : L.flags.retired ? '近所' : L.job ? '職場' : 'アルバイト先';
        const p = addPerson(L, { name: pickFriendName(L), rel: 'friend', bond: 30, age: L.age + randInt(-3, 3) });
        log(L, `${where}で${p.name}と知り合った。`);
    }

    // ---- 寿命 ----
    function checkDeath(L) {
        const hp = L.stats.hp;
        if (hp <= 0) return '病に倒れ、静かに息を引き取った';
        let p = 0;
        if (L.age >= 60) p = Math.pow(L.age - 58, 2) / 3600 * (1.7 - hp / 100) * (perk(L, 'body3') ? 0.8 : 1) * (boon(L, 'frail') ? 0.9 : 1);
        else if (hp < 12) p = 0.08;
        if (L.age >= 110) p = 1;
        if (chance(p)) return L.age >= 85 ? '大切な人たちに見守られ、おだやかに旅立った' : L.age >= 60 ? '病気で静かに旅立った' : '病気で早すぎる旅立ちとなった';
        return '';
    }

    // ---- 出来事 ----
    // fixed: 条件を満たせば必ず起きる（1 年に 1 つ）。そのほかは確率で 1 つ
    // choices の各 effect は結果の文を返す。enabled が false の選択肢は need の文を出して押せない
    const EVENTS = [
        {
            id: 'middle', fixed: true, when: L => L.age === 12,
            run: L => { L.flags.school = '中学生'; mile(L, 12, '中学校に入学した'); return '中学生になった。制服が少し誇らしい。'; },
        },
        {
            id: 'club', fixed: true, when: L => L.age === 13, title: '部活動を決める',
            text: L => '中学校の部活動の見学期間。どこに入ろう。',
            choices: [
                { label: '運動部に入る', effect: L => { add(L, 'hp', 8); add(L, 'charm', 3); meet(L); return '毎日くたくたになるまで走った。体が強くなった。'; } },
                { label: '文化部に入る', effect: L => { add(L, 'int', 5); add(L, 'heart', 5); meet(L); return '好きなことに夢中になれる場所を見つけた。'; } },
                { label: '新しい部をつくる', enabled: L => (L.origin && L.origin.trait === 'curious') || L.stats.charm >= 50, need: '好奇心旺盛か、魅力 50 から', effect: L => { add(L, 'charm', 5); add(L, 'int', 3); add(L, 'heart', 5); meet(L); meet(L); mile(L, 13, '新しい部をつくった'); return '仲間を集めて、自分たちの部を立ち上げた。'; } },
                { label: '入らずに自由に過ごす', effect: L => { add(L, 'heart', 3); return '放課後は自分の好きなように使うことにした。'; } },
            ],
        },
        {
            id: 'high', fixed: true, when: L => L.age === 15, title: '高校受験',
            text: L => `知力は ${Math.round(L.stats.int)}。どの高校を受けよう。`,
            choices: [
                {
                    label: '難しい進学校に挑む', odds: L => oddsOf(L.stats.int + examBonus(L), 0, 30, 70), effect: L => {
                        L.flags.school = '高校生';
                        if (L.stats.int + examBonus(L) + rand(0, 30) >= 70) { L.flags.topHigh = true; add(L, 'int', 5); add(L, 'heart', 6); mile(L, 15, '進学校に合格した'); return '合格した。掲示板の前で思わず声が出た。'; }
                        add(L, 'heart', -8); mile(L, 15, '地元の高校に進んだ'); return '届かなかった。悔しさを胸に、地元の高校へ進む。';
                    }
                },
                { label: '推薦で進学校に入る', enabled: L => L.stats.int >= 55 && L.stats.charm >= 45, need: '知力 55・魅力 45 から', effect: L => { L.flags.school = '高校生'; L.flags.topHigh = true; add(L, 'heart', 6); mile(L, 15, '推薦で進学校に入った'); return '先生の推薦で、進学校への入学が決まった。'; } },
                { label: '地元の高校へ進む', effect: L => { L.flags.school = '高校生'; add(L, 'heart', 4); mile(L, 15, '地元の高校に進んだ'); return '友だちと同じ高校に進んだ。'; } },
            ],
        },
        {
            id: 'after_high', fixed: true, when: L => L.age === 18, title: '高校卒業後の道',
            text: L => '高校を卒業する。この先、どの道を歩もう。',
            choices: [
                { label: '大学を受ける', odds: L => uniOdds(L, 0), effect: L => uniExam(L, 0) },
                { label: '海外の大学に留学する', enabled: L => L.stats.int >= 70 && ((L.origin && L.origin.home === 'rich') || L.money >= 300), need: '知力 70 と、ゆとりのある家かお金 300万円 から', effect: L => { if (!(L.origin && L.origin.home === 'rich')) add(L, 'money', -300); L.flags.school = '大学生'; L.flags.gradAge = L.age + 4; L.flags.abroad = true; add(L, 'charm', 6); add(L, 'int', 4); add(L, 'heart', 6); mile(L, L.age, '海外の大学に留学した'); return '言葉も文化もちがう国で、新しい暮らしがはじまった。'; } },
                { label: '専門学校で技を学ぶ', effect: L => { L.flags.school = '専門学校生'; L.flags.gradAge = 20; L.flags.vocational = true; add(L, 'skill', 6); mile(L, 18, '専門学校に入学した'); return '手を動かして学ぶ毎日がはじまった。'; } },
                { label: '就職して働く', effect: L => { L.flags.student = false; setJob(L, 'office'); mile(L, 18, '会社に就職した'); return '社会人になった。初めての給料で家族にごはんをごちそうした。'; } },
                { label: '公務員の試験を受ける', enabled: L => L.stats.int >= 50, need: '知力 50 から', effect: L => { L.flags.student = false; setJob(L, 'civil'); mile(L, 18, '公務員になった'); return '試験に受かり、町の役所で働きはじめた。'; } },
            ],
        },
        {
            id: 'ronin', fixed: true, when: L => L.flags.ronin && L.age === L.flags.ronin, title: 'もう一度、春',
            text: L => '一年間、受験のために勉強を続けてきた。もう一度挑戦する?',
            choices: [
                { label: 'もう一度受ける', odds: L => uniOdds(L, 15), effect: L => uniExam(L, 15) },
                { label: '働きはじめる', effect: L => { L.flags.student = false; L.flags.ronin = 0; setJob(L, 'office'); mile(L, L.age, '会社に就職した'); return '別の道で生きていくことに決めた。'; } },
            ],
        },
        {
            id: 'jobhunt', fixed: true, when: L => L.flags.student && L.flags.gradAge && L.age >= L.flags.gradAge, title: '卒業と仕事選び',
            text: L => `${L.flags.school === '大学生' ? '大学' : '専門学校'}を卒業する。どんな仕事に就こう。`,
            choices: [
                ...jobChoices(null),
            ],
        },
        {
            id: 'neet', fixed: true, repeat: true, when: L => !L.flags.student && !L.job && !L.flags.retired && L.age >= 18 && L.age < 65, title: '仕事を探す',
            text: L => '仕事が決まらないまま一年が過ぎた。',
            choices: [
                ...jobChoices(null),
            ],
        },
        {
            id: 'retire', fixed: true, when: L => L.job && !L.flags.retired && L.age === 65, title: '定年',
            text: L => '65 歳になった。長く続けた仕事をどうしよう。',
            choices: [
                { label: '退職して、ゆっくり暮らす', effect: L => retire(L) },
                { label: 'もう少し働く', effect: L => { L.flags.workLonger = true; add(L, 'heart', 3); return 'まだまだ現役。あと少しだけ続けることにした。'; } },
            ],
        },
        {
            id: 'retire70', fixed: true, when: L => L.job && !L.flags.retired && L.age >= 70,
            run: L => retire(L),
        },
        {
            id: 'parent_death', fixed: true, repeat: true, when: L => parents(L).some(p => p.age > 72 && chance(Math.pow(p.age - 68, 2) / 700)),
            run: L => {
                const p = parents(L).filter(q => q.age > 72).sort((a, b) => b.age - a.age)[0];
                p.alive = false; add(L, 'heart', -14);
                if (L.focus === p.id) L.focus = null;
                mile(L, L.age, `${p.name}が亡くなった`);
                return `${p.name}が ${p.age} 歳で亡くなった。いろいろな思い出がよみがえる。`;
            },
        },
        {
            id: 'spouse_death', fixed: true, repeat: true, when: L => { const s = partner(L); return s && s.rel === 'spouse' && s.age > 70 && chance(Math.pow(s.age - 66, 2) / 2200); },
            run: L => {
                const s = partner(L); s.alive = false; add(L, 'heart', -20);
                if (L.focus === s.id) L.focus = null;
                mile(L, L.age, `${s.name}に先立たれた`);
                return `長く連れ添った${s.name}が旅立った。家の中がとても静かになった。`;
            },
        },
        {
            id: 'confess', fixed: true, repeat: true, title: '胸の中の想い',
            when: L => L.age >= 15 && L.age <= 50 && !partner(L) && friends(L).some(p => p.romance && p.bond >= 55) && !(L.flags.confessYear && L.age - L.flags.confessYear < 3),
            text: L => `${crush(L).name}のことが、気がつくといつも頭にある。`,
            choices: [
                { label: '想いを伝える', odds: L => confessOdds(L, crush(L), 0), effect: L => { L.flags.confessYear = L.age; return tryConfess(L, crush(L), 0); } },
                { label: '手紙に想いをこめる', odds: L => confessOdds(L, crush(L), 8), enabled: L => L.stats.int >= 50, need: '知力 50 から', effect: L => { L.flags.confessYear = L.age; return tryConfess(L, crush(L), 8); } },
                { label: '今のままでいる', effect: L => { const p = crush(L); p.romance = false; L.flags.confessYear = L.age; return `${p.name}とは、このままの関係を大切にすることにした。`; } },
            ],
        },
        {
            id: 'propose', fixed: true, repeat: true, title: '結婚',
            when: L => { const p = partner(L); return L.challenge !== 'alone' && p && p.rel === 'partner' && L.age >= 22 && L.age - p.since >= 2 && p.bond >= 72 && !(L.flags.proposeYear && L.age - L.flags.proposeYear < 2); },
            text: L => `${partner(L).name}と付き合って ${L.age - partner(L).since} 年。これからのことを考える。`,
            choices: [
                { label: '結婚を申し込む', odds: L => proposeOdds(L), effect: L => tryPropose(L) },
                { label: 'まだ先でいい', effect: L => { L.flags.proposeYear = L.age; return 'もう少しこのままの時間を楽しむことにした。'; } },
            ],
        },
        {
            id: 'breakup', fixed: true, repeat: true, when: L => { const p = partner(L); return p && p.rel === 'partner' && p.bond < 30; },
            run: L => {
                const p = partner(L); p.rel = 'friend'; p.romance = false; p.bond = 20; add(L, 'heart', -12);
                mile(L, L.age, `${p.name}と別れた`);
                return `すれ違いが続き、${p.name}と別れることになった。`;
            },
        },
        {
            id: 'baby', fixed: true, repeat: true, title: '家族のこと',
            when: L => { const s = partner(L); return s && s.rel === 'spouse' && L.age >= 24 && L.age <= 44 && children(L).length < 3 && !(L.flags.babyAsk && L.age - L.flags.babyAsk < 3) && chance(0.4); },
            text: L => `${partner(L).name}と、子どものことを話した。`,
            choices: [
                { label: '子どもを迎えたい', effect: L => newChild(L) },
                { label: '今はふたりで過ごす', effect: L => { L.flags.babyAsk = L.age; return 'ふたりの時間を大切にすることにした。'; } },
            ],
        },
        {
            id: 'child_school', fixed: true, repeat: true, when: L => children(L).some(c => c.age === 6),
            run: L => { const c = children(L).find(c => c.age === 6); add(L, 'heart', 4); return `${c.name}が小学校に入学した。大きなランドセルが歩いているようだった。`; },
        },
        {
            id: 'child_leave', fixed: true, repeat: true, when: L => children(L).some(c => c.age === 22),
            run: L => { const c = children(L).find(c => c.age === 22); add(L, 'heart', 3); mile(L, L.age, `${c.name}が独り立ちした`); return `${c.name}が家を出て、自分の道を歩きはじめた。`; },
        },
        {
            id: 'grandchild', repeat: true, cool: 2, weight: 2, when: L => children(L).some(c => c.age >= 27 && c.age <= 40) && living(L).filter(p => p.rel === 'grandchild').length < 4,
            run: L => {
                const c = pick(children(L).filter(c => c.age >= 27 && c.age <= 40));
                const g = addPerson(L, { name: pick(CHILD_NAMES.filter(n => !L.people.some(p => p.name === n))) || 'チビ', rel: 'grandchild', bond: 60, age: 0 });
                add(L, 'heart', 10); mile(L, L.age, `孫の${g.name}が生まれた`);
                return `${c.name}に子どもが生まれた。孫の${g.name}だ。`;
            },
        },

        {
            id: 'encounter', repeat: true, cool: 2, weight: 1.5, when: L => L.age >= 17 && L.age <= 42 && !partner(L) && !friends(L).some(p => p.romance && p.bond >= 40),
            run: L => {
                const where = pick(['友だちの集まり', '雨宿りした本屋', '旅先', '習いごと']);
                const p = addPerson(L, { name: pickFriendName(L), rel: 'friend', bond: 42, age: L.age + randInt(-3, 3), romance: true });
                return `${where}で${p.name}と出会った。話していると時間を忘れた。`;
            },
        },
        // ---- 生まれによる出来事 ----
        {
            id: 'home_gift', fixed: true, when: L => L.age === 18 && L.origin && L.origin.home === 'rich',
            run: L => { add(L, 'money', 200); return '家族が「これからの暮らしに」と、まとまったお金を持たせてくれた。'; },
        },
        {
            id: 'home_help', fixed: true, when: L => L.age === 16 && L.origin && L.origin.home === 'modest',
            run: L => { add(L, 'skill', 4); add(L, 'heart', 2); bond(parents(L)[0] || { bond: 0 }, 5); return '家計を少しでも助けたくて、家の手伝いや近所の仕事を引き受けた。手に職がつきはじめた。'; },
        },
        {
            id: 'sib_wedding', when: L => siblings(L).some(p => p.age >= 26 && p.age <= 36),
            run: L => { const p = siblings(L).find(p => p.age >= 26 && p.age <= 36); bond(p, 6); add(L, 'heart', 5); mile(L, L.age, `${p.name}が結婚した`); return `${p.name}の結婚式で、子どものころの話をして会場を笑わせた。`; },
        },
        {
            id: 'sib_call', repeat: true, cool: 9, weight: 0.6, title: 'きょうだいからの相談', when: L => L.age >= 25 && siblings(L).length > 0,
            text: L => { const p = pick(siblings(L)); L.flags.sibWith = p.id; return `${p.name}から、仕事のことで相談したいと電話があった。`; },
            choices: [
                { label: '会いに行って力になる', effect: L => { const p = L.people.find(q => q.id === L.flags.sibWith); bond(p, 12); add(L, 'money', -20); add(L, 'heart', 2); return `${p.name}と夜遅くまで話した。「やっぱり頼りになる」と言われた。`; } },
                { label: '電話で話を聞く', effect: L => { const p = L.people.find(q => q.id === L.flags.sibWith); bond(p, 4); return `${p.name}の話をひととおり聞いた。少し気が楽になったようだった。`; } },
            ],
        },
        // ---- 子どものころ ----
        { id: 'bike', when: L => L.age >= 6 && L.age <= 9, run: L => { add(L, 'hp', 3); add(L, 'heart', 4); return '何度も転んだすえに、補助輪なしで自転車に乗れた。'; } },
        { id: 'summer', when: L => L.age >= 7 && L.age <= 12, run: L => { add(L, 'heart', 5); add(L, 'hp', 2); return '夏休み、祖父母の家で虫とりと川遊びをして過ごした。'; } },
        {
            id: 'class_rep', title: '学級委員', when: L => L.age >= 9 && L.age <= 12,
            text: L => 'クラスのみんなから、学級委員に推された。',
            choices: [
                { label: '引き受ける', effect: L => { add(L, 'charm', 4); add(L, 'int', 2); add(L, 'heart', -1); return 'まとめ役は大変だったけれど、人前で話すのに少し慣れた。'; } },
                { label: '断る', effect: L => { add(L, 'heart', 1); return 'ほかの子が引き受けてくれた。'; } },
            ],
        },
        // ---- 10 代 ----
        { id: 'rival', when: L => L.flags.student && L.age >= 13 && L.age <= 18, run: L => { add(L, 'int', 4); add(L, 'hp', 2); return '負けたくない相手ができた。気がつくと前よりがんばっていた。'; } },
        {
            id: 'relay', title: '体育祭', when: L => L.age >= 13 && L.age <= 17,
            text: L => 'クラス対抗リレーのアンカーを頼まれた。',
            choices: [
                { label: '引き受ける', odds: L => oddsOf(L.stats.hp, -20, 20, 60), effect: L => { if (L.stats.hp + rand(-20, 20) >= 60) { add(L, 'charm', 6); add(L, 'heart', 6); return '最後の直線で一人抜いた。クラスのみんなにもみくちゃにされた。'; } add(L, 'heart', -4); add(L, 'charm', 2); return '抜かれてしまった。それでも、みんなが肩をたたいてくれた。'; } },
                { label: '朝練をしてから挑む', odds: L => oddsOf(L.stats.hp + 3, -5, 25, 60), enabled: L => L.origin && L.origin.trait === 'hard', need: 'がんばり屋だと選べる', effect: L => { add(L, 'hp', 3); if (L.stats.hp + rand(-5, 25) >= 60) { add(L, 'charm', 7); add(L, 'heart', 7); return '毎朝走りこんだ成果が出た。ゴールテープを一番で切った。'; } add(L, 'heart', -2); return '惜しくも抜かれた。それでも、やりきった気持ちが残った。'; } },
                { label: '足の速い子に任せる', effect: L => { add(L, 'heart', 1); return '応援席から声をからして応援した。'; } },
            ],
        },
        { id: 'first_pay', when: L => L.flags.student && (L.alloc.parttime || 0) > 0, run: L => { add(L, 'heart', 4); add(L, 'skill', 2); return 'アルバイトで初めての給料をもらった。働いて得たお金は重みがちがう。'; } },
        // ---- 大人になって ----
        {
            id: 'move_city', title: '住む場所', when: L => L.age >= 22 && L.age <= 35 && !L.flags.student,
            text: L => '都会で暮らしてみたい気持ちが、ふくらんできた。',
            choices: [
                { label: '都会に引っ越す', effect: L => { moveTown(L); mile(L, L.age, '都会に引っ越した'); return '人の多さに驚きながら、新しい暮らしをはじめた。'; } },
                { label: '地元に残る', effect: L => { parents(L).forEach(p => bond(p, 8)); add(L, 'heart', 3); return '見なれた町で、家族の近くで暮らしていくことにした。'; } },
            ],
        },
        {
            id: 'friend_wedding', when: L => L.age >= 24 && L.age <= 38 && friends(L).some(p => p.bond >= 50),
            run: L => { const f = pick(friends(L).filter(p => p.bond >= 50)); bond(f, 6); add(L, 'heart', 4); add(L, 'charm', 2); return `${f.name}の結婚式でスピーチをした。声がふるえたけれど、心をこめて話せた。`; },
        },
        {
            id: 'license', title: '資格の勉強', when: L => L.age >= 19 && L.age <= 40 && !L.flags.student,
            text: L => '仕事に役立つ資格を取ろうか迷っている。',
            choices: [
                { label: '挑戦する', odds: L => oddsOf(L.stats.int + examBonus(L), 0, 40, 65), effect: L => { add(L, 'money', -10); if (L.stats.int + examBonus(L) + rand(0, 40) >= 65) { add(L, 'skill', 8); add(L, 'heart', 5); mile(L, L.age, '資格を取った'); return '合格した。夜に机に向かった日々が報われた。'; } add(L, 'int', 3); add(L, 'heart', -4); return '一点届かず不合格だった。勉強したことは無駄にならない、と思うことにした。'; } },
                { label: '今はやめておく', effect: L => { return 'もう少し落ち着いてから考えることにした。'; } },
            ],
        },
        {
            id: 'big_task', repeat: true, cool: 7, title: '大きな仕事', when: L => L.job && L.age >= 24 && L.age <= 58,
            text: L => '大事な仕事の責任者を任されそうだ。',
            choices: [
                { label: '引き受ける', odds: () => 0.6, effect: L => { add(L, 'skill', 6); add(L, 'hp', -6); add(L, 'money', 60); if (chance(0.6)) { add(L, 'heart', 6); return 'やりきった。打ち上げでみんなと乾杯した。'; } add(L, 'heart', -6); return '思うようにいかず、苦い結果に終わった。それでも学んだことは多い。'; } },
                { label: '仲間に任せて支える', enabled: L => L.stats.charm >= 60, need: '魅力 60 から', effect: L => { add(L, 'skill', 4); add(L, 'heart', 5); add(L, 'money', 40); return '若い仲間に前に立ってもらい、後ろから支えた。チームがひとまわり大きくなった。'; } },
                { label: '今回は断る', effect: L => { add(L, 'heart', 2); return '自分のペースを守ることにした。'; } },
            ],
        },
        { id: 'boss', repeat: true, cool: 10, weight: 0.6, when: L => L.job && ['office', 'care', 'research'].includes(L.job.id) && L.age <= 60, run: L => { add(L, 'heart', -6); add(L, 'hp', -2); return '理不尽なことを言う上司に、しばらく悩まされた。'; } },
        { id: 'colleague', when: L => L.job && L.age >= 23 && L.age <= 50, run: L => { meet(L); add(L, 'heart', 3); return '気の合う同僚ができて、昼休みが楽しみになった。'; } },
        {
            id: 'house', title: '家を買う', when: L => L.age >= 30 && L.age <= 55 && L.money >= 800 && !L.flags.house,
            text: L => '気になる家を見つけた。思いきって買おうか。',
            choices: [
                { label: '買う', effect: L => { add(L, 'money', -800); add(L, 'heart', 10); L.flags.house = true; mile(L, L.age, '家を買った'); return '自分の家の鍵を受け取った。毎年の家賃がかからなくなる。'; } },
                { label: '借りたまま暮らす', effect: L => { add(L, 'heart', 1); return '身軽なままでいることにした。'; } },
            ],
        },
        // ---- 40〜60 代 ----
        {
            id: 'reskill', title: '学び直し', when: L => L.job && L.age >= 38 && L.age <= 56,
            text: L => '若い人たちの新しいやり方に、ついていけないと感じることが増えた。',
            choices: [
                { label: '学び直す', effect: L => { add(L, 'money', -30); add(L, 'int', 5); add(L, 'skill', 5); add(L, 'heart', 2); return '週末に講座に通った。新しいことを知るのは、やはり楽しい。'; } },
                { label: '慣れたやり方を貫く', effect: L => { add(L, 'heart', 1); add(L, 'skill', -2); return '長年のやり方には、それなりの良さがある。'; } },
            ],
        },
        { id: 'midlife', when: L => L.age >= 40 && L.age <= 50, run: L => { add(L, 'heart', 2); add(L, 'int', 1); return '人生の折り返しを過ぎたと、ふと感じた。これからの時間の使い方を考えた。'; } },
        {
            id: 'child_rebel', title: '子どもとの衝突', when: L => children(L).some(c => c.age >= 13 && c.age <= 17),
            text: L => { const c = children(L).find(c => c.age >= 13 && c.age <= 17); L.flags.rebel = c.id; return `${c.name}が「放っておいて」と部屋にこもるようになった。`; },
            choices: [
                { label: 'じっくり向き合う', effect: L => { const c = L.people.find(p => p.id === L.flags.rebel); bond(c, 10); add(L, 'heart', -2); return `何度もぶつかったけれど、${c.name}はやがて本音を話してくれた。`; } },
                { label: '笑って受け止める', enabled: L => L.origin && L.origin.trait === 'calm', need: 'のんびり屋だと選べる', effect: L => { const c = L.people.find(p => p.id === L.flags.rebel); bond(c, 8); add(L, 'heart', 2); return `どんな言葉にも笑って返していたら、${c.name}もつられて笑った。`; } },
                { label: 'そっと見守る', effect: L => { const c = L.people.find(p => p.id === L.flags.rebel); bond(c, -4); add(L, 'heart', 1); return `距離を置いて見守った。${c.name}は自分なりに答えを探しているようだった。`; } },
            ],
        },
        { id: 'child_grad', repeat: true, cool: 3, when: L => children(L).some(c => c.age >= 18 && c.age <= 22), run: L => { const c = children(L).find(c => c.age >= 18 && c.age <= 22); bond(c, 4); add(L, 'heart', 6); return `${c.name}の卒業式。大きくなった背中に、目がうるんだ。`; } },
        {
            id: 'parent_care', title: '親の介護', when: L => parents(L).some(p => p.age >= 76),
            text: L => { const p = parents(L).find(p => p.age >= 76); L.flags.careFor = p.id; return `${p.name}が、ひとりで暮らすのが難しくなってきた。`; },
            choices: [
                { label: '自分で支える', effect: L => { const p = L.people.find(q => q.id === L.flags.careFor); add(L, 'money', -80); add(L, 'hp', -5); bond(p, 15); add(L, 'heart', 3); return `${p.name}の家に通う日々がはじまった。昔話をたくさん聞いた。`; } },
                { label: 'きょうだいと分け合う', enabled: L => siblings(L).length > 0, need: 'きょうだいがいると選べる', effect: L => { const p = L.people.find(q => q.id === L.flags.careFor); add(L, 'money', -40); add(L, 'hp', -2); bond(p, 10); siblings(L).forEach(q => bond(q, 6)); return `${siblings(L)[0].name}と交代で${p.name}を支えることにした。話す機会も増えた。`; } },
                { label: '施設に頼る', effect: L => { const p = L.people.find(q => q.id === L.flags.careFor); add(L, 'money', -200); bond(p, 2); add(L, 'heart', -2); return `${p.name}は施設で穏やかに暮らしている。休みの日には顔を見に行く。`; } },
            ],
        },
        { id: 'old_friend', repeat: true, cool: 10, weight: 0.6, when: L => L.age >= 40 && friends(L).length > 0, run: L => { const f = friends(L).sort((a, b) => b.bond - a.bond)[0]; bond(f, 6); add(L, 'heart', 4); return `久しぶりに${f.name}から電話があり、つい長話をした。`; } },
        {
            id: 'health', title: '体のこと', when: L => L.age >= 35 && L.age <= 60,
            text: L => '階段で息が切れるようになってきた。',
            choices: [
                { label: '運動をはじめる', effect: L => { add(L, 'hp', 7); add(L, 'heart', 2); return '朝のジョギングを続けている。体が軽くなってきた。'; } },
                { label: '気にしない', effect: L => { add(L, 'hp', -2); return '年のせいだと思うことにした。'; } },
            ],
        },
        // ---- 退職後 ----
        {
            id: 'volunteer', title: '地域の活動', when: L => L.flags.retired,
            text: L => '近所の人から、地域の見守り活動に誘われた。',
            choices: [
                { label: '参加する', effect: L => { add(L, 'heart', 6); add(L, 'charm', 2); meet(L); return '子どもたちの登校を見守るのが日課になった。「おはよう」の声が増えた。'; } },
                { label: '遠慮しておく', effect: L => { add(L, 'heart', 1); return '自分の時間を大切にすることにした。'; } },
            ],
        },
        { id: 'grand_visit', repeat: true, cool: 3, when: L => living(L).some(p => p.rel === 'grandchild' && p.age >= 3), run: L => { const g = pick(living(L).filter(p => p.rel === 'grandchild' && p.age >= 3)); bond(g, 8); add(L, 'heart', 6); return `孫の${g.name}が遊びに来た。帰ったあとの家が、やけに広く感じた。`; } },
        { id: 'class_reunion', when: L => L.age >= 60 && L.age <= 75, run: L => { add(L, 'heart', 5); return '何十年ぶりかの同窓会。みんな年をとったけれど、笑い方は昔のままだった。'; } },
        { id: 'garden', when: L => L.flags.retired, run: L => { add(L, 'heart', 4); add(L, 'hp', 2); return 'ベランダで育てたトマトが、初めて赤く実った。'; } },
        {
            id: 'memoir', title: '思い出を残す', when: L => L.age >= 70,
            text: L => 'これまでの歩みを、書き残しておこうかと思い立った。',
            choices: [
                { label: '書いてみる', effect: L => { add(L, 'heart', 8); add(L, 'int', 2); mile(L, L.age, '自分の歩みを書き残した'); return '一冊のノートが思い出でいっぱいになった。読み返すと、いい人生だったと思える。'; } },
                { label: '胸にしまっておく', effect: L => { add(L, 'heart', 2); return '思い出は、自分の中にあればいい。'; } },
            ],
        },
        // ---- ふだんの出来事 ----
        { id: 'test', repeat: true, cool: 2, when: L => L.flags.student && L.age < 19 && L.stats.int >= 60, run: L => { add(L, 'heart', 5); return 'テストで学年でも上のほうの点を取った。'; } },
        { id: 'fail_test', repeat: true, cool: 2, when: L => L.flags.student && L.age < 19 && L.stats.int < 30, run: L => { add(L, 'heart', -3); add(L, 'int', 2); return 'テストの点がふるわず、居残りで勉強した。'; } },
        { id: 'festival', when: L => L.age >= 13 && L.age <= 18, run: L => { add(L, 'charm', 5); add(L, 'heart', 6); return '文化祭でみんなと出し物をやりきった。'; } },
        { id: 'lost', when: L => L.age >= 7 && L.age <= 11, run: L => { add(L, 'heart', 3); add(L, 'int', 2); return 'ひとりで電車に乗って、隣の町まで冒険した。'; } },
        { id: 'cold', repeat: true, cool: 3, when: L => L.stats.hp < 50, run: L => { add(L, 'hp', -5); return 'ひどい風邪をひいて、しばらく寝こんだ。'; } },
        { id: 'lucky', repeat: true, cool: 10, weight: 0.3, when: L => L.age >= 18, run: L => { const m = randInt(3, 30); add(L, 'money', m); add(L, 'heart', 3); return `くじで ${m}万円 が当たった。`; } },
        { id: 'kindness', repeat: true, cool: 8, weight: 0.4, when: L => true, run: L => { add(L, 'heart', 4); return '見知らぬ人の小さな親切に、一日あたたかい気持ちになった。'; } },
        {
            id: 'trip', repeat: true, cool: 4, weight: 0.6, title: '旅の誘い', when: L => L.age >= 18 && L.money >= 60,
            text: L => { const f = pick(friends(L).concat(partner(L) || []).filter(Boolean)); L.flags.tripWith = f ? f.id : null; return f ? `${f.name}から旅行に誘われた。` : 'ふと、遠くへ旅に出たくなった。'; },
            choices: [
                { label: '行く', effect: L => { L.flags.trips = (L.flags.trips || 0) + 1; add(L, 'money', -50); add(L, 'heart', 10); add(L, 'hp', 2); const f = L.people.find(p => p.id === L.flags.tripWith); if (f) bond(f, 10); return '海の見える町で、忘れられない数日を過ごした。'; } },
                { label: '一人で遠くの国へ', enabled: L => L.money >= 150 && L.stats.hp >= 50, need: 'お金 150万円・体力 50 から', effect: L => { add(L, 'money', -150); add(L, 'heart', 14); add(L, 'int', 4); add(L, 'charm', 3); L.flags.trips = (L.flags.trips || 0) + 1; mile(L, L.age, '一人で遠くの国を旅した'); return '言葉の通じない町を歩き回った。世界は思っていたより広かった。'; } },
                { label: 'やめておく', effect: L => { add(L, 'money', 0); return '今回は見送ることにした。'; } },
            ],
        },
        {
            id: 'promotion', repeat: true, cool: 3, when: L => L.job && ['office', 'research', 'care', 'civil', 'teacher', 'cook'].includes(L.job.id) && (L.job.bonus || 0) < 0.6 && L.stats.skill >= 50 + (L.job.bonus || 0) * 60 && L.age >= 28,
            run: L => { L.job.bonus = (L.job.bonus || 0) + 0.2; add(L, 'heart', 6); if (!L.flags.promoted) { L.flags.promoted = true; mile(L, L.age, '昇進した'); } return '仕事ぶりが認められて昇進した。'; },
        },
        { id: 'shop_boom', repeat: true, cool: 3, when: L => L.job && L.job.id === 'shop' && L.stats.skill >= 45, run: L => { L.job.bonus = (L.job.bonus || 0) + 0.25; add(L, 'heart', 6); return '店の評判が口コミで広まり、常連さんが増えた。'; } },
        {
            id: 'artist_hit', when: L => L.job && L.job.id === 'artist' && L.stats.skill >= 50, weight: 2,
            run: L => { L.job.bonus = (L.job.bonus || 0) + 1; add(L, 'heart', 15); add(L, 'charm', 8); mile(L, L.age, '作品が多くの人に届いた'); return '作った作品が話題になり、たくさんの人に届いた。'; },
        },
        {
            id: 'job_offer', repeat: true, cool: 7, weight: 0.6, title: '転職の誘い', when: L => L.job && L.age >= 26 && L.age <= 55,
            text: L => { const ids = Object.keys(JOBS).filter(k => k !== L.job.id && !['research', 'teacher', 'founder'].includes(k)); L.flags.offer = pick(ids); return `知り合いから「${JOBS[L.flags.offer].name}をやってみないか」と声をかけられた。`; },
            choices: [
                { label: '新しい仕事に移る', effect: L => { setJob(L, L.flags.offer); add(L, 'skill', -10); add(L, 'heart', 4); mile(L, L.age, `${JOBS[L.job.id].name}に転職した`); return '新しい職場で、一からやり直すことにした。'; } },
                { label: '今の職場と条件を話し合う', enabled: L => L.stats.charm >= 55 && (L.job.bonus || 0) < 0.6, need: '魅力 55 から', effect: L => { L.job.bonus = (L.job.bonus || 0) + 0.1; add(L, 'heart', 2); return '誘いがあったことを伝えると、今の職場が待遇を上げてくれた。'; } },
                { label: '今の仕事を続ける', effect: L => { add(L, 'skill', 2); return '今の仕事をもう少し極めることにした。'; } },
            ],
        },
        {
            id: 'sick', repeat: true, cool: 2, title: '体の不調', when: L => L.age >= 40 && L.stats.hp < 45,
            text: L => '健康診断で、気になる結果が出た。',
            choices: [
                { label: '治療に専念する', effect: L => { add(L, 'money', -120); add(L, 'hp', 15); add(L, 'heart', -2); return 'しばらく仕事を休んで治療した。体が軽くなった。'; } },
                { label: '友だちの紹介で名医に診てもらう', enabled: L => friends(L).filter(p => p.bond >= 60).length >= 2, need: '仲のよい友だち 2 人から', effect: L => { add(L, 'money', -40); add(L, 'hp', 18); return '友だちが腕のいい医者を紹介してくれた。早く見つかってよかった。'; } },
                { label: '様子を見る', effect: L => { add(L, 'hp', -10); return '忙しさにかまけて、そのままにしてしまった。'; } },
            ],
        },
        {
            id: 'pet', title: '小さな出会い', when: L => L.age >= 8 && !L.pet,
            text: L => '雨の日、軒下で震えている子猫を見つけた。',
            choices: [
                { label: '家に連れて帰る', effect: L => { L.pet = true; add(L, 'heart', 10); mile(L, L.age, '猫を家族に迎えた'); return '「モモ」と名前をつけた。家がにぎやかになった。'; } },
                { label: '近くの保護施設に届ける', effect: L => { add(L, 'heart', 2); return 'やさしい人にもらわれていったと聞いた。'; } },
            ],
        },
        {
            id: 'fight', repeat: true, cool: 6, weight: 0.6, title: 'すれ違い', when: L => friends(L).some(p => p.bond >= 40),
            text: L => { const f = pick(friends(L).filter(p => p.bond >= 40)); L.flags.fightWith = f.id; return `ささいなことで${f.name}と言い合いになった。`; },
            choices: [
                { label: '先に謝る', effect: L => { const f = L.people.find(p => p.id === L.flags.fightWith); bond(f, 10); add(L, 'heart', -1); return `${f.name}も「ごめん」と言って、前より仲よくなった。`; } },
                { label: '笑い話にして水に流す', enabled: L => L.stats.charm >= 60, need: '魅力 60 から', effect: L => { const f = L.people.find(p => p.id === L.flags.fightWith); bond(f, 12); add(L, 'heart', 2); return `冗談まじりに話すと、${f.name}も吹き出した。もういつも通りだ。`; } },
                { label: '時間を置く', effect: L => { const f = L.people.find(p => p.id === L.flags.fightWith); bond(f, -14); return `${f.name}とは、しばらく気まずいままだった。`; } },
            ],
        },
        {
            id: 'help', repeat: true, cool: 8, weight: 0.5, title: '友だちの頼み', when: L => L.age >= 20 && friends(L).length > 0,
            text: L => { const f = pick(friends(L)); L.flags.helpWith = f.id; return `${f.name}が困った顔で「少しお金を貸してほしい」と言ってきた。`; },
            choices: [
                { label: 'お金を貸す', enabled: L => L.money >= 50, need: 'お金 50万円 から', effect: L => { const f = L.people.find(p => p.id === L.flags.helpWith); add(L, 'money', -50); bond(f, 15); return chance(0.6) ? (add(L, 'money', 50), `${f.name}は一年後、きちんと返しに来た。`) : `${f.name}は何度もお礼を言っていた。`; } },
                { label: '仕事を紹介する', enabled: L => L.job && L.stats.skill >= 50, need: '仕事の腕 50 から', effect: L => { const f = L.people.find(p => p.id === L.flags.helpWith); bond(f, 15); add(L, 'heart', 3); return `${f.name}に仕事を紹介した。半年後、うれしそうに近況を知らせてくれた。`; } },
                { label: '話を聞くだけにする', effect: L => { const f = L.people.find(p => p.id === L.flags.helpWith); bond(f, 4); return `${f.name}の話を夜遅くまで聞いた。`; } },
            ],
        },
        {
            id: 'moveaway', repeat: true, cool: 6, weight: 0.5, when: L => friends(L).some(p => p.bond < 40),
            run: L => { const f = pick(friends(L).filter(p => p.bond < 40)); f.gone = true; if (L.focus === f.id) L.focus = null; return `${f.name}が遠くの町へ引っ越していった。`; },
        },
        {
            id: 'reunion', when: L => L.age >= 30 && L.age <= 60 && L.people.some(p => p.gone && p.alive),
            run: L => { const f = pick(L.people.filter(p => p.gone && p.alive)); f.gone = false; f.bond = Math.max(f.bond, 40); add(L, 'heart', 6); return `同窓会で${f.name}と再会した。また連絡を取り合うようになった。`; },
        },
        {
            id: 'invest', repeat: true, cool: 6, weight: 0.4, title: 'お金の使い道', when: L => L.age >= 25 && L.money >= 300,
            text: L => 'たまったお金を、増やしてみようかと考えた。',
            choices: [
                { label: '思いきって投資する', odds: () => 0.55, effect: L => { const v = Math.round(L.money * 0.3); if (chance(0.55)) { add(L, 'money', v); add(L, 'heart', 4); return `うまくいって ${v}万円 増えた。`; } add(L, 'money', -v); add(L, 'heart', -6); return `相場が崩れ、${v}万円 減ってしまった。`; } },
                { label: 'よく調べてから投資する', odds: () => 0.8, enabled: L => L.stats.int >= 70, need: '知力 70 から', effect: L => { const v = Math.round(L.money * 0.2); if (chance(0.8)) { add(L, 'money', v); add(L, 'heart', 3); return `しっかり調べたかいがあって、${v}万円 増えた。`; } add(L, 'money', -Math.round(v / 2)); return `読みが外れ、${Math.round(v / 2)}万円 減った。傷は浅くすんだ。`; } },
                { label: 'こつこつ貯める', effect: L => { add(L, 'heart', 1); return '堅実がいちばん、と思うことにした。'; } },
            ],
        },
        { id: 'burnout', repeat: true, cool: 2, when: L => (L.alloc.work || 0) >= 4 && L.stats.hp < 40, run: L => { add(L, 'hp', -6); add(L, 'heart', -10); return '働きすぎて、朝ベッドから起き上がれない日が続いた。'; } },
        { id: 'hobby_find', when: L => L.age >= 30, run: L => { add(L, 'heart', 8); return pick(['陶芸', '登山', '家庭菜園', '写真', '楽器']) + 'という新しい楽しみを見つけた。'; } },
        { id: 'walk', repeat: true, cool: 4, when: L => L.flags.retired, run: L => { add(L, 'hp', 3); add(L, 'heart', 3); return '朝の散歩が日課になった。季節の移ろいがよく分かる。'; } },
        { id: 'pet_bye', when: L => L.pet && L.age >= 25 && L.flags.petBye !== true, run: L => { L.pet = false; L.flags.petBye = true; add(L, 'heart', -10); mile(L, L.age, '猫のモモを見送った'); return '長い時間を一緒に過ごしたモモが、眠るように旅立った。'; } },
    ];

    function crush(L) { return friends(L).filter(p => p.romance).sort((a, b) => b.bond - a.bond)[0]; }
    function setJob(L, id) {
        L.job = { id, bonus: 0 }; L.flags.student = false;
        L.jobsHad = [...new Set([...(L.jobsHad || []), id])];
    }
    // 仕事に就く。学生なら卒業する
    function takeJob(L, id) {
        const job = JOBS[id], was = L.job;
        if (L.flags.student && L.flags.school === '大学生') L.flags.degree = true;
        if (job.cost) add(L, 'money', -job.cost);
        if (was && was.id !== id) add(L, 'skill', -10);
        setJob(L, id); L.flags.gradAge = 0;
        mile(L, L.age, job.done); add(L, 'heart', 5);
        return job.done + '。新しい毎日がはじまる。';
    }
    const examBonus = (L) => perk(L, 'mind3') ? 8 : 0;
    const loveBonus = (L) => perk(L, 'bond3') ? 8 : 0;
    const confessOdds = (L, p, bonus) => oddsOf((p.bond + L.stats.charm) / 2 + bonus + loveBonus(L), -15, 20, 52);
    const proposeOdds = (L) => { const p = partner(L); return oddsOf((p.bond + L.stats.charm) / 2 + loveBonus(L), -10, 25, 50); };
    const uniOdds = (L, bonus) => oddsOf(L.stats.int + (L.flags.topHigh ? 10 : 0) + bonus + examBonus(L), 0, 30, 78);
    function tryConfess(L, p, bonus) {
        if ((p.bond + L.stats.charm) / 2 + bonus + loveBonus(L) + rand(-15, 20) >= 52) {
            p.rel = 'partner'; p.since = L.age; bond(p, 10); add(L, 'heart', 12);
            mile(L, L.age, `${p.name}と付き合いはじめた`);
            return `${p.name}は少し驚いて、それから笑ってうなずいた。`;
        }
        bond(p, -15); p.romance = false; add(L, 'heart', -10);
        return `${p.name}は困った顔で首を横に振った。それでも、伝えてよかったと思う。`;
    }
    function tryPropose(L) {
        const p = partner(L); L.flags.proposeYear = L.age;
        if ((p.bond + L.stats.charm) / 2 + loveBonus(L) + rand(-10, 25) >= 50) {
            p.rel = 'spouse'; add(L, 'heart', 15); mile(L, L.age, `${p.name}と結婚した`);
            return `${p.name}は涙ぐみながら「はい」と言った。`;
        }
        bond(p, -8); add(L, 'heart', -6);
        return '「もう少し待ってほしい」と言われた。';
    }
    function moveTown(L) { add(L, 'money', -40); add(L, 'charm', 4); friends(L).filter(p => p.bond < 50).forEach(p => { p.gone = true; if (L.focus === p.id) L.focus = null; }); meet(L); }
    function retire(L) { L.job = null; L.flags.retired = true; add(L, 'heart', 6); mile(L, L.age, '仕事を退職した'); return '長い間おつかれさまでした。職場の仲間が花束をくれた。'; }
    function uniExam(L, bonus) {
        if (L.stats.int + (L.flags.topHigh ? 10 : 0) + bonus + examBonus(L) + rand(0, 30) >= 78) {
            L.flags.school = '大学生'; L.flags.gradAge = L.age + 4; L.flags.ronin = 0;
            add(L, 'heart', 8); mile(L, L.age, '大学に入学した');
            return '合格した。新しい街での一人暮らしがはじまる。';
        }
        if (bonus > 0) { L.flags.student = false; L.flags.ronin = 0; add(L, 'heart', -8); setJob(L, 'office'); mile(L, L.age, '会社に就職した'); return '今年も届かなかった。気持ちを切りかえて、働きはじめることにした。'; }
        L.flags.school = '浪人生'; L.flags.ronin = L.age + 1; add(L, 'heart', -8);
        return '不合格だった。もう一年、勉強を続けることにした。';
    }

    // ---- 自分から動く（1 年に 1 つ）----
    // 選択肢の effect が null を返したときは、動かなかったことにする
    const CANCEL = { label: 'やめておく', effect: () => null };
    const LESSONS = [
        { label: '料理教室', cost: 30, run: L => { add(L, 'skill', 3); add(L, 'heart', 3); }, text: '包丁さばきが少し様になってきた。' },
        { label: 'スポーツジム', cost: 40, run: L => { add(L, 'hp', 8); }, text: '汗を流す習慣がついた。体が軽い。' },
        { label: '英会話', cost: 40, run: L => { add(L, 'int', 4); add(L, 'charm', 3); }, text: '片言でも、話が通じるとうれしい。' },
        { label: '楽器', cost: 30, run: L => { add(L, 'heart', 5); add(L, 'charm', 2); }, text: '一曲弾けるようになった。' },
    ];
    const ACTIONS = [
        {
            id: 'a_confess', label: '想いを伝える', title: '想いを伝える',
            when: L => L.age >= 15 && L.age <= 60 && !partner(L) && friends(L).some(p => p.romance && p.bond >= 35),
            text: L => `${crush(L).name}に、気持ちを伝えようか。きずなは ${Math.round(crush(L).bond)}。`,
            choices: [
                { label: '伝える', odds: L => confessOdds(L, crush(L), 0), effect: L => { L.flags.confessYear = L.age; return tryConfess(L, crush(L), 0); } },
                CANCEL,
            ],
        },
        {
            id: 'a_propose', label: '結婚を申し込む', title: '結婚を申し込む',
            when: L => { const p = partner(L); return L.challenge !== 'alone' && p && p.rel === 'partner' && L.age >= 20; },
            text: L => `${partner(L).name}に、結婚を申し込もうか。きずなは ${Math.round(partner(L).bond)}。`,
            choices: [{ label: '申し込む', odds: L => proposeOdds(L), effect: L => tryPropose(L) }, CANCEL],
        },
        {
            id: 'a_breakup', label: '別れを告げる', title: '別れを告げる',
            when: L => { const p = partner(L); return p && p.rel === 'partner'; },
            text: L => `${partner(L).name}との関係を、終わりにしようか。`,
            choices: [
                { label: '別れる', effect: L => { const p = partner(L); p.rel = 'friend'; p.romance = false; p.bond = 25; add(L, 'heart', -8); mile(L, L.age, `${p.name}と別れた`); return `${p.name}と話し合って、別々の道を歩くことにした。`; } },
                CANCEL,
            ],
        },
        {
            id: 'a_baby', label: '子どもを迎える', title: '子どもを迎える',
            when: L => { const s = partner(L); return s && s.rel === 'spouse' && L.age >= 22 && L.age <= 45 && children(L).length < 4; },
            text: L => `${partner(L).name}と、家族を増やすことを話し合う。子ども 1 人で、毎年 ${childCost(L)}万円 ほどかかる。`,
            choices: [{ label: '迎える', effect: L => newChild(L) }, CANCEL],
        },
        {
            id: 'a_job', label: '仕事を変える', title: '仕事を変える',
            when: L => L.job && !L.flags.retired && L.age <= 62,
            text: L => `いまは${JOBS[L.job.id].name}。別の仕事に移ると、仕事の腕が少し下がる。`,
            choices: L => [...jobChoices(L.job.id), CANCEL],
        },
        {
            id: 'a_find', label: '仕事を探す', title: '仕事を探す',
            when: L => !L.job && !L.flags.student && !L.flags.retired && L.age >= 18 && L.age < 65,
            text: L => 'どんな仕事に就こう。',
            choices: L => [...jobChoices(null), CANCEL],
        },
        {
            id: 'a_quit', label: '仕事を辞める', title: '仕事を辞める',
            when: L => L.job && !L.flags.retired && L.age < 55,
            text: L => '仕事を辞めて、少し立ち止まろうか。収入はなくなる。',
            choices: [{ label: '辞める', effect: L => { mile(L, L.age, `${JOBS[L.job.id].name}を辞めた`); L.job = null; L.flags.side = false; add(L, 'heart', 4); return '職場に別れを告げた。次の道は、ゆっくり探そう。'; } }, CANCEL],
        },
        {
            id: 'a_retire', label: '退職する', title: '退職する',
            when: L => L.job && !L.flags.retired && L.age >= 55,
            text: L => '長く続けた仕事から、身を引こうか。',
            choices: [{ label: '退職する', effect: L => retire(L) }, CANCEL],
        },
        {
            id: 'a_univ', label: '大学に入り直す', title: '大学に入り直す',
            when: L => !L.flags.student && !L.flags.retired && !L.flags.degree && L.age >= 20 && L.age <= 50,
            text: L => '大学で学び直そうか。4 年間は仕事を離れ、学費に 400万円 かかる。',
            choices: [
                { label: '入り直す', enabled: L => L.money >= 400 && L.stats.int >= 45, need: 'お金 400万円・知力 45 から', effect: L => { add(L, 'money', -400); L.job = null; L.flags.side = false; L.flags.student = true; L.flags.school = '大学生'; L.flags.gradAge = L.age + 4; L.flags.reentered = true; add(L, 'heart', 6); mile(L, L.age, '大学に入り直した'); return 'ひとまわり年下の同級生にまじって、講義を受ける日々がはじまった。'; } },
                CANCEL,
            ],
        },
        {
            id: 'a_side', label: '副業をはじめる', title: '副業',
            when: L => L.job && !L.flags.side && !L.flags.retired,
            text: L => '仕事のほかに、副業をはじめようか。時間の割り振りに「副業」が増える。',
            choices: [{ label: 'はじめる', effect: L => { L.flags.side = true; mile(L, L.age, '副業をはじめた'); return '週末に、小さな副業をはじめた。'; } }, CANCEL],
        },
        {
            id: 'a_side_stop', label: '副業をやめる', title: '副業',
            when: L => L.job && L.flags.side,
            text: L => '副業をやめて、時間にゆとりを持とうか。',
            choices: [{ label: 'やめる', effect: L => { L.flags.side = false; return '副業をたたんだ。週末が戻ってきた。'; } }, CANCEL],
        },
        {
            id: 'a_lesson', label: '習いごとをする', title: '習いごと',
            when: L => L.age >= 8,
            text: L => L.age < 18 ? '習いごとをはじめようか。お金は家族が出してくれる。' : '習いごとをはじめようか。',
            choices: L => [...LESSONS.map(x => {
                const cost = L.age < 18 ? 0 : x.cost;
                return { label: x.label + (cost ? ` ${cost}万円` : ''), enabled: L2 => L2.money >= cost, need: `お金 ${cost}万円 から`, effect: L2 => { add(L2, 'money', -cost); x.run(L2); return `${x.label}に通いはじめた。${x.text}`; } };
            }), CANCEL],
        },
        {
            id: 'a_move', label: '引っ越す', title: '引っ越す',
            when: L => L.age >= 20 && !L.flags.student,
            text: L => '新しい町に引っ越そうか。あまり親しくない友だちとは離れてしまう。',
            choices: [{ label: '引っ越す', enabled: L => L.money >= 40, need: 'お金 40万円 から', effect: L => { moveTown(L); mile(L, L.age, '新しい町に引っ越した'); return '新しい町で、新しい暮らしがはじまった。'; } }, CANCEL],
        },
        {
            id: 'a_trip', label: '旅に出る', title: '旅に出る',
            when: L => L.age >= 16,
            text: L => 'しばらく旅に出ようか。',
            choices: [
                { label: '近くの温泉へ 30万円', enabled: L => L.money >= 30, need: 'お金 30万円 から', effect: L => { add(L, 'money', -30); add(L, 'heart', 6); add(L, 'hp', 3); L.flags.trips = (L.flags.trips || 0) + 1; return '湯けむりの町で、のんびり過ごした。'; } },
                { label: '遠くの国へ 150万円', enabled: L => L.money >= 150, need: 'お金 150万円 から', effect: L => { add(L, 'money', -150); add(L, 'heart', 12); add(L, 'int', 3); add(L, 'charm', 3); L.flags.trips = (L.flags.trips || 0) + 1; return '見たことのない景色に、何度も足を止めた。'; } },
                CANCEL,
            ],
        },
        {
            id: 'a_parents', label: '親孝行をする', title: '親孝行',
            when: L => L.age >= 20 && parents(L).length > 0,
            text: L => '両親に、何かしてあげたい。',
            choices: [
                { label: '食事に招く 20万円', enabled: L => L.money >= 20, need: 'お金 20万円 から', effect: L => { add(L, 'money', -20); parents(L).forEach(p => bond(p, 10)); add(L, 'heart', 4); return 'ふだんは言えない「ありがとう」を伝えられた。'; } },
                CANCEL,
            ],
        },
        {
            id: 'a_house', label: '家を買う', title: '家を買う',
            when: L => L.age >= 25 && !L.flags.house && !L.flags.student,
            text: L => '家を買おうか。800万円 かかるが、毎年の家賃がいらなくなる。',
            choices: [{ label: '買う', enabled: L => L.money >= 800, need: 'お金 800万円 から', effect: L => { add(L, 'money', -800); add(L, 'heart', 10); L.flags.house = true; mile(L, L.age, '家を買った'); return '自分の家の鍵を受け取った。'; } }, CANCEL],
        },
    ];
    const actionsFor = (L) => ACTIONS.filter(a => safe(() => a.when(L)));
    const choicesOf = (e, L) => typeof e.choices === 'function' ? e.choices(L) : e.choices;
    function newChild(L) {
        L.flags.babyAsk = L.age;
        const c = addPerson(L, { name: pick(CHILD_NAMES.filter(n => !L.people.some(p => p.name === n))) || 'ミライ', rel: 'child', bond: 70, age: 0 });
        add(L, 'heart', 14);
        mile(L, L.age, `子どもの${c.name}が生まれた`);
        return `${c.name}が生まれた。小さな手が指をぎゅっとにぎった。`;
    }

    // 図鑑に出す出来事の名前（題のない出来事のぶん）
    const EVENT_NAMES = {
        middle: '中学校へ', retire70: '仕事の区切り', parent_death: '親との別れ', spouse_death: '連れ合いとの別れ', breakup: '別れ',
        child_school: '子どもの入学', child_leave: '子どもの独り立ち', grandchild: '孫の誕生', encounter: '出会い', test: 'よい点',
        fail_test: '居残り', festival: '文化祭', lost: 'ひとりの冒険', cold: 'ひどい風邪', lucky: 'くじ', kindness: '小さな親切',
        promotion: '昇進', shop_boom: '店の評判', artist_hit: '作品が届く', moveaway: '友だちの引っ越し', reunion: '再会',
        burnout: '働きすぎ', hobby_find: '新しい楽しみ', walk: '朝の散歩', pet_bye: 'モモとの別れ', home_gift: '家族からの贈り物',
        home_help: '家の手伝い', sib_wedding: 'きょうだいの結婚', bike: '自転車', summer: '夏休み', rival: 'ライバル', first_pay: '初めての給料',
        friend_wedding: '友だちの結婚式', boss: '上司の悩み', colleague: '気の合う同僚', midlife: '人生の折り返し', child_grad: '子どもの卒業',
        old_friend: '古い友だちの電話', grand_visit: '孫が来る', class_reunion: '同窓会', garden: 'ベランダの実り',
    };
    const eventName = (e) => e.title || EVENT_NAMES[e.id] || e.id;

    // 年が明けたときの出来事を選ぶ
    function pickEvent(L) {
        L.seen = L.seen || {};
        const ok = (e) => (e.repeat || !L.done[e.id]) && safe(() => e.when(L));
        const fixed = EVENTS.filter(e => e.fixed && ok(e));
        if (fixed.length) return fixed[0];
        if (!chance(0.6)) return null;
        const rested = (e) => !(e.id in L.seen) || L.age - L.seen[e.id] >= (e.cool ?? 5);
        const pool = EVENTS.filter(e => !e.fixed && rested(e) && ok(e));
        if (!pool.length) return null;
        const total = pool.reduce((s, e) => s + (e.weight || 1), 0);
        let r = Math.random() * total;
        let chosen = pool[pool.length - 1];
        for (const e of pool) { r -= (e.weight || 1); if (r <= 0) { chosen = e; break; } }
        L.seen[chosen.id] = L.age;
        return chosen;
    }
    function safe(fn) { try { return fn(); } catch (err) { console.error(err); return false; } }
    const findEvent = (id) => EVENTS.find(e => e.id === id);

    // 人生のまとめ: 称号
    const TITLES = [
        { id: 'family', name: '家族に囲まれた人生', test: L => L.people.some(p => p.rel === 'spouse') && L.people.some(p => p.rel === 'child') },
        { id: 'loved', name: 'たくさんの人に愛された人生', test: L => L.people.filter(p => p.alive && p.bond >= 75).length >= 5 },
        { id: 'scholar', name: '学びつづけた人生', test: L => L.peak.int >= 88 },
        { id: 'master', name: '道を極めた人生', test: L => L.peak.skill >= 92 },
        { id: 'rich', name: '豊かな財を築いた人生', test: L => L.peak.money >= 5000 },
        { id: 'founder', name: '夢を形にした人生', test: L => (L.jobsHad || []).includes('founder') && L.peak.money >= 3000 },
        { id: 'long', name: '長く歩みつづけた人生', test: L => L.age >= 90 },
        { id: 'smile', name: '笑顔の多い人生', test: L => L.peak.years && L.peak.heartSum / L.peak.years >= 77 },
        { id: 'relearn', name: '何度でも学び直した人生', test: L => !!L.flags.reentered },
        { id: 'traveler', name: '旅を愛した人生', test: L => (L.flags.trips || 0) >= 5 },
        { id: 'sibling', name: 'きょうだいと支え合った人生', test: L => L.people.some(p => p.rel === 'sibling' && p.bond >= 85) },
        { id: 'many_jobs', name: 'いくつもの仕事を生きた人生', test: L => (L.jobsHad || []).length >= 4 },
        { id: 'free', name: '自分らしく歩んだ人生', test: () => false },
    ];
    function titleIds(L) {
        const t = TITLES.filter(x => safe(() => x.test(L))).map(x => x.id);
        return t.length ? t : ['free'];
    }
    function titles(L) {
        return titleIds(L).slice(0, 3).map(id => TITLES.find(x => x.id === id).name);
    }
    function trackPeak(L) {
        for (const k of Object.keys(L.stats)) L.peak[k] = Math.max(L.peak[k] || 0, L.stats[k]);
        L.peak.money = Math.max(L.peak.money || 0, L.money);
        // 心の平均を出すための合計
        L.peak.heartSum = (L.peak.heartSum || 0) + L.stats.heart;
        L.peak.years = (L.peak.years || 0) + 1;
    }

    return {
        STAT_LABELS, ACTS, JOBS, NAMES, HOMES, TRAITS, TITLES, ACTIONS, PERKS, CHALLENGES, forecast, actionLimit, challengeOf, challengeDone, actionsFor, choicesOf, eventName, titleIds, newLife, stage, points, acts, fixAlloc, used, applyYear, checkDeath,
        pickEvent, findEvent, titles, trackPeak, living, partner, relLabel, pick, EVENTS,
    };
})();
