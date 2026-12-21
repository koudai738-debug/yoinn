// 見本の写真と言葉。実在の人の「好き」ではない。
// sheet：写真の番号（0〜8 は img/photos-a.jpg、9〜33 は img/photos-b.jpg、34〜49 は白抜きの img/p34.webp〜p49.webp）
// moods：地図のどの領域に置くか（galaxy.js の MOODS の番号）
const SAMPLES = [
  { id: 's1', sheet: 0, moods: [0, 3], name: '重なる青い山', why: '山の輪郭が遠くなるほど、呼吸が深くなった。' },
  { id: 's2', sheet: 1, moods: [8, 7], name: '風をはらむカーテン', why: '風がカーテンをふくらませる一瞬に、朝を感じた。' },
  { id: 's3', sheet: 2, moods: [7, 8], name: '葉の隙間の光', why: '葉の隙間からこぼれる光に、思わず足を止めた。' },
  { id: 's4', sheet: 3, moods: [4, 7], name: '波の上の光', why: '波のひとつひとつに光が宿って、時間を忘れた。' },
  { id: 's5', sheet: 4, moods: [6, 0], name: '木の椅子と午後の影', why: '木の椅子に落ちる午後の光に、ほっとした。' },
  { id: 's6', sheet: 5, moods: [0, 5], name: '真鍮のあかり', why: '小さな灯りの下だけ、時間がゆっくり流れていた。' },
  { id: 's7', sheet: 6, moods: [3, 4], name: '曲がっていく階段', why: '光に沿って曲がる壁の先を、見てみたくなった。' },
  { id: 's8', sheet: 7, moods: [0, 3], name: '庭とつながる寝室', why: '庭と部屋の境目がほどけて、肩の力が抜けた。' },
  { id: 's9', sheet: 8, moods: [6, 1], name: 'ざらりとした抹茶の器', why: '器のざらりとした手触りに、土の温度を感じた。' },
  { id: 's10', sheet: 9, moods: [0, 3], name: '霧の森', why: '霧の向こうにも森が続く気配がした。' },
  { id: 's11', sheet: 10, moods: [7, 4], name: 'グラスを通った光', why: '水を通った光がテーブルの上で踊っていた。' },
  { id: 's12', sheet: 11, moods: [3, 0], name: '白いアーチ', why: '白い壁の奥へ、光に誘われた。' },
  { id: 's13', sheet: 12, moods: [4, 8], name: '洗いたての布', why: '洗いたての布に、風の形が見えた。' },
  { id: 's14', sheet: 13, moods: [5, 1], name: '丸い石', why: '波が削った丸みに、長い時間を感じた。' },
  { id: 's15', sheet: 14, moods: [8, 0], name: '海に沈む夕日', why: '日が沈むまで、何もせずにいられた。' },
  { id: 's16', sheet: 15, moods: [5, 7], name: '格子の影', why: '格子の影が、静かに時を刻んでいた。' },
  { id: 's17', sheet: 16, moods: [3, 0], name: '遠くの雪山', why: '遠くの雪を見て、背筋が伸びた。' },
  { id: 's18', sheet: 17, moods: [8, 3], name: '白い花と器', why: '小さな白い花が部屋の空気を変えた。' },
  { id: 's19', sheet: 18, moods: [6, 2], name: '木陰の長い腰かけ', why: '木陰に、誰かと座りたい場所を見つけた。' },
  { id: 's20', sheet: 19, moods: [7, 4], name: 'プールの底の光', why: '水底の光をずっと目で追っていた。' },
  { id: 's21', sheet: 20, moods: [5, 2], name: '古い本', why: 'ページの端に、前の持ち主の時間が残っていた。' },
  { id: 's22', sheet: 21, moods: [8, 1], name: '窓の雨粒', why: '雨粒の向こうで、街の輪郭がほどけた。' },
  { id: 's23', sheet: 22, moods: [0, 5], name: '苔の庭', why: '苔の緑に包まれて、足音まで小さくなった。' },
  { id: 's24', sheet: 23, moods: [6, 2], name: '紙のあかり', why: '紙を透かした灯りに、家を思い出した。' },
  { id: 's25', sheet: 24, moods: [5, 7], name: '風紋の残る砂', why: '砂の上に、風が通った跡を見つけた。' },
  { id: 's26', sheet: 25, moods: [4, 2], name: '夏の雲', why: '雲のふくらみに、夏休みの匂いがした。' },
  { id: 's27', sheet: 26, moods: [2, 0], name: '森の小さな家', why: '木々の間の小さな窓に、ほっとした。' },
  { id: 's28', sheet: 27, moods: [1, 6], name: '布のしわ', why: '布のしわに、光がたまっていた。' },
  { id: 's29', sheet: 28, moods: [2, 4], name: '壁ぎわの自転車', why: '自転車の影まで、昼寝しているようだった。' },
  { id: 's30', sheet: 29, moods: [3, 0], name: '海の見える窓', why: '窓いっぱいの海が、一枚の絵になった。' },
  { id: 's31', sheet: 30, moods: [6, 0], name: '朝のコーヒー', why: '朝の一杯に、ひとりの時間が戻ってきた。' },
  { id: 's32', sheet: 31, moods: [3, 4], name: '細い廊下', why: '細い廊下の先の緑に、目が吸い寄せられた。' },
  { id: 's33', sheet: 32, moods: [8, 7], name: '赤い葉', why: '赤い葉が一枚だけ、光を通していた。' },
  { id: 's34', sheet: 33, moods: [0, 8], name: '水面の月', why: '水面に映る月を見て、夜の静けさを知った。' },
  // ここからプロダクト。白抜きの写真（img/p34.webp〜p49.webp）。type は種類（cutout.js の KINDS）
  { id: 'p1', sheet: 34, type: 'chair', moods: [6, 3], name: '木枠のラウンジチェア', why: '腕をのせる木の幅に、ゆっくり座る時間を感じた。' },
  { id: 'p2', sheet: 35, type: 'chair', moods: [6, 5], name: '背もたれの丸い椅子', why: '背中に沿う一本の木に、つくった人の手を感じた。' },
  { id: 'p3', sheet: 36, type: 'chair', moods: [2, 6], name: '三本脚のスツール', why: '台所の隅で、祖母が座っていた椅子を思い出した。' },
  { id: 'p4', sheet: 37, type: 'desk', moods: [0, 6], name: '引き出しのある机', why: '何も置かない天板に、朝の静けさがあった。' },
  { id: 'p5', sheet: 38, type: 'desk', moods: [5, 0], name: '石の丸テーブル', why: '石の模様に、長い時間の重なりを見た。' },
  { id: 'p6', sheet: 39, type: 'desk', moods: [1, 4], name: 'いびつな形のローテーブル', why: '角のない形に、まわりの人が自然に集まった。' },
  { id: 'p7', sheet: 40, type: 'light', moods: [5, 0], name: '真鍮のペンダントライト', why: '小さな灯りの下だけ、時間がゆっくり流れていた。' },
  { id: 'p8', sheet: 41, type: 'light', moods: [6, 2], name: '和紙のあかり', why: '紙を透かした光に、家を思い出した。' },
  { id: 'p9', sheet: 42, type: 'light', moods: [0, 4], name: '腕の長いデスクライト', why: '手もとだけを照らす光に、気持ちが集まった。' },
  { id: 'p10', sheet: 43, type: 'plant', moods: [0, 8], name: 'オリーブの鉢', why: '葉の裏の銀色が、風のたびに見え隠れした。' },
  { id: 'p11', sheet: 44, type: 'plant', moods: [4, 6], name: '大きな葉のゴムの木', why: '新しい葉がひらく朝を、毎日待っていた。' },
  { id: 'p12', sheet: 45, type: 'plant', moods: [3, 0], name: 'まっすぐ伸びる葉', why: '上へ伸びる線に、背筋が伸びた。' },
  { id: 'p13', sheet: 46, type: 'goods', moods: [6, 1], name: '抹茶の器', why: '器のざらりとした手触りに、土の温度を感じた。' },
  { id: 'p14', sheet: 47, type: 'goods', moods: [8, 3], name: '枝ものと白い壺', why: '枝を一本さすだけで、部屋の空気が変わった。' },
  { id: 'p15', sheet: 48, type: 'goods', moods: [5, 2], name: '重なった本', why: 'ページの端に、前の持ち主の時間が残っていた。' },
  { id: 'p16', sheet: 49, type: 'goods', moods: [5, 0], name: '木の掛け時計', why: '針の進む音が、静かさを教えてくれた。' }
].map(s => ({ kind: 'chair', memory: '', place: '', photo: '', sample: true, ...s }));
// だれもまだ空間をつくっていないときに見せる、見本の空間（数字は、上の見本の sheet 番号）
const sampleSpace = ([title, story, ids], i) => ({ id: 'mihon' + i, sample: true, title, story, voters: [], items: ids.map(n => SAMPLES[n]) });
// 銀河空間：プロダクトの組み合わせ
const SAMPLE_SPACES = [
  ['木のぬくもりに包まれる空間', '木の椅子と長い腰かけ、真鍮のあかり。使いこまれた手触りに囲まれて過ごします。', [4, 5, 18]],
  ['白い花と、朝の一杯', '花を一輪だけ飾った机で、コーヒーを淹れて、光が動くのを眺めます。', [17, 30, 10]],
  ['灯りを落として読む夜', '紙のあかりのそばで古い本をひらき、ときどき器を両手で包みます。', [23, 20, 8]]
].map(sampleSpace);
// 滞在空間：最初の組み合わせを、部屋にしたもの
const SAMPLE_ROOMS = [['木のぬくもりに包まれる空間', '庭の緑、木肌に映る光、真鍮の灯り。三つの感性から生まれた一室です。', [7, 4, 5]]].map(sampleSpace);
// 銀河空間：見本の集まり。実在の人ではないので「見本」と出す。
const SAMPLE_PEOPLE = [
  ['木と手ざわり', [39, 34, 36, 49]],
  ['朝の机', [37, 42, 48, 46]],
  ['緑のそばで', [44, 43, 45, 47]],
  ['あかり', [40, 41, 42]],
  ['静かな時間', [38, 47, 49, 41]],
  ['器と余白', [46, 35, 38]]
].map(([name, ids]) => ({ name, sample: true, items: ids.map(n => SAMPLES[n]) }));
const PRODUCTS = SAMPLES.filter(s => s.type); // 見本のうち、プロダクトだけ
// はじめて来た人に見せる、家具の入った部屋。気に入ったものから始められる（room は galaxy.js の ROOMS、sun は光の向き、spot は照明の場所 [左右, 奥行き, 高さ]。左上の見出しに重ねない）
const STARTERS = [
  { name: '朝の椅子の部屋', room: 'mado', sun: .2, spot: { 40: [.84, .5, 1.24], 49: [-.02, 1.19, 1.2] }, ids: [34, 39, 43, 40, 47, 48, 36, 49] },
  { name: '緑とくらす部屋', room: 'engawa', sun: .74, ids: [44, 38, 35, 45, 41, 43, 47, 46] },
  { name: '灯りと本の部屋', room: 'dandan', sun: .3, spot: { 41: [.86, .42, 1.12], 40: [.5, .95, 1.5] }, ids: [37, 35, 42, 41, 48, 40, 45, 46] }
].map(r => ({ ...r, items: r.ids.map(n => ({ ...SAMPLES[n], id: 'mihon-' + n })) }));
