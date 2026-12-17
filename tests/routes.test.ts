import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decisions} from '../src/engine/data/decisions'
import {category,track} from '../src/engine/journey'
import {groupOf} from '../src/engine/data/endingGallery'
import {runRoute} from '../tools/routes-v2'

// 不改局内字段。含随机伴寝、临危与子嗣分支的用例固定开局种子，所有选项、骰点和结局都由游戏处理。
const seeds:Record<number,string>={2:'玉阶',21:'竹园',67:'竹园',82:'竹园'}
for(const d of decisions){
 if(process.env.ROUTES&&!process.env.ROUTES.split(',').includes(String(d.num)))continue
 test('实玩验证来件 '+d.num+' '+d.title,()=>{
   const s=runRoute(d.num,process.env.RUNSEED||seeds[d.num]||'新历')
   assert.equal(s.ending?.id,'xi-'+d.num)
   assert.equal(s.journey?.legacy,undefined)
   const path=track(s,groupOf(d.num)),top=category(d.num)==='巅峰'
   if(top||category(d.num)==='专精'){
     assert.ok(new Set(path.weeks).size>=(top?18:10))
     assert.ok(path.choices.length>=(top?3:2))
   }
   if([17,18,19,20,24,67,82].includes(d.num)){
     assert.equal(s.player.flags.sonAscended,true)
     assert.ok(s.player.children.some(c=>c.gender==='皇子'&&c.fatherId==='emperor'))
   }
   if(d.num===1)assert.equal(s.player.children.length,0,'无子封后')
   if(d.num===14)assert.equal(s.player.statusTitle,'废后')
   if(d.num===60)assert.ok(s.storms?.history.some(x=>x.death===60&&x.critical))
   if(d.num===61)assert.ok(s.player.flags.trustedBetrayal)
   if(process.env.BALANCE)console.log('路线实测',d.num,s.player.rank,s.player.merit,s.player.silver)
 })
}
