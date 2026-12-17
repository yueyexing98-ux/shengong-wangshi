import type {GameState} from '../types'
import {person,previous,known} from './chronicle'
import {rankDef,initialResidence} from './data/ranks'
import {followups} from './followups'

// 供来信页单独显示。不写进正文、模型提示或存档，也不读取终局条件和未相遇者的身份。
export function pathAdvice(s:GameState,k:number):string {
 const p=s.player,c=s.counters,f=p.flags
 const can=(...ids:string[])=>followups(s).some(x=>ids.includes(x.id))
 const need=(r:number)=>!known(s,r)
 const cut=(r:number)=>{
   const n=person(s,r)
   return !!n&&(!n.present||!n.alive||!!f['severed_'+n.id])
 }
 const rank=rankDef(p.rank).level
 switch(k){
 case 0:
   if(can('nurse'))return '含章殿传来消息了。可在「后续事件」里去照看皇上。'
   if(!f.nursed)return '「内廷理事」可陪皇上读书谈棋。得他信任后，留意「后续事件」。'
   return '可以在「联系熟人」里和皇上叙旧。皇上的信任与御前恩宠各自消长。'
 case 1:
   if(f.stripped&&!f.cleared)return '差事已停。到「内廷理事」查看何时可以申请复核或另谋差事。'
   if(!(c.duty>=3))return '到「内廷理事」核对份例，先学会办差。调处疑案也能积累宫务实绩。'
   if(!(c.cases>=2))return '「内廷理事」可调处疑案。有办差经历和办案经验，才能接手跨宫事务。'
   if(rank<4)return '想做一宫主位，先争取晋为嫔。可向太后请安，在「内廷理事」查看晋封进度。'
   if(!f.palaceHost&&rank<8)return p.residence.locationId!==initialResidence(p.rank).locationId?
     '先到「内廷理事」请迁居，再申请成为一宫主位。':'现在可以到「内廷理事」请任一宫主位。'
   if(!f.authority)return '到「内廷理事」请旨协理宫务。有了授权，才能会签各宫联单。'
   if(!(c.governed>=2))return '「内廷理事」可会签六宫联单。每周能签一次，办实事也要与掌事的人互相信任。'
   if(can('seal'))return '皇后愿意交托宫人的去留。请到「后续事件」听她的打算。'
   if(p.rank==='huangguifei'&&f.empress_seat_open)return '中宫空缺。是否接受册立，可以到「内廷理事」里亲自决定。'
   return rank===8?'亲掌六宫后仍可会签联单、调处疑案。留心与各宫的交情。':
     '留意「内廷理事」里的晋封进度。与总管、太后或皇后多往来，也有助于办事。'
 case 2:
   return p.children.length?'在「膝下儿女」逐个陪伴孩子。他们各有自己的记忆和亲疏。':
     '这本照养册记着宫里所有孩子。若有了自己的儿女，「处理事务」里会多一页照养选项。'
 case 3:
   return f.secret_affair?'留心往来的风险。彼此的承诺和旁人的怀疑，是两回事。':'可请人引见，日后在「联系熟人」中慢慢来往，先听一听对方的心事。'
 case 4:
   if(f.clanLost&&!f.branchStarted)return '家业已败。「家门与商路」还可分家立契，另起门户。'
   if(!c.marks)return '从「济世行善」去河村核查水记。家书里的疑点，也许能在当地找到凭据。'
   if(can('open','private'))return '「后续事件」可选公开复勘或私下查账。两种办法只能选一种。'
   if(c.familyFeats&&c.shops&&!f.clanLost){
     if(can('deed','land'))return '若想让家业长久，先把田契理清。到「后续事件」看看家中女眷怎么说。'
     if((previous(s,'deed')||previous(s,'land'))&&!f.request_31&&!cut(31))return '田契已有了着落。可在「联系熟人」里听听长嫂如何安置佃户。'
     if(f.request_31&&!c.pupils)return '儿孙除了经商，还能学些什么？到「济世行善」的乡塾看看孩子们。'
   }
   if(previous(s,'open'))return '已请御史复勘。多走访几户，核对历年的水记，再和河工遗员对照原图。'
   if(previous(s,'private'))return '副簿已交家人。可回「家门与商路」替家里解围，也可再向御史请教。'
   return '到「家门与商路」为家里解围，也可以回河村查当年的水记。'
 case 5:return '「学习技能」里可以跟师傅学艺。学成后还要实践，拿得出作品时再请同行评议。'
 case 6:return '在「济世行善」去山寺施粥，或在「家门与商路」存下安身的本钱。'
 case 7:return '「风波与取舍」会留下难以挽回的后果。心里有顾虑，随时可以收起这卷信。'
 case 8:return previous(s,'copies')?'手稿已有两种记述。可在「济世行善」继续收集当事人的口述。':
    '可请起居注官过目，随后在「联系熟人」里听他讲手稿的来历。'
 case 9:
   if(can('term','dynasty','votes'))return '「后续事件」有了关于朝议的提案。交印、世袭与各地推举，各有取舍。'
   if(!previous(s,'term')&&!previous(s,'dynasty')&&!previous(s,'votes'))return '经手后可请大学士或御史过目，再到「联系熟人」里为对方办事。留意「后续事件」。'
   if(previous(s,'votes')&&!f.request_29&&!cut(29))return '各地都在推选人手。到「联系熟人」里听听宗女打算请谁列席。'
   if(previous(s,'term')&&!f.request_25&&!cut(25))return '任期已经定下。若大学士自己违约，谁能罢免他？可以在「联系熟人」里与他谈一谈。'
   if((previous(s,'term')||previous(s,'votes'))&&!f.request_26&&!cut(26))return '联名书上的笔迹太像了。到「联系熟人」里听一听御史查到的疑点。'
   if(!previous(s,'copies')&&!cut(24))return need(24)?'议事有了定论。可请起居注官过目，听听他如何处理两份不同的记载。':
     '在「联系熟人」里回应起居注官的请托，为两种记载留底。'
   return '到「内廷理事」访查密闻，再用不同来源核对旧案。也可同宁王谈谈宗室的打算。'
 case 10:
   if(can('sea'))return '「后续事件」可以联系澜国使团，给两岸的文书找一条递送的路。'
   if(can('joint','sole','free'))return '使团已回信。到「后续事件」决定港约由谁作主。'
   return previous(s,'sea')?'可在「家门与商路」筹办联航，听听两岸船户的意见。':'先在「学习技能」与通译对读，学会澜语，或随船往来。'
 case 11:
   if(f.clanLost&&!f.branchStarted)return '旧族失势后无法再走原来的推举之路。可到「家门与商路」另起门户。'
   return can('land','clan','deed','family')?'分产或推举有了下文。到「后续事件」看看，谁该在契上署名。':'去「家门与商路」替家人解围，也别忘了听听家中女眷的想法。'
 case 12:return c.shops?'在「家门与商路」结算红利，最多可积四周。也可与船主筹办联航。':
   '先练习盘账。财商和现银充足时，可去「家门与商路」合办第一家商号。'
 case 13:return can('open')?'核过水记后，可在「后续事件」请御史公开复勘河图。':
   '「济世行善」可查水记、去乡塾带学生，或征得同意后留下村民的口述。'
 case 14:return '可以与通译对读，也可以请边帅、北庭世子过目，听听各自记得的旧事。'
 default:return ''
 }
}
