/** 道具：主要是送礼与几样特殊用途。 */

export type ItemKind = 'gift' | 'tonic' | 'scheme' | 'keepsake' | 'book'

export interface ItemDef {
  id: string
  name: string
  kind: ItemKind
  desc: string
  /** 送礼加成 */
  gift: number
}

export const ITEMS: ItemDef[] = [
  {id:'qin_leaf',name:'缺角的琴谱',kind:'keepsake',gift:0,desc:'宫宴上听过的旧调。纸角缺了两拍，曲尾还辨得出「听潮阁」三字。'},
  {id:'river_rubbing',name:'青崖水位拓片',kind:'keepsake',gift:0,desc:'老屋门框上的水痕，拓在一张薄纸上。背面写着青崖的渡口名。'},
  {id:'court_copy',name:'会审副本',kind:'keepsake',gift:0,desc:'典正司准许留存的抄本。与原卷对照，有一处署名不同。'},
  {id:'medical_notes',name:'佚名医案',kind:'keepsake',gift:0,desc:'病人的姓名全抹去了。图旁空出一小块地方，像是给画图的人落款用的。'},
  {id:'sea_book',name:'两地译本',kind:'keepsake',gift:0,desc:'左右两栏写着同一句话，分用两国文字。有个词让人圈了三遍。'},
  {id:'horse_notes',name:'骑术笔记',kind:'book',gift:0,desc:'马场用过的旧册子，有几页总被翻开，边角都磨软了。'},
  {id:'ledger',name:'商行账例',kind:'book',gift:0,desc:'几家商行的进出账分栏列着，页边还有验算的草数。'},
  {id:'council',name:'廷议选录',kind:'book',gift:0,desc:'同一件事，翻过一页，内阁和地方官各有一番道理。'},
  {
    id: 'jade_pendant',
    name: '羊脂玉佩',
    kind: 'gift',
    desc: '娘家压箱底的一块白玉。迎光细看，背面有两道浅印。',
    gift: 8,
  },
  {
    id: 'sachet',
    name: '苏绣香囊',
    kind: 'gift',
    desc: '袋口绣着并蒂莲，轻轻一捏，有一股沉水香。',
    gift: 5,
  },
  {
    id: 'hairpin',
    name: '点翠发钗',
    kind: 'gift',
    desc: '翠羽点出一双蝶翅。人停下脚，它还要颤两下。',
    gift: 10,
  },
  {
    id: 'rouge',
    name: '玫瑰胭脂',
    kind: 'gift',
    desc: '织州的玫瑰胭脂，指尖蘸一点就够搽两颊。',
    gift: 4,
  },
  {
    id: 'brocade',
    name: '妆花缎',
    kind: 'gift',
    desc: '云津织造进的缎子。折痕一变，暗花便浮了出来，抵得上普通人家半年的用度。',
    gift: 9,
  },
  {
    id: 'sutra',
    name: '手抄佛经',
    kind: 'gift',
    desc: '一卷手抄的《心经》，楷字端正。太后平日也读这一卷。',
    gift: 7,
  },
  {
    id: 'ginseng',
    name: '老山参',
    kind: 'tonic',
    desc: '一支老山参，参须齐全，用红线松松系在匣子里。',
    gift: 3,
  },
  {
    id: 'angelica',
    name: '安胎药',
    kind: 'tonic',
    desc: '尚药院开的安胎方，药包上另附一张医嘱。',
    gift: 1,
  },
  {
    id: 'poison',
    name: '鹤顶红',
    kind: 'scheme',
    desc: '小瓷瓶封得很严，收在匣底。若落到别人眼里，少不得一场盘问。',
    gift: -20,
  },
  {
    id: 'letter',
    name: '密信',
    kind: 'keepsake',
    desc: '信上没留姓名，折角处却露出半枚少府监的印。',
    gift: 0,
  },
]

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((item) => [item.id, item]))

export function itemName(id: string): string {
  return ITEM_BY_ID[id]?.name ?? id
}
