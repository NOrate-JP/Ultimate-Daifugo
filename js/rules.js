/* 究極大富豪 - ルール定義（全ローカルルール） */
(function () {
  const UD = (window.UD = window.UD || {});
  const B = (id, cat, name, def, desc) => ({ id, cat, name, type: 'bool', def, desc });
  const S = (id, cat, name, options, def, desc) => ({ id, cat, name, type: 'select', options, def, desc });

  UD.RULE_CATS = ['基本', '交換・階級', '上がり・勝敗', '革命', 'しばり', '特殊な出し方', '3〜6', '7〜10', 'J〜2・ジョーカー', '進行', '自作ルール'];

  UD.RULE_DEFS = [
    // ===== 基本 =====
    S('jokers', '基本', 'ジョーカー枚数', [[0, '0枚'], [1, '1枚'], [2, '2枚']], 1, 'デッキに入れるジョーカーの枚数。'),
    S('jokerRole', '基本', 'ジョーカーの役割', [['both', '万能＋最強'], ['strong', '最強のみ']], 'both', '万能：他のカードの代わりにもなる。最強のみ：単体（またはジョーカーだけの組）でしか出せない。'),
    B('jokerRevWeak', '基本', '革命中のジョーカーは最弱', false, '革命中、ジョーカー単体は最弱になる（ジョーカー上がり禁止とは別）。'),
    B('jokerReturn', '基本', 'ジョーカー返し', false, 'ジョーカー1枚出しに、もう1枚のジョーカーで返せる。'),
    B('spade3', '基本', 'スペ3返し', true, 'ジョーカー1枚出しに♠3の1枚出しで勝てる。場が流れる。'),
    B('lockPass', '基本', 'スルーパス禁止', false, '一度パスすると、その場が流れるまで出せない。OFFなら順番が回ってくればまた出せる。'),
    B('leaderPass', '基本', '親のパス', false, '場が空でもパスできる。全員が親パスしたら、次の親は必ず出す。'),
    B('agariNagashi', '基本', '上がり流し', false, '誰かが上がった瞬間に場が流れ、次の人が親になる。'),
    B('effectGroup', '基本', 'ペア発動', true, '数字の効果（8切り・5飛びなど）が、2枚以上の組で出したときも発動する。'),
    B('effectSeq', '基本', '階段発動', true, '数字の効果が、階段に含まれていても発動する。'),
    S('startCard', '基本', '最初の親', [['D3', '♦3を持つ人'], ['S3', '♠3を持つ人'], ['H14', '♥Aを持つ人'], ['random', 'じゃんけん（ランダム）']], 'D3', '1戦目の親の決め方。'),
    B('startMustInclude', '基本', '親決めカードを初手に含める', true, '最初の親は、親決めカード（♦3など）を含めて出さなければならない。'),
    S('startLater', '基本', '2戦目以降の親', [['poor', '大貧民'], ['rich', '大富豪'], ['same', '1戦目と同じ方法']], 'poor', '2戦目以降に誰から始めるか。'),
    S('dealRemainder', '基本', '端数の配り方', [['random', 'ランダムな人から配る'], ['poor', '階級の低い人から配る'], ['blind', 'ブラインドカード（除外）']], 'random', '人数で割り切れないカードの扱い。ブラインドカードは誰にも配らず伏せておく。'),
    S('seatChange', '基本', '席替え', [['fixed', '固定'], ['random', '毎回ランダム'], ['rank', '階級順（昇順）'], ['rankRev', '階級の逆順（降順）']], 'fixed', 'ラウンドごとの席順（＝手番の順番）。'),
    B('spadeReturn', '基本', 'スペード返し（割り込み）', false, '1枚出しの効果カード（8切り・5飛びなど）が出たとき、同じ数字の♠1枚で割り込み、効果を打ち消せる。'),

    // ===== 交換・階級 =====
    B('exchange', '交換・階級', 'カード交換', true, '2戦目以降、富豪⇄貧民は1枚、大富豪⇄大貧民は2枚、超富豪⇄超貧民は3枚。下位は最強のカードを献上し、上位は好きなカードを同じ枚数返す（平民は交換なし）。'),
    S('exchangeOrder', '交換・階級', '交換の順番', [['loser', '負け先（献上を受け取ってから返す）'], ['simul', '同時（お互い先に選んで一斉に交換）']], 'loser', '負け先：下位が先に最強カードを渡し、上位はそれを見てから返す。同時：上位は受け取る前に返すカードを選び、全員一斉に交換する（伏せ交換ON時は負け先）。'),
    B('jokerExempt', '交換・階級', 'ジョーカーの交換免除', false, '献上するとき、ジョーカーは渡さなくてよい。'),
    S('defense', '交換・階級', '防衛／王政防衛', [['off', 'OFF'], ['defense', '防衛（連続大富豪で+1枚）'], ['royal', '王政防衛（連続回数+1枚）']], 'off', '防衛：大富豪を守ると、次回の大貧民との交換が1枚増える（大貧民から大富豪になった人は3枚、そのまま守っても3枚）。王政防衛：連続で大富豪になった回数＋1枚（手札が足りなければ、少ない方の枚数まで）。'),
    B('zettaiOusei', '交換・階級', '絶対王政', false, '通常の交換の代わりに、1位以外の全員が1位へ最強カードを献上（2位が1枚・3位が2枚…最下位が最多）。1位は同じ枚数を返す。'),
    B('dokkinhou', '交換・階級', '独占禁止法', false, '交換後、大富豪の手札に2とジョーカーが合わせて5枚以上あれば、2を他の全員に1枚ずつ配り、各自は好きなカードを1枚返す。'),
    B('fuseKoukan', '交換・階級', '伏せ交換', false, '献上の代わりに、大富豪側が相手の手札（強さ順に裏向きで並ぶ）から好きな位置のカードを抜き取る。'),
    B('torihiki', '交換・階級', '取引', false, '平民が2人以上いるとき、平民同士で「同じ数字でマークが違うカード」を1枚ずつ交換できる（片方が出したカードに、もう片方が同じ数字・別マークのカードで応じたら成立。応じなくてもよい）。'),
    B('datsuzei', '交換・階級', '脱税', false, '献上するカードを自分で選ぶ。最強でないカードを渡すと脱税。脱税した人が、献上したカードより強いカードを出したら「明確な証拠」として発覚し、処分を受ける（処分は「脱税の処分」で決める）。'),
    B('tenpen', '交換・階級', '天変地異', false, '配札時、大貧民の手札がすべて10以下（J以上もジョーカーもなし）なら、大富豪と手札を丸ごと交換する（交換は行わない）。'),
    B('miyakoochi', '交換・階級', '都落ち', true, '前回の大富豪が1番に上がれなかった場合、その時点で大貧民に転落する。'),
    B('miyakoTax', '交換・階級', '都税（賠償金）', false, '都落ちが起きた次のラウンドは、1位と最下位の交換枚数が1枚増える。'),
    B('kyouochi', '交換・階級', '京落ち', false, '大富豪が1番に上がった時点で、富豪は手札を捨て山に移して負け（次回は大貧民）。都落ちがOFFのときは、富豪以外が1番に上がった時点で富豪が負けになる（4人以上）。'),
    B('gekokujo', '交換・階級', '下克上', false, '大貧民が1番に上がると、そのラウンドは即終了し、全員の階級が逆転する（都落ちより優先）。'),

    // ===== 上がり・勝敗 =====
    B('finJoker', '上がり・勝敗', 'ジョーカー上がり禁止', true, '最後の1手にジョーカーを含むと反則負け（最下位）。'),
    B('finTwo', '上がり・勝敗', '2上がり禁止', true, '最後の1手に2（革命中は3）を含むと反則負け。'),
    B('finEight', '上がり・勝敗', '8切り上がり禁止', true, '最後の1手に8を含むと反則負け（8切りON時）。'),
    B('finSpade3', '上がり・勝敗', '♠3上がり禁止', true, '♠3の1枚出しで上がると反則負け（スペ3返しON時）。'),
    B('finEleven', '上がり・勝敗', '11上がり禁止', false, '最後の1手にJを含むと反則負け。'),
    B('finSpecial', '上がり・勝敗', '特殊効果上がり禁止', false, '最後の1手に、効果がONになっている数字（5飛びの5、10捨ての10など）を含むと反則負け。'),
    B('dokan', '上がり・勝敗', 'どかん', false, '誰かがカードを出すたびに（特殊効果より先に）判定。場に出ている全カードの数字の合計と、手札の合計が同じプレイヤーは「どかん」で勝利（A=1、J=11、Q=12、K=13、ジョーカー=0）。複数いたら、今の手番に近い人から上位。どかんで上がっても都落ち・京落ちは起きない。ギロチン時計と併用不可。'),
    B('guillotine', '上がり・勝敗', 'ギロチン時計', false, '2戦目以降、大貧民がカード交換の後にn（10〜50）を決める。誰かがパスするたびにカウンターが1減り、n回目にパスした人はその時点で負け（次回は大貧民）。どかんと併用不可（全部入りではギロチン時計を優先）。'),
    B('monopoly', '上がり・勝敗', 'モノポリー', false, '交換後、1つのマークの3〜2の13枚が全部そろっていたら即上がり（ジョーカー不可）。'),
    B('taepodong', '上がり・勝敗', 'テポドン', false, '同じ数字4枚＋ジョーカー2枚の6枚を出すと、革命が起き（革命がOFFでも）、そのまま上がり（ジョーカー2枚時）。'),
    B('daikakumei', '上がり・勝敗', '大革命', false, '親のとき2を4枚出すと、革命を起こしてそのまま上がり（2上がり禁止でも勝利）。'),
    B('relief', '上がり・勝敗', '物資救援', false, '大貧民は1ラウンドに1回、自分の番に場のカードを全部拾って親になれる。'),
    B('yoyuu', '上がり・勝敗', '大富豪の余裕', false, '前回の大富豪は、最初の自分の番は必ずパスしなければならない。'),

    // ===== 革命 =====
    S('revolution', '革命', '革命', [[0, 'OFF'], [4, '4枚以上'], [5, '5枚以上']], 4, '同じ数字を規定枚数以上出すと、カードの強さが逆転する。'),
    B('revDelay', '革命', '遅延革命', false, '革命の効果が、場が流れてから発生する（ONでない場合は即時）。'),
    S('revReturn', '革命', '革命返し', [['after', '革命後の強さで返す'], ['before', '革命前の強さで返す'], ['none', '革命返しなし']], 'after', '革命の場に4枚組を出して革命を戻すときの強さの基準。なしの場合、革命の場に出した4枚組では革命が起きない。'),
    B('revolutionKeep', '革命', '革命の維持', false, '革命状態のまま次のラウンドに持ち越す。'),
    B('jokerInRev', '革命', 'ジョーカーを含む革命', true, 'ジョーカーを含む組でも革命が起きる。OFFなら同じ数字だけで規定枚数が必要。'),
    B('jokerPairRev', '革命', 'ジョーカー革命', false, 'ジョーカー2枚を出すと革命。'),
    S('seqRevolution', '革命', '階段革命', [[0, 'OFF'], [4, '4枚以上'], [5, '5枚以上'], [6, '6枚以上']], 4, '規定枚数以上の階段を出すと革命。'),
    B('coup', '革命', 'クーデター', false, '9を3枚出すと革命。'),
    B('nanasan', '革命', 'ナナサン革命', false, '7を3枚出すと革命。'),
    B('omen', '革命', 'オーメン', false, '6を3枚出すと革命が起き、そのラウンド終了まで革命・8切り・しばりなど、カードを出して起きる効果が全て無効になる（パスや場が流れる処理はそのまま）。'),
    B('shukyo', '革命', '宗教革命', false, 'Kを4枚出すと宗教革命。強さが A＜2＜3…＜J＜K＜Q（Qが最強）になり、以後の場は親の数字の偶奇しばりが付く。もう一度で元に戻る。'),
    B('zettaiRev', '革命', '絶対革命', false, '数字と同じ枚数（3を3枚・4を4枚・5を5枚・6を6枚、ジョーカー可）で出すと、その数字がラウンド終了まで最強になる。'),
    B('yuugou', '革命', '融合革命', false, 'カタパルトで場と合わせて革命の枚数に達すると革命。出した人は1回、場の持ち主は2回手番を休む。'),
    B('oikaku', '革命', '追革', false, 'ペアの場に同じ数字のペアを出すと革命が起き、場が流れて出した人が親になる。'),
    S('superRev', '革命', '超革命／核爆弾', [[0, 'OFF'], [5, '超革命（5枚以上）'], [6, '核爆弾（6枚以上）']], 0, 'そのラウンド最初の革命が規定枚数以上だと、以後そのラウンドは革命が起きなくなる。'),
    B('revNagashi', '革命', '革命流し', false, '革命を起こした組に8が含まれていると場が流れる（8切りがOFFでも）。'),
    B('blackSeven', '革命', 'ブラックセブン', false, '革命中（逆転中）、黒の7（♠7・♣7）はジョーカー以外の全てに勝つ。黒7のペアも同様。レッドセブンと併用不可。'),
    B('redSeven', '革命', 'レッドセブン', false, '通常時、赤の7（♥7・♦7）はジョーカー以外の全てに勝つ。赤7のペアも同様。ブラックセブンと併用不可。'),

    // ===== しばり =====
    B('shibari', 'しばり', 'マークしばり', true, '同じマークが続けて出されると、場が流れるまでそのマークしか出せない。'),
    S('shibariTurns', 'しばり', 'しばりの発生条件', [[2, '2人連続'], [3, '3人連続']], 2, '何人連続で同じマーク（色・数字）が続いたらしばりになるか。'),
    B('colorShibari', 'しばり', '色しばり', false, '同じ色（赤／黒）が続くと、場が流れるまでその色しか出せない。'),
    B('numShibari', 'しばり', '数字しばり（階段しばり）', false, '1つずつ上の数字が続くと、以後も1つ上の数字しか出せない（革命中は下）。'),
    B('gekiShibari', 'しばり', '激しばり', false, '同じマークかつ1つ上の数字が続くと、マークしばりと数字しばりが同時にかかる。'),
    B('kataShibari', 'しばり', '片しばり', false, '複数枚出しで、1枚でも同じマークが続くと、以後そのマークを含む組しか出せない。'),
    B('fiveColor', 'しばり', '5色しばり', false, '5を1枚で出すと、その5の色でしばりがかかる（他のしばりは解除）。'),
    B('qUnlock', 'しばり', 'Q解き', false, 'しばり中にQを出すと、しばりが解除される。'),

    // ===== 特殊な出し方 =====
    S('sequence', '特殊な出し方', '階段', [[0, 'OFF'], [2, '2枚以上'], [3, '3枚以上'], [4, '4枚以上']], 3, '同じマークの連番をまとめて出せる。'),
    B('seqStack', '特殊な出し方', '階段重ね', true, '345の次に456のように、1つずつ上なら重なっていても出せる。OFFなら678以上が必要。'),
    B('tunnel', '特殊な出し方', 'トンネル', false, 'K-A-2-3のように、2と3をつないだ階段を出せる。'),
    B('arithmetic', '特殊な出し方', '等差数列（跳びストレート）', false, '同じマークで等間隔（3-5-7、4-7-10など）の3枚以上を出せる。同じ間隔・枚数のものでしか返せない。'),
    B('emperor', '特殊な出し方', 'エンペラー', false, '4種類のマークがそろった4枚の連番。4枚の階段に勝ち、出すと場が流れる。'),
    B('downNumber', '特殊な出し方', 'ダウンナンバー', false, '1枚出しの場に、同じマークで1つ弱いカードを出せる。'),
    B('shitagiri', '特殊な出し方', '下切り', false, '1枚出しの場に、同じマークで1つ弱いカードを出すと場が流れる。'),
    B('catapult', '特殊な出し方', 'カタパルト', false, '場と同じ数字を持っていれば出せる。場のカードと合わせて新しい組（枚数が増える）になる。'),
    B('guerrilla', '特殊な出し方', 'ゲリラ兵', false, '場と同じ数字を、より多い枚数で出せる。以後はその数字をさらに多い枚数でしか出せない。'),
    B('jeanne', '特殊な出し方', 'ジャンヌダルク', false, 'Qを（階段以外で）出すと、出したQと同じ枚数のKを手札から脇に置く（Kが足りなければあるだけ）。脇のKは場に影響せず、場が流れたら捨て山へ。ブラッディメアリと併用不可。'),

    // ===== 3〜6 =====
    B('sandstorm', '3〜6', '砂嵐', false, '3を3枚出すと、3枚出しの場なら何にでも勝ち、場が流れる。'),
    B('zombie', '3〜6', 'ゾンビ', false, '3を3枚出すと、捨て山から1枚選んで次の人に渡す。'),
    B('salvage', '3〜6', 'サルベージ', false, '3を出した場が流れたとき、3を出した人は捨て山から1枚選んで手札に加える（自分が出したカードは除く）。階段に3が含まれる場合は起きない。'),
    B('fourStop', '3〜6', '4止め（割り込み）', false, '8切りが出たとき、8の枚数の2倍の4（8が1枚なら4を2枚）で割り込んで8切りを止められる。'),
    B('death', '3〜6', 'DEATH', false, '4を3枚出すと、他の全員が最強のカードを1枚捨てる。'),
    B('fourCut', '3〜6', '4切り', false, '4を含むカードを出すと場が流れる。'),
    B('countdown', '3〜6', '終焉のカウントダウン', false, '前回の大貧民が4を1枚だけ出すと、n（4〜10）を指定。誰かがパスするたびにカウンターが1減り、カウンターが1のときにパスした人は負け（次回は大貧民）。'),
    B('thief', '3〜6', 'シーフ', false, '4を3枚出すと、前後どちらかの人を指名し、最強のカード（ジョーカー含む）を受け取る。相手が大貧民なら2枚、それ以外なら1枚。前回の大富豪は使えない。'),
    B('deathSentence', '3〜6', '死の宣告', false, '4を4枚出すと1人を指名。そのラウンド中に指名された人がパスすると負け（次回は大貧民）。ただし、4の4枚組が出た場ではパスしても負けにならない。'),
    B('fiveSkip', '3〜6', '5飛び', false, '5を出すと、次の人の番を飛ばす（「5飛び：出した枚数分飛ばす」がONなら枚数分）。'),
    B('redFive', '3〜6', '赤い5', false, '赤の5を1枚で出すと、相手を1人選び、2人の手札を混ぜて同じ枚数ずつ配り直す（合計が奇数なら、元々手札が多かった方に1枚多く）。'),
    B('fiveCut', '3〜6', '5切り', false, '革命中に5を出すと場が流れる（5の4枚組を除く）。'),
    B('sixCut', '3〜6', '6切り', false, '革命中に6を出すと場が流れる（6の4枚組を除く）。'),
    B('damian', '3〜6', 'ダミアン', false, '6を3枚出すと、その場が流れるまでにパスした人は負け。'),
    B('satan', '3〜6', 'サタン', false, '6を3枚出すと、捨て山から1枚選んで拾う。'),
    B('sixBack', '3〜6', '6戻し', false, '11バック中に6を出すと、11バックが解除される。'),
    B('rokurokubi', '3〜6', 'ろくろ首', false, '2枚出しのとき、6を2枚出すと場が流れる（出せる場でのみ。7以上のペアが出ている場では使えない／革命中は5以下が出ている場では使えない）。'),

    // ===== 7〜10 =====
    B('sevenPass', '7〜10', '7渡し', true, '7を出すと、出した7の枚数と同じ枚数のカードを手札から選んで次の人に渡す。'),
    B('sevenCut', '7〜10', '7切り', false, '革命中に7を出すと場が流れる（7の4枚組を除く）。'),
    B('sevenAttach', '7〜10', '7付け', false, '7を出すと、出した7の枚数と同じ枚数のカードを手札から選んで場に出す（表向きで添えるだけで、場の強さには影響しない。場が流れたら捨て山へ）。'),
    B('blackSevenDraw', '7〜10', '黒7', false, '黒の7（♠7・♣7）を含む手を出すと、その手の総枚数分だけ捨て山からランダムに引く。黒7で上がった場合と、捨て山がその枚数以下の場合は起きない。'),
    B('sevenCounter', '7〜10', '7カウンター（割り込み）', false, '8切りが出たとき、8と同じ枚数の7で割り込んで8切りを止められる。'),
    B('luckySeven', '7〜10', 'ラッキーセブン', false, '7を3枚出すとそのプレイヤーは勝利。その場は全員に番が回るが、カードは出せない。'),
    B('eightCut', '7〜10', '8切り', true, '8を含むカードを出すと場が流れ、出した人が続けて親になる。'),
    B('eightSeq', '7〜10', '階段の8切り', true, '階段に8が含まれていても8切りになる。'),
    B('strongEight', '7〜10', '強化8切り', false, '8を3枚出すと場が流れ、場のカードは捨て山ではなくゲームから除外される。除外したカードは次のラウンド以降も使わない。'),
    B('nineReverse', '7〜10', '9リバース', false, '9を出すと順番が逆回りになる。'),
    B('nineReturn', '7〜10', '9戻し', false, '9を出すと、出した9の枚数と同じ枚数のカードを手札から選んで直前の人に渡す（足りなければ全部）。階段に9が含まれる場合は起きない。ジョーカーは数えない。'),
    B('nineShuffle', '7〜10', '9シャッフル', false, '9を2枚出すと、他の人の席順を自由に並べ替えられる。場は流れ、自分の新しい次の人が親になる。'),
    B('ambulance', '7〜10', '救急車', false, '2枚出しのとき、9を2枚出すと場が流れる（出せる場でのみ。10以上のペアが出ている場では使えない／革命中は8以下が出ている場では使えない）。'),
    B('galaxy', '7〜10', '銀河鉄道', false, '9を3枚出すと、手札から2枚を選んで脇に置き（場が流れたら捨て山へ）、捨て山からランダムに2枚引く。捨て山が1枚以下、または出した後の手札が1枚以下なら起きない。'),
    B('nineBet', '7〜10', '9賭け', false, '9を出すと、出した9の枚数だけ人を指名（同じ人を何度でも）。指名された人は、9を出した人の手札を見ずに1枚選んで捨てさせる。その後、場が流れる。'),
    B('tenDiscard', '7〜10', '10捨て', true, '10を出すと、出した枚数まで好きなカードを捨てられる。'),
    B('tenSkip', '7〜10', '10飛び', false, '10を出すと、次の人の番を飛ばす（10を何枚出しても飛ばすのは1人）。'),
    B('tenReturn', '7〜10', '10返し（割り込み）', false, '8だけで出された8切りに対して、その8と同じマークの10を1枚出して割り込み、場を流して自分が親になれる（ジョーカーで代用不可）。'),

    // ===== J〜2・ジョーカー =====
    B('elevenBack', 'J〜2・ジョーカー', '11バック（Jバック）', true, 'Jを出すと、場が流れるまでカードの強さが逆転する（Jが重なったときの扱いは「11バックの重複」で決める）。'),
    B('strong11', 'J〜2・ジョーカー', '強化11バック', false, 'Jを3枚出すと、その場と次の場の2回分、強さが逆転する。'),
    B('igen', 'J〜2・ジョーカー', '威厳', false, 'J・Q・Kを含む階段を出すと場が流れる。'),
    B('queenBomber', 'J〜2・ジョーカー', '12ボンバー（Qボンバー）', false, 'Qを出すと、出した枚数分の数字を指定。全員の手札からその数字が消える。'),
    B('qLove', 'J〜2・ジョーカー', 'Qラブ', false, 'Qを（階段以外で）出すと、枚数分だけ捨て山から選んで拾い（自分が出したカードは除く）、続けてもう一度自分の番になる。'),
    B('qReverse', 'J〜2・ジョーカー', 'Qリバース', false, 'Qを出すと順番が逆回りになる。'),
    B('qCut', 'J〜2・ジョーカー', 'Q切り', false, 'Qを出すと場が流れる。'),
    B('bloodyMary', 'J〜2・ジョーカー', 'ブラッディメアリ', false, 'Qを3枚出すと、他の全員が最強のカードを2枚（手札が1枚ならその1枚）脇に捨てる（場が流れたら捨て山へ）。ジャンヌダルクと併用不可。'),
    B('kingPastor', 'J〜2・ジョーカー', 'キング牧師', false, 'Kを出すと、全員が好きなカードを1枚ずつ次の人に渡す。'),
    B('kingPrivilege', 'J〜2・ジョーカー', '王の特権', false, 'Kを3枚出すと、前後どちらかの人と手札を丸ごと交換できる。'),
    B('reKing', 'J〜2・ジョーカー', 'Re:KING', false, 'Kを出すと、場の全員がシャッフルした捨て山から、出したKの枚数分ずつ引く。捨て山が足りなければ起きない。'),
    B('nero', 'J〜2・ジョーカー', 'ネロ', false, 'Kを3枚出すと、他の各プレイヤーの手札を見て、それぞれから好きなカードを1枚ずつ奪う。'),
    B('kReverse', 'J〜2・ジョーカー', 'Kリバース', false, 'Kを出すと、場が流れるまで順番が逆回りになる。'),
    B('arthur', 'J〜2・ジョーカー', 'アーサー', false, 'Kを3枚出すと、ラウンド終了までジョーカー単体の強さが10とJの間になる。'),
    B('blackMarket', 'J〜2・ジョーカー', '闇市', false, 'Aを3枚出すと1人を指名。自分の好きな2枚と、相手の最強の2枚を交換する。'),
    B('aTax', 'J〜2・ジョーカー', 'A税収', false, '場にカードがあるときAを出すと、直前に出ていたカードを手札に拾い、次の人を飛ばす（カタパルト・ゲリラ兵・追革で出したときは発動しない）。'),
    B('nextAce', 'J〜2・ジョーカー', '次期エース', false, 'Aを出した後に場が流れると、場を流した人の代わりにAを出した人が親になる（後から出したA優先）。階段で出した場合とAで上がった場合は起きない。'),
    B('twoBack', 'J〜2・ジョーカー', '2バック', false, '2を出すと、場が流れるまで強さが逆転する。'),
    B('tyrant', 'J〜2・ジョーカー', '暴君', false, '2を出すと、他の全員が捨て山からランダムに1枚拾う（革命中は出した本人だけが拾う）。捨て山が足りなければ起きない。'),
    B('assassin', 'J〜2・ジョーカー', '暗殺', false, '2の1枚出しに3の1枚出しで勝ち、場が流れる（革命中は3に2で勝てる）。'),

    // ===== 進行 =====
    S('rounds', '進行', 'ラウンド数', [[1, '1回戦'], [3, '3回戦'], [5, '5回戦'], [8, '8回戦'], [10, '10回戦'], [99, '無制限']], 5, '何回戦で最終結果を出すか。ホストはラウンド結果画面の「ここで終了」か、ゲーム中の⏏ボタンでいつでも終了できる。'),
    B('scoring', '進行', 'スコア制度', true, 'ON：貧民を0点として、順位が1つ上がるごとに+1、下がるごとに-1（6人戦は4位が0点）。ラウンド数が決まっている場合は最終ラウンドのスコアが2倍。合計スコアで最終順位を決める。OFF：最後のラウンドの順位がそのまま最終順位。'),
    S('rankNames6', '進行', '6人戦の階級名', [['heimin', '大富豪/富豪/平民/平民/貧民/大貧民'], ['super', '超富豪/大富豪/富豪/貧民/大貧民/超貧民']], 'heimin', '6人で遊ぶときの階級の呼び方。'),
    S('targetScore', '進行', '目標スコア', [[0, 'なし'], [5, '5点'], [10, '10点'], [20, '20点'], [30, '30点']], 0, 'スコア制度ON時、誰かが目標スコアに達したらゲーム終了。'),
    S('turnTime', '進行', '秒読み（オンライン）', [[0, '無制限'], [15, '15秒'], [30, '30秒'], [60, '60秒']], 30, '1手ごとの制限時間。時間切れは自動でパス（親なら自動で出す）。CPU戦では無効。'),
    S('timeBank', '進行', '持ち時間（オンライン）', [[0, 'なし'], [60, '1分'], [180, '3分'], [300, '5分']], 0, '各自の持ち時間。使い切るまでは秒読みが減らず、使い切ると秒読みになる。'),
    S('cpuSpeed', '進行', 'CPUの速さ', [[450, '速い'], [900, '普通'], [1500, 'ゆっくり']], 900, 'CPUが考える時間。'),
    B('rogue', '進行', 'ローグライクモード', false, '毎ラウンドの開始前に、全員にローカルルールが3つ提示され、1つ選んで獲得する。獲得したルールはラウンドごとに積み重なっていく（適用範囲は「ローグライクの適用範囲」で決める）。'),
    S('ruleScope', '進行', 'ルール適用', [['global', '全体'], ['individual', '個別']], 'global', '全体：ONのルールは全員に適用。個別：カードの効果や役などのルールを、プレイヤーごとにON/OFFできる（その人が出したときだけ効果が出る）。'),
    S('ruleChange', '進行', 'ラウンド間のルール変更', [['none', '変更なし'], ['master', 'マスターが決める'], ['loser', '最下位が決める'], ['each', '各々が決める']], 'none', 'ラウンド終了後にルールを変更する。マスター（ホスト）は自由に変更。最下位／各々の場合は、1人1箇所ずつON/OFFを切り替えられる（下位の人から順番）。変更は次のラウンドから全員に適用。'),
    // ※コード互換のため新しい項目は末尾に追加
    S('rogueScope', '進行', 'ローグライクの適用範囲', [['choose', '選べる'], ['self', '自分のみ'], ['all', '全体']], 'choose', 'ローグライクモードで獲得したルールを誰に適用するか。選べる：獲得するたびに「自分だけ」か「全員」かを選ぶ（上がり禁止などを全員に押し付けられる）。'),
    S('datsuzeiPenalty', '交換・階級', '脱税の処分', [['out', '違反者は負け（次回は大貧民）'], ['redo', 'ゲームを無効にして配り直し']], 'out', '脱税が発覚したときの処分。配り直しの場合は、そのラウンドの開始時の階級で配り直して交換からやり直す。'),
    B('daikakumeiA', '上がり・勝敗', '大革命（A3枚を含む革命）', false, '親のとき、Aを3枚含む革命（4枚以上）を出しても大革命になり、そのまま上がり。'),
    B('fiveSkipCount', '3〜6', '5飛び：出した枚数分飛ばす', false, '5飛びで、出した5の枚数分だけ人を飛ばす（OFFなら何枚でも1人）。'),
    B('elevenFirstOnly', 'J〜2・ジョーカー', '11バックの重複', false, 'ON：場が流れた後の最初のJだけ11バックが起きる。OFF：Jが出るたびに強さが反転する。'),
    B('tableau2p', '基本', '2人戦の場札ルール', true, '2人で遊ぶときだけ有効。手札の前に、各自4列×3枚の場札を裏向きに配り、最前の4枚を表にする。残りは手札として交互に配り切る。表の場札は手札と同じように出せて（場札だけ・手札と組み合わせてもOK）、出したらその列の次のカードを表にする。手札と場札を全て出し切ったら上がり。このルールでは♦3スタートとカード交換はなく、1回目はランダム、2回目以降は貧民から始める。'),
    S('rogueLoser', '進行', 'ローグライク：最下位の獲得数', [[1, '1つ'], [2, '2つ'], [3, '3つ']], 1, 'ローグライクモードで、前のラウンドの最下位が獲得できるルールの数。'),
  ];
  // 個別適用できるルール（出した人ごとに効果が決まるもの）
  const INDIV_CATS = ['革命', 'しばり', '特殊な出し方', '3〜6', '7〜10', 'J〜2・ジョーカー'];
  const INDIV_EXTRA = ['spade3', 'jokerReturn', 'jokerRevWeak', 'spadeReturn', 'finJoker', 'finTwo', 'finEight', 'finSpade3', 'finEleven', 'finSpecial', 'dokan', 'relief', 'taepodong', 'daikakumei'];
  UD.isIndivRule = (d) => d.type === 'bool' && (INDIV_CATS.includes(d.cat) || INDIV_EXTRA.includes(d.id));
  UD.INDIV_IDS = UD.RULE_DEFS.filter(UD.isIndivRule).map((d) => d.id);
  // ラウンド間に1箇所だけ変更できるルール（進行設定以外）
  UD.isEditableOne = (d) => d.cat !== '進行';

  UD.defaultRules = function () {
    const r = {};
    UD.RULE_DEFS.forEach((d) => (r[d.id] = d.def));
    return r;
  };
  // 併用できないルール（先に書いた方を優先）
  UD.EXCLUSIVE = [['guillotine', 'dokan'], ['blackSeven', 'redSeven'], ['bloodyMary', 'jeanne']];
  UD.normalizeRules = function (r) {
    const out = UD.defaultRules();
    if (r) UD.RULE_DEFS.forEach((d) => { if (r[d.id] !== undefined) out[d.id] = r[d.id]; });
    UD.EXCLUSIVE.forEach(([a, b]) => { if (out[a] && out[b]) out[b] = false; });
    out.indiv = r && r.indiv ? JSON.parse(JSON.stringify(r.indiv)) : {};
    out.custom = UD.normalizeCustom ? UD.normalizeCustom(r && r.custom) : [];
    return out;
  };
  UD.isRuleOn = (d, v) => (d.type === 'bool' ? !!v : !(v === 0 || v === 'off'));
  UD.ruleValueLabel = function (d, v) {
    if (d.type === 'bool') return v ? 'ON' : 'OFF';
    const o = d.options.find((x) => x[0] == v);
    return o ? o[1] : String(v);
  };
  const KEEP = ['rogue', 'rogueScope', 'rogueLoser', 'ruleScope', 'ruleChange', 'rounds', 'scoring', 'rankNames6', 'targetScore', 'turnTime', 'timeBank', 'cpuSpeed', 'startCard', 'startLater', 'dealRemainder', 'seatChange', 'jokerRole'];
  function allOff() {
    const r = {};
    UD.RULE_DEFS.forEach((d) => { if (!KEEP.includes(d.id) && d.id !== 'jokers') r[d.id] = d.type === 'bool' ? false : d.options[0][0]; });
    return r;
  }
  function allOn() {
    const r = {};
    UD.RULE_DEFS.forEach((d) => {
      if (KEEP.includes(d.id)) return;
      if (d.type === 'bool') r[d.id] = true;
    });
    return Object.assign(r, { jokers: 2, revolution: 4, sequence: 3, seqRevolution: 5, superRev: 0, defense: 'defense', revReturn: 'after', shibariTurns: 2,
      dokan: false, guillotine: true, jokerRevWeak: false, startMustInclude: true, lockPass: true, leaderPass: false, agariNagashi: false });
  }
  UD.PRESETS = [
    { id: 'standard', name: 'よくあるルール', desc: '革命・階段・8切り・11バック・しばり・スペ3など定番', rules: () => ({}) },
    { id: 'official', name: '五大公式風', desc: '都落ち・スペ3・革命・8切り・しばりだけ', rules: () => Object.assign(allOff(), { revolution: 4, spade3: true, eightCut: true, shibari: true, shibariTurns: 2, miyakoochi: true, exchange: true, lockPass: true,
      finJoker: true, finTwo: true, finEight: true, finSpade3: true, effectGroup: true }) },
    { id: 'party', name: 'パーティ', desc: '5飛び・7渡し・9リバース・10捨て・12ボンバーなど数字効果てんこ盛り', rules: () => ({ jokers: 2, fiveSkip: true, sevenPass: true, nineReverse: true, tenDiscard: true, queenBomber: true, sandstorm: true, ambulance: true, rokurokubi: true, kReverse: true, twoBack: true }) },
    { id: 'chaos', name: '捨て山フル活用', desc: 'サルベージ・Qラブ・サタン・Re:KING・暴君など拾う系中心', rules: () => ({ jokers: 2, salvage: true, satan: true, qLove: true, reKing: true, tyrant: true, blackSevenDraw: true, zombie: true, galaxy: true, tenDiscard: true }) },
    { id: 'all', name: '全部入り', desc: 'ほぼ全てのローカルルールをON（併用できないものは、ギロチン時計・ブラックセブン・ブラッディメアリを優先）', rules: allOn },
    { id: 'none', name: '何もなし', desc: 'ローカルルールなし。純粋な強さ比べ', rules: () => Object.assign(allOff(), { lockPass: true }) },
  ];
  UD.applyPreset = function (id, base) {
    const p = UD.PRESETS.find((x) => x.id === id);
    const keep = {};
    KEEP.forEach((k) => (keep[k] = base[k]));
    return Object.assign(UD.defaultRules(), p ? p.rules() : {}, keep, { indiv: JSON.parse(JSON.stringify(base.indiv || {})), custom: JSON.parse(JSON.stringify(base.custom || [])) });
  };

  // 演出用の効果名 [表示名, サブ, 色, 種類(big/cut/mid/small/rev)]
  UD.FX_INFO = {
    revolution: ['革命', 'REVOLUTION', '#ff3355', 'big'], seqrev: ['階段革命', 'REVOLUTION', '#ff3355', 'big'], coup: ['クーデター', "COUP D'ETAT", '#ff3355', 'big'],
    nanasan: ['ナナサン革命', 'REVOLUTION', '#ff3355', 'big'], jokerRev: ['ジョーカー革命', 'REVOLUTION', '#ff3355', 'big'], omen: ['オーメン', '革命封印', '#b6b6c8', 'big'],
    religion: ['宗教革命', 'Qが最強', '#ffe9a0', 'big'], abs: ['絶対革命', 'ABSOLUTE', '#ffd36b', 'big'], oikaku: ['追革', 'REVOLUTION', '#ff3355', 'big'],
    yuugou: ['融合革命', 'FUSION', '#ff3355', 'big'], taepodong: ['テポドン', 'LAUNCH', '#ff5500', 'big'], daikakumei: ['大革命', 'GRAND REVOLUTION', '#ff3355', 'big'],
    jeanne: ['ジャンヌダルク', 'JEANNE', '#ffb0e0', 'small'],
    revDelay: ['革命予約', '場が流れたら革命', '#ff8899', 'small'], revLock: ['革命封印', 'NO MORE REVOLUTION', '#b6b6c8', 'small'], revApply: ['革命発動', 'REVOLUTION', '#ff3355', 'big'],
    eight: ['8切り', 'EIGHT CUT', '#7ef5ff', 'cut'], strongEight: ['強化8切り', 'EIGHT CUT+', '#7ef5ff', 'cut'], sandstorm: ['砂嵐', 'SANDSTORM', '#e8c27a', 'cut'],
    ambulance: ['救急車', 'AMBULANCE', '#ff6b6b', 'cut'], rokurokubi: ['ろくろ首', 'ROKUROKUBI', '#b98bff', 'cut'], spade3: ['スペ3返し', 'SPADE THREE', '#9db3ff', 'cut'],
    emperor: ['エンペラー', 'EMPEROR', '#ffd36b', 'cut'], shitagiri: ['下切り', 'DOWN CUT', '#9db3ff', 'cut'], revNagashi: ['革命流し', 'CUT', '#ff8899', 'cut'],
    four: ['4切り', 'FOUR CUT', '#7ef5ff', 'cut'], qcut: ['Q切り', 'QUEEN CUT', '#7ef5ff', 'cut'], five: ['5切り', 'CUT', '#7ef5ff', 'cut'], six: ['6切り', 'CUT', '#7ef5ff', 'cut'],
    seven: ['7切り', 'CUT', '#7ef5ff', 'cut'], igen: ['威厳', 'DIGNITY', '#ffd36b', 'cut'], bet: ['9賭け', 'BET', '#c58bff', 'small'],
    eleven: ['11バック', 'JACK BACK', '#5ab8ff', 'mid'], strong11: ['強化11バック', 'JACK BACK+', '#5ab8ff', 'mid'], twoBack: ['2バック', 'TWO BACK', '#5ab8ff', 'mid'],
    sixBack: ['6戻し', 'BACK OFF', '#9db3ff', 'small'], skip: ['5飛び', 'SKIP', '#ff9a3c', 'small'], tenSkip: ['10飛び', 'SKIP', '#ff9a3c', 'small'],
    reverse: ['9リバース', 'REVERSE', '#6dffb0', 'rev'], qReverse: ['Qリバース', 'REVERSE', '#6dffb0', 'rev'], kReverse: ['Kリバース', 'REVERSE', '#6dffb0', 'rev'],
    give: ['7渡し', 'PASS CARDS', '#ffe066', 'small'], nineReturn: ['9戻し', 'RETURN', '#ffe066', 'small'], discard: ['10捨て', 'DISCARD', '#c9c9c9', 'small'],
    attach: ['7付け', 'ATTACH', '#c9c9c9', 'small'], bomber: ['12ボンバー', 'BOMBER', '#ff7a2f', 'small'], bloody: ['ブラッディメアリ', 'BLOODY MARY', '#d0103a', 'mid'],
    death: ['DEATH', '最強カードを捨てろ', '#8f8fa8', 'mid'], thief: ['シーフ', 'THIEF', '#9cff8a', 'small'], sentence: ['死の宣告', 'DEATH SENTENCE', '#8f8fa8', 'mid'],
    countdown: ['終焉のカウントダウン', 'COUNTDOWN', '#8f8fa8', 'mid'], redFive: ['赤い5', 'RED FIVE', '#ff5a6e', 'small'], fiveColor: ['5色しばり', 'COLOR LOCK', '#f5c96a', 'small'],
    damian: ['ダミアン', 'パスしたら負け', '#a01030', 'mid'], satan: ['サタン', 'SATAN', '#a01030', 'small'], blackDraw: ['黒7', 'DRAW', '#666', 'small'],
    lucky: ['ラッキーセブン', 'LUCKY SEVEN', '#ffe066', 'big'], shuffle: ['9シャッフル', 'SEAT SHUFFLE', '#6dffb0', 'small'], galaxy: ['銀河鉄道', 'GALAXY EXPRESS', '#7ea0ff', 'mid'],
    zombie: ['ゾンビ', 'ZOMBIE', '#7fbf5a', 'small'], salvage: ['サルベージ', 'SALVAGE', '#7ee3ff', 'small'], qLove: ['Qラブ', 'QUEEN LOVE', '#ff8ad8', 'small'],
    qUnlock: ['Q解き', 'UNLOCK', '#f5c96a', 'small'], kingPastor: ['キング牧師', 'I HAVE A DREAM', '#ffd36b', 'small'], privilege: ['王の特権', 'PRIVILEGE', '#ffd36b', 'small'],
    reKing: ['Re:KING', 'DRAW', '#ffd36b', 'small'], nero: ['ネロ', 'NERO', '#ffd36b', 'small'], arthur: ['アーサー', 'JOKER WEAKENED', '#ffd36b', 'mid'],
    blackMarket: ['闇市', 'BLACK MARKET', '#444', 'small'], aTax: ['A税収', 'TAX', '#ffe066', 'small'], nextAce: ['次期エース', 'NEXT ACE', '#ffe066', 'small'],
    tyrant: ['暴君', 'TYRANT', '#a01030', 'small'], assassin: ['暗殺', 'ASSASSIN', '#9db3ff', 'cut'], jokerReturn: ['ジョーカー返し', 'JOKER', '#d49bff', 'small'],
    catapult: ['カタパルト', 'CATAPULT', '#ffd36b', 'small'], guerrilla: ['ゲリラ兵', 'GUERRILLA', '#7fbf5a', 'small'], down: ['ダウンナンバー', 'DOWN', '#9db3ff', 'small'],
    shibari: ['しばり', 'SUIT LOCK', '#f5c96a', 'small'], colorShibari: ['色しばり', 'COLOR LOCK', '#f5c96a', 'small'], numShibari: ['数字しばり', 'NUMBER LOCK', '#ff9a3c', 'small'],
    kataShibari: ['片しばり', 'PARTIAL LOCK', '#f5c96a', 'small'], gekiShibari: ['激しばり', 'DOUBLE LOCK', '#ff9a3c', 'mid'],
  };
})();

/* ===== 自作ルール（ベータ） ===== */
(function () {
  const UD = window.UD;
  // ※コードの互換のため、新しいタイミングは末尾に追加（画面の並び順は CUSTOM_TIMING_ORDER）
  UD.CUSTOM_TIMINGS = [['instant', '即時'], ['clear', '場が流れるまで'], ['lap', '1周するまで'], ['round', 'ラウンド終了まで'], ['always', '常時（カードの性質）'], ['next', '次のカードが出されるまで']];
  UD.CUSTOM_TIMING_ORDER = ['instant', 'next', 'clear', 'lap', 'round', 'always'];
  // timing: instant=即時 / duration=期間 / always=常時
  UD.CUSTOM_EFFECTS = [
    { id: 'revolution', kind: 'instant', name: '革命が起こる', text: '革命が起こる' },
    { id: 'cut', kind: 'instant', name: '場が流れる', text: '場が流れて、出した人が親になる' },
    { id: 'skip', kind: 'instant', name: '人を飛ばす', num: [1, 3], text: '次の{n}人を飛ばす' },
    { id: 'reverse', kind: 'instant', name: '逆回りになる', text: '順番が逆回りになる' },
    { id: 'extraTurn', kind: 'instant', name: 'もう一度自分の番', text: 'もう一度自分の番になる' },
    { id: 'draw', kind: 'instant', name: '捨て山から引く', target: true, num: [1, 5], text: '{t}は捨て山からランダムに{n}枚引く' },
    { id: 'discardStrong', kind: 'instant', name: '最強カードを捨てる', target: true, num: [1, 3], text: '{t}は最強のカードを{n}枚捨てる' },
    { id: 'discardChoose', kind: 'instant', name: '好きなカードを捨てられる', target: true, num: [1, 3], text: '{t}は好きなカードを{n}枚まで捨てられる' },
    { id: 'give', kind: 'instant', name: 'カードを渡せる', target: true, num: [1, 3], text: '自分は{t}に好きなカードを{n}枚まで渡せる' },
    { id: 'take', kind: 'instant', name: '最強カードを奪う', target: true, num: [1, 3], text: '{t}から最強のカードを{n}枚奪う' },
    { id: 'swap', kind: 'instant', name: '手札を丸ごと交換', target: true, text: '{t}と手札を丸ごと交換する' },
    { id: 'rest', kind: 'instant', name: '番を休む', target: true, num: [1, 3], text: '{t}は次の番を{n}回休む' },
    { id: 'win', kind: 'instant', name: '即上がり', target: true, text: '{t}は即上がり' },
    { id: 'lose', kind: 'instant', name: '負け（最下位）', target: true, text: '{t}は負け（最下位）' },
    { id: 'points', kind: 'instant', name: 'スコアが増減', target: true, num: [-5, 5], text: '{t}のスコアが{n}点（スコア制度ON時）' },
    { id: 'tempRev', kind: 'duration', name: '強さが逆転', text: 'カードの強さが逆転する' },
    { id: 'restrict', kind: 'duration', name: '出せるカードを制限', target: true, text: '{t}は{r}しか出せない' },
    { id: 'passLose', kind: 'duration', name: 'パスしたら負け', target: true, text: '{t}はパスしたら負け' },
    { id: 'noRev', kind: 'duration', name: '革命禁止', text: '革命が起きなくなる' },
    { id: 'strongest', kind: 'always', name: '最強になる', text: 'ジョーカー以外の全てより強い（革命中も）' },
    { id: 'weakest', kind: 'always', name: '最弱になる', text: '一番弱い（革命中も）' },
    { id: 'noFinish', kind: 'always', name: '上がり禁止', text: 'これを含めて上がると反則負け' },
    // ===== 追加効果（コード互換のため末尾に追加） =====
    { id: 'clearLock', kind: 'instant', name: 'しばり解除', text: 'しばりが全て解除される' },
    { id: 'resetRev', kind: 'instant', name: '強さを通常に戻す', text: '革命・バックが解除され、通常の強さに戻る' },
    { id: 'takeField', kind: 'instant', name: '場のカードを拾う', text: '場に出ていた（今出した以外の）カードを全部手札に加える' },
    { id: 'discardRandom', kind: 'instant', name: 'ランダムに捨てる', target: true, num: [1, 3], text: '{t}は手札からランダムに{n}枚捨てる' },
    { id: 'stealRandom', kind: 'instant', name: 'ランダムに奪う', target: true, num: [1, 3], text: '{t}の手札からランダムに{n}枚奪う' },
    { id: 'giveWeakest', kind: 'instant', name: '最弱カードを押し付け', target: true, num: [1, 3], text: '自分の一番弱いカード{n}枚を{t}に押し付ける' },
    { id: 'swapRandom', kind: 'instant', name: '1枚ずつランダム交換', target: true, text: '{t}とランダムに1枚ずつ交換する' },
    { id: 'shuffleHands', kind: 'instant', name: '手札を混ぜて配り直す', target: true, text: '{t}（と自分）の手札を全部混ぜて、元の枚数で配り直す' },
    { id: 'rankBomb', kind: 'instant', name: '数字を指定して消す', num: [1, 3], text: '数字を{n}つ指定して、全員の手札からその数字を消す' },
    { id: 'noPass', kind: 'duration', name: 'パス禁止', target: true, text: '{t}は出せるカードがある限りパスできない' },
    { id: 'frozen', kind: 'duration', name: '番を飛ばされる', target: true, text: '{t}の番は飛ばされる' },
    { id: 'noEffect', kind: 'duration', name: '特殊効果を封じる', text: '8切りや11バックなど、カードの特殊効果が発動しなくなる（自作ルールは発動する）' },
  ];
  UD.CUSTOM_TARGETS = [['next', '次の人'], ['prev', '前の人'], ['self', '自分'], ['others', '自分以外全員'], ['all', '全員'], ['most', '手札が一番多い人'], ['fewest', '手札が一番少ない人'], ['choose', '出した人が指名した人']];
  UD.CUSTOM_RESTRICT = [['sameSuit', '出したカードと同じマーク'], ['sameColor', '出したカードと同じ色'], ['suits', '指定したマーク'], ['ranks', '指定した数字'], ['odd', '奇数'], ['even', '偶数'], ['single', '1枚出し']];
  UD.CUSTOM_MELD = [['any', 'どんな出し方でも'], ['single', '1枚出し'], ['multi', '2枚以上の同じ数字'], ['seq', '階段']];
  UD.CUSTOM_WHEN = [['any', 'いつでも'], ['lead', '親として出したとき'], ['follow', '場に重ねて出したとき']];
  UD.CUSTOM_COUNT = [[1, '1枚以上'], [2, '2枚以上'], [3, '3枚以上'], [4, '4枚以上'], [0, 'すべて']];
  const pick = (v, list, def) => (list.some((x) => x[0] === v) ? v : def);
  UD.customEffect = (id) => UD.CUSTOM_EFFECTS.find((e) => e.id === id) || UD.CUSTOM_EFFECTS[0];
  UD.timingKind = (t) => (t === 'instant' ? 'instant' : t === 'always' ? 'always' : 'duration');
  UD.newCustom = () => ({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '', enabled: true, ranks: [], suits: [], joker: false,
    count: 1, meld: 'any', when: 'any', timing: 'instant', effect: 'skip', target: 'next', n: 1, rmode: 'sameSuit', rsuits: [], rranks: [] });
  UD.normalizeCustom = function (list) {
    if (!Array.isArray(list)) return [];
    const SU = ['S', 'H', 'D', 'C'];
    return list.slice(0, 40).filter((c) => c && typeof c === 'object').map((c) => {
      const o = UD.newCustom();
      o.id = typeof c.id === 'string' ? c.id.slice(0, 20) : o.id;
      o.name = String(c.name || '').slice(0, 20);
      o.enabled = c.enabled !== false;
      o.ranks = [...new Set((c.ranks || []).map(Number).filter((r) => r >= 3 && r <= 15))];
      o.suits = [...new Set((c.suits || []).filter((x) => SU.includes(x)))];
      o.joker = !!c.joker;
      o.count = pick(Number(c.count), UD.CUSTOM_COUNT, 1);
      o.meld = pick(c.meld, UD.CUSTOM_MELD, 'any');
      o.when = pick(c.when, UD.CUSTOM_WHEN, 'any');
      o.timing = pick(c.timing, UD.CUSTOM_TIMINGS, 'instant');
      const ef = UD.CUSTOM_EFFECTS.find((e) => e.id === c.effect && e.kind === UD.timingKind(o.timing));
      o.effect = ef ? ef.id : UD.CUSTOM_EFFECTS.find((e) => e.kind === UD.timingKind(o.timing)).id;
      o.target = pick(c.target, UD.CUSTOM_TARGETS, 'next');
      const E = UD.customEffect(o.effect);
      o.n = E.num ? Math.max(E.num[0], Math.min(E.num[1], Math.round(Number(c.n) || 1))) : 1;
      if (o.effect === 'points' && o.n === 0) o.n = 1;
      o.rmode = pick(c.rmode, UD.CUSTOM_RESTRICT, 'sameSuit');
      o.rsuits = [...new Set((c.rsuits || []).filter((x) => SU.includes(x)))];
      o.rranks = [...new Set((c.rranks || []).map(Number).filter((r) => r >= 3 && r <= 15))];
      return o;
    });
  };
  const LBL = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' }[r] || String(r));
  const SC = { S: '♠', H: '♥', D: '♦', C: '♣' };
  UD.customCardText = function (c) {
    const su = c.suits.map((x) => SC[x]).join('');
    const rk = c.ranks.slice().sort((a, b) => a - b).map(LBL).join('・');
    let t;
    if (!su && !rk) t = c.joker ? 'ジョーカー' : 'カード';
    else t = (su ? su + (rk ? 'の' : 'のカード') : '') + rk + (c.joker ? '（ジョーカー含む）' : '');
    return t;
  };
  UD.customText = function (c) {
    const E = UD.customEffect(c.effect);
    const tg = (UD.CUSTOM_TARGETS.find((x) => x[0] === c.target) || [, ''])[1];
    let r = (UD.CUSTOM_RESTRICT.find((x) => x[0] === c.rmode) || [, ''])[1];
    if (c.rmode === 'suits') r = (c.rsuits.map((x) => SC[x]).join('') || '指定なし') + 'のマーク';
    if (c.rmode === 'ranks') r = (c.rranks.slice().sort((a, b) => a - b).map(LBL).join('・') || '指定なし') + 'の数字';
    const eff = E.text.replace('{t}', tg).replace('{n}', c.effect === 'points' && c.n > 0 ? '+' + c.n : c.n).replace('{r}', r);
    const card = UD.customCardText(c);
    if (c.timing === 'always') {
      const meld = c.meld === 'any' ? '' : `（${(UD.CUSTOM_MELD.find((x) => x[0] === c.meld) || [, ''])[1]}）`;
      return `${card}${meld}は、${eff}`;
    }
    const cnt = c.count === 0 ? 'だけで' : `を${c.count}枚以上含めて`;
    const meld = c.meld === 'any' ? '' : `${(UD.CUSTOM_MELD.find((x) => x[0] === c.meld) || [, ''])[1]}で`;
    const when = c.when === 'lead' ? '親として' : c.when === 'follow' ? '場に重ねて' : '';
    const dur = c.timing === 'instant' ? '' : `（${(UD.CUSTOM_TIMINGS.find((x) => x[0] === c.timing) || [, ''])[1]}）`;
    return `${card}${cnt}${meld}${when}出したとき、${eff}${dur}`;
  };
  UD.CUSTOM_SAMPLES = [
    { name: 'ハートの呪い', suits: ['H'], ranks: [7], count: 1, timing: 'instant', effect: 'draw', target: 'next', n: 2 },
    { name: '王の命令', ranks: [13], count: 1, meld: 'single', timing: 'lap', effect: 'restrict', target: 'others', rmode: 'sameSuit' },
    { name: '3の逆襲', ranks: [3], count: 2, meld: 'multi', timing: 'clear', effect: 'tempRev' },
    { name: 'スペードA最強', suits: ['S'], ranks: [14], timing: 'always', effect: 'strongest', meld: 'single' },
    { name: '道連れ', ranks: [4], count: 1, timing: 'instant', effect: 'swap', target: 'choose' },
  ];
})();
