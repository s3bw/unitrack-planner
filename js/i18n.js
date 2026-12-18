// English / Japanese. Text in the code is English; _() looks it up in JA when the page
// is in Japanese and falls back to the English. {name} in a string is filled from vars.
// Kato's own Japanese names are used for track pieces.

const STORE = "unitrack-planner-lang";

function initial() {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved === "en" || saved === "ja") return saved;
    if ((navigator.language || "").toLowerCase().startsWith("ja")) return "ja";
  } catch { /* no storage or navigator (tests) */ }
  return "en";
}

let lang = initial();

export const getLang = () => lang;

export function setLang(l) {
  lang = l === "ja" ? "ja" : "en";
  try { localStorage.setItem(STORE, lang); } catch { /* ignore */ }
}

export function _(s, vars) {
  let out = lang === "ja" && JA[s] !== undefined ? JA[s] : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return out;
}

// one / many: English needs both, Japanese uses the same words for both
export function _n(n, one, many, vars = {}) {
  return _(n === 1 ? one : many, { n, ...vars });
}

// Translate the page's fixed text: elements marked data-t (their text), and the title and
// aria-label of anything marked data-tt. Blocks marked data-lang show only in that language.
export function translateDom(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll("[data-t]")) {
    if (el.dataset.en === undefined) el.dataset.en = el.innerHTML.trim();
    el.innerHTML = _(el.dataset.en);
  }
  for (const el of root.querySelectorAll("[data-tt]")) {
    for (const a of ["title", "aria-label"]) {
      if (!el.hasAttribute(a)) continue;
      const key = "en" + a.replace("-", "");
      if (el.dataset[key] === undefined) el.dataset[key] = el.getAttribute(a);
      el.setAttribute(a, _(el.dataset[key]));
    }
  }
  for (const el of root.querySelectorAll("[data-lang]")) el.hidden = el.dataset.lang !== lang;
}

export const JA = {
  // ---- header, menu, panels
  "Unitrack Planner": "ユニトラック プランナー",
  "How to use the planner": "プランナーの使い方",
  "Help": "ヘルプ",
  "Undo": "元に戻す",
  "Layouts": "レイアウト",
  "Parts": "部品",
  "New empty layout": "新しい空のレイアウト",
  "Kato starter sets": "KATO スターターセット",
  "M1 basic oval (20-852, and the starter sets)": "M1 基本エンドレス（20-852、スターターセット同梱）",
  "M2 oval with passing siding (20-853; M1 + V1)": "M2 待避線付きエンドレス（20-853、M1 + V1）",
  "Kato variation sets, added to M1": "KATO バリエーションセット（M1 に追加）",
  "V3 yard with three sidings (20-862)": "V3 引込線3線の操車場（20-862）",
  "V4 siding on #4 turnouts (20-863)": "V4 #4ポイントの待避線（20-863）",
  "V5 inner oval (20-864)": "V5 内側エンドレス（20-864）",
  "V6 outer oval (20-865)": "V6 外側エンドレス（20-865）",
  "V1 is the passing siding in M2. V2 is a viaduct, and the planner doesn't do height yet.":
    "V1 は M2 の待避線です。V2 は高架なので、高さに未対応のプランナーではまだ作れません。",
  "Other examples": "その他の例",
  "Desk dog-bone from Takanaka railway's video": "机上ドッグボーン（タカナカ鉄道の動画より）",
  "Oval with an inner loop and crossovers": "内回り線と渡り線付きエンドレス",
  "Oval with 4 passing loops, in blocks": "4駅の行き違い線付きエンドレス（閉塞区間付き）",
  "4 longer passing loops, for 4-car trains": "4両編成用の長い行き違い線4か所",
  "Download layout file": "レイアウトファイルを保存",
  "Open layout file…": "レイアウトファイルを開く…",
  "Parts list": "部品リスト",
  "Close": "閉じる",
  "English": "English",
  "日本語": "日本語",
  "Show the planner in English": "Show the planner in English",
  "Show the planner in Japanese": "日本語で表示",

  // ---- tray
  "Which way curves and turnouts bend": "曲線とポイントの向き",
  "Curves and turnouts bend to the left": "曲線とポイントを左に曲げる",
  "Curves and turnouts bend to the right": "曲線とポイントを右に曲げる",
  "Left": "左",
  "Right": "右",
  "Flip": "反転",
  "Turn the piece you just placed round, so it joins on by its other end": "置いた線路の向きを変え、反対側の端でつなぐ",
  "Joint": "継ぎ目",
  "Joint type": "継ぎ目の種類",
  "An ordinary joint: power passes through": "普通の継ぎ目：電気はそのまま流れます",
  "Insulated joiners: power stops here, splitting the track into separate blocks": "絶縁ジョイナー：ここで電気が切れ、線路が別々の区間に分かれます",
  "A power feed: wires from your controller join the track here": "給電：コントローラーからの配線をここでつなぎます",
  "Normal": "通常",
  "Gap": "絶縁",
  "Feed": "給電",
  "Turn the selected scenery, or the selected track and everything joined to it, by 15°": "選んだ情景、または選んだ線路とつながった線路全体を15°回します",
  "Rotate": "回転",
  "Turn round": "向きを変える",
  "Cars in the train": "編成の両数",
  "One car fewer": "1両減らす",
  "One car more": "1両増やす",
  "Length": "長さ",
  "Expansion track length in mm": "伸縮線路の長さ（mm）",
  "Fill the space between two open ends with track": "2つの端の間を線路で埋めます",
  "Join": "つなぐ",
  "Delete": "削除",
  "Straight": "直線",
  "Curve": "曲線",
  "Turnout": "ポイント",
  "Double": "複線",
  "Scenery": "情景",
  "Scale": "縮尺",

  // ---- canvas, status
  "Tap a piece below, or drag it up here": "下の線路をタップするか、ここへドラッグしてください",
  "Board {w} × {h} mm": "ボード {w} × {h} mm",
  "{n} piece": "{n} 本",
  "{n} pieces": "{n} 本",
  "{n} block": "{n} 区間",
  "{n} blocks": "{n} 区間",
  "{n} open end": "端 {n} か所",
  "{n} open ends": "端 {n} か所",
  "{n} scenery": "情景 {n}",
  "{n} joint with play": "遊びのある継ぎ目 {n}",
  "{n} joints with play": "遊びのある継ぎ目 {n}",
  "{n} gap": "すき間 {n}",
  "{n} gaps": "すき間 {n}",
  "{d} mm gap": "すき間 {d} mm",
  "{d} mm gap, {t}° out": "すき間 {d} mm、角度 {t}° ずれ",

  // ---- parts panel
  "Size": "大きさ",
  "Track": "線路長",
  "Blocks": "区間",
  "({n} without a feed)": "（給電なし {n}）",
  "all fed": "すべて給電あり",
  "Open ends": "つながっていない端",
  "none": "なし",
  "Play": "遊び",
  "ends this close still join; the joiners take up the difference": "この程度のずれならつながります。ジョイナーの遊びで吸収されます",
  "Gaps": "すき間",
  "Board": "ボード",
  "Board length in mm": "ボードの長さ（mm）",
  "Board width in mm": "ボードの幅（mm）",
  "fits": "収まります",
  "fits turned round": "向きを変えれば収まります",
  "doesn't fit": "収まりません",
  "Item": "品名",
  "Kato no.": "品番",
  "Pieces": "本数",
  "Packets": "袋数",
  "Price": "価格",
  "of {n}": "{n}本入",
  "No track yet.": "まだ線路がありません。",
  "Estimated total": "合計（概算）",
  "Leaves out {n} item with no price: {list}": "価格不明の {n} 品は含みません：{list}",
  "Leaves out {n} items with no price: {list}": "価格不明の {n} 品は含みません：{list}",
  "~ marks a guess from similar Kato packs, where we haven't found a UK price: {list}.":
    "~ はイギリスでの価格が見つからず、似たKATO製品から推定したものです：{list}",
  "Harder to buy: {list}.": "入手しにくい部品：{list}。",
  "Set-only pieces mean buying the set they come in, or hunting for spares second-hand. ":
    "セット専用の部品は、そのセットを買うか中古で探す必要があります。",
  "Swapping to common pieces usually costs less.": "定番の部品に置き換えると、たいてい安くなります。",
  "Scenery mock-ups ({n}) are only for planning space, so they aren't in the list.":
    "情景の見本（{n}）は配置確認用なので、リストには入りません。",
  "Packets are rounded up, and prices are for whole packets, from UK shops including VAT. Kato's V1 passing siding set (20-860) contains two #6 turnouts, two R718 15° curves and straights, so it can cover a passing loop.":
    "袋数は切り上げで、価格は袋単位、イギリスの販売店の税込価格（ポンド）です。KATO の V1 待避線セット（20-860）には #6 ポイント2個、R718-15° 曲線2本と直線が入っているので、待避線1か所分になります。",
  "Add a feed to every block": "すべての区間に給電を追加",
  "Copy list": "リストをコピー",
  "Fit to screen": "全体を表示",
  "Added {n} feeds": "給電を {n} か所追加しました",
  "Parts list copied": "部品リストをコピーしました",
  "Couldn't copy here": "ここではコピーできませんでした",
  " (packs of {pack}, {count} pieces)": "（{pack}本入、{count}本）",

  // ---- rarity
  "Common": "定番",
  "Less common": "取扱店少なめ",
  "Set only": "セット専用",
  "Stocked by most UK Kato dealers": "多くのKATO取扱店にあります",
  "Sold on its own, but fewer shops keep it": "単品で売っていますが、置いている店は少なめです",
  "Only comes inside a set or with another piece": "セットや他の部品にしか入っていません",

  // ---- pieces (Kato's Japanese names)
  "248 mm straight": "直線線路 248mm",
  "186 mm straight": "直線線路 186mm",
  "124 mm straight": "直線線路 124mm",
  "64 mm straight": "直線線路 64mm",
  "62 mm straight": "直線線路 62mm",
  "45.5 mm straight": "直線線路 45.5mm",
  "38 mm straight": "直線線路 38mm",
  "33 mm straight": "直線線路 33mm",
  "29 mm straight": "直線線路 29mm",
  "60 mm cut-side straight": "片側カット直線線路 60mm",
  "62 mm feeder track": "フィーダー線路 62mm",
  "124 mm road crossing / rerailer": "踏切線路・リレーラー 124mm",
  "Expansion track, 78–108 mm": "伸縮線路 78〜108mm",
  "248 mm double track": "複線直線線路 248mm",
  "62 mm buffer stop": "車止め線路 62mm",
  "R117 45° curve": "曲線線路 R117-45°",
  "R183 45° curve": "曲線線路 R183-45°",
  "R249 15° curve": "曲線線路 R249-15°",
  "R282 45° curve": "曲線線路 R282-45°",
  "R315 45° curve": "曲線線路 R315-45°",
  "R315 15° curve": "曲線線路 R315-15°",
  "R348 45° curve": "曲線線路 R348-45°",
  "R481 15° curve": "曲線線路 R481-15°",
  "R718 15° curve": "曲線線路 R718-15°",
  "#6 electric turnout": "#6 電動ポイント",
  "#4 electric turnout": "#4 電動ポイント",
  " (left)": "（左）",
  " (right)": "（右）",
  "Insulated UniJoiners": "絶縁ユニジョイナー",
  "Terminal UniJoiner (power feed)": "ターミナルユニジョイナー（給電）",
  "Turnout control switch": "ポイントスイッチ",
  // piece notes
  "In Kato's short straight pack with eight 29 mm straights": "29mm 8本と同じ短直線セットに入っています",
  "In Kato's short straight pack with two 45.5 mm straights": "45.5mm 2本と同じ短直線セットに入っています",
  "In Kato's short straight pack B with four 33 mm straights": "33mm 4本と同じ短直線セットBに入っています",
  "In Kato's short straight pack B with four 38 mm straights": "38mm 4本と同じ短直線セットBに入っています",
  "Comes in the box with each #4 turnout": "#4 ポイントに付属しています",
  "In the M1 and M2 sets; check the pack size if buying separately": "M1・M2 セットに入っています。単品で買うときは入数を確認してください",
  "Slides to any length from 78 to 108 mm": "78〜108mm の好きな長さに伸縮します",
  "Concrete-sleeper double track, two tracks 33 mm apart": "コンクリート枕木の複線線路。線路中心間隔 33mm",
  "Very tight: only for small trains such as Pocket Line or B-Train Shorty, not 20 m cars": "急曲線です。ポケットラインやBトレインショーティーなど小型車両専用で、20m車は通れません",
  "Comes with the V1 passing siding and V3 yard sets": "V1 待避線セットと V3 操車場セットに入っています",
  "Box also has an R481 15° curve, left and right 60 mm cut straights and two 64 mm straights": "R481-15° 曲線、左右の 60mm カット直線、64mm 直線2本が付属しています",
  "In the same {part} packs as the {label}s": "{label}と同じ {part} のセットに入っています",
  "{n} insulated joints, 2 joiners each": "絶縁 {n} か所、各2個",
  "One packet (a pair of joiners) per feed": "給電1か所につき1袋（2個入り）",
  "Only if you use Kato's switches rather than your own control": "自作の制御ではなく KATO のスイッチを使う場合のみ",

  // ---- scenery and trains
  "Tree": "木",
  "Shop": "商店",
  "Station building": "駅舎",
  "Station": "駅舎",
  "Platform": "ホーム",
  "About 4 m across": "直径約4m",
  "A small shop, about 6 × 4.5 m": "小さな商店、約6×4.5m",
  "About 18 × 6 m": "約18×6m",
  "As long as one 248 mm straight, which takes about two 20 m cars; it lines itself up beside track you drop it next to":
    "248mm 直線1本分の長さで、20m車がほぼ2両入ります。線路の横に置くと自動で並びます",
  "Train": "電車",
  "Short train": "ショート電車",
  "Short": "ショート",
  "A little red train, with 20 m cars at N gauge size": "Nゲージの20m車サイズの赤い電車",
  "Half-length cars, the size of B-Train Shorty, for tight curves": "Bトレインショーティーくらいの半分の長さの車両。急曲線用",
  "{label}: {n} car, {m} m long": "{label}：{n} 両、長さ {m} m",
  "{label}: {n} cars, {m} m long": "{label}：{n} 両、長さ {m} m",
  "{n} car": "{n} 両",
  "{n} cars": "{n} 両",

  // ---- hints
  "Placed loose. Tap it, then drag to move it or Rotate to turn it": "単独で置きました。タップしてからドラッグで移動、「回転」で向きを変えられます",
  "Drop the train onto some track": "電車は線路の上に置いてください",
  "Lay some track first, then add the train": "先に線路を敷いてから電車を置いてください",
  "{train}. Use + to add cars, drag it along the track": "{train}。＋で車両を増やし、ドラッグで線路に沿って動かせます",
  "{train}. Drag it along the track": "{train}。ドラッグで線路に沿って動かせます",
  "Platform lined up beside the track. Drag to move it, Rotate to turn it": "ホームを線路に沿って並べました。ドラッグで移動、「回転」で向きを変えられます",
  "{label} added. Drag to move it, Rotate to turn it": "{label}を置きました。ドラッグで移動、「回転」で向きを変えられます",
  "Tap an orange end first, to say where the piece goes": "先にオレンジの端をタップして、つなぐ場所を選んでください",
  "Expansion track set to {n} mm": "伸縮線路を {n} mm にしました",
  "Expansion track stretched to {n} mm to meet the next end": "次の端に届くよう伸縮線路を {n} mm に伸ばしました",
  "Expansion track at {n} mm. Tap it to change its length": "伸縮線路 {n} mm。タップすると長さを変えられます",
  "Platform lined up beside the track": "ホームを線路に沿って並べました",
  "Joined up": "つながりました",
  "End of {label}: pick a piece to join on here, or Delete to remove this piece": "{label}の端です。つなぐ線路を選ぶか、「削除」でこの線路を外します",
  "Joint: Normal passes power on, Gap cuts it (a block edge), Feed brings power in": "継ぎ目：通常は電気を通し、絶縁は切り（区間の境目）、給電は電気を入れます",
  "{label} selected. Drag to move it": "{label}を選びました。ドラッグで移動できます",
  "{label}, left": "{label}（左）",
  "{label}, right": "{label}（右）",
  "{label} selected. Drag to move it and the {n} pieces joined to it": "{label}を選びました。ドラッグすると、つながった {n} 本と一緒に動きます",
  "Turned round": "向きを変えました",
  "Looking for pieces that fit…": "合う線路を探しています…",
  "Joined with {steps}": "{steps} でつなぎました",
  "That file isn't a layout: {msg}": "レイアウトのファイルではありません：{msg}",
  "Layout opened": "レイアウトを開きました",

  // ---- auto-join
  "There are no two open ends to join": "つなげる端が2つありません",
  "That end is already joined": "その端はもうつながっています",
  "That gap is too short for any piece: delete the piece next to it and join again, and an expansion track can fill the space":
    "すき間が短すぎて入る線路がありません。隣の線路を外してからもう一度「つなぐ」を押すと、伸縮線路で埋められます",
  "Couldn't find a fit quickly: lay a few pieces towards the other end, then try again":
    "すぐには見つかりませんでした。反対側の端に向けて何本か敷いてから、もう一度試してください",
  "Couldn't find standard pieces that fit there": "そこに合う標準の線路が見つかりませんでした",
  "expansion track at {n} mm": "伸縮線路 {n} mm",
};
