import {person} from '../chronicle'
import type { RankId,GameState,Player,NpcState } from '../../types'

export interface RankReq { merit:number; dowager?:number; flag?:string }
export interface RankDef {
  id:RankId; name:string; level:number; stipend:number; limit?:number
  air:string; desc:string; req?:RankReq
}
type Row=[RankId,string,number,number,number,number,string,string]
// 正式位分自答应起。名额为全宫合计。
const rows: Row[]=[
 ['daying','答应',10,30,0,0,'初入妃嫔名册，常住侧间','初受封的妃嫔，依本宫主位安排起居。'],
 ['changzai','常在',30,48,0,0,'随众行礼，居偏殿','可住侧院或偏殿，同宫人情与差事须照应。'],
 ['guiren','贵人',60,72,20,0,'待遇从优，仍须尊重本宫主位','可居独立小院或偏殿，尚不能自行执掌一宫。'],
 ['pin','嫔',100,100,30,6,'可奉命成为一宫主位','得主位之命后才能管理本宫差事。'],
 ['fei','妃',155,145,40,4,'优先安排正殿，可受命管理本宫','可奉命管理所属宫院，协理六宫另须授权。'],
 ['guifei','贵妃',220,200,50,2,'位在四妃之上，可奉旨协理六宫','可奉旨协理六宫，须依所授职权行事。'],
 ['huangguifei','皇贵妃',290,280,60,1,'位次仅在皇后之下','可奉旨摄理六宫，无旨不得擅掌凤印。'],
 ['huanghou','皇后',360,400,70,1,'居中宫，统领六宫','中宫只设一位，居昭仪宫，掌凤印。'],
]
export const RANKS:RankDef[]=rows.map(([id,name,merit,stipend,dowager,limit,air,desc],index)=>({
 id,name,level:index+1,stipend,air,desc,limit:limit||undefined,
 req:{merit,dowager:dowager||undefined,flag:id==='huanghou'?'empress_seat_open':undefined}
}))
export const RANK_BY_ID=Object.fromEntries(RANKS.map(r=>[r.id,r])) as Record<RankId,RankDef>
export const rankDef=(id:RankId)=>RANK_BY_ID[id]
export const nextRank=(id:RankId):RankDef|null=>RANKS[rankDef(id).level]??null
export const rankSequence=RANKS.map(r=>r.name).join('、')
export const rankLaw='宫女当差，秀女待选，均未列入正式位分。玩家入宫时已初封，白身初封答应。妃嫔自下而上为'+rankSequence+'。皇后一位、皇贵妃一位、贵妃两位、妃四位、嫔六位，余者无定数。妃嫔无子也能封后。晋位、迁宫、成为主位和受命协理须分别核准。'
export const addressLaw='朝堂称陛下，内廷称皇上。宫女对上称奴婢。答应、常在、贵人称姓氏或封号加位分，宫人也可称小主，低位不自称本宫。嫔以上可称娘娘。皇贵妃不能自行执掌凤印。'
export function displayRank(id:RankId,prefix:string){
 return (id==='huanghou'?'':prefix)+rankDef(id).name
}
export function playerTitle(p:Pick<Player,'statusTitle'|'rank'|'title'|'surname'>){
 return p.statusTitle??displayRank(p.rank,p.title||p.surname)
}
export function playerAddress(p:Player){
 return rankDef(p.rank).level<=3?'小主':'娘娘'
}
export function courtMembers(s:GameState,id:RankId){
 return s.npcs.filter(n=>n.present&&n.alive&&(n.role==='empress'?id==='huanghou':n.role==='consort'&&n.rank===id))
}
export function fullRank(s:GameState,id:RankId){
 const limit=rankDef(id).limit
 return !!limit && courtMembers(s,id).length+Number(s.player.rank===id&&!s.player.statusTitle)>=limit
}
export const initialResidence=(rank:RankId):Player['residence']=>{
 const [locationId,location]=([
 ['chuxiugong','听雨宫西偏殿'],['jingrengong','栖云宫东偏殿'],
 ['chuxiugong','听雨宫东院'],['yikungong','兰台宫西院'],['changchungong','绛雪宫正殿'],
 ['yongshougong','流霞宫正殿'],['yonghegong','澄华宫正殿'],['kunninggong','昭仪宫正殿']
 ])[rankDef(rank).level-1]
 return {locationId,location}
}
export function courtNames(s:GameState,text:string){
 const aliases:Record<string,number>={慧妃:4,婉嫔:5,淳贵人:6,兰常在:7,兰美人:7,棠答应:48,棠才人:48}
 return text.replace(/慧妃|婉嫔|淳贵人|兰常在|兰美人|棠答应|棠才人/g,old=>person(s,aliases[old])?.title??old)
}
export function updateNpcRank(n:NpcState,rank:RankId) {
 n.style??=n.title.replace(/皇贵妃|贵妃|常在|答应|贵人|美人|才人|宸妃|嫔|妃$/,'')||n.name[0]
 n.rank=rank
 n.title=displayRank(rank,n.style)
}
