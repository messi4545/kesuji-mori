// K-CITY INCIDENT REMAKE - テキストデータ（アイテム説明・ファイル・目的）

const ITEM_INFO = {
  gun: { name: 'ベレッタ M92F', desc: '9mm口径の自動拳銃。頭を狙えば大ダメージ。連射しすぎると過熱してジャムる。' },
  shotgun: { name: 'ショットガン M870', desc: '12ゲージのポンプアクション散弾銃。近づくほど威力が跳ね上がる。' },
  rocket: { name: 'ロケットランチャー', desc: '弾数無限の決戦兵器。次弾装填に時間がかかる。蛇けすじーの【無敵待機中】に撃ち込め。', icon: 'rocket_launcher' },
  ammo: { name: '9mm弾薬', desc: 'M92F用の銃弾。' },
  shells: { name: 'ショットガンシェル', desc: 'M870用の12ゲージ散弾。' },
  herb: { name: 'グリーンハーブ', desc: '傷を癒す薬草。体力を40回復する。2つ調合すると全回復薬になる。' },
  mix: { name: '調合ハーブ', desc: '2つのハーブを調合した薬。体力を全回復し、集中ゲージも半分溜まる。', icon: 'herb' },
  spray: { name: '救急スプレー', desc: '医療用スプレー。体力を全回復する。' },
  dna: { name: 'DNAサンプル', desc: '変異体から採れる検体。武器強化台で使う。' },
  clinic_key: { name: '診察室の認証キー', desc: '地下研究病棟への扉を開ける電子カードキー。' },
  fuse: { name: '非常用メインヒューズ', desc: '非常脱出シャッターの配電盤にセットする高出力ヒューズ。' },
  garage_key: { name: 'ガレージの鍵', desc: '中庭の北西にある廃ガレージの南京錠を開ける鍵。' },
  warehouse_key: { name: '倉庫のマスターキー', desc: '大型倉庫の搬入ゲートと連絡通路を開けるマスターキー。' },
  core_key: { name: '中央実験炉の認証キー', desc: '地下研究所最深部、中央実験炉の重隔壁を解除するカードキー。' }
};

const FILES = {
  file_reception: { title: '受付の引き継ぎメモ', body: '夜勤の方へ。\n\n地下の搬入口から、また大きな音がしていました。研究棟の先生は「機械の点検」と言うだけです。\n\n地下への扉は、診察室の認証キーがないと開きません。鍵は先生が持ち歩いています。\n\n追伸　西の診察室に、昨日から患者さんが一人で残っています。声をかけても、返事をしません。' },
  file_chart: { title: '診察カルテ No.0404', body: '患者名　けすじー\n\n主訴：頭頂部の違和感。\n\n初診時、頭頂部に小さな突起を確認。翌日には三本に増え、自発的に動いている。\n\n大きな音と光に強く反応する。脚を撃つと姿勢を崩し、しばらく動けなくなる。その間に距離を詰めて蹴り倒すのが安全、と警備員が言っていた。\n\n医師としては、勧められない。' },
  file_subject_k: { title: '検体K 観察記録', body: '第1週　培養槽6基で複製を開始。すべて同じ顔になる。\n\n第3週　個体ごとに性格が違うことが分かった。共通しているのは、友人の名前を呼ぶことだけだ。\n\n「めっし」\n\n第5週　攻撃の直前、頭部がわずかに赤く光る。その瞬間に身をかわした職員だけが、無傷で戻ってきた。' },
  file_notebook: { title: '泥だらけの手帳', body: '庭のカラスまで、あの顔になっていた。\n\n鍵の場所を整理しておく。\n\n　倉庫の鍵　→　ガレージの作業台\n　ガレージの鍵　→　西のトレーラーの奥\n\n東の小屋には、猟師のじいさんが散弾銃を置いたままにしている。先に取りに行くべきだ。' },
  file_hunter: { title: '猟師の書き置き', body: 'この銃を持っていけ。\n\n離れて撃つな。散弾は三歩の距離で一番効く。\n\n赤いドラム缶には燃料が残っている。化け物を引きつけてから撃て。自分は離れておくことだ。\n\nわしは山を下りる。' },
  file_mail: { title: '研究員のメール', body: '件名：Re: 倉庫の件\n\n第2倉庫の個体は、傷を負うと壁を登って天井裏に隠れます。\n\n落ちてくる直前、床に影が出ます。影は最後の一秒だけ動きを止めるので、そこで離れてください。着地した後はしばらく動けないようです。\n\n採取したDNAサンプルは、強化台に入れれば武器の調整に使えます。無駄にしないように。' },
  file_plan: { title: '計画書「連結体」', body: '最終段階では、複数の個体を縦に連結し、一つの生命体として運用する。\n\n連結体は、力を溜めている間だけ外殻が硬化し、通常の銃弾を一切受け付けない。\n\nただし内部の圧力も最大になる。外から十分に大きな爆発を与えれば、内側から崩壊する。\n\n試験場所：K市ハイウェイ' },
  file_surgery: { title: '手術記録「機甲化」', body: '両脚を切除し、無限軌道に換装。両腕は油圧式の作業腕に交換した。\n\n意識は残っている。\n\n突進の後に大きな隙ができる。動力炉の周囲に燃料ドラム缶を置くのは危険だと何度も伝えたが、誰も片づけない。\n\n麻酔が切れる前に、彼は小さな声で言った。\n\n「めっし、来るなよ」' }
};

const BOSS_NAMES = { spider_boss: '巨大クモけすじー', mecha_boss: '機甲けすじー', snake_boss: '連結体「蛇けすじー」' };

const ROOM_LINKS = {
  lobby: ['clinic', 'lab'], clinic: ['lobby'], lab: ['lobby', 'courtyard'], courtyard: ['lab', 'cabin', 'trailer', 'garage', 'warehouse'], cabin: ['courtyard'], trailer: ['courtyard'],
  garage: ['courtyard', 'warehouse'], warehouse: ['courtyard', 'b3_corridor'], b3_corridor: ['warehouse', 'b3_experiment', 'b3_core'], b3_experiment: ['b3_corridor'], b3_core: ['b3_corridor', 'stage4_escape'], stage4_escape: ['stage5_snake'], stage5_snake: []
};

const CHAPTERS = {
  1: { title: 'CHAPTER 1　廃病院', room: 'lobby', pos: [0, 6], rot: Math.PI },
  2: { title: 'CHAPTER 2　裏手中庭・廃倉庫', room: 'courtyard', pos: [0, 10.5], rot: Math.PI },
  3: { title: 'CHAPTER 3　地下研究所', room: 'b3_corridor', pos: [0, 8.8], rot: Math.PI },
  4: { title: 'CHAPTER 4　最終脱出路', room: 'stage4_escape', pos: [0, 38], rot: Math.PI },
  5: { title: 'CHAPTER 5　脱出ハイウェイ', room: 'stage5_snake', pos: [-2.2, 6.6], rot: Math.PI }
};
const chapterOf = r => (r === 'stage5_snake' ? 5 : r === 'stage4_escape' ? 4 : r.startsWith('b3_') ? 3 : ['courtyard', 'cabin', 'trailer', 'garage', 'warehouse'].includes(r) ? 2 : 1);

// 現在の目的。{ text, room?: 向かう部屋, item?: 探すアイテム種別, pos?: 位置 }
function currentObjective(app) {
  const has = id => app.inventory.some(i => i.id === id), f = app.storyFlags, room = app.stageManager.currentRoom, ch = chapterOf(room), sm = app.stageManager;
  if (ch === 1) {
    if (!has('clinic_key')) return f.firstEncounterDone ? { text: 'けすじーが落とした認証キーを拾え', room: 'clinic', item: 'clinic_key' } : { text: '西の診察室を調べろ', room: 'clinic' };
    if (!has('fuse')) return { text: room === 'lab' ? '研究病棟でヒューズを探せ' : '認証キーで北の地下研究病棟へ', room: 'lab', item: 'fuse' };
    return { text: 'ヒューズでシャッターを開け、中庭へ出ろ', room: 'courtyard' };
  }
  if (ch === 2) {
    if (f.spiderBossDefeated) return { text: '倉庫の奥の隔壁扉から地下研究所へ', room: 'b3_corridor' };
    if (has('warehouse_key')) return room === 'warehouse' ? { text: '巨大クモを倒せ' } : { text: '北の大型倉庫へ向かえ', room: 'warehouse' };
    if (has('garage_key')) return { text: '廃ガレージで倉庫のマスターキーを探せ', room: 'garage', item: 'warehouse_key' };
    if (!app.player.hasShotgun && !sm.unlockedDoors.has('seen_cabin')) return { text: '東の小屋で武器を探せ', room: 'cabin', item: 'shotgun' };
    return { text: '西のトレーラーでガレージの鍵を探せ', room: 'trailer', item: 'garage_key' };
  }
  if (ch === 3) {
    if (f.mechaBossDefeated) return { text: '奥のエレベーターで地上へ脱出しろ', room: 'stage4_escape' };
    if (!has('core_key')) return { text: '生体機甲実験室で実験炉の認証キーを探せ', room: 'b3_experiment', item: 'core_key' };
    return room === 'b3_core' ? { text: '機甲けすじーを倒せ' } : { text: '北の中央実験炉へ向かえ', room: 'b3_core' };
  }
  if (ch === 4) {
    const pz = app.player.position.z, g = sm.gimmicks.filter(x => !x.activated).sort((a, b) => Math.abs(a.pos.z - pz) - Math.abs(b.pos.z - pz) || a.pos.distanceTo(app.player.position) - b.pos.distanceTo(app.player.position))[0];
    return g ? { text: g.objective, pos: g.pos } : { text: '脱出車両に乗り込め', room: 'stage5_snake' };
  }
  if (app.player.hasRocketLauncher) return { text: '蛇けすじーが力を溜めている間にロケットを撃ち込め' };
  return sm.stage5CarExploded ? { text: 'ロケットランチャーを拾え', item: 'rocket_launcher' } : { text: '蛇けすじーにダメージを与えろ' };
}
