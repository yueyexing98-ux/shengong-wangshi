// 脚本和端到端测试的共同入口。只调用真实行动和已经显示、可以点选的选项。
import {createInitialState} from '../src/engine/state'
import {DIFFICULTIES,ORIGIN_OPTIONS,TALENT_OPTIONS,SKILL_OPTIONS,statsWith} from '../src/engine/data/creation'
import {week,person} from '../src/engine/chronicle'
import {ACTION_BY_ID,choiceBlockedReason} from '../src/engine/data/actions'
import {resolveTurn} from '../src/engine/turn'
import {activity} from '../src/engine/life'
import type {TurnInput,GameState} from '../src/types'
export function start(seed:string,d=3,org='',tal='',skill=''){
 const level=DIFFICULTIES[d],o=ORIGIN_OPTIONS.find(x=>x.id===org),t=TALENT_OPTIONS.find(x=>x.id===tal),k=SKILL_OPTIONS.find(x=>x.id===skill)
 const unspent=level.points-(o?.cost??0)-(t?.cost??0)-(k?.cost??0)
 if(unspent<0||org&&!o||tal&&!t||skill&&!k)throw Error([level.name,org,tal,skill].join('/'))
 return createInitialState({surname:o?.id==='foreign40'?'闻':'林',given:'青禾',origin:o?.legacyOrigin??'hanlin',temper:'clever',ambition:'favor',seed,creation:{
 difficultyId:level.id,difficultyName:level.name,originId:o?.id??'none',originName:o?.name??'白身',talentId:t?.id??'none',talentName:t?.name??'凡骨',
 skillId:k?.id??'none',skillName:k?.name??'未习',rank:o?.rank??'daying',silver:o?.silver??120,stats6:statsWith(o??null,t??null,k??null),
 legacyOrigin:o?.legacyOrigin??'hanlin',costs:{origin:o?.cost??0,talent:t?.cost??0,skill:k?.cost??0},unspent}})
}
export class Game {
 constructor(public s:GameState){}
 get w(){return week(this.s)}
 step(input:TurnInput){
   const r=resolveTurn(this.s,input)
   if(r.state===this.s||r.log.label==='未能行动')throw Error(JSON.stringify([this.s.meta.seed,this.w,this.s.world.slot,input,this.s.pendingEvent?.id,r.facts]))
   this.s=r.state
 }
 pick(optionId:string){this.step({kind:'event',optionId})}
 action(id:string,targetId?:string){
   const def=ACTION_BY_ID[id]
   if(!def||choiceBlockedReason(this.s,def,targetId))return false
   this.step({kind:'action',actionId:id,targetId});return true
 }
 can(group:string,id:string){
   return activity(this.s,group).options.some(o=>o.id===id&&!o.disabledReason)
 }
 task(group:string,id:string){
   if(!this.can(group,id))return false
   const path=group.startsWith('path_')
   if(group==='study'){if(!this.action('study'))return false}
   else if(group.startsWith('visit_')){
     if(!this.action('correspond',group.slice(6)))return false
   }else{
     if(!activity(this.s,'affairs').options.some(x=>x.id===(path?'paths':group)))return false
     if(!this.action('affairs'))return false
     if(path)this.pick('paths')
     this.pick(group)
   }
   this.pick(id);return true
 }
 visit(r:number,id='work'){
   const n=person(this.s,r)
   return !!(n?.met&&n.alive&&n.present&&this.s.counters['visit_'+n.id]!==this.w&&this.task('visit_'+n.id,id))
 }
 project(k:number,side='a',onlyDecision=false){
   const key='path_'+k
   if(this.s.counters['project_'+k]===this.w||!this.can(key,side)&&onlyDecision)return false
   return this.task(key,this.can(key,side)?side:'work')
 }
 rest(){this.step({kind:'endDay'})}
}
