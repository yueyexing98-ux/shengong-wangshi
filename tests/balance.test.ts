import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createInitialState} from '../src/engine/state'
import {abilityModifier,dicePlan,explainModifier,neededRoll,rollTier,rollChance,successful} from '../src/engine/checks'
import {ACTION_BY_ID,previewPlan} from '../src/engine/data/actions'
import {resolveTurn} from '../src/engine/turn'
import {buildSaveFile,migrateSave} from '../src/lib/saveAdapter'
import {activity} from '../src/engine/life'
import {week} from '../src/engine/chronicle'
import type {GameState} from '../src/types'
const start=()=>createInitialState({seed:'静安',surname:'季',given:'梅',origin:'hanlin',ambition:'favor',temper:'clever'})

test('D20 说明页和实际写家书同算，奇数下取整，展示不产生随机数或结算',()=>{
 assert.deepEqual(Array.from({length:20},(_,i)=>abilityModifier(i+1)),[-5,-4,-4,-3,-3,-2,-2,-1,-1,0,0,1,1,2,2,3,3,4,4,5])
 const s=start()
 s.player.stats6.finance=6
 s.player.stats6.politics=5
 s.world.slot=0
 const testPlan=()=>previewPlan(s,ACTION_BY_ID.family)!
 for(const prepared of [false,true]){
   s.counters.action_precedents=prepared?week(s):0
   const before=structuredClone(s)
   const plan=testPlan()
   assert.equal(plan.modifier,-2)
   assert.equal(plan.adjustment,prepared?2:0)
   assert.equal(plan.dc,11)
   assert.equal(neededRoll(plan),prepared?11:13)
   assert.equal(plan.chance,prepared?50:40)
   assert.equal(rollTier(11,11+plan.modifier+plan.adjustment,plan.dc),prepared?'success':'near')
   assert.ok(explainModifier(plan).includes('（6 − 10）÷ 2 = −2'))
   assert.deepEqual(s,before)
 }
 assert.equal(rollChance({...testPlan(),edge:1}),75)
 assert.equal(rollChance({...testPlan(),edge:-1}),25)
 s.player.stats6.finance=5
 assert.ok(explainModifier(testPlan()).includes('−2.5，向下取整为 −3'))
})

test('全部属性、四档难度、十一档修正、优劣势和所有骰面对照预览，总计 1056000 组',()=>{
 const state=start()
 let pairs=0
 for(const difficulty of ['easy','normal','hard','extreme'] as const)
 for(const edge of [-1,0,1]){
  state.player.statuses=edge?[{id:edge>0?'graced':'cold',until:7}]:[]
  for(let bonus=-25;bonus<=25;bonus+=5){
    let previous=0
    for(let skill=1;skill<=20;skill++){
      state.player.stats6.craft=skill
      const plan=dicePlan(state,{difficulty,stat:'talent',bonus})
      let win=0,great=0,lost=0
      const need=neededRoll(plan)
      assert.equal(plan.edge,edge)
      for(let i=1;i<=20;i++)for(let j=1;j<=20;j++){
        const roll=edge===1?Math.max(i,j):edge===-1?Math.min(i,j):i
        const tier=rollTier(roll,roll+plan.modifier+plan.adjustment,plan.dc)
        if(successful(tier))win++
        if(tier==='great')great++
        if(tier==='disaster')lost++
        assert.equal(successful(tier),roll>=need)
        pairs++
      }
      assert.ok(win>=previous)
      assert.equal(win/4,plan.chance)
      assert.ok(great<=(edge===1?144:80)&&lost<=(edge===-1?144:80))
      previous=win
    }
  }
 }
 assert.equal(pairs,1056000)
})
test('医术、交情和时辰对看病有效，病症本身不导致劣势，武艺不能改变就诊几率',()=>{
 const s=start()
 const plan=()=>previewPlan(s,ACTION_BY_ID.medicine)!
 s.player.stats6.intelligence=10
 s.npcs.find(n=>n.id==='shen_mobai')!.affection=0
 assert.equal(plan().chance,65)
 s.player.stats6.martial=20
 s.player.statuses=[{id:'cold',until:7},{id:'insomnia',until:7}]
 assert.equal(plan().chance,65)
 s.player.flags.medicine=true
 assert.equal(plan().chance,70)
 s.world.slot=1
 assert.equal(plan().chance,75)
 s.npcs.find(n=>n.id==='shen_mobai')!.affection=60
 assert.equal(plan().chance,80)
})
function transact(s:GameState,group:string,id:string){
 const opened=resolveTurn(s,{kind:'action',actionId:'affairs'})
 const page=resolveTurn(opened.state,{kind:'event',optionId:group})
 assert.equal(page.state.meta.turn,s.meta.turn)
 assert.equal(page.state.world.slot,s.world.slot)
 const res=resolveTurn(page.state,{kind:'event',optionId:id})
 assert.notEqual(res.log.label,'未能行动')
 return res.state
}
test('同周成长受限，翻页、读档和伪造选项无法反复领取红利',()=>{
 let s=start()
 s.player.stats6.finance=20
 s.player.silver=2500
 s=transact(s,'home','shop')
 assert.equal(s.player.silver,2320)
 for(const id of ['shop','income'])assert.ok(activity(s,'home').options.find(x=>x.id===id)?.disabledReason)
 s.world.elapsed+=7
 s=transact(s,'home','shop')
 const silver=s.player.silver
 s=transact(s,'home','income')
 assert.equal(silver,1820)
 assert.equal(s.player.silver,silver+160)
 s=migrateSave(buildSaveFile(s,[])).state
 assert.equal(s.counters.lastPayout,week(s))
 assert.ok(activity(s,'home').options.find(o=>o.id==='income')?.disabledReason)
 s.world.elapsed+=7
 s.world.slot=0
 s=transact(s,'home','shop')
 s=transact(s,'home','income')
 assert.equal(s.player.silver,silver+160-1200+320)
 s.world.elapsed+=7
 s=transact(s,'home','income')
 assert.equal(s.player.silver,silver+160-1200+320+480)
 const opened=resolveTurn(s,{kind:'action',actionId:'affairs'})
 const page=resolveTurn(opened.state,{kind:'event',optionId:'home'}).state
 page.pendingEvent!.options.push({id:'income',label:'旧账'})
 assert.equal(resolveTurn(page,{kind:'event',optionId:'income'}).state,page)
})
test('宫务首办与重复办理奖励不同，一次选择至多晋一级',()=>{
 let s=start()
 s.player.rank='daying'
 s.player.merit=25
 s=transact(s,'court','duty')
 assert.equal(s.player.merit,30)
 assert.equal(s.player.rank,'changzai')
 s=transact(s,'court','duty')
 assert.equal(s.player.merit,31)
 s.player.merit=999
 s.npcs.find(n=>n.id==='dowager')!.affection=100
 s=transact(s,'court','duty')
 assert.equal(s.player.rank,'changzai')
 s.world.elapsed+=7
 s.world.slot=0
 s=transact(s,'court','duty')
 assert.equal(s.player.rank,'guiren')
})
