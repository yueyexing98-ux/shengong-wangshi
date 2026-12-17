import {Game,start} from './run-game'
import {week,person,known} from '../src/engine/chronicle'
import {groupOf} from '../src/engine/data/endingGallery'
import {decisions} from '../src/engine/data/decisions'
import {paths} from '../src/engine/data/paths'
import {track,category,qualifies} from '../src/engine/journey'
import {statKeys,studyBlock} from '../src/engine/progress'
import {rankDef} from '../src/engine/data/ranks'
import {eligible,requirements} from '../src/engine/eligibility'
import {stormStories} from '../src/engine/data/storms'
import {migrateSave,buildSaveFile} from '../src/lib/saveAdapter'
import type {SixStats} from '../src/types'
import assert from 'node:assert/strict'

// 每局从合法创建出发，不写入数值、结果或事件。按可见菜单选择，每一回都让引擎结算。
export function runRoute(n:number,seed='新历'){
 const is=(...ns:number[])=>ns.includes(n),k=groupOf(n)
 const royal=is(1,9,12,13,14,29,65),prestige=royal||is(2,6,10,33,34,96)
 const baby=is(17,18,19,20,21,22,23,24,67,77,82)
 const merchant=is(40,43,53,83,86,88,89)
 const origin=is(39,76)?'foreign40':merchant?'wealth40':is(34,66,55,59)?'':is(67,68,74,80)?'power40':'power20'
 const talent=is(66,55,59)?'':is(13,47,19,65,67)?'iq20':'eq20'
 const skill=is(65,67)?'book20':is(66,55,59)||origin.endsWith('40')?'':is(45,46,98,99)?'ride20':'arts20'
 const g=new Game(start(seed,is(65,67)?5:3,origin,talent,skill))
 const court=(id:string)=>g.task('court',id),home=(id:string)=>g.task('home',id),study=(id:string)=>g.task('study',id)
 const follow=(id:string)=>g.task('followups',id),pub=(id:string)=>g.task('public',id),risk=(id:string)=>g.task('risk',id)
 const T=(r:number)=>person(g.s,r)?.trust??0,A=(r:number)=>person(g.s,r)?.affection??0
 const R=()=>rankDef(g.s.player.rank).level
 const reach=(r:number)=>{
  const s=g.s
  if(known(s,r))return false
  if(r===1)return study('chess')||court('read')
  if(r===2||r===3)return g.action('greet',person(s,r)?.id)
  if(r===8)return court('case')
  if(r===11)return home('family')
  if(r===20)return court('portrait')
  if([4,5,6,7,48].includes(r))return g.action('visit',person(s,r)?.id)
  const path=paths.findIndex(p=>p.people.includes(r))
  if(path<0)return false
  return track(s,path).weeks.length===0?g.project(path):g.task('path_'+path,'invite_'+r)
 }
 const trust=(r:number,to:number)=>T(r)<to&&(reach(r)||g.visit(r,'request')||g.visit(r))
 const warm=(r:number,to:number)=>A(r)<to&&(reach(r)||g.visit(r,'warm'))
 const target:Record<number,number[]>={
  1:[0,12],2:[0,20],3:[12,0,0,0,12],9:[14,0,0,16],10:[0,0,0,14],11:[15,0,0,15],12:[0,17],15:[0,0,0,12],
  16:[14,0,12,14],18:[12,14,0,15],19:[14,14],24:[0,13,0,15],26:[0,0,0,0,0,12],27:[10],
  33:[0,0,0,11],35:[13,0,0,10],36:[11],40:[14,0,14,13],41:[10,0,0,0,15],42:[0,0,0,0,18],
  43:[0,0,17],44:[13],45:[0,0,0,0,0,15],46:[0,0,0,0,12,14],47:[17,0,0,12],48:[0,0,0,0,20],
  53:[0,0,12],62:[15,0,0,15],65:[20,20,20,20,20,20],67:[18,15,15,20],68:[15,0,0,17],69:[15,13],
  70:[0,0,0,12],72:[12],74:[0,0,15,16],75:[14,12],77:[0,13],79:[0,0,13],80:[0,0,0,17],81:[0,0,14],
  84:[11],86:[0,0,16],87:[0,0,12,0,10],88:[0,0,18],90:[12,0,0,0,15],92:[14],93:[13,0,0,0,13],
  94:[0,11,0,0,12],95:[12],96:[0,14],98:[0,12,0,0,0,15],99:[0,0,0,14,0,11]
 }
 if(baby&&!target[n])target[n]=[0,14]
 const req=target[n]??[],levels=statKeys.filter((_,i)=>req[i])
 const practice={politics:()=>court('news'),finance:()=>g.action('transcribe')||home('family'),intelligence:()=>pub('marks'),craft:()=>g.action('perform'),empathy:()=>pub('charity'),martial:()=>pub('rescues')}
 const train=(doPractice:boolean)=>{
  const s=g.s,p=s.player
  const missing=levels.filter(x=>p.stats6[x]<req[statKeys.indexOf(x)]).sort((a,b)=>p.stats6[a]-p.stats6[b])
  for(const key of missing){
   if(doPractice){
    if(p.growth[key].practiced!==g.w&&p.growth[key].weeks<11&&req[statKeys.indexOf(key)]>=15&&practice[key]())return true
   }else if(!studyBlock(s,key)&&study(key))return true
  }
  return false
 }
 const wantBaby=()=>baby&&(n===23?g.s.player.children.length<2:!g.s.player.children.some(x=>x.gender===(is(22,77)?'公主':'皇子')))
 function rank(){
  const s=g.s,c=s.counters,f=s.player.flags
  if(!prestige)return false
  const needsSeal=royal||is(96)
  if(warm(2,76))return true
  if(needsSeal&&person(s,3)?.present&&trust(3,n===96?50:38))return true
  if(R()>=4&&(needsSeal||is(10))){
    if(!f.palaceHost&&R()<8&&(court('relocate')||court('host')))return true
    if(!f.authority&&!(n===13&&f.cededSeal)&&court('authorize'))return true
    if(f.authority&&needsSeal&&!f.empress_seat_open&&follow('seal'))return true
    if(royal&&court('acceptSeal'))return true
    if(is(9,10)&&!(c.governed>=3)&&court('govern'))return true
  }
  if(R()>=(royal?8:is(33,34)?6:is(6,96)?4:5))return false
  if((c.cases??0)<9&&court('case'))return true
  if(c.lastDuty!==g.w&&court('duty'))return true
  return false
 }
 const needs:Record<number,number[][]>={
 1:[[1,95]],3:[[1,95]],6:[[1,75]],7:[[1,90]],8:[[1,100]],10:[[8,65]],11:[[5,50],[7,50]],16:[[8,85]],
 17:[[1,65],[2,65]],18:[[25,60],[11,60],[1,40]],19:[[1,65],[2,65]],20:[[1,65],[2,65]],21:[[1,50]],24:[[1,65],[2,65]],
 33:[[11,80]],39:[[33,45]],40:[[31,55]],43:[[22,60]],44:[[23,75]],47:[[1,90]],49:[[6,70]],50:[[6,95]],54:[[19,60]],
 56:[[6,68],[17,68]],61:[[6,80]],62:[[4,65]],67:[[25,60],[11,60],[1,45],[32,58],[2,55],[42,53]],68:[[25,90]],
 69:[[25,45],[26,45],[29,45]],70:[[27,80]],71:[[25,78]],72:[[25,45]],73:[[25,55]],74:[[34,80],[25,80]],75:[[34,55]],
 76:[[34,90],[46,50]],78:[[35,50]],79:[[38,90]],80:[[11,85],[32,85]],81:[[14,45]],82:[[27,55],[1,55],[2,55],[32,45]],
 84:[[11,45],[31,45]],85:[[13,90],[14,42],[31,42]],86:[[38,50],[41,50],[37,50]],88:[[22,50],[25,60],[41,50]],
 93:[[29,45]],95:[[17,45]],96:[[29,55]],98:[[32,55],[46,55],[33,35]],99:[[27,55],[34,55],[25,42]],100:[[36,35]],
 101:[[25,65]],103:[[25,42],[27,58]]
 }

 function business(){
   const s=g.s,p=s.player,c=s.counters,f=p.flags,w=g.w
   const doIf=(ok:unknown,fn:()=>boolean)=>!!ok&&fn()
   if(n===66)return (c.quiet??0)<3&&c.lastQuiet!==w&&court('quiet')
   if(is(55,59))return n===59&&(w<6&&warmOrBreak(11)||w>=58&&A(1)>=5&&(reach(1)||warmOrBreak(1)))
   if(n===57)return w>=29&&risk('ill')
   if(is(37,38,32)&&w>=80&&!f.disgrace)return risk('lose')
   if(is(14,38,58)&&w>=84&&(n===58?p.suspicion<80:!f.crime||T(1)>15))return risk('gamble')
   if(n===13&&R()===8&&f.authority)return court('quiet')
   if(n===64)return (c.regrets??0)<3&&risk('regret')
   if(n===56){if(!f.disgrace)return risk('lose');if(c.falls<3)return risk('gamble')}
   if(n===63){
    if(!(c.peak>=90)&&warm(1,95))return true
    if(w>=70){
      if(A(1)>=15&&warmOrBreak(1))return true
      if(!f.disgrace&&risk('lose'))return true
      if(c.loss<3&&risk('lose'))return true
    }
   }
   if(n===61&&(reach(6)||trust(6,76)||warm(6,90)||g.visit(6,'apricot')||(c.aid_6??0)<3&&g.visit(6,'ask')))return true
   if(n===60&&(warm(1,98)||court('read')))return true
   if(n===5){if(c.peak>=90)return w>72&&A(1)>=10&&warmOrBreak(1);return warm(1,96)}
   if(n===7&&w<=31)return A(1)>5&&(reach(1)||warmOrBreak(1))
   if(n===4&&(reach(20)||A(1)<95&&(reach(1)||g.visit(1,'please'))))return true
   if(n===6&&A(1)<50&&warm(1,52))return true
   if(n===6&&A(1)>70&&warmOrBreak(1))return true
   if(is(1,2,3,7,8,21)&&warm(1,is(2,8)?100:97))return true
   if(is(1,3,7,8,18,67)){
     if(!(c.read>=2)&&court('read'))return true
     if(!f.nursed&&follow('nurse'))return true
   }
   if(n===2&&p.favor<90&&court('read'))return true
   if(n===15)for(const r of [4,5,7])if(!f['betray_'+r]&&(trust(r,35)||g.visit(r,'betray')))return true
   if(n===16){
    if(!(c.secrets>=5)&&court('news'))return true
    for(const r of [1,2,4])if(!c['help_'+r]&&(reach(r)||g.visit(r)))return true
   }
   if(n===11)for(const r of [5,7])if(!f['promote_'+r]&&g.visit(r,'raise'))return true
   if(n===12)for(const r of [4,5,6,7,48])if(warm(r,70))return true
   if(baby){
     for(const child of p.children){
       if(is(20,24)&&!(c['rule_'+child.id]>=2)&&g.task('kids','rule_'+child.id))return true
       if(is(17,19,22,23,77)&&!(c['care_'+child.id]>=5)&&g.task('kids','care_'+child.id))return true
     }
   }
   if(n>=25&&n<=32){
     const r=n===27?10:9
     if(trust(r,100)||warm(r,100)||!f['vow_'+r]&&g.visit(r,'vow'))return true
     if(n===27&&study('medicine'))return true
   }
   if(is(33,34,40,80,81,82,83,84,85)){
     if(!(c.familyCases>=2)&&home('family'))return true
     if(is(80,82,83)&&follow('family'))return true
     if(n===40&&(follow('land')||!f.request_31&&(reach(31)||g.visit(31,'request'))||!c.pupils&&pub('pupils')))return true
     if(is(81,85)&&follow('deed'))return true
     if(n===84&&follow('land'))return true
     if(n===83&&(follow('clan')||w>=82&&T(11)>=42&&warmOrBreak(11)))return true
     if(is(33,34,40,80,81)&&((c.reputation??0)<100||n===40&&!(c.familyFeats>=3))&&home('family'))return true
   }
   if(is(35,36,91,92,97)&&(c.marks??0)<3&&pub('marks'))return true
   if(is(35,92)&&follow('open')||n===36&&follow('private'))return true
   if(n===37&&reach(14))return true
   if(n===41&&(study('poem')||study('paint')||study('chess')))return true
   if(n===42&&study('music'))return true
   if(n===44&&(study('medicine')||!(c.patients>=6)&&pub('patients')))return true
   if(is(45,97)&&!(c.rescues>=2)&&pub('rescues'))return true
   if(n===46&&reach(38))return true
   if(is(11,47,95,101)&&!(c.cases>=4)&&court('case'))return true
   if(is(48,65)&&(study('work_craft')||n===65&&study('work_martial')))return true
   if(is(49,50)&&warm(6,96))return true
   if(is(50,62)){
      const r=n===50?6:4
      if(!(c['help_'+r]>=2)&&g.visit(r)||!(c['aid_'+r]>=2)&&g.visit(r,'ask'))return true
   }
   if(is(52,91)&&!(c.charity>=3)&&pub('charity'))return true
   if(n===56&&(warm(6,70)||warm(17,70)))return true
   if(merchant){
     if((c.shops??0)<(is(43,86,88)?3:1)&&home('shop'))return true
     if(n===89&&!f.guarantee&&home('guarantee'))return true
     if((w%3===0||w>=88)&&home('income'))return true
     if(n===86&&!(c.voyages>=3)&&home('voyage'))return true
   }
   if(n===69)for(const r of [26,29])if(!f['request_'+r]&&(reach(r)||g.visit(r,'request')))return true
   if(n===68)for(const r of [25,26])if(!f['request_'+r]&&(reach(r)||g.visit(r,'request')))return true
   if(is(68,72,73,103)&&!f.request_24&&(reach(24)||g.visit(24,'request')))return true
   if(n===72&&!(c.secrets>=2)&&court('news'))return true
   if(is(82,103)&&!f.deed_regent){if(follow('regent'))return true}
   if(is(68,72,73,101,103)&&(n!==103||f.deed_regent)&&follow('term'))return true
   if(is(71,99)&&follow('dynasty')||n===69&&follow('votes'))return true
   if(is(74,75,77,78,79,99,100)&&(study('language')||follow('sea')))return true
   if(n===74&&follow('joint')||n===78&&follow('sole')||n===79&&follow('free'))return true
   if(is(79,90)&&(reach(38)||!(c.voyages>=3)&&home('voyage')))return true
   if(is(87,90)&&reach(39))return true
   if(n===99&&reach(9)||n===101&&reach(7)||is(100,102)&&reach(14))return true
   if(n===102&&reach(23))return true
   if(is(93,102)&&!(c.pupils>=2)&&pub('pupils'))return true
   if(is(94,103)&&!(c.voices>=3)&&pub('voices'))return true
   return false
 }
 function warmOrBreak(r:number){return reach(r)||g.visit(r,'break')}
 function work(){
   const s=g.s,w=g.w,c=s.counters,p=s.player
   if(s.world.slot===4){
     if(n===31&&p.flags.secret_affair&&g.action('secret','gu_yunzhao'))return true
     if((wantBaby()||is(2,60))&&g.action('serve'))return true
     return false
   }
   if(is(55,57,59,66))return business()
   if(n===7&&w<=31)return business()
   if(n===16&&!p.flags.deferPromotion)return court('defer')
   if(c.stripped||p.flags.stripped&&!p.flags.cleared){if(court('appeal')||court('patron'))return true}
   if(w>=79&&s.journey?.direction==null&&!is(5,6,14,15,37,38,58,63)&&g.task('path_'+k,'direction'))return true
   if(!qualifies(s,n)&&g.project(k,'a',true))return true
   if(wantBaby()&&A(1)<12&&(warm(1,18)||court('read')))return true
   if(is(65,67)&&train(false))return true
   if(prestige&&rank())return true
   if(w>30||n!==7)for(const [r,to] of needs[n]??[])if(trust(r,to))return true
   if(train(false))return true
   if(business())return true
   if(train(true))return true
   if(!qualifies(s,n)&&g.project(k))return true
   if(is(51,25,53,91,88,43)&&p.silver<850&&g.action('transcribe'))return true
   if(is(49,51,53,54)&&w>75&&p.suspicion>5&&court('quiet'))return true
   if(prestige&&R()<8&&court('duty'))return true
   if(wantBaby()||is(2,60)||n===31&&p.flags.secret_affair)return g.action('rest')
   return false
 }
 for(let turns=0;turns<700&&!g.s.ending;turns++){
   const s=g.s,ev=s.pendingEvent
   if(!ev){if(!work())g.rest();continue}
   const has=(id:string)=>ev.options.some(x=>x.id===id&&!x.disabledReason)
   let id=ev.options.find(x=>!x.disabledReason)!.id
   if(ev.id.startsWith('decision:')){
     if(has('more')&&!has(String(n))){g.pick('more');continue}
     if(has(String(n))){g.pick(String(n));continue}
     if(ev.id!=='decision:'+n)break
     assert.ok(eligible(g.s,n))
     g.s=migrateSave(JSON.parse(JSON.stringify(buildSaveFile(s,[])))).state
     g.pick('yes');continue
   }
   if(ev.id==='rankContest')id=has('exchange')?'exchange':'compete'
   if(ev.id==='secret_visit'&&has('refuse'))id='refuse'
   if(ev.id.startsWith('storm:')){
     const a=s.storms!.active!,kind=stormStories[a.story].kind
     id=n===60&&(kind==='poison'||kind==='water')?'risk':
       has('save')?'save':(n===61&&kind==='betray'||n===43&&kind==='trade')&&a.stage===2?'verify':'guard'
   }
   g.pick(id)
 }
 const s=g.s,p=s.player
 if(s.ending?.id!=='xi-'+n){
   const c=s.counters
   throw Error(JSON.stringify({n,week:g.w,end:s.ending?.id,event:s.pendingEvent?.id,req:requirements(s,n),target:target[n],stats:Object.values(p.stats6),T:[1,2,3,11,25,31].map(r=>[A(r),T(r)]),
    rank:p.rank,merit:p.merit,favor:p.favor,silver:p.silver,served:c.served,kids:p.children.map(k=>k.gender),journey:track(s,k).weeks.length,dec:track(s,k).choices,
    flags:Object.keys(p.flags).filter(x=>!x.startsWith('ev_')&&p.flags[x]&&!/choice_|success_|request_/.test(x)),storms:s.storms?.history.map(h=>[stormStories[h.story].kind,h.danger?1:0])}))
 }
 assert.equal(s.ending?.id,'xi-'+n)
 if(n!==60)assert.ok(s.ending?.memories?.some(x=>x.includes(decisions[n-1].title)))
 if(n===66)assert.ok(known(s,50))
 if(is(48,65,103))assert.ok(known(s,49))
 if(!is(31,57,60))assert.equal(s.world.elapsed,630)
 return s
}

