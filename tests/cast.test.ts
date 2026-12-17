import assert from 'node:assert/strict'
import test from 'node:test'
import cast from '../src/engine/data/cast.json'
import {DIFFICULTIES,ORIGIN_OPTIONS,TALENT_OPTIONS,SKILL_OPTIONS,statsWith} from '../src/engine/data/creation'
import {createInitialState} from '../src/engine/state'
import {rolePages} from '../src/story/rolePages'
import {contactsOf} from '../src/story/speech'
import {meet,personName} from '../src/engine/chronicle'
import {faceIndex,playerFaces} from '../src/story/faces'
import {dicePlan} from '../src/engine/checks'
import {buildSaveFile,migrateSave} from '../src/lib/saveAdapter'
import sharp from 'sharp'
import {createHash} from 'node:crypto'

const basic={seed:'家书',surname:'顾',given:'棠音',origin:'hanlin',ambition:'favor',temper:'clever'} as const

test('世界书、人物志、对白中的全部人名和五十一个人物编号一致，不预先解锁档案',()=>{
 const s=createInitialState(basic)
 const contacts=contactsOf(s)
 for(const row of cast.slice(1)){
   const who=personName(s,row.r)
   const contact=contacts.find(c=>c.name===who)
   assert.equal(contact?.art,row.r,who)
   if(!s.npcs.some(n=>n.met&&n.name===who))assert.equal(contact?.id,undefined)
   assert.ok(rolePages[row.r].appearance&&rolePages[row.r].cm>0)
 }
 assert.equal(contacts.find(c=>c.name==='父亲')?.art,12)
 assert.equal(contacts.find(c=>c.name==='皇上')?.art,1)
 assert.equal(contacts.find(c=>c.name==='皇后')?.art,3)
 s.player.creation={originId:'foreign40'} as NonNullable<typeof s.player.creation>
 meet(s,35)
 for(const name of ['父亲','父王','闻朔']){
   const c=contactsOf(s).find(c=>c.name===name)
   assert.equal(c?.art,35)
   assert.equal(c?.id,'guest-35')
 }
 for(const name of ['明芳','明月']){
   s.player.children.push({name,id:name,gender:'公主',birthday:1,fatherId:'emperor'})
   assert.equal(contactsOf(s).find(c=>c.name===name)?.art,16)
 }
})
test('玩家六种样貌存读档，旧档和无效编号回到首选',()=>{
 for(const i of [undefined,-1,0,1,2,3,4,5,6,99]){
  const s=createInitialState({...basic,portrait:i})
  const saved=migrateSave(buildSaveFile(s,[]))
  assert.equal(faceIndex(saved.state.player.portrait),i!==undefined&&i>=0&&i<=5?i:0)
 }
 assert.equal(playerFaces.length,6)
})
test('逐格解码网页图集，核对全身、对话与开局图，无缺图或完全重复',async()=>{
 const hashes=new Set<string>()
 async function verify(file:string,cols:number,count:number,w:number,h:number){
  const src='public/assets/'+file+'.webp'
  const {width,height}=await sharp(src).metadata()
  assert.equal(width,w*cols)
  assert.equal(height,h*Math.ceil(count/cols))
  for(let i=0;i<count;i++){
   const pixels=await sharp(src).extract({left:i%cols*w,top:Math.floor(i/cols)*h,width:w,height:h}).resize(64,88).greyscale().raw().toBuffer()
   assert.ok(Math.max(...pixels)-Math.min(...pixels)>60,file+' 缺失 '+i)
   hashes.add(createHash('sha256').update(pixels).digest('hex'))
  }
 }
 for(let i=0;i<17;i++)await verify('figure-hd-'+i,3,3,640,960)
 await verify('faces-hd',8,51,196,252)
 await verify('ladies-hd',3,6,336,432)
 assert.equal(hashes.size,108)
})
test('遍历六档难度下所有合法出身、天赋、技能组合，核对起始银两、六维与成功率边界',()=>{
 for(const d of DIFFICULTIES){
  let count=0,min=Infinity,max=0,low=20,high=0
  for(const o of [null,...ORIGIN_OPTIONS])for(const t of [null,...TALENT_OPTIONS])for(const k of [null,...SKILL_OPTIONS]){
   const costs={origin:o?.cost??0,talent:t?.cost??0,skill:k?.cost??0}
   const unspent=d.points-costs.origin-costs.talent-costs.skill
   if(unspent<0)continue
   const stats6=statsWith(o,t,k)
   const creation={difficultyId:d.id,difficultyName:d.name,originId:o?.id??'none',originName:o?.name??'白身',
      skillId:k?.id??'none',skillName:k?.name??'未习',talentId:t?.id??'none',talentName:t?.name??'凡骨',
      costs,rank:o?.rank??'daying' as const,silver:o?.silver??120,legacyOrigin:o?.legacyOrigin??'hanlin' as const,unspent,stats6}
   const state=createInitialState({...basic,creation})
   const p=state.player
   assert.deepEqual(p.stats6,stats6)
   assert.equal(p.silver,creation.silver+Math.min(120,unspent*2))
   assert.equal(p.rank,creation.rank)
   min=Math.min(min,p.silver)
   max=Math.max(max,p.silver)
   for(const ability of Object.keys(stats6) as Array<keyof typeof stats6>){
     const value=stats6[ability]
     low=Math.min(low,value)
     high=Math.max(high,value)
     assert.ok(value>=1&&value<=20)
     const plan=dicePlan(state,{stat:'scheme',ability,difficulty:'normal'})
     assert.equal(plan.chance,50+5*Math.floor((value-10)/2))
   }
   count++
  }
  assert.equal(count,[17,422,941,2253,3596,4436][DIFFICULTIES.indexOf(d)])
  console.log('开局实测',d.name,count,min,max,low,high)
 }
})
