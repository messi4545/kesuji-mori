// 麺処けすじー：メニュー、客、営業日、台本
const ING = {
  chashu: { name: 'チャーシュー', price: 250, box: 'meat' },
  negi: { name: 'ネギ', price: 150, box: 'negiRaw' },
  egg: { name: '味玉', price: 150 }
};
// スープと麺は全メニュー共通。need は「のせる具」だけを書く
const MENU = {
  kake: { name: 'かけそば', need: [], price: 600 },
  chuka: { name: 'けすじー中華そば', need: ['chashu'], price: 850 },
  negi: { name: 'ネギそば', need: ['negi'], price: 800 },
  ajitama: { name: '味玉中華そば', need: ['chashu', 'egg'], price: 1000 },
  zenbu: { name: '全部のせ', need: ['chashu', 'negi', 'egg'], price: 1300 }
};
const GUESTS = {
  salary: { name: '仕事帰りの会社員', patience: 1, eat: 5, tip: 1, yum: ['なんか、落ち着く味ですね', 'おっ、いい香り', 'また明日も来ますね'] },
  student: { name: '学生', patience: 1.1, eat: 4, tip: 0.8, yum: ['うまっ', '替え玉ありますか？', 'スープ全部いけます'] },
  kesumon: { name: 'ケスモン', patience: 0.95, eat: 3.5, tip: 1.6, yum: ['力がみなぎる…！', '進化しそう', '火を吹くほどうまい'] },
  spider: { name: 'ハエトリグモ', patience: 0.72, eat: 2.6, tip: 2.2, yum: ['（前脚を上げて喜んでいる）', '（すごい速さで食べた）'] },
  peach: { name: '×口の桃', patience: 1.25, eat: 8, tip: 1.8, yum: ['×（満足そうだ）', '×（どうやって食べたんだろう）'] },
  snake: { name: '蛇けすじー', patience: 1, eat: 2.2, tip: 1, yum: ['……うまい', 'もう一杯……', 'めっし……うまい……'] }
};
const KESUMON_NAMES = ['ケスモン', 'ドラグケスモン', 'オーバードケスモン', 'ホスピスケスモン'];
const K = 'けすじー', M = 'めっし';
const DAYS = [
  { title: '開店初日', time: 120, gap: 13, pat: 70, seats: [1, 2, 4, 5], menu: ['kake', 'chuka', 'chuka'], guests: ['salary', 'student', 'salary', 'kesumon'], goals: [3500, 7000, 10500], bowls: 6, tip: '麺は緑のうちに上げる。上がってすぐなら「完璧な湯切り」でチップが増えます。',
    talk: [[M, '本当に開いちゃったな、ラーメン屋。'], [K, 'スープの温度、ばっちり。カエシの角も取れてる。'], [M, 'ゲームだといつも怪物なのに。'], [K, '今夜は店主だよ。……よし、開けるか。']] },
  { title: 'ネギ解禁', time: 130, gap: 11, pat: 66, seats: [1, 2, 3, 4, 5], menu: ['chuka', 'negi', 'negi', 'kake'], guests: ['salary', 'student', 'spider', 'kesumon'], goals: [5000, 9500, 14000], bowls: 6, tip: '肉とネギは、まな板で一度切ると3杯ぶん取れます。クモは気が短いけれど、チップをはずんでくれます。',
    talk: [[K, '今日からネギも切ります。'], [M, '昨日の小さいドラゴン、また来るってさ。'], [K, '常連だ。'], [M, '来るたびに進化してそうだけどな。']] },
  { title: 'クローン襲来', time: 140, gap: 11, pat: 66, seats: [1, 2, 3, 4, 5], menu: ['chuka', 'negi', 'ajitama', 'ajitama'], guests: ['salary', 'student', 'spider', 'kesumon'], raid: 24, goals: [6000, 11000, 16500], bowls: 6, tip: 'クローンは台の上の物を持っていきます。近づいて「作業」ボタンで、おたまを2発。',
    talk: [[M, '裏口から、おまえと同じ顔のやつが入ってきたんだけど。'], [K, 'K市の病院にいたクローンだ。丼を持っていくから、おたまで追い返して。'], [M, 'なんで俺にばっかり抱きつくんだよ。'], [K, '友達の名前しか覚えてないんだって。']] },
  { title: '満員御礼', time: 150, gap: 8.5, pat: 64, seats: [0, 1, 2, 3, 4, 5, 6], menu: ['chuka', 'negi', 'ajitama', 'zenbu', 'zenbu'], guests: ['salary', 'student', 'spider', 'kesumon', 'peach'], raid: 24, goals: [8000, 14000, 20000], bowls: 7, tip: '桃は食べるのが遅いので席が空きません。先に出してしまうのがコツです。',
    talk: [[M, '外、行列できてるぞ。'], [K, '口がバツの桃もいる。'], [M, 'あの口で、どうやって食べるんだ？'], [K, '食べたいって来てくれたんだから、出すよ。']] },
  { title: 'ご予約 蛇けすじー様', time: 240, pat: 62, boss: true, seats: [1, 3, 5], menu: ['chuka', 'negi', 'ajitama', 'zenbu'], guests: [], raid: 34, goals: [9000, 12000, 15000], bowls: 7, tip: '三つの頭に3杯ずつ。待たせると厨房に毒を吐きます。毒の上では足が遅くなります。',
    talk: [[M, '予約の三名様、来たぞ。……一匹だけど。'], [K, '頭が三つ、ぜんぶ僕の顔だ。'], [M, '逃げるか？'], [K, '相手が誰でも、腹が減ってるなら客だよ。']] },
  { title: '無限営業', time: 0, endless: true, gap: 11, pat: 66, seats: [0, 1, 2, 3, 4, 5, 6], menu: ['kake', 'chuka', 'negi', 'ajitama', 'zenbu'], guests: ['salary', 'student', 'spider', 'kesumon', 'peach'], raid: 26, goals: [10000, 20000, 40000], bowls: 7, tip: '客を5人怒らせたら閉店です。だんだん混んでいきます。',
    talk: [[M, '今日は何時までやる？'], [K, 'スープがなくなるまで。'], [M, 'なくならないんだよ、あの寸胴。']] }
];
const ENDING = [['蛇けすじー', '……うまい。'], [M, '全部たいらげたな、三人前ずつ。'], ['蛇けすじー', 'めっし……また、くる。'], [M, '「来るなよ」じゃなくなったな。'], [K, '……悪くないな、ラーメン屋。']];
