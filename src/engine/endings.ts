import type {EndingState,GameState,PendingEvent} from '../types'
import {BAL} from './data/balance'
import {rankDef} from './data/ranks'
import fates from './data/fates.json'
import {GROUP_NAMES,groupOf} from './data/endingGallery'
import {freshChronicle,known,leading,meet,person,personName,week} from './chronicle'
import {decisions} from './data/decisions'
import {orderWeight} from './journey'
import {paths} from './data/paths'
import {stormStories} from './data/storms'
import {eligible} from './eligibility'
import {roleOf} from './life'
import {objectMemory} from './inventory'

const opportunity=(s:GameState)=>decisions.filter(d=>d.order!=='danger'&&eligible(s,d.num)).sort((a,b)=>orderWeight(s,b.num)-orderWeight(s,a.num))
function betrayal(s:GameState){
 const r=s.counters.betrayer
 const record=s.storms?.history.slice().reverse().find(x=>x.actor===r&&['betray','smile'].includes(stormStories[x.story]?.kind))
 const title=record&&stormStories[record.story].title
 const who=personName(s,r)
 return {who,caseName:title?'「'+title+'」':'旧案'}
}
function scene(s:GameState,num:number):PendingEvent{
 const d=decisions[num-1]
 const danger=d.order==='danger'
 const last=num===61?betrayal(s):undefined
 return {id:'decision:'+num,title:d.title,description:last?last.caseName+'的复核文书送来了。末页仍是'+last.who+'的笔迹。'+d.scene:d.scene,cause:danger?'紧急事件':'重要选择',day:s.world.elapsed,options:[
   {id:'yes',label:d.answer,hint:num===57?'病情危重，继续当值将会身亡，立即结束本局':danger?'选定后，游戏可能提前结束':'确认回复'},
   {id:'no',label:num===31?'请太后作保，断绝往来':num===57?'立刻停下差事，安心养病':'暂不回复',hint:num===31?'须有太后的承诺，或她对你的信任达到 70。否则仍会败露':num===57?'保证生还，不需银两和人情，交出两个时段的差事':'先把这封信搁下'}]}
}
function numHint(s:GameState,num:number,description:string){
 if(num!==61)return description
 const {caseName,who}=betrayal(s)
 return caseName+'又被人翻出来了。'+who+'留下的证词，该如何处置？'
}
export function finalEvent(s:GameState,expanded=false):PendingEvent|null{
 if(s.chronicle?.decision)return null
 if(eligible(s,31))return scene(s,31)
 if(eligible(s,57))return scene(s,57)
 if(s.world.elapsed<BAL.arcDays||s.player.flags.withdrawn)return null
 const offers=opportunity(s)
 if(!offers.length)return null
 if(offers.length===1)return scene(s,offers[0].num)
 return {id:expanded?'decision:more':'decision:list',title:'选择要回复的信',description:'几封信一同送到了。可逐封拆看，最后只回一封。若都收起，便随这些年的际遇走到结局。',cause:'结局选择',day:s.world.elapsed,
  options:[...(expanded?offers:offers.slice(0,3)).map(d=>({id:String(d.num),label:d.title,hint:numHint(s,d.num,d.scene)})),...(!expanded&&offers.length>3?[{id:'more',label:'查看其余来信',hint:'还有 '+(offers.length-3)+' 封'}]:[]),{id:'withdraw',label:'全部收起',hint:'不回复任何信，直接进入结局'}]}
}
export function decide(s:GameState,id:string){
 const ev=s.pendingEvent!, c=s.chronicle??=freshChronicle(),f=s.player.flags
 if(ev.id==='decision:list'||ev.id==='decision:more'){
   if(id==='more'){s.pendingEvent=finalEvent(s,true);return '你把余下的信也展开。'}
   if(id==='withdraw'){
     f.withdrawn=true
     const result='你把信一封封叠好，合上了匣盖。'
     c.history.push({week:week(s),title:ev.title,choice:'封存来信',result,people:[]})
     return result
   }
   s.pendingEvent=scene(s,+id)
   return '你拆开了「'+s.pendingEvent.title+'」的封笺。'
 }
 const num=Number(ev.id.split(':')[1]),d=decisions[num-1]
 const save=num===31&&(f.deed_mercy||Number(person(s,2)?.trust)>=70)
 const accept=(id==='yes'||(num===31&&!save))&&eligible(s,num)
 let text=d.result,people=num===61?[]:[...d.people]
 if(accept){
   c.decision=num
   if(num===31&&id==='no')text='长信宫始终没派人来。'+text
   if([25,28,29,30,31,32].includes(num)&&f.secret_affair)people.push(roleOf(String(f.secret_affair)))
   if(num===11)people.push(...s.npcs.filter(n=>f['promote_'+roleOf(n.id)]).map(n=>roleOf(n.id)))
   if(num===50||num===61){
     const n=num===61?person(s,s.counters.betrayer):s.npcs.find(n=>n.role==='consort'&&n.met&&n.alive&&(
       n.affection>=90&&n.trust>=90&&s.counters['help_'+roleOf(n.id)]>=2&&s.counters['aid_'+roleOf(n.id)]>=2&&!f['betray_'+roleOf(n.id)]))
     if(n){c.witness=roleOf(n.id);people.push(c.witness);text=(num===61?n.name+'当年的签押还在。':n.name+'亲自来见了你。')+text}
   }
   for(const r of people)meet(s,r)
   if(num===91)s.player.silver=Math.floor(s.player.silver/3)
   if(num===83)s.counters.shops=0
   if([17,18,19,20,24,67,82].includes(num)&&s.player.children.some(x=>x.gender==='皇子'&&x.fatherId==='emperor')){
     f.sonAscended=true
   }
   if(num===14){s.player.statusTitle='废后';f.authority=false;f.palaceHost=false}
   if(num===58||num===32)f.coldPalace=true
   if([48,65,103].includes(num))meet(s,49,'后世记述')
   if(num===66)meet(s,50,'翻阅旧册')
 }else if(num===31){
   const r=roleOf(String(f.secret_affair))
   f['break_'+r]=true;f.secret_affair=false;f.secret_heat=0;f.deed_mercy=false
   text='太后替你作了保。你托人送还信物，约定不再私会。'
 }else if(num===57){
   s.counters.neglect=0;s.world.slot=Math.min(4,s.world.slot+2)
   text='你交出值簿，一觉睡到天亮。歇了几日，病势渐轻。'
 }else{
   people=[]
   if(opportunity(s).length>1){s.pendingEvent=finalEvent(s);return '你把信搁在案上，伸手去取下一封。'}
   f.withdrawn=true
   text='你把信封好，原样退回。'
 }
 c.history.push({week:week(s),title:d.title,choice:ev.options.find(o=>o.id===id)!.label,result:text,people:people.filter(r=>known(s,r))})
 return text
}
export function finaleNumber(s:GameState):number{
 if(s.chronicle?.decision)return s.chronicle.decision
 // 没有足以兑现承诺的积累时，只收束此生，绝不冒领改朝、登基或私约。
 return [59,54,55,49].find(n=>eligible(s,n))??49
}

function afterword(s:GameState,num:number){
 const c=s.chronicle
 if(!c)return []
 const linked=[...new Set([c.witness,...(c.history.at(-1)?.people??[]),...fates[num-1].people,17,11,42,24])]
 const notes:Record<number,string>={
  11:'承祐按年份理好家书。头一封的抬头，还是他小时候叫你的小名。',
  17:s.player.flags.householdRestored?'许灯领回户帖，请铜匠给自家大门配齐了那对门环。':
     '许灯给归期册添了一列，让姑娘们亲笔写下想去的地方。轮到她时，她端端正正写了母亲的住处。',
  24:'许观澜原样录下你的答话，另起一行，记下当日在场的人。',
  25:'陆廷衡将议事那日用过的笔收进木盒，连同批过的文书一起送进史馆。',
  26:'郑闻秋逐个核过签押，在卷末写下自己仍有异议的那一条。',
  31:'程玉书多抄了一份契书。凡是契上有名的人，随时可以找她对账。',
  34:'闻汐让人把两国往来文书的原件和译本并排放在议庭，谁都能翻看。',
  38:'孟潮生又添了一本船册，单给说不清籍贯的人留了整整一页。',
  42:'姚阿禾教会了村里的孩子量水。来年春汛，家家门框上都有了新刻的水痕。',
  49:'夏知微装订好散页，请人把展柜里的灯稍稍挪开，让纸背的小字也照得清楚。',
  50:'萧祈在旧册上添了一笔。隔年入冬，少府监照样送来了新被。',
 }
 if(num===50&&c.witness)notes[c.witness]='她把两份值簿缝在一处。每回翻到这一页，都要笑你的字比当年潦草了。'
 if(num===61&&c.witness)notes[c.witness]='散审后，有人送还了旧信。'+betrayal(s).caseName+'的封皮里，夹着你们初识时互换的那一张名帖。'
 const stillHere=(r:number)=>{
   const n=person(s,r)
   return num===61&&r===c.witness||!n||n.alive&&n.present&&!s.player.flags['severed_'+n.id]
 }
 return linked.filter((r):r is number=>!!r&&!!notes[r]&&known(s,r)&&
   (r!==17||!!s.player.flags.householdRestored||!!s.player.flags.deed_seal)&&(r!==42||!!s.counters.marks||!!s.player.flags.householdRestored)&&
   stillHere(r)&&
   (r!==11||![37,38,63].includes(num))&&(![31,57].includes(num)||fates[num-1].people.includes(r)))
   .slice(0,3).map(r=>({name:personName(s,r),text:notes[r]}))
}
function lifeMemories(s:GameState,num:number,keepsake?:string){
 const history=s.chronicle?.history??[]
 const stormResults=new Map(s.storms?.history.map(x=>[x.result,x]))
 const seen=new Set<string>()
 const recent: number[]=[],important:number[]=[]
 for(let i=history.length-1;i>=0;i--){
   const item=history[i],key=item.title+' · '+item.choice
   if(seen.has(key)||keepsake?.endsWith('\n'+item.result))continue
   seen.add(key)
   const crisis=stormResults.get(item.result)
   if(crisis&&(crisis.critical||!crisis.solved||['betray','smile','power','clan'].includes(stormStories[crisis.story]?.kind))||
     /申请复核|另投长信宫|另起门户|应允册立|交还信物|宫人去留/.test(item.choice)||
     item.title===paths[groupOf(num)]?.title&&paths[groupOf(num)].chapters.some(c=>c[1]===item.choice||c[3]===item.choice)){
     important.push(i)
   }else if(recent.length<18)recent.push(i)
 }
 const select=[...important.slice(0,8),...recent,...important.slice(8)].slice(0,18)
 return select.sort((a,b)=>a-b).map(i=>{
   const item=history[i]
   return '第'+item.week+'周　'+item.title+' · '+item.choice+'\n'+item.result
 })
}
export function checkEnding(s:GameState):EndingState|null{
 if(s.ending)return s.ending
 const c=s.chronicle
 if(s.world.elapsed<BAL.arcDays&&!c?.decision)return null
 const num=finaleNumber(s),fate=fates[num-1]
 const grade=({凡:'b',珍:'a',绝:'s',隐:'ss',异:'ss'} as const)[fate.rarity as '凡'|'珍'|'绝'|'隐'|'异']
 // 关键的命运转折单独留席，即使后来办了几十次差也能在最后读到。
 const keepsake=objectMemory(s,num)
 const memories=lifeMemories(s,num,keepsake)
 const body=num===61?'典正司将'+betrayal(s).caseName+'的卷宗念到末页，停了下来。\n你听着那几句只对一个人讲过的话，连说错的那个地名都原样录了进去。\n“这是谁的证词？”\n记事的人低头看了看，报出'+betrayal(s).who+'的名字。\n从前这名字写在信上，你一眼就认得。那天却叫人念了两遍。':num===49&&!eligible(s,49)?'司仪署来问，往后日子怎么安排？你想了一会儿，只说屋里的桌子该往窗边挪一挪。\n挪完才知道，坐在这里，傍晚能看见堤上点灯。第一盏亮了，隔一会儿又亮一盏，沿着水面一直亮到桥那头。\n第二天，你早早搬了把椅子，坐在窗边等。':fate.body
 return {id:'xi-'+num,title:fate.title,subtitle:GROUP_NAMES[groupOf(num)]+' · '+fate.rarity,
 text:(num===57||num===60)&&c?.decision&&s.counters.deathCase!=null?'「'+stormStories[s.counters.deathCase]?.title+'」之后，你再没有起身。\n'+body:body,
 day:s.world.elapsed,epitaph:fate.poem,grade,people:afterword(s,num),
 highlights:[s.player.flags.sonAscended?'皇太后':s.player.statusTitle??rankDef(s.player.rank).name,'子嗣 '+s.player.children.length+' 人',c?leading(c):'大晞'],
 memories:keepsake?[keepsake,...memories]:memories}
}
