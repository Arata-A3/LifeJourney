// 人生の計算（画面に依存しない部分）: 能力・時間の割り振り・人・出来事・寿命
'use strict';

const Life = (() => {
    const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
    const rand = (a, b) => a + Math.random() * (b - a);
    const randInt = (a, b) => Math.floor(rand(a, b + 1));
    const chance = (p) => Math.random() < p;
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
    };

    const JOBS = {
        office: { name: '会社員', rate: 100 },
        research: { name: '研究者', rate: 90 },
        craft: { name: '職人', rate: 80 },
        artist: { name: '表現の仕事', rate: 45 },
        shop: { name: '自分の店', rate: 75 },
        care: { name: '看護・介護の仕事', rate: 85 },
    };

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

    // ---- 人生をつくる ----
    let nextId = 1;
    function newLife(name) {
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
        };
        addPerson(L, { name: 'お母さん', rel: 'parent', bond: 75, age: momAge + 6 });
        addPerson(L, { name: 'お父さん', rel: 'parent', bond: 65, age: dadAge + 6 });
        // 生まれ: 家の暮らし向き・性格・きょうだい
        const home = pick(Object.keys(HOMES)), trait = pick(Object.keys(TRAITS));
        L.origin = { home, trait };
        for (const [k, v] of Object.entries({ ...HOMES[home].stats })) L.stats[k] = clamp(L.stats[k] + v);
        for (const [k, v] of Object.entries({ ...(TRAITS[trait].stats || {}) })) L.stats[k] = clamp(L.stats[k] + v);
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
        if (L.age < 13) return 4;
        if (L.age < 23) return 5;
        if (L.age < 65) return 6;
        if (L.age < 75) return 5;
        return 4;
    }
    function acts(L) {
        if (L.age < 13) return ['study', 'play', 'social', 'rest'];
        if (L.flags.student) return L.age >= 16 ? ['study', 'play', 'social', 'parttime', 'rest'] : ['study', 'play', 'social', 'rest'];
        const hasFamily = !!partner(L) || children(L).length > 0;
        if (L.flags.retired) return ['hobby', 'learn', 'social', ...(hasFamily ? ['family'] : []), 'rest'];
        return [L.job ? 'work' : 'parttime', 'learn', 'play', 'social', ...(hasFamily ? ['family'] : []), 'rest'];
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
    function applyYear(L) {
        const before = { ...L.stats, money: L.money };
        const a = L.alloc, child = L.age < 13, T = traitOf(L);
        const n = (k) => a[k] || 0;

        add(L, 'int', n('study') * (child ? 3 : 2.6) * (T.study || 1));
        add(L, 'heart', -n('study') * (child ? 0.3 : 0.6));
        add(L, 'heart', n('play') * (child ? 3 : 2.4));
        add(L, 'hp', n('play') * (child ? 1 : 0.3));
        add(L, 'charm', n('play') * 0.6);
        if (!child && L.age >= 18) add(L, 'money', -n('play') * 15);
        add(L, 'hp', n('rest') * 2.6);
        add(L, 'heart', n('rest') * 1);
        add(L, 'money', n('parttime') * (L.flags.student ? 25 : 45));
        add(L, 'skill', n('parttime') * 1);
        add(L, 'hp', -n('parttime') * 0.6);
        add(L, 'int', n('learn') * 2 * (T.study || 1));
        add(L, 'skill', n('learn') * 1);
        add(L, 'heart', n('hobby') * 3);
        add(L, 'charm', n('hobby') * 0.5);
        add(L, 'heart', n('family') * 1.5);
        add(L, 'charm', n('social') * 0.8);

        if (L.job) {
            const job = JOBS[L.job.id], w = n('work');
            const growth = L.job.id === 'craft' ? 3.4 : 2.4;
            add(L, 'skill', w * growth * (T.work || 1));
            if (L.job.id === 'research') add(L, 'int', w * 1);
            add(L, 'hp', -w * 1.2);
            add(L, 'heart', -w * (L.job.id === 'artist' || L.job.id === 'care' ? -0.3 : 0.6));
            let pay = w * job.rate * (0.55 + L.stats.skill / 130) * (1 + Math.min(0.6, L.job.bonus || 0));
            if (L.job.id === 'artist') pay *= rand(0.4, 1.8) * (1 + L.stats.skill / 60);
            add(L, 'money', pay);
        }

        // 人づきあい: 大切にする人に多く、ほかの友だちに少し
        const fr = living(L).filter(p => !['parent', 'sibling', 'child', 'grandchild'].includes(p.rel));
        const focus = living(L).find(p => p.id === L.focus);
        fr.forEach(p => bond(p, n('social') * (p === focus ? 0 : 2) - (p.rel === 'friend' ? 3 : 2)));
        if (focus) bond(focus, n('social') * (T.social || 7));
        living(L).filter(p => ['parent', 'sibling', 'child', 'grandchild', 'spouse', 'partner'].includes(p.rel))
            .forEach(p => bond(p, n('family') * 4 + (L.age < 18 && (p.rel === 'parent' || p.rel === 'sibling') ? 1 : -1)));
        for (let i = 0; i < n('social'); i++) {
            if (friends(L).length < 7 && chance(T.meet || 0.16)) meet(L);
        }

        // 年齢による変化
        if (L.age < 20) add(L, 'hp', 1.2);
        else if (L.age >= 75) add(L, 'hp', -2.6);
        else if (L.age >= 60) add(L, 'hp', -1.6);
        else if (L.age >= 40) add(L, 'hp', -0.8);
        add(L, 'heart', ((T.heartBase || 55) - L.stats.heart) * 0.06);
        const busy = n('study') + n('work') + n('parttime');
        if (busy >= 4 && n('rest') === 0 && L.age >= 13) {
            add(L, 'hp', -3); add(L, 'heart', -3);
            log(L, '休む間もなく走りつづけた一年だった。');
        }

        // お金: 暮らしにかかる分と、退職後の年金
        if (L.age >= 18 && !L.flags.student) {
            const cost = (L.flags.retired ? 140 : 160) + children(L).filter(c => c.age < 22).length * 50 + (L.pet ? 10 : 0) - (L.flags.house ? 30 : 0);
            // お金に困っている年は、暮らしを切りつめる
            add(L, 'money', -cost * (L.money < 0 ? 0.75 : 1));
            if (L.flags.retired) add(L, 'money', 140 + Math.min(80, L.stats.skill));
        } else {
            add(L, 'money', L.age < 13 ? 1 : 3);
        }
        if (L.money < 0) { add(L, 'heart', -5); log(L, 'お金のやりくりに苦しんだ。'); }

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
        if (L.age >= 60) p = Math.pow(L.age - 58, 2) / 3600 * (1.7 - hp / 100);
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
                { label: '入らずに自由に過ごす', effect: L => { add(L, 'heart', 3); return '放課後は自分の好きなように使うことにした。'; } },
            ],
        },
        {
            id: 'high', fixed: true, when: L => L.age === 15, title: '高校受験',
            text: L => `知力は ${Math.round(L.stats.int)}。どの高校を受けよう。`,
            choices: [
                {
                    label: '難しい進学校に挑む', effect: L => {
                        L.flags.school = '高校生';
                        if (L.stats.int + rand(0, 30) >= 70) { L.flags.topHigh = true; add(L, 'int', 5); add(L, 'heart', 6); mile(L, 15, '進学校に合格した'); return '合格した。掲示板の前で思わず声が出た。'; }
                        add(L, 'heart', -8); mile(L, 15, '地元の高校に進んだ'); return '届かなかった。悔しさを胸に、地元の高校へ進む。';
                    }
                },
                { label: '地元の高校へ進む', effect: L => { L.flags.school = '高校生'; add(L, 'heart', 4); mile(L, 15, '地元の高校に進んだ'); return '友だちと同じ高校に進んだ。'; } },
            ],
        },
        {
            id: 'after_high', fixed: true, when: L => L.age === 18, title: '高校卒業後の道',
            text: L => '高校を卒業する。この先、どの道を歩もう。',
            choices: [
                { label: '大学を受ける', effect: L => uniExam(L, 0) },
                { label: '専門学校で技を学ぶ', effect: L => { L.flags.school = '専門学校生'; L.flags.gradAge = 20; L.flags.vocational = true; add(L, 'skill', 6); mile(L, 18, '専門学校に入学した'); return '手を動かして学ぶ毎日がはじまった。'; } },
                { label: '就職して働く', effect: L => { L.flags.student = false; setJob(L, 'office'); mile(L, 18, '会社に就職した'); return '社会人になった。初めての給料で家族にごはんをごちそうした。'; } },
            ],
        },
        {
            id: 'ronin', fixed: true, when: L => L.flags.ronin && L.age === L.flags.ronin, title: 'もう一度、春',
            text: L => '一年間、受験のために勉強を続けてきた。もう一度挑戦する?',
            choices: [
                { label: 'もう一度受ける', effect: L => uniExam(L, 15) },
                { label: '働きはじめる', effect: L => { L.flags.student = false; L.flags.ronin = 0; setJob(L, 'office'); mile(L, L.age, '会社に就職した'); return '別の道で生きていくことに決めた。'; } },
            ],
        },
        {
            id: 'jobhunt', fixed: true, when: L => L.flags.student && L.flags.gradAge && L.age >= L.flags.gradAge, title: '卒業と仕事選び',
            text: L => `${L.flags.school === '大学生' ? '大学' : '専門学校'}を卒業する。どんな仕事に就こう。`,
            choices: [
                { label: '会社員になる', effect: L => graduate(L, 'office', '会社に就職した') },
                { label: '研究者になる', enabled: L => L.flags.school === '大学生' && L.stats.int >= 65, need: '大学を出て、知力 65 から', effect: L => graduate(L, 'research', '研究の道に進んだ') },
                { label: '職人になる', enabled: L => L.flags.vocational || L.stats.skill >= 25, need: '専門学校を出るか、仕事の腕 25 から', effect: L => graduate(L, 'craft', '職人の弟子になった') },
                { label: '看護・介護の仕事に就く', enabled: L => L.flags.vocational || L.stats.int >= 50, need: '専門学校を出るか、知力 50 から', effect: L => graduate(L, 'care', '看護・介護の仕事に就いた') },
                { label: '絵や音楽で生きる', effect: L => graduate(L, 'artist', '表現の道を選んだ') },
            ],
        },
        {
            id: 'neet', fixed: true, repeat: true, when: L => !L.flags.student && !L.job && !L.flags.retired && L.age >= 18 && L.age < 65, title: '仕事を探す',
            text: L => '仕事が決まらないまま一年が過ぎた。',
            choices: [
                { label: '会社の面接を受ける', effect: L => { setJob(L, 'office'); mile(L, L.age, '会社に就職した'); return '採用が決まった。ほっと胸をなで下ろした。'; } },
                { label: '自分の店を開く', enabled: L => L.money >= 300, need: 'お金 300万円 から', effect: L => { add(L, 'money', -300); setJob(L, 'shop'); mile(L, L.age, '自分の店を開いた'); return '小さな店の看板を掲げた。'; } },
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
                {
                    label: '想いを伝える', effect: L => {
                        const p = crush(L); L.flags.confessYear = L.age;
                        if ((p.bond + L.stats.charm) / 2 + rand(-15, 20) >= 52) {
                            p.rel = 'partner'; p.since = L.age; bond(p, 10); add(L, 'heart', 12);
                            mile(L, L.age, `${p.name}と付き合いはじめた`);
                            return `${p.name}は少し驚いて、それから笑ってうなずいた。`;
                        }
                        bond(p, -15); p.romance = false; add(L, 'heart', -10);
                        return `${p.name}は困った顔で首を横に振った。それでも、伝えてよかったと思う。`;
                    }
                },
                { label: '今のままでいる', effect: L => { const p = crush(L); p.romance = false; L.flags.confessYear = L.age; return `${p.name}とは、このままの関係を大切にすることにした。`; } },
            ],
        },
        {
            id: 'propose', fixed: true, repeat: true, title: '結婚',
            when: L => { const p = partner(L); return p && p.rel === 'partner' && L.age >= 22 && L.age - p.since >= 2 && p.bond >= 72 && !(L.flags.proposeYear && L.age - L.flags.proposeYear < 2); },
            text: L => `${partner(L).name}と付き合って ${L.age - partner(L).since} 年。これからのことを考える。`,
            choices: [
                {
                    label: '結婚を申し込む', effect: L => {
                        const p = partner(L); L.flags.proposeYear = L.age;
                        if ((p.bond + L.stats.charm) / 2 + rand(-10, 25) >= 50) {
                            p.rel = 'spouse'; add(L, 'heart', 15); mile(L, L.age, `${p.name}と結婚した`);
                            return `${p.name}は涙ぐみながら「はい」と言った。`;
                        }
                        bond(p, -8); add(L, 'heart', -6);
                        return `「もう少し待ってほしい」と言われた。`;
                    }
                },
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
                {
                    label: '子どもを迎えたい', effect: L => {
                        L.flags.babyAsk = L.age;
                        const c = addPerson(L, { name: pick(CHILD_NAMES.filter(n => !L.people.some(p => p.name === n))) || 'ミライ', rel: 'child', bond: 70, age: 0 });
                        add(L, 'heart', 14);
                        mile(L, L.age, `子どもの${c.name}が生まれた`);
                        return `${c.name}が生まれた。小さな手が指をぎゅっとにぎった。`;
                    }
                },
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
                { label: '引き受ける', effect: L => { if (L.stats.hp + rand(-20, 20) >= 60) { add(L, 'charm', 6); add(L, 'heart', 6); return '最後の直線で一人抜いた。クラスのみんなにもみくちゃにされた。'; } add(L, 'heart', -4); add(L, 'charm', 2); return '抜かれてしまった。それでも、みんなが肩をたたいてくれた。'; } },
                { label: '足の速い子に任せる', effect: L => { add(L, 'heart', 1); return '応援席から声をからして応援した。'; } },
            ],
        },
        { id: 'first_pay', when: L => L.flags.student && (L.alloc.parttime || 0) > 0, run: L => { add(L, 'heart', 4); add(L, 'skill', 2); return 'アルバイトで初めての給料をもらった。働いて得たお金は重みがちがう。'; } },
        // ---- 大人になって ----
        {
            id: 'move_city', title: '住む場所', when: L => L.age >= 22 && L.age <= 35 && !L.flags.student,
            text: L => '都会で暮らしてみたい気持ちが、ふくらんできた。',
            choices: [
                { label: '都会に引っ越す', effect: L => { add(L, 'money', -40); add(L, 'charm', 4); friends(L).filter(p => p.bond < 50).forEach(p => { p.gone = true; }); meet(L); mile(L, L.age, '都会に引っ越した'); return '人の多さに驚きながら、新しい暮らしをはじめた。'; } },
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
                { label: '挑戦する', effect: L => { add(L, 'money', -10); if (L.stats.int + rand(0, 40) >= 65) { add(L, 'skill', 8); add(L, 'heart', 5); mile(L, L.age, '資格を取った'); return '合格した。夜に机に向かった日々が報われた。'; } add(L, 'int', 3); add(L, 'heart', -4); return '一点届かず不合格だった。勉強したことは無駄にならない、と思うことにした。'; } },
                { label: '今はやめておく', effect: L => { return 'もう少し落ち着いてから考えることにした。'; } },
            ],
        },
        {
            id: 'big_task', repeat: true, cool: 7, title: '大きな仕事', when: L => L.job && L.age >= 24 && L.age <= 58,
            text: L => '大事な仕事の責任者を任されそうだ。',
            choices: [
                { label: '引き受ける', effect: L => { add(L, 'skill', 6); add(L, 'hp', -6); add(L, 'money', 60); if (chance(0.6)) { add(L, 'heart', 6); return 'やりきった。打ち上げでみんなと乾杯した。'; } add(L, 'heart', -6); return '思うようにいかず、苦い結果に終わった。それでも学んだことは多い。'; } },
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
                { label: 'そっと見守る', effect: L => { const c = L.people.find(p => p.id === L.flags.rebel); bond(c, -4); add(L, 'heart', 1); return `距離を置いて見守った。${c.name}は自分なりに答えを探しているようだった。`; } },
            ],
        },
        { id: 'child_grad', repeat: true, cool: 3, when: L => children(L).some(c => c.age >= 18 && c.age <= 22), run: L => { const c = children(L).find(c => c.age >= 18 && c.age <= 22); bond(c, 4); add(L, 'heart', 6); return `${c.name}の卒業式。大きくなった背中に、目がうるんだ。`; } },
        {
            id: 'parent_care', title: '親の介護', when: L => parents(L).some(p => p.age >= 76),
            text: L => { const p = parents(L).find(p => p.age >= 76); L.flags.careFor = p.id; return `${p.name}が、ひとりで暮らすのが難しくなってきた。`; },
            choices: [
                { label: '自分で支える', effect: L => { const p = L.people.find(q => q.id === L.flags.careFor); add(L, 'money', -80); add(L, 'hp', -5); bond(p, 15); add(L, 'heart', 3); return `${p.name}の家に通う日々がはじまった。昔話をたくさん聞いた。`; } },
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
                { label: '行く', effect: L => { add(L, 'money', -50); add(L, 'heart', 10); add(L, 'hp', 2); const f = L.people.find(p => p.id === L.flags.tripWith); if (f) bond(f, 10); return '海の見える町で、忘れられない数日を過ごした。'; } },
                { label: 'やめておく', effect: L => { add(L, 'money', 0); return '今回は見送ることにした。'; } },
            ],
        },
        {
            id: 'promotion', repeat: true, cool: 3, when: L => L.job && ['office', 'research', 'care'].includes(L.job.id) && (L.job.bonus || 0) < 0.6 && L.stats.skill >= 50 + (L.job.bonus || 0) * 60 && L.age >= 28,
            run: L => { L.job.bonus = (L.job.bonus || 0) + 0.2; add(L, 'heart', 6); if (!L.flags.promoted) { L.flags.promoted = true; mile(L, L.age, '昇進した'); } return '仕事ぶりが認められて昇進した。'; },
        },
        { id: 'shop_boom', repeat: true, cool: 3, when: L => L.job && L.job.id === 'shop' && L.stats.skill >= 45, run: L => { L.job.bonus = (L.job.bonus || 0) + 0.25; add(L, 'heart', 6); return '店の評判が口コミで広まり、常連さんが増えた。'; } },
        {
            id: 'artist_hit', when: L => L.job && L.job.id === 'artist' && L.stats.skill >= 50, weight: 2,
            run: L => { L.job.bonus = (L.job.bonus || 0) + 1; add(L, 'heart', 15); add(L, 'charm', 8); mile(L, L.age, '作品が多くの人に届いた'); return '作った作品が話題になり、たくさんの人に届いた。'; },
        },
        {
            id: 'job_offer', repeat: true, cool: 7, weight: 0.6, title: '転職の誘い', when: L => L.job && L.age >= 26 && L.age <= 55,
            text: L => { const ids = Object.keys(JOBS).filter(k => k !== L.job.id && k !== 'research'); L.flags.offer = pick(ids); return `知り合いから「${JOBS[L.flags.offer].name}をやってみないか」と声をかけられた。`; },
            choices: [
                { label: '新しい仕事に移る', effect: L => { setJob(L, L.flags.offer); add(L, 'skill', -10); add(L, 'heart', 4); mile(L, L.age, `${JOBS[L.job.id].name}に転職した`); return '新しい職場で、一からやり直すことにした。'; } },
                { label: '今の仕事を続ける', effect: L => { add(L, 'skill', 2); return '今の仕事をもう少し極めることにした。'; } },
            ],
        },
        {
            id: 'sick', repeat: true, cool: 2, title: '体の不調', when: L => L.age >= 40 && L.stats.hp < 45,
            text: L => '健康診断で、気になる結果が出た。',
            choices: [
                { label: '治療に専念する', effect: L => { add(L, 'money', -120); add(L, 'hp', 15); add(L, 'heart', -2); return 'しばらく仕事を休んで治療した。体が軽くなった。'; } },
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
                { label: '時間を置く', effect: L => { const f = L.people.find(p => p.id === L.flags.fightWith); bond(f, -14); return `${f.name}とは、しばらく気まずいままだった。`; } },
            ],
        },
        {
            id: 'help', repeat: true, cool: 8, weight: 0.5, title: '友だちの頼み', when: L => L.age >= 20 && friends(L).length > 0,
            text: L => { const f = pick(friends(L)); L.flags.helpWith = f.id; return `${f.name}が困った顔で「少しお金を貸してほしい」と言ってきた。`; },
            choices: [
                { label: 'お金を貸す', enabled: L => L.money >= 50, need: 'お金 50万円 から', effect: L => { const f = L.people.find(p => p.id === L.flags.helpWith); add(L, 'money', -50); bond(f, 15); return chance(0.6) ? (add(L, 'money', 50), `${f.name}は一年後、きちんと返しに来た。`) : `${f.name}は何度もお礼を言っていた。`; } },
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
                { label: '思いきって投資する', effect: L => { const v = Math.round(L.money * 0.3); if (chance(0.55)) { add(L, 'money', v); add(L, 'heart', 4); return `うまくいって ${v}万円 増えた。`; } add(L, 'money', -v); add(L, 'heart', -6); return `相場が崩れ、${v}万円 減ってしまった。`; } },
                { label: 'こつこつ貯める', effect: L => { add(L, 'heart', 1); return '堅実がいちばん、と思うことにした。'; } },
            ],
        },
        { id: 'burnout', repeat: true, cool: 2, when: L => (L.alloc.work || 0) >= 4 && L.stats.hp < 40, run: L => { add(L, 'hp', -6); add(L, 'heart', -10); return '働きすぎて、朝ベッドから起き上がれない日が続いた。'; } },
        { id: 'hobby_find', when: L => L.age >= 30, run: L => { add(L, 'heart', 8); return pick(['陶芸', '登山', '家庭菜園', '写真', '楽器']) + 'という新しい楽しみを見つけた。'; } },
        { id: 'walk', repeat: true, cool: 4, when: L => L.flags.retired, run: L => { add(L, 'hp', 3); add(L, 'heart', 3); return '朝の散歩が日課になった。季節の移ろいがよく分かる。'; } },
        { id: 'pet_bye', when: L => L.pet && L.age >= 25 && L.flags.petBye !== true, run: L => { L.pet = false; L.flags.petBye = true; add(L, 'heart', -10); mile(L, L.age, '猫のモモを見送った'); return '長い時間を一緒に過ごしたモモが、眠るように旅立った。'; } },
    ];

    function crush(L) { return friends(L).filter(p => p.romance).sort((a, b) => b.bond - a.bond)[0]; }
    function setJob(L, id) { L.job = { id, bonus: 0 }; L.flags.student = false; }
    function graduate(L, id, text) { setJob(L, id); L.flags.gradAge = 0; mile(L, L.age, text); add(L, 'heart', 5); return text + '。新しい毎日がはじまる。'; }
    function retire(L) { L.job = null; L.flags.retired = true; add(L, 'heart', 6); mile(L, L.age, '仕事を退職した'); return '長い間おつかれさまでした。職場の仲間が花束をくれた。'; }
    function uniExam(L, bonus) {
        if (L.stats.int + (L.flags.topHigh ? 10 : 0) + bonus + rand(0, 30) >= 78) {
            L.flags.school = '大学生'; L.flags.gradAge = L.age + 4; L.flags.ronin = 0;
            add(L, 'heart', 8); mile(L, L.age, '大学に入学した');
            return '合格した。新しい街での一人暮らしがはじまる。';
        }
        if (bonus > 0) { L.flags.student = false; L.flags.ronin = 0; add(L, 'heart', -8); setJob(L, 'office'); mile(L, L.age, '会社に就職した'); return '今年も届かなかった。気持ちを切りかえて、働きはじめることにした。'; }
        L.flags.school = '浪人生'; L.flags.ronin = L.age + 1; add(L, 'heart', -8);
        return '不合格だった。もう一年、勉強を続けることにした。';
    }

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

    // 人生のまとめ: 称号を選ぶ
    function titles(L) {
        const t = [];
        const close = L.people.filter(p => p.alive && p.bond >= 75).length;
        const avgHeart = L.peak.years ? L.peak.heartSum / L.peak.years : 0;
        if (L.people.some(p => p.rel === 'spouse') && L.people.some(p => p.rel === 'child')) t.push('家族に囲まれた人生');
        if (close >= 5) t.push('たくさんの人に愛された人生');
        if (L.peak.int >= 88) t.push('学びつづけた人生');
        if (L.peak.skill >= 92) t.push('道を極めた人生');
        if (L.peak.money >= 5000) t.push('豊かな財を築いた人生');
        if (L.age >= 90) t.push('長く歩みつづけた人生');
        if (avgHeart >= 77) t.push('笑顔の多い人生');
        if (!t.length) t.push('自分らしく歩んだ人生');
        return t.slice(0, 3);
    }
    function trackPeak(L) {
        for (const k of Object.keys(L.stats)) L.peak[k] = Math.max(L.peak[k] || 0, L.stats[k]);
        L.peak.money = Math.max(L.peak.money || 0, L.money);
        // 心の平均を出すための合計
        L.peak.heartSum = (L.peak.heartSum || 0) + L.stats.heart;
        L.peak.years = (L.peak.years || 0) + 1;
    }

    return {
        STAT_LABELS, ACTS, JOBS, NAMES, HOMES, TRAITS, newLife, stage, points, acts, fixAlloc, used, applyYear, checkDeath,
        pickEvent, findEvent, titles, trackPeak, living, partner, relLabel, pick, EVENTS,
    };
})();
