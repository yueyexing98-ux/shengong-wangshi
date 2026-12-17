import {test} from 'node:test'
import assert from 'node:assert/strict'
import {splitProse,contactsOf} from '../src/story/speech'
import {createInitialState} from '../src/engine/state'
import {personName} from '../src/engine/chronicle'
import cast from '../src/engine/data/cast.json'

const s=createInitialState({surname:'沈',given:'知意',origin:'manchu',temper:'clever',ambition:'power',seed:'山桃'})
s.npcs.forEach(n=>n.met=true)
const contacts=contactsOf(s)
const sample='婉嫔来的时候，你已把矮几挪到东边廊下，后罩房门虚掩，闲人都支到前院领针线去了。她穿一件青灰短襦，外罩月白半臂，袖口果然有股极淡的胶味，混在风里，似有若无。你起身行了个礼，她往窗边让了让，说：\n\n「方才在月洞门那边看杏花，看得久了，有些失礼。」\n\n她说话时眼睛很黑，鼻梁上几粒雀斑照着日光，像洒了细碎的茶末。\n\n你给她斟茶，她没接，只看着井台边那朵被水打湿的山桃。你又从桌底拎出一只细颈小壶，壶肚上还凝着水珠，凉丝儿的。你抿了一口，没说话。她仍坐着，手指搭在膝头，右手中指那处薄茧轻轻蹭了一下衣料。你把自己的盏搁下，重新执壶，又将她那盏添了一线，推到离她更近的地方。酒面晃了晃，那片花瓣偏到一边，恰好对着她。\n\n她看了那盏酒好一会儿，又抬起眼来看你，目光慢慢落到你袖口露出的那朵山桃上。随后她伸过手，指尖在盏沿停了一息，没端，只把盏子往你这边稍稍推回两寸，说：\n\n「这花还没开透，酒倒像已经等急了。」\n\n语气很轻，像说给这园子听。\n\n你应道：「给你温一温？」'
const lines=(txt:string,person?:string,stream=false)=>splitProse(txt,contacts,stream,person).filter(x=>x.speaker)
const people=(txt:string,person?:string)=>lines(txt,person).map(x=>x.speaker?.id)

test('婉嫔跨几段动作接着说话，长句、省略主语与玩家应答仍分清肖像',()=>{
 const found=lines(sample)
 assert.deepEqual(found.map(x=>x.speaker?.id),['wanpin','wanpin','player'])
 assert.deepEqual(found.slice(0,2).map(x=>x.speaker?.art),[5,5])
 assert.match(found[0].text,/方才在月洞门/)
 assert.match(found[1].text,/这花还没开透/)
 assert.match(splitProse(sample,contacts).filter(x=>!x.speaker).map(x=>x.text).join(''),/她往窗边让了让/)
 const partial=lines(sample.slice(0,sample.indexOf('酒倒像')+2),undefined,true)
 assert.equal(partial.at(-1)?.speaker?.id,'wanpin')
 assert.ok(partial.at(-1)?.unfinished)
 assert.deepEqual(people('她在窗边停了片刻，说：“杏花还没开透。”','谢云萝'),['wanpin'])
 assert.deepEqual(people('婉嫔娘娘从外头来。她：“有劳。”\n她：劳你替我拿着。'),['wanpin','wanpin'])
})
test('分清听者、玩家插话、相同性别换人、引文中的人名与不同性别代词',()=>{
 assert.deepEqual(people('婉嫔看着你，问：“皇后来过？”你摇头，说：“不曾。”她这才抬眼，又说：“那就好。”'),['wanpin','player','wanpin'])
 assert.deepEqual(people('谢云萝落了座。你朝她说道：“请用茶。”随后她伸手去接，轻声道：“多谢。”'),['player','wanpin'])
 assert.deepEqual(people('太后对你说：“进来。”皇后也走近了。她轻声道：“请坐。”'),['dowager','empress'])
 assert.deepEqual(people('婉嫔在院里。沈照白说道：“回去吧。”她停了停，说：“好。”他又问：“带伞了么？”'),['shen_mobai','wanpin','shen_mobai'])
 assert.deepEqual(people('婉嫔进门。“吓着你了？”她问。你答：“没有。”'),['wanpin','player'])
 assert.deepEqual(people('婉嫔接过茶盏。你想起太后从前的一句话。她轻声说：“茶还热。”'),['wanpin'])
 assert.deepEqual(people('顾行舟转过身。你站在门外。随后他问：“冷么？”'),['gu_yunzhao'])
})
test('不把陌生人、离场者、两人并列、跨日或书面引语错认成上一个角色',()=>{
 for(const lead of ['婉嫔已经走了。','婉嫔来了。一名宫女跑进来。','婉嫔到了。翌日清早。','婉嫔和慧妃一同进门。','婉嫔与慧妃并肩站着。']){
   assert.deepEqual(people(lead+'她说：“有人找你。”','谢云萝'),[undefined],lead)
 }
 assert.deepEqual(people('婉嫔坐下。他说：“过来。”'),[undefined])
 assert.deepEqual(people('她说道：“来了。”'),[undefined])
 assert.deepEqual(people('婉嫔进门。她在笺上写道：“请你过来。”'),[])
 assert.deepEqual(people('婉嫔进门。她心想：“我不能去。”'),[])
 assert.deepEqual(people('婉嫔进门。宫女说：“请坐。”'),[undefined])
 assert.deepEqual(people('婉嫔的信上写着“皇后来了”。随后她说：“好。”'),[undefined])
})
test('听见谁说、问谁、递茶给谁，区分动作主体和下一位说话人',()=>{
 for(const text of [
   '你刚把茶递给婉嫔，便听她轻轻道：“不渴。”',
   '你走进亭子，见婉嫔抱着琴。她说：“等你好久了。”',
   '你再次见到谢云萝。她说：“请随我来。”',
   '手上拿着杯子的是婉嫔。她不紧不慢地开口：“请用。”',
   '婉嫔没接茶。半晌，才问你：“他还来吗？”',
   '婉嫔进了门。她拨开花枝。低声说道：“不要吵醒他。”',
   '婉嫔站在门口，点了点头。\n\n“你们回吧。”',
 ])assert.deepEqual(people(text),['wanpin'],text)
 assert.deepEqual(people('你问婉嫔：“今天还去吗？”她点了点头：“去吧。”'),['player','wanpin'])
 assert.deepEqual(people('婉嫔说：“我等你。”说罢，她低头看了看茶。半晌，才说：“味道有点淡。”'),['wanpin','wanpin'])
 assert.deepEqual(people('婉嫔听见顾行舟说：“好。”她道：“那就这么定了。”'),['gu_yunzhao','wanpin'])
 assert.deepEqual(people('婉嫔说：“我等你。”皇后到了。低声说道：“好。”'),['wanpin','empress'])
 assert.deepEqual(people('你听她轻声问：“冷么？”','婉嫔'),['wanpin'])
})
test('场景目标不能代替现场线索。匿名声音、同场的几位女子和路人不借用婉嫔的脸',()=>{
 for(const line of [
  '婉嫔到了。一个丫头过来。她说：“娘娘，茶来了。”',
  '婉嫔在廊下。她身边的小宫女匆匆跑来。她说：“请回。”',
  '婉嫔靠在廊下。你听见身后有人问：“几时走？”',
  '婉嫔摊手。身后有人说：“轮到你了。”',
  '婉嫔告退。她说：“知道了。”',
  '婉嫔与慧妃一同进门。她们说：“来看你了。”',
  '婉嫔喊住慧妃。她说：“留步。”',
  '婉嫔朝慧妃问好。她笑道：“你来了。”',
  '婉嫔站起身。她身旁的宫女说：“请坐。”',
 ]){
   const found=lines(line,'谢云萝')
   assert.equal(found.length,1,line)
   assert.equal(found[0].speaker?.id,undefined,line)
   assert.equal(found[0].speaker?.art,undefined,line)
 }
 assert.deepEqual(people('婉嫔已经走了。她在后来的信上写道：“平安。”'),[])
})
test('亲属称呼与人物官称按当局姓名查找，称谓和真实姓名共用一张画像',()=>{
 for(const [name,r] of [['淳贵人娘娘',6],['兰美人娘娘',7],['顾侍卫',9],['沈院判',10],['承祐',11],['阿棠',14],['陶医女',23],['陆大学士',25],['郑御史',26],['嫂嫂',31],['棠才人娘娘',48]] as const){
   assert.equal(lines(name+'：“我这就来。”')[0]?.speaker?.art,r,name)
 }
})

test('玩家说完后只用她、他和停顿接台词，依当段主语换人',()=>{
  assert.deepEqual(people('婉嫔正替你斟酒。你道：“这酒太凉。”她顿了顿。\n“那就不喝了。”'),['player','wanpin'])
  assert.deepEqual(people('顾行舟走近。你答道：“怎么了？”他停了停。\n“有话想同你说。”'),['player','gu_yunzhao'])
  assert.deepEqual(people('“还认得我？”婉嫔在你身后问。她又说：“早知我就不问了。”'),['wanpin','wanpin'])
  assert.deepEqual(people('婉嫔轻声叫住你：“等等。”'),['wanpin'])
  assert.deepEqual(people('婉嫔在窗下。她往窗边让了让。\n\n“方才在月洞门那边看杏花，看得久了，有些失礼。”'),['wanpin'])
  assert.deepEqual(people('你道：“认得。”她停了停。\n“有话想同你说。”'),['player',undefined])
})

test('旧正文直接写了人声时，只在有明确发声动作时补上本人',()=>{
  assert.deepEqual(people(sample.replace('「这花还没开透','人声：「这花还没开透')),['wanpin','wanpin','player'])
  assert.deepEqual(people('婉嫔来访。你说：“我才起。”\n\n她缓缓开口：\n人声：「我都等了半日了。」'),['player','wanpin'])
  assert.deepEqual(people('婉嫔抬眼。人声：「时候到了。」','谢云萝'),[undefined])
  assert.deepEqual(people('你在等婉嫔，门外忽然传来一声：“且慢。”','谢云萝'),[undefined])
  assert.deepEqual(people('婉嫔进门。身后有人说：\n人声：「你慢些。」','谢云萝'),[undefined])
})

test('人物志中每个人的姓名和身份都能在同幕中承接代词，画像题字不作来人',()=>{
  const women='太后 皇后 慧妃 婉嫔 淳贵人 兰常在 母亲 妹妹 亲生公主 掌事宫女 周嬷嬷 画中故人 琴师 商号掌柜 医女 宗女 长嫂 澜国王女 匠师 塾师 河民 静照师太 采录人 棠答应 修复师 旧宫侍女'.split(' ')
  for(const {r,job} of cast.slice(1)){
    const pronoun=women.includes(job)?'她':'他'
    for(const who of [personName(s,r),job]){
      const scene=who+'在廊下。你说：“你怎么来了？”'+pronoun+'顿了顿。\n“我来看看。”'
      const spoken=lines(scene)
      assert.equal(spoken[0].speaker?.id,'player',who)
      assert.equal(spoken[1].speaker?.art,r,who)
    }
  }
  assert.deepEqual(people('画中的婉嫔穿着春衫。她说：“你回来了。”'),[undefined])
  assert.deepEqual(people('画中故人的落款旁写着：“来日方长。”'),[])
})
