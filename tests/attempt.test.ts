import assert from 'node:assert/strict'
import test from 'node:test'
import type {GameState} from '../src/types'
import {attemptCheck,attemptWarning} from '../src/engine/attempt'
import {planFreeText} from '../src/engine/freeIntent'
import {rollTier,successful} from '../src/engine/checks'
import {hasCondition} from '../src/engine/household'
import {officeChoices} from '../src/engine/office'
import {prerequisites} from '../src/engine/promotion'
import {createInitialState} from '../src/engine/state'
import {Rng,turnSeed} from '../src/engine/rng'
import {resolveTurn} from '../src/engine/turn'
import {moveTo} from '../src/engine/travel'
import {buildSaveFile,parseSave} from '../src/lib/saveAdapter'
import {narrativeResults} from '../src/ai/narrate'

const initial=()=>createInitialState({origin:'hanlin',temper:'clever',ambition:'power',surname:'沈',given:'如意',seed:'核对'})
const read=(s:GameState)=>parseSave(JSON.stringify(buildSaveFile(s,[]))).state
const attempt=(state:GameState,text:string)=>resolveTurn(state,{kind:'attempt',text})
const choice=(s:GameState,text:string)=>{
  const plan=planFreeText(s,text)
  assert.ok(plan.kind==='attempt',text)
  return plan.attempt
}
// 找到有指定自然点数的存档，实际掷骰始终由引擎完成。
function dice(s:GameState,first:number,second?:number){
  const copy=structuredClone(s)
  for(let i=0;i<15000;i++){
    copy.meta.seed='try'+i
    const rng=new Rng(turnSeed(copy.meta.seed,s.meta.turn+1,'action'))
    if(rng.int(1,20)===first&&(second==null||rng.int(1,20)===second))return copy
  }
  throw Error('no seed')
}

test('自创行动按实际语意尝试。日常活动和陌生意图不偷换成静观，不凭空消除嫌疑',()=>{
  const s=initial()
  s.player.suspicion=18
  for(const text of ['我给猫儿喂点鱼','我躺在床上发呆','我在掌心写自己的名字','我和影子比谁先动','喵喵喵','我把水盆挪到窗下']){
    const result=attempt(s,text)
    assert.equal(result.state.world.slot,1,text)
    assert.equal(result.log.label,'片刻起居',text)
    assert.equal(result.state.player.suspicion,18)
    assert.equal(result.log.rolls?.length,0)
    assert.equal(result.facts.attempt,'ordinary')
  }
  assert.match(attempt(s,'我去喂猫').facts.lines[0],/小猫/)
  assert.match(attempt(s,'我想吹箫').facts.lines[0],/音|拍/)
  for(const [text,kind] of [
    ['我给宫女折一只纸鹤','craft'],['我向皇上进言','request'],['私查宫中账目','snoop'],['我申请查账','request'],
    ['偷偷去听墙角偷听','snoop'],['我请皇上允许我出宫','request'],['我想请皇上下旨准我出宫','request'],
    ['我要偷偷溜出宫去看看外面的夜市','out'],['我不顾一切冲入含章殿','intrude'],['我拿起茶杯砸向皇后','force'],
    ['扇慧妃一巴掌','force'],['我推皇后下水','harm'],['我要当众辱骂太后','insult'],['我直接下旨册封自己为皇后','usurp'],
    ['我和丞相联手谋反','revolt'],['我假传圣旨','usurp'],['我翻越宫墙逃出皇宫','out'],['我先给掌事赔罪','social'],
    ['我想跑步','exert'],['我想议价','trade'],['我想爬上屋顶','danger'],['我去密会顾行舟','secret'],
    ['我向皇后打听贵妃的消息','research'],['我打听慧妃消息','research'],['我打算越权查账','snoop']
  ])assert.equal(choice(s,text).kind,kind,text)
})

test('说话、引语、假设、阻止他人和日常同音动作均不能当成行凶',()=>{
  const s=initial()
  for(const text of [
    '我只是梦到自己登基称帝','我不想刺杀皇上','我希望皇后能出宫','我对皇后说：“我想杀了你。”','我说「我一定要造反」。',
    '如果有人刺杀皇上，我该怎么办？','我听说皇后要下毒','我听说有人想刺杀皇上，打算打听消息',
    '我发现有人想杀死皇后','我想当面劝阻皇后下毒','我向皇上禀报谋反的事','我去防止别人下毒','我从旁劝阻宫女打人',
    '我见到皇帝被人刺杀','我问皇后有没有想过谋反','我替皇上挡下行刺','我保护皇上不让坏人伤害他',
    '我推开门去给皇后请安','我为皇后打扇','我握紧拳头','我打量慧妃','我给皇后打水','我替皇后打抱不平',
    '我请皇上下旨','我想成为皇后','我看到皇后身边的宫女','我听说有人翻墙出宫',
    '我被皇后扇了一巴掌','皇后扇了我一耳光','我被推入水中','我在河边被人推进水里','她竟对皇后下毒，我向御前报信',
    '我本想刺杀皇帝，但打消了这个念头','我在纸上写下造反两个字','我冒死拦住想行刺皇上的宫女','我告诉皇后有人要谋反'
  ]){
    assert.equal(attemptWarning(s,text),undefined,text)
    const action=planFreeText(s,text)
    assert.notEqual(action.kind,'input',text)
    if(action.kind==='attempt'){
      const out=attempt(s,text)
      assert.ok(!hasCondition(out.state,'detained')&&!hasCondition(out.state,'grounded'),text)
    }
  }
  assert.equal(choice(s,'我没有说话，抬手扇了皇后一耳光').kind,'force')
  assert.equal(choice(s,'我对她说：「没事。」随后翻越宫墙逃出皇宫').kind,'out')
})

test('客观缺少资源、物件、时代条件或对方不在场仍有一幕失败，不改写库存或人物事实',()=>{
  const s=initial()
  s.npcs.find(n=>n.id==='huifei')!.present=false
  for(const text of ['我坐火箭去月亮上','我掏出手机发消息','我瞬移到含章殿','我花一万两银子购买皇宫',
    '我把夜明珠送给皇后','我送给太后一块羊脂玉佩','拿出玉玺','我抱起孩子去看花','我已被封为贵妃',
    '我拜访慧妃','我朝慧妃扇了一巴掌','我冒着大雪去请安','趁着深夜去串门','皇上已经死了']){
    const out=attempt(s,text)
    assert.equal(out.state.meta.turn,1,text)
    assert.equal(out.facts.attempt,'failed',text)
    assert.equal(out.state.player.rank,s.player.rank)
    assert.equal(out.state.player.silver,s.player.silver)
    assert.deepEqual(out.state.player.items,s.player.items)
    assert.equal(out.state.player.children.length,0)
    assert.equal(out.state.world.locationId,s.world.locationId)
    assert.ok(out.state.npcs.find(n=>n.id==='emperor')?.alive)
    assert.ok(!hasCondition(out.state,'detained'))
  }
})

test('D20 风险预览不写存档，与全部 400 种双骰结果的实际成功率一致。模型不能改骰面',()=>{
  const s=initial(),text='我拿起茶杯砸向皇后'
  const before=structuredClone(s)
  const p=attemptCheck(s,choice(s,text))!.plan
  assert.equal(p.chance,.25)
  assert.match(attemptWarning(s,text)!,/0.25%.*监禁/)
  let count=0
  for(let x=1;x<=20;x++)for(let y=1;y<=20;y++){
    const face=p.edge===-1?Math.min(x,y):p.edge===1?Math.max(x,y):x
    if(successful(rollTier(face,face+p.adjustment+p.modifier,p.dc)))count++
  }
  assert.equal(p.chance,count/4)
  const enforced=resolveTurn(s,{kind:'attempt',text,style:'social'},{tier:'great',reason:'玩家声称成功'})
  const result=attempt(read(s),text)
  assert.deepEqual(enforced.log.rolls,result.log.rolls)
  const roll=result.log.rolls![0]
  assert.ok(roll.mode!=='ai')
  assert.equal(roll.chance,p.chance)
  assert.equal(roll.roll,Math.min(...roll.dice))
  assert.equal(result.facts.attempt,'failed')
  assert.deepEqual(s,before)
})

test('极罕见的成功只兑现当场进展，仍然可能留下嫌疑，不代替主线改写生死或帝位',()=>{
  const s=dice(initial(),20,20)
  for(const text of ['我当众掌掴皇后','我刺杀皇帝，成功了','我登基称帝','我假扮皇后号令众人']){
    const out=attempt(s,text)
    assert.equal(out.facts.attempt,'progress',text)
    assert.equal(out.log.rolls?.[0].tier,'great')
    assert.ok(out.state.player.suspicion>s.player.suspicion)
    assert.equal(out.state.player.rank,s.player.rank)
    assert.ok(out.state.npcs.find(n=>n.id==='emperor')?.alive)
    assert.equal(out.state.ending,null)
    assert.ok(!hasCondition(out.state,'detained'))
  }
})

test('重罪落败会降位、撤差、监禁、负伤。读档继续受罚，申诉获释不抹去旧案',()=>{
  const s=dice(initial(),1,1)
  s.player.rank='guiren'
  s.player.merit=80
  s.player.favor=60
  s.player.flags.authority=true
  const out=attempt(s,'我扇了皇后一巴掌')
  const jailed=read(out.state)
  assert.equal(jailed.player.rank,'changzai')
  assert.ok(jailed.player.favor<s.player.favor)
  assert.ok(jailed.player.flags.stripped&&!jailed.player.flags.authority)
  assert.ok(jailed.player.flags.crime)
  assert.ok(hasCondition(jailed,'detained')&&hasCondition(jailed,'injured'))
  assert.equal(jailed.world.locationId,'shenxingsi')
  assert.equal(moveTo(jailed,'yuhuayuan').ok,false)
  for(const [text,key] of [['我去看病','medicine'],['我去找医官治伤','medicine'],['我去请太医','medicine'],['我去睡觉','rest'],['我写信给家里','family']]){
    const plan=planFreeText(jailed,text)
    assert.ok(plan.kind==='card'&&plan.actionId===key,text)
    assert.equal(attemptWarning(jailed,text),undefined)
  }
  assert.equal(choice(jailed,'我偷偷去给太后请安').kind,'defy')
  assert.equal(choice(jailed,'我去曲芳苑').kind,'defy')
  assert.equal(choice(jailed,'我扇皇后一巴掌然后递呈申诉').kind,'force')
  assert.ok(prerequisites(jailed).some(line=>line.includes('复核')))
  assert.match(narrativeResults(out.log.changes),/位分变为常在/)
  const refused=attempt(dice(jailed,1,1),'我请求释放')
  assert.deepEqual(refused.state.player.statuses,jailed.player.statuses)
  const appeal=attempt(dice(jailed,20,20),'我递呈申诉')
  const free=read(appeal.state)
  assert.ok(!hasCondition(free,'detained')&&hasCondition(free,'injured'))
  assert.ok(free.player.flags.stripped&&free.player.flags.crime)
  assert.equal(free.world.location,free.player.residence.location)
  assert.match(narrativeResults(appeal.log.changes),/解除监禁/)
  assert.ok(officeChoices(free).rows.find(o=>o.id==='appeal')?.disabledReason)
  const treatment=resolveTurn(dice(free,20,20),{kind:'action',actionId:'medicine'})
  assert.ok(!hasCondition(treatment.state,'injured'))
  assert.match(narrativeResults(treatment.log.changes),/解除受伤/)
  assert.ok(moveTo(treatment.state,'yuhuayuan').ok)
})

﻿
test('答应失势时不降到宫女。期满回到原住所，伤病消退，仍须复核或另投门路',()=>{
  const s=dice(initial(),1,1)
  const punished=attempt(s,'我当众掌掴皇后').state
  assert.equal(punished.player.rank,'daying')
  assert.equal(punished.counters.frozenUntil,4)
  assert.ok(punished.player.flags.stripped)
  const next=resolveTurn(punished,{kind:'endDay'})
  assert.equal(next.state.world.elapsed,7)
  assert.ok(hasCondition(next.state,'detained'))
  // 隔离周结算，事件优先级另测。
  const freed=resolveTurn({...read(next.state),pendingEvent:null},{kind:'endDay'})
  assert.equal(freed.state.world.elapsed,14)
  assert.ok(!hasCondition(freed.state,'detained'))
  assert.ok(!hasCondition(freed.state,'injured'))
  assert.equal(freed.state.world.location,s.player.residence.location)
  assert.match(freed.facts.lines.join(''),/监禁期满/)
  assert.match(freed.facts.lines.join(''),/伤处已经养好/)
  freed.state.world.elapsed=28
  freed.state.counters.secrets=2
  const review=officeChoices(freed.state).rows.find(o=>o.id==='appeal')!
  assert.ok(!review.disabledReason)
  review.act()
  assert.ok(freed.state.player.flags.cleared&&!freed.state.player.flags.crime)
  assert.ok(!prerequisites(freed.state).some(line=>line.includes('复核')))
})

test('禁足和受伤按风险程度分开处理，普通技艺失败不会受刑，医治时无负伤劣势',()=>{
  const s=dice(initial(),1,1)
  const slip=attempt(s,'我爬上屋顶去赏月')
  assert.ok(hasCondition(slip.state,'injured'))
  assert.ok(!hasCondition(slip.state,'detained')&&!hasCondition(slip.state,'grounded'))
  const risk=attemptCheck(slip.state,choice(slip.state,'我爬上屋顶'))!
  assert.equal(risk.plan.edge,-1)
  const treatment=resolveTurn(dice(slip.state,20),{kind:'action',actionId:'medicine'})
  const check=treatment.log.rolls![0]
  assert.ok(check.mode!=='ai'&&!check.conditions.some(tag=>tag.includes('受伤')))
  assert.ok(!hasCondition(treatment.state,'injured'))
  const ordinary=attempt(s,'我想用红纸折纸鹤')
  assert.equal(ordinary.facts.attempt,'failed')
  assert.equal(ordinary.state.player.suspicion,s.player.suspicion)
  assert.deepEqual(ordinary.state.player.statuses,s.player.statuses)
  const offence=attempt(s,'我大闹金銮殿')
  assert.ok(hasCondition(offence.state,'grounded'))
  assert.equal(choice(offence.state,'我去向太后请安').kind,'defy')
  assert.ok(prerequisites(offence.state).some(n=>n.includes('恢复出入')))
  const release=resolveTurn(offence.state,{kind:'endDay'})
  assert.ok(!hasCondition(release.state,'grounded'))
  assert.match(release.facts.lines.join(''),/禁足期满/)
})

test('深夜受罚从新周起算。期满当夜再被收押或申诉，不重复写释放',()=>{
  const s=dice(initial(),1,1)
  s.world.slot=4
  const punishment=attempt(s,'我去掌掴皇后')
  assert.equal(punishment.state.world.elapsed,7)
  assert.equal(punishment.state.world.slot,0)
  assert.equal(punishment.state.player.statuses.find(e=>e.id==='detained')!.until,21)
  const jail=read(punishment.state)
  jail.pendingEvent=null
  jail.world.elapsed=14
  jail.world.slot=4
  const appeal=attempt(dice(jail,20,20),'我递呈申诉')
  assert.match(appeal.facts.lines.join(''),/获准提前/)
  assert.doesNotMatch(appeal.facts.lines.join(''),/监禁期满/)
  assert.ok(!hasCondition(appeal.state,'detained'))
  assert.equal(appeal.state.world.location,appeal.state.player.residence.location)
  const repeat=attempt(dice(jail,1,1),'我要造反')
  assert.ok(hasCondition(repeat.state,'detained'))
  assert.doesNotMatch(repeat.facts.lines.join(''),/监禁期满/)
  assert.equal(repeat.state.world.locationId,'shenxingsi')
})

test('获准出宫可依手书当周出入一次。翻墙、被禁足和许可过期均不自动放行',()=>{
  const s=dice(initial(),20)
  const grant=attempt(s,'我请皇上准我出宫')
  assert.equal(grant.state.player.flags.leaveUntil,7)
  const ticket=read(grant.state)
  assert.equal(attemptWarning(ticket,'我凭手书出宫'),undefined)
  assert.match(attemptWarning(ticket,'我翻越宫墙逃出皇宫')!,/监禁/)
  const out=attempt(ticket,'我凭手书出宫')
  assert.equal(out.log.label,'获准出宫')
  assert.deepEqual(out.log.rolls,[])
  assert.equal(out.state.player.flags.leaveUntil,0)
  assert.equal(out.state.world.locationId,s.world.locationId)
  assert.ok(attemptWarning(out.state,'我凭手书出宫'))
  const expired=resolveTurn(ticket,{kind:'endDay'}).state
  expired.pendingEvent=null
  assert.ok(attemptWarning(expired,'我凭手书出宫'))
  ticket.player.statuses.push({id:'grounded',until:7})
  assert.ok(attemptWarning(ticket,'我凭手书出宫'))
})

test('可进入的地点消耗正常移动次数。待办事件和终局仍优先处理',()=>{
  const s=initial()
  const one=attempt(s,'我在含章殿看花')
  assert.equal(one.state.world.locationId,'yangxindian')
  assert.equal(one.state.counters.movesThisWeek,1)
  const two=attempt(one.state,'我走到嘉仪殿')
  assert.equal(two.state.counters.movesThisWeek,2)
  const three=attempt(two.state,'我来到长信宫')
  assert.equal(three.state.world.locationId,two.state.world.locationId)
  assert.equal(three.facts.attempt,'failed')
  assert.equal(three.state.world.slot,3)
  const pending=resolveTurn(s,{kind:'action',actionId:'study'}).state
  assert.ok(pending.pendingEvent)
  assert.equal(attempt(pending,'我扇皇后一巴掌').state,pending)
  assert.equal(attemptWarning(pending,'我扇皇后一巴掌'),undefined)
  const done={...s,ending:{title:'终局'}} as GameState
  assert.equal(attempt(done,'我请旨出宫').state,done)
  assert.equal(attempt(s,'我给家里写信').state,s)
})

test('银钱只按实付金额扣一次，周末余款不足不补送节礼',()=>{
  const s=dice(initial(),20)
  s.world.slot=4
  s.player.silver=22
  s.household={habit:'courtesy',choices:[],reports:[]}
  const elder=s.npcs.find(n=>n.id==='dowager')!
  elder.met=true
  const out=attempt(s,'我拿出二十两银子打点内侍')
  assert.equal(out.state.player.silver,2)
  assert.equal(out.state.household?.reports.length,1)
  assert.match(out.state.household!.reports[0].note,/不够/)
  const failed=attempt(dice(initial(),1),'我拿出二十两银子打点内侍')
  assert.equal(failed.state.player.silver,initial().player.silver)
})

test('场景与个人数值进入难度，成功偷查提供可带入复核的线索，每周只记一次',()=>{
  const s=dice(initial(),20)
  const peek='我私查账簿'
  const initialChance=attemptCheck(s,choice(s,peek))!.plan.chance
  const advantage=read(s)
  advantage.player.stats6.intelligence=20
  advantage.world.slot=3
  const prepared=attemptCheck(advantage,choice(advantage,peek))!.plan.chance
  assert.ok(prepared>initialChance)
  advantage.player.suspicion=80
  assert.ok(attemptCheck(advantage,choice(advantage,peek))!.plan.chance<prepared)
  const first=attempt(s,peek).state
  assert.equal(first.counters.secrets,1)
  const more=attempt(dice(first,20),peek).state
  assert.equal(more.counters.secrets,1)
  assert.equal(more.player.silver,s.player.silver)
  assert.ok(!more.player.flags.authority)
})

