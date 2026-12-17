export type MapId = 'palace' | 'outside'
export type LocationRisk = 'safe' | 'watch' | 'danger'

export interface LocationDef {
  id: string
  name: string
  mapId: MapId
  zone: string
  desc: string
  actions: string[]
  npcs: string[]
  risk: LocationRisk
  unlocked: boolean
  note?: string
}

export const LOCATIONS: LocationDef[] = [
  // 宫中 · 中轴
  { id: 'shenwumen', name: '玄霄门', mapId: 'palace', zone: '中轴', desc: '昭明城的北门，宫人换值多走这条路。腰牌从小窗递进去，听见守门人点到自己的名字才能过。', actions: [], npcs: [], risk: 'safe', unlocked: true },
  { id: 'yuhuayuan', name: '曲芳苑', mapId: 'palace', zone: '中轴', desc: '后宫最大的花苑，春日里常在水边设席。游人爱在石桥上歇脚，从桥头就能看见各宫养的牡丹。', actions: ['garden'], npcs: [], risk: 'watch', unlocked: true },
  { id: 'kunninggong', name: '昭仪宫', mapId: 'palace', zone: '中轴', desc: '皇后住在正殿，六宫清早来此请安。散了以后，管事的还得绕去东厢，交上各宫的月账。', actions: ['greet'], npcs: ['empress'], risk: 'watch', unlocked: true },
  { id: 'jiaotaidian', name: '嘉仪殿', mapId: 'palace', zone: '中轴', desc: '帝后大婚，在这座殿里同饮合卺酒。平日两扇朱门紧锁，只有晒帐时，廊下才挂满金线绣的帷幔。', actions: [], npcs: [], risk: 'safe', unlocked: true },
  { id: 'qianqinggong', name: '宣政宫', mapId: 'palace', zone: '中轴', desc: '天子在外间批折，里间安寝。求见先请内侍通报，夜里廊灯虽亮，里头兴许早已歇下了。', actions: ['plead'], npcs: ['emperor'], risk: 'watch', unlocked: true },
  { id: 'qianqingmen', name: '宣政门', mapId: 'palace', zone: '中轴', desc: '御前侍卫在此交班，两边长廊供人候召。门里传出一声官衔，廊下常有好几个人一齐抬头。', actions: [], npcs: ['gu_yunzhao'], risk: 'watch', unlocked: true },
  { id: 'baohedian', name: '天章殿', mapId: 'palace', zone: '外朝', desc: '春日殿试，士子们在长案前埋头答卷。到了冬日赐宴，殿中摆满酒席，随行的女眷从侧廊入座。', actions: [], npcs: [], risk: 'watch', unlocked: true },
  { id: 'zhonghedian', name: '含光殿', mapId: 'palace', zone: '外朝', desc: '大典前，天子在此更衣小憩。隔着一扇屏风，礼官还在低声练习待会儿要当众念的祝文。', actions: [], npcs: [], risk: 'safe', unlocked: true },
  { id: 'taihedian', name: '朝元殿', mapId: 'palace', zone: '外朝', desc: '大朝会和册封大典都在这里举行。殿前石地嵌着一排排铜钉，百官凭它认准自己的位置。', actions: [], npcs: [], risk: 'watch', unlocked: true },
  { id: 'taihemen', name: '朝元门', mapId: 'palace', zone: '外朝', desc: '外朝正门，五更便有人提灯候朝。雨棚底下挤得很，初次来的人要先打听该站在哪位大人身后。', actions: [], npcs: [], risk: 'safe', unlocked: true },
  { id: 'wumen', name: '丹凤门', mapId: 'palace', zone: '外朝', desc: '昭明城南门，出门便是镜京长街。宫人期满交了腰牌，隔着一对石狮就能望见来接她的家人。', actions: [], npcs: [], risk: 'watch', unlocked: true },

  // 西六宫
  { id: 'chuxiugong', name: '听雨宫', mapId: 'palace', zone: '西六宫', desc: '初入宫的人多安置在这里。西偏殿连着后罩房，傍晚各屋一齐收衣裳，廊下最热闹。', actions: ['rest', 'secret'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'yikungong', name: '兰台宫', mapId: 'palace', zone: '西六宫', desc: '西六宫的清静院落，各宫的兰花常寄养在廊下。赶上春分来做客，兴许还能分得一株新苗。', actions: ['visit'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'changchungong', name: '绛雪宫', mapId: 'palace', zone: '西六宫', desc: '绛雪宫藏在西六宫深处，窗外种满海棠。主人邀人来坐，有时连字也不写，只往笺里夹一瓣花。', actions: ['visit'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'taijidian', name: '星华殿', mapId: 'palace', zone: '西六宫', desc: '西六宫的正殿，常设小宴款待邻宫。席上翻起蓝瓷盘，认出盘底的星名，便轮到你点曲了。', actions: ['visit'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'yongshougong', name: '流霞宫', mapId: 'palace', zone: '西六宫', desc: '这里紧挨含章殿，西窗望得见御前的灯火。门前常有传旨的人经过，十回倒有九回是借道。', actions: ['visit'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'xianfugong', name: '鸣鸾宫', mapId: 'palace', zone: '西六宫', desc: '慧妃住在这里，清晨常在正屋习舞。来客若听见屏风后还打着拍子，坐下喝盏茶再递帖子也不迟。', actions: ['visit', 'gift'], npcs: ['huifei'], risk: 'danger', unlocked: true },

  // 东六宫
  { id: 'jingrengong', name: '栖云宫', mapId: 'palace', zone: '东六宫', desc: '淳贵人院里空阔，春日最宜放纸鸢。若见一只落在宫墙外，瞧瞧线尾的彩绒便知该送还哪一屋。', actions: ['visit', 'gift'], npcs: ['chunguiren'], risk: 'safe', unlocked: true },
  { id: 'chengqiangong', name: '临照宫', mapId: 'palace', zone: '东六宫', desc: '窗前一排老梨树，春天花开得满院雪白。等到秋梨熟了，小厨房熬的梨膏能分到东六宫好几处。', actions: ['visit'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'zhongcuigong', name: '玉笙宫', mapId: 'palace', zone: '东六宫', desc: '婉嫔在北窗下支了张画案，借那一窗匀净的日光画工笔。案头几枚小贝壳，是各屋来借颜料时用的。', actions: ['visit', 'gift'], npcs: ['wanpin'], risk: 'safe', unlocked: true },
  { id: 'yanxigong', name: '松月宫', mapId: 'palace', zone: '东六宫', desc: '兰常在常与鸣鸾宫互递帖子。来人若急着回去复命，把茶盖搁斜些，便有人来问要带什么话。', actions: ['visit'], npcs: ['lanchangzai'], risk: 'watch', unlocked: true },
  { id: 'yonghegong', name: '澄华宫', mapId: 'palace', zone: '东六宫', desc: '东六宫的人爱来这里消夏。老紫藤架底下铺着竹席，三五个人凑在一处，借彼此的绣样描扇面。', actions: ['visit'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'jingyanggong', name: '映秋宫', mapId: 'palace', zone: '东六宫', desc: '新封的答应多住在这里，院子里岔门又多。头一回去请安，有人把转过的弯都绣在了帕角上。', actions: ['visit', 'gift'], npcs: ['tanger'], risk: 'safe', unlocked: true },

  // 内廷与衙署
  { id: 'yangxindian', name: '含章殿', mapId: 'palace', zone: '内廷', desc: '天子在此听政，御案旁常有近臣侍立。若在廊下喝到第三盏茶还没等来传召，便可托人留下手书。', actions: ['plead'], npcs: ['emperor', 'lidequan'], risk: 'watch', unlocked: true },
  { id: 'cininggong', name: '长信宫', mapId: 'palace', zone: '内廷', desc: '太后清晨礼佛，做完早课才受各宫请安。逢着斋日，女眷们走到宫门前，便把会响的钗环都摘了。', actions: ['greet', 'charity'], npcs: ['dowager'], risk: 'watch', unlocked: true },
  { id: 'shoukanggong', name: '长乐宫', mapId: 'palace', zone: '内廷', desc: '太妃们在这里颐养天年。问起先朝的旧事，她们记不清年号，倒记得那年白菊开得格外早。', actions: ['greet'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'yuhuage', name: '栖鹤阁', mapId: 'palace', zone: '内廷', desc: '内廷佛堂，平日供人抄经祈福。晚课散后，窗边还留一盏油灯，愿意静坐的人尽可多留一会儿。', actions: ['charity', 'rest'], npcs: [], risk: 'safe', unlocked: true },
  { id: 'changyinge', name: '听潮阁', mapId: 'palace', zone: '内廷', desc: '戏台就搭在水边，逢节开锣，隔岸也听得清。戏单上总有一行空白，留给席间临时点戏的客人。', actions: ['perform'], npcs: [], risk: 'watch', unlocked: true },
  { id: 'jingshifang', name: '司仪署', mapId: 'palace', zone: '衙署', desc: '内廷的传召和回话都要在这里记档。若赶上两位同姓的娘娘，唱名时还得把各自住的宫名带上。', actions: ['bribe', 'probe'], npcs: ['lidequan'], risk: 'watch', unlocked: true },
  { id: 'neiwufu', name: '少府监', mapId: 'palace', zone: '衙署', desc: '少府监掌管宫中采买和库藏。各宫按月来领份例，衣料发到手里，还能对着账册里的布样比一比。', actions: ['investigate', 'probe'], npcs: [], risk: 'watch', unlocked: true },
  { id: 'taiyiyuan', name: '尚药院', mapId: 'palace', zone: '衙署', desc: '医官隔帘诊脉，旧医案另封在西屋。院子东边有一条长廊，晴天铺满了竹匾，走过便沾一身药香。', actions: ['medicine'], npcs: ['shen_mobai'], risk: 'safe', unlocked: true },
  { id: 'yushanfang', name: '尚食局', mapId: 'palace', zone: '衙署', desc: '各宫的一日三餐都从这里送出。食盒上系的彩绳各有去处，揭开盖边的小签，还能看见用膳人的忌口。', actions: [], npcs: [], risk: 'watch', unlocked: true },
  { id: 'shenxingsi', name: '典正司', mapId: 'palace', zone: '衙署', desc: '宫里出了案子，涉事的人要来这里分头回话。书吏把记下的话当面念过，听着无误才按指印。', actions: [], npcs: [], risk: 'danger', unlocked: true },
  { id: 'huanyiju', name: '浣衣局', mapId: 'palace', zone: '西苑', desc: '各宫送洗的衣裳在长石台上分拣。凭领口几针彩线就认得主人，连拆下的扣子都用同色的线串好。', actions: [], npcs: [], risk: 'watch', unlocked: true },
  { id: 'xinzheku', name: '绣作局', mapId: 'palace', zone: '西苑', desc: '宫中礼服在此绣制，一幅大绣常要十几个人合做。绣架下记着姓名，绣面背后各留一针记号。', actions: [], npcs: [], risk: 'danger', unlocked: false, note: '需要触发相关剧情' },
  { id: 'lenggong', name: '冷宫', mapId: 'palace', zone: '西苑', desc: '获罪的妃嫔在西墙下的几间旧屋里幽居。故人想送件御寒的衣裳，须先讨个许可，再托人转交。', actions: [], npcs: [], risk: 'danger', unlocked: false, note: '被打入冷宫后才会出现在这里' },
  { id: 'donghuamen', name: '青阳门', mapId: 'palace', zone: '宫门', desc: '昭明城东门，采买回来的货物在门外过秤。清早隔墙听见铜铃响，便知送菜的车到了。', actions: [], npcs: [], risk: 'watch', unlocked: true },
  { id: 'xihuamen', name: '素秋门', mapId: 'palace', zone: '宫门', desc: '昭明城西门，专收家书和包裹。家里人若不识字，门外有位老先生代笔，写的信带着薄荷香。', actions: [], npcs: [], risk: 'watch', unlocked: true },

  // 宫外
  { id: 'zijincheng', name: '昭明城', mapId: 'outside', zone: '镜京', desc: '镜京城北的皇宫，南开丹凤门，北有玄霄门。沿墙住久了的人家，听宫钟便知天子的车驾何时出门。', actions: [], npcs: [], risk: 'safe', unlocked: true },
  { id: 'zhengyangmen', name: '启明门', mapId: 'outside', zone: '镜京', desc: '镜京内城的正门，柳荫下停满了接送亲眷的车。远行的人出了门，袖子里常多一包家里塞的炒豆。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'dashilan', name: '春灯巷', mapId: 'outside', zone: '镜京', desc: '白日满巷是卖绸缎首饰的铺子，入夜便成了灯市。挑嫁衣的姑娘常留到掌灯，想看看灯下的红。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'liulichang', name: '砚市坊', mapId: 'outside', zone: '镜京', desc: '书铺和刻坊挨在一起，入伏后满街都在晒书。有家铺子许人白抄一页，挑出个错字又能多抄一页。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'tianqiao', name: '南戏台', mapId: 'outside', zone: '镜京', desc: '城南的露天戏场，正午看走索，傍晚听说书。若说到街坊的趣事，故事里的人兴许就坐在你身边。', actions: [], npcs: [], risk: 'watch', unlocked: false, note: '需要出宫许可' },
  { id: 'guozijian', name: '崇文馆', mapId: 'outside', zone: '镜京', desc: '镜京官学，朝中好些文臣都在这里听过讲。东墙每天贴出一道新题，等到日落才知道出题的是谁。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'shichahai', name: '镜湖', mapId: 'outside', zone: '镜京', desc: '镜湖东岸酒楼临水，西岸浅滩种藕。夏夜想坐船游湖，朝湖心举一盏荷叶灯，自有船家应声。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'xishan', name: '眠山', mapId: 'outside', zone: '京郊', desc: '京郊人家爱在秋日来此登高。从西坡上山看栎树转红，绕到东坡下山，正好捎一篮熟透的柿子。', actions: ['garden'], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'xiangshan', name: '丹枫岭', mapId: 'outside', zone: '京郊', desc: '上岭的路一共九道弯。到了第七弯，说话得留心，你身旁的人还没听清，对面山道上倒听见了。', actions: ['garden', 'secret'], npcs: [], risk: 'watch', unlocked: false, note: '需要出宫许可' },
  { id: 'tanzhesi', name: '照水寺', mapId: 'outside', zone: '京郊', desc: '相传这座古寺比镜京的年头还长。香客来此还愿，临走常沿着山泉往下走，舀一碗水浇杏树。', actions: ['charity'], npcs: [], risk: 'safe', unlocked: false, note: '需要出宫许可' },
  { id: 'wenquan', name: '温泉行宫', mapId: 'outside', zone: '京郊', desc: '天子秋日小住的行宫，随驾的人凭木牌入浴。泉水顺着石渠流到山脚，冬天还能浇出一畦嫩芹。', actions: ['rest'], npcs: [], risk: 'watch', unlocked: false, note: '需要跟随皇帝出行' },
  { id: 'tongzhou', name: '雁渡码头', mapId: 'outside', zone: '京畿', desc: '澧河在这里拐了个急弯，南来的粮食要换小船运进京。岸上鱼汤刚出锅，船头就有人端着碗来等。', actions: [], npcs: [], risk: 'watch', unlocked: false, note: '需要出宫许可' },
  { id: 'tianjin', name: '望潮港', mapId: 'outside', zone: '京畿', desc: '澧河在此入海，潮平时开鱼市，潮退了好修船。澜国的商船一靠岸，港边就能买到新鲜的青皮橘。', actions: [], npcs: [], risk: 'watch', unlocked: false, note: '需要许可或跟随皇帝出行' },
  { id: 'chengde', name: '避暑别苑', mapId: 'outside', zone: '塞外', desc: '天子夏日避暑的山中别苑。上街值房还在商议送回京的公文，下街早市的松烟茶都快卖完了。', actions: [], npcs: [], risk: 'watch', unlocked: false, note: '需要跟随皇帝出行' },
  { id: 'mulan', name: '白鹿围场', mapId: 'outside', zone: '塞外', desc: '皇家秋猎之地，东坡入秋还开毡市。赶上母鹿带着幼崽从帐子间穿过，御前的车马也得停下来等。', actions: [], npcs: [], risk: 'danger', unlocked: false, note: '需要跟随皇帝出行' },
  { id: 'shengjing', name: '西陵', mapId: 'outside', zone: '关外', desc: '关外萧氏祖地，霜降后族人陆续回来祭扫。远嫁的女儿到了祠堂前，老人仍唤她出阁前的小名。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要探亲许可' },
  { id: 'keerqin', name: '风原', mapId: 'outside', zone: '塞外', desc: '北境一望无际的牧地，各部逐水草迁帐。北庭商议来年的牧道，得等路两头的牧人都到齐了才开口。', actions: [], npcs: [], risk: 'watch', unlocked: false, note: '需要探亲许可' },
  { id: 'jiangnan', name: '澧南', mapId: 'outside', zone: '南省', desc: '云津、织州、月浦三城隔水相望。清早赶潮进京的船上，常能见到云津的新书、织州的绸和月浦的盐。', actions: [], npcs: [], risk: 'safe', unlocked: false, note: '需要跟随皇帝南巡' },
  { id: 'wutaishan', name: '莲台山', mapId: 'outside', zone: '西省', desc: '西省五峰相连的佛山，夏末满山莲灯照路。若替远方的亲友来还愿，灯里须用那人亲手捻的灯芯。', actions: ['charity'], npcs: [], risk: 'safe', unlocked: false, note: '需要许可或跟随皇帝出行' },
]

export const LOCATION_BY_ID: Record<string, LocationDef> = Object.fromEntries(
  LOCATIONS.map((location) => [location.id, location]),
)
