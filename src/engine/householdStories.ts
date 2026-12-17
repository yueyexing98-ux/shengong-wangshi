import type { GameState } from '../types'
import { week } from './chronicle'
import { rankDef } from './data/ranks'
import { aff, moral, res, trustOf, type Op } from './ops'
import { hasCondition, present, youngest } from './household'
import { hashString } from './rng'

interface Decision {
  id: string
  label: string
  result: string
  ops: Op[]
  cost: number
}
interface Matter {
  id: string
  title: string
  story: string
  options: Decision[]
}

function choice(id: string, label: string, result: string, ...ops: Op[]): Decision {
  const cost = ops.reduce((sum,op)=>op.t==='res' && op.k==='silver' && op.v<0 ? sum-op.v : sum,0)
  return { id,label,result,ops,cost }
}

export function householdMatter(state: GameState): Matter | undefined {
  const now = week(state)
  const history = state.household?.choices ?? []
  if (state.ending || state.pendingEvent || hasCondition(state,'detained') || state.world.slot >= 4 || history.some(row=>row.week === now)) return
  const past = (scene:string) => history.find(row=>row.scene===scene)
  const { player, world } = state
  const rank = rankDef(player.rank).level
  const confined = hasCondition(state,'grounded')
  const child = youngest(state)
  const pool: Matter[] = []
  const add = (id:string, title:string, story:string, ...options:Decision[]) => {
    if (!past(id)) pool.push({id,title,story,options})
  }
  const cloth = past('cloth')
  const coming = (month:number,day:number) => ((month-world.month)*30+day-world.day+360)%360 < 7
  if (coming(7,7) && past('qixi')) add('qixiAgain','七夕 · 去年灯下','七盏灯排在窗下。去年穿到灯油见底的姑娘，今夜一根线连穿七针。旁人不信，围着要她再穿一回。',
    choice('teach','请她把诀窍讲给众人','她把线头搓得极细，叫人把灯往左挪半尺。一试，连方才说看不清的老嬷嬷也穿过了两针。',moral('good',2),res('merit',3)),
    choice('test','给她换根更细的彩线','她对着灯看了看线，笑说这回要穿八针。第八枚针，还是你从自己袖口借给她的。',res('merit',4)))
  if (coming(7,7)) add('qixi','七夕 · 对月穿针','灯下穿针乞巧，院里已围了两圈人。最后那枚针眼细得很，先后换了三双手，线头都搓毛了。',
    choice('needle','也来试一回','你剪去起毛的线头，迎着灯一送。旁人先瞧见针背露出那一点红，齐声叫起好来。',{t:'skill',key:'craft',label:'技艺'}),
    choice('give','替众人添些彩头','你把赏钱换成小串铜钱，每盏灯下都压了一串。',res('silver',-16),moral('good',3),res('merit',3)))
  if (coming(8,15)) add('moon','中秋 · 一盒两味','膳房送来了一盒月饼。一半是宫里的玫瑰馅，一半竟是家里常吃的咸酥。',
    choice('send','托人把玫瑰馅捎回家','你拿油纸把月饼包了三层。在最里头那张纸的空白处，照着窗外描了一轮月亮。',res('silver',-8),moral('good',2),res('suspicion',-3)),
    choice('tea','摆一桌家常月宴','席上争起月饼该咸该甜。争得最凶的两个人，到散席时，各给对方留了半块。',res('merit',3),{t:'cure',id:'insomnia'}))
  if (coming(9,9)) add('autumn','重阳 · 茱萸囊','重阳要给年长的宫人做茱萸囊。绣房送来一本旧样，里头夹着张手稿，折痕已经磨白，落款也看不清了。',
    choice('copy','照着旧稿复原','折痕两边的线一接上，纸上便多出一只鹤来。绣娘这才看清，原来是两只并肩立着。',{t:'skill',key:'intelligence',label:'智商'}),
    choice('more','加做一份给退下的老宫人','门上收来几封谢帖，有一张只按了枚红手印。',res('silver',-15),moral('good',3),res('merit',3)))
  if (coming(12,30)) add('yearend','除夕 · 守岁钱','守岁钱照旧册发，漏了几个新来的宫女。一个年纪小的捏着空荷包，悄声问，得在宫里待满几年才有？',
    choice('fill','自己补上','铜钱刚放进荷包，外面便响起一串爆竹。几个人赶着给你拜年，吉利话说岔了，又笑着从头说起。',res('silver',-20),moral('good',4),res('merit',3)),
    choice('fix','补录新册，按例发放','值房把新来的逐一叫去核名。更鼓响起，最后一个荷包也沉了下去。',res('merit',5),res('suspicion',2)))
  if (coming(1,15)) add('lantern','上元 · 灯谜','廊下的谜都叫人猜去了，剩一盏兔子灯，灯背还是白的。搁在砚边的笔，墨刚蘸好。',
    choice('riddle','给兔子出一道谜','你在灯背写下「缺时有约，圆时相逢」。猜谜的人都往天上看。',res('merit',3)),
    choice('gift','把它送给值夜的人','巡夜人提灯过了墙角。隔着半面白墙，还能看见一双兔耳朵一起一伏。',res('suspicion',-4),moral('good',2)))
  if (pool.length) return pool[0]
  if (!cloth && now <= 3) {
    add('cloth','多出的一匹绸','领单上的数目已经对齐，箱底却还卧着一匹青绸。抖开布头，角上用白线缝了个「西」字。',
      choice('return','照着针脚找失主','针线房的姑姑认出收尾的双扣，领你找到西廊。少了春衫料子的姑娘已把空箱翻了三遍。',moral('good',2),res('merit',2)),
      choice('ledger','把领单和布样一同封存','你剪下一缕布边夹进领单。值房签收时，你让经手人把多出的一匹另记一行。',res('suspicion',-4),res('merit',3)))
    return pool[0]
  }
  if (cloth && now >= cloth.week + 2) {
    if (cloth.option==='return') add('needle','西廊送来的绣样','西廊那位姑娘托人捎来一方绣样，谢你上回还了青绸。花萼只有指甲盖大，翻到背面，连个线结也找不着。',
      choice('learn','请她教自己收针','她拆开最后一针给你看。跟着练到第四回，线头从花萼里穿过去，指腹再也摸不到硬结。',{t:'skill',key:'craft',label:'技艺'}),
      choice('share','出钱让她教新来的宫人','一排小绷子支在廊下。月底交活，西廊头一次没有人挨罚。',res('silver',-12),moral('good',3),res('merit',6)))
    else add('ledger','两张同号的领单','青绸的底单送回来了。你把它和上回封存的布样放在一处，两本账上，同一个号各领过一匹。',
      choice('teach','给值房另编一套记号','你把布角压在领单上，骑缝盖了一枚印。往后只消把两半合在一处，便知有没有领错。',{t:'skill',key:'finance',label:'财商'}),
      choice('file','把重领的单据交给少府监','少府监追回一季的亏空。经手的两个人受了罚，旁人提到你都放轻了声音。',res('merit',7),res('suspicion',3)))
  }
  if (player.pregnancy) add('cradle','摇篮的木样','木匠捎来一块磨好的榆木样。床边量过了，挪开书架就放得下摇篮。随样附的纸上只画了尺寸，没写要做什么。',
    choice('near','拆去床边的旧书架','书挪到了窗下。你把木样留在床头，睡前伸手便能摸到那道磨圆的边。',{t:'cure',id:'insomnia'},res('suspicion',-3)),
    choice('quiet','先给接生和值夜的人留赏','你照着名单一份份包好赏钱。封皮上只写名字，收在匣底，等用得上那天再拿出来。',res('silver',-18),moral('good',3),res('merit',3)))
  if (child) {
    const cradle = past('cradle')
    add('lullaby',child.name+'的安睡曲', (cradle?.option==='near'?'床边的摇篮终于派上用场。':'')+'乳母说，孩子一听你哼歌就不闹了。她记住了前两句，往下却怎么也接不上。',
      choice('stay','抱着孩子唱完','你唱到第三遍，'+child.name+'才肯放开你的小指。',{t:'bond',child:child.id,v:14}),
      choice('pass','和乳母一起记下曲子','纸上只有短短四句。往后即使你不在，孩子也能听着同一支曲子睡去。',{t:'bond',child:child.id,v:7},res('merit',3)))
  }
  if (confined || hasCondition(state,'cold') || hasCondition(state,'insomnia')) add('lamp','半盏灯油','灯花爆了一声，守夜的小宫女猛地抬头。她膝上的灯剪还没搁下，眼皮又开始打架了。',
    choice('sleep','熄灯，让她也去睡','你接过灯剪，催她回去睡。半盏灯油留到明晚，今夜屋里屋外都能歇一歇。',{t:'cure',id:'insomnia'},res('suspicion',-4)),
    choice('rota','重排一张轮值表','你把后半夜拆成两班。后来轮到谁先歇，谁就替接班的人温一碗汤。',res('merit',4),moral('good',1)))
  if (pool.length) return pool[0]
  if (rank < 3) add('bowl','迟来的午膳','膳房的食盒送到，汤面已结了层皮。掌勺的也犯难，先送哪一宫有定例，上头不发话，谁敢换个次序？',
    choice('wrap','用旧棉套裹住食盒','下一趟送膳，排在最后的那碗汤也还冒着热气。',moral('good',2),res('merit',2)),
    choice('stove','添一只共用的小炉子','午膳时，几间屋子轮着来温饭。炉旁多了碟酱瓜，来的人都能夹上两筷子。',res('silver',-10),res('merit',5)))
  if (rank >= 3 || player.flags.authority) add('roster','宫人的归期','老宫人出宫的日子定了。小徒弟却还分不清几处账上的花押，掌事拿来名册，想把归期往后推三个月。',
    choice('leave','准她按期出宫，自己补缺','老宫人交过钥匙，临出门又回身指了指两处容易认错的花押。小徒弟一一记下，余下半册由你核完。',moral('good',3),res('merit',3)),
    choice('hire','另支银子，请她自愿留教十日','十日后，徒弟独自核完了第一册账。老宫人提着新包袱，赶上了回乡的船。',res('silver',-24),res('merit',7),moral('good',1)))
  if (rank >= 5 || player.flags.authority) add('budget','一台戏的开销','修屋的呈报送来两回了，这回压在新戏的戏单底下。照旧例搭台，值房的漏处就得再拿木盆接一个月。',
    choice('plain','改唱清曲，先修值房','两把椅子，一面鼓，院里就开了场。送到门口的木料全抬去了值房。',res('merit',5),moral('good',2)),
    choice('listen','照演，修屋的钱自己补上','你添了四十两修屋。隔着屏风听完一折新戏，还跟着学会了那句最难转的腔。',res('silver',-40),{t:'skill',key:'craft',label:'技艺'},res('merit',3)))
  const elder = present(state,'dowager')
  if (elder && !confined) add('tea','长信宫的旧茶盏','太后要找一只磕裂了口的旧茶盏。内侍捧来整匣同样花色的新瓷，她只拣起一只看了看底，便叫人拿回去。',
    choice('story','坐下来听茶盏的来历','太后说，初入宫那年冬天，盏底刻个小小的记号，茶房就认得该给谁少搁一勺姜。说到这儿，她指了指你手边的空盏，叫你也瞧瞧底下。',{t:'npcMet',npc:elder.id},aff(elder.id,5),trustOf(elder.id,3)),
    choice('mend','找旧物册，请匠人锔好','旧物册里查到了箱号。匠人沿着裂纹下了两枚锔钉，次日请安时，那只盏已摆在太后手边。',res('silver',-18),{t:'npcMet',npc:elder.id},aff(elder.id,3),trustOf(elder.id,8)))
  const ruler = present(state,'emperor')
  if (ruler && ruler.affection<15 && !confined) add('coldSeat','撤下的茶席','含章殿连着几日没来传话。内侍在门口等着回话，照例多备的那份茶点，今晚可还留着？',
    choice('pack','把点心分给值夜的人','撤下来的茶点还温热。那晚，巡廊的人都尝到了桂花糖。',moral('good',2),res('suspicion',-4)),
    choice('send','只送一壶不伤胃的淡茶','内侍带回一把空壶，捎了陛下的原话，说这样淡些正合口味。',aff('emperor',3),res('silver',-8)))
  const sibling = present(state,'brother')
  const roof = past('home')
  if (sibling && roof && now >= roof.week+4) {
    if(roof.option==='money') add('attic','梁下的木匣','你寄的修屋钱派上了用场。拆旧梁时，家里翻出一匣契纸。兄长誊了两页寄来，问你还记不记得老街那间铺面。',
      choice('keep','帮兄长理清契上的年款','下张契纸承的正是前一张的末年。兄长拿着合契讨回积欠的租钱，分了三十五两寄给你。',res('silver',35),trustOf(sibling.id,3)),
      choice('lend','把空屋借给家塾','新学堂开了课。兄长在回信里夹了头一张描红，纸角按着一个沾墨的小手印。',moral('good',4),aff(sibling.id,5)))
    else add('pages','晒干的几页旧书','上回漏雨泡坏的书晾干了。兄长把粘在一起的书页揭开，认出了你小时候写在书边的一行小字。',
      choice('write','凭记忆补上缺页','余下一句怎么也想不全。你索性只写上半句寄回去。再见那一页时，后半句是兄长的笔迹。',{t:'skill',key:'intelligence',label:'智商'}),
      choice('bind','另请人装订成册','新书送进来，封皮里还藏着你小时候写歪的那个字。',res('silver',-12),trustOf(sibling.id,8)))
  }
  if (sibling) add('home','家书里的空白','兄长的信写到老宅漏雨，底下忽然空了半页。翻到背面，只有仓促添上的四个字，万事都好。',
    choice('ask','让兄长照实说','他终于承认，屋顶漏了雨，一箱旧书都泡坏了。好在人都平安。',{t:'npcMet',npc:sibling.id},trustOf(sibling.id,7)),
    choice('money','寄钱回去修屋','下一封信里，兄长附了买瓦的收条。纸背还写着，昨夜大雨，屋里一只接水的盆都没摆。',res('silver',-25),{t:'npcMet',npc:sibling.id},aff(sibling.id,6),trustOf(sibling.id,4)))
  const friend = state.npcs.find(npc=>npc.role==='consort' && npc.met && npc.alive && npc.present && npc.trust>=15)
  if (friend && !confined) add('play','隔帘听戏',friend.title+'替你留了听戏的座儿。戏单传到跟前，压轴一折还空着，她把笔递给了你。',
    choice('warm','挑她爱听的那一折','帘子背后，她轻轻跟着唱。回去时，特意叫人把戏单送给了你。',aff(friend.id,5),trustOf(friend.id,3)),
    choice('young','让新来的小伶人试一折','台下一静，小伶人把那段最难的唱腔稳稳接住了。',moral('good',2),res('merit',4)))
  const season = {
    春:['落花笺','花匠收来一篮新落的海棠，问能不能借几页素纸压花。','你把压好的花笺夹进书里，纸上还留着淡淡的红。','一篮花分到了各处，连门房也有一小碟。'],
    夏:['冰窖开封','今年第一批冰送来，轮到这边，只剩筐底几块碎的。','你拿小盆盛了碎冰，把一碗梅汤坐在里头。喝到最后一口，碗沿还是凉的。','你把碎冰送去了最闷热的灶房。'],
    秋:['桂子落满庭','院里的桂花赶在下雨前落了满地。','你挑净花梗，封了一小罐糖桂花。','小厨房收了桂花，当晚就给值夜的人添了甜羹。'],
    冬:['炭篓见底','屋里窗缝漏风，门外守夜的人也冻得跺脚。炭篓里只剩最后几块。','你找来旧纸和浆糊，沿着窗框一寸一寸封严。','宫门边添了一盆炭，换值的人终于能暖一暖手。'],
  }[world.season]
  add('season'+world.season,season[0],season[1],
    choice('self','自己动手料理',season[2],res('suspicion',-3),res('merit',2)),
    choice('share','分给当差的人',season[3],moral('good',3),res('merit',1)))
  return pool[hashString(state.meta.seed+'-house-'+now)%pool.length]
}
