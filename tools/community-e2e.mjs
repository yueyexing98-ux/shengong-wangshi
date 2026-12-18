// Run against the production build with fresh browser contexts, never a real player's profile.
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const remote=process.argv[2]
const base='/shengong-wangshi/'
const server=remote?null:await preview({base,preview:{host:'127.0.0.1',port:4597,strictPort:false}})
const url=remote||server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const errors=[]
const folder=process.env.SHOTS
const endings=JSON.parse(await readFile('src/engine/data/fates.json','utf8'))
try{
 for(const [width,height,theme] of [[1600,900,'paper'],[430,932,'sandalwood'],[390,844,'kraft']]){
  const mobile=width<900
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN',reducedMotion:'reduce'})
  p.setDefaultTimeout(remote?45000:9000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{
    const u=new URL(req.url())
    if(u.origin==='https://demo.invalid')return
    if(u.protocol.startsWith('http') && (u.origin!==new URL(url).origin||!u.pathname.startsWith(new URL(url).pathname))) errors.push(u.origin+u.pathname)
  })
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
  const btn=name=>p.getByRole('button',{name,exact:true}).first().click()
  const shot=async name=>{
   if(!folder)return
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.complete&&i.naturalWidth).map(i=>i.decode()))})
   await p.waitForTimeout(480)
   await p.screenshot({path:folder+'/'+name+'.jpg',quality:94})
  }
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('shengong.v1.save')))
  const resume=async file=>{
    await p.evaluate(file=>localStorage.setItem('shengong.v1.save',JSON.stringify(file)),file)
    await p.reload({waitUntil:'domcontentloaded'})
    await p.locator('.gate-action:not(.gate-primary)').click()
    await p.locator('.play-top').waitFor()
  }
  try{
   await p.goto(url,{waitUntil:'domcontentloaded'})
   await p.getByRole('checkbox',{name:'不再提示'}).check()
   await btn('知道了')
   if(!mobile)await shot('01-menu')
   await btn('结局')
   assert.equal(await p.locator('.ending-card').count(),103)
   assert.equal(await p.locator('.ending-gallery img,.ending-illustration').count(),0)
   await btn('关闭')
   await btn('设置')
   await btn('叙事风格')
   const preset=p.getByLabel('叙事预设',{exact:true})
   assert.deepEqual(await preset.locator('option').allTextContents(),['基础叙事','内置 · 双人成行'])
   assert.equal(await preset.inputValue(),'')
   await btn('使用内置预设「双人成行」')
   assert.equal(await preset.inputValue(),'builtin-duet')
   await btn('完成')
   await p.reload({waitUntil:'domcontentloaded'})
   await btn('设置')
   await btn('叙事风格')
   assert.equal(await preset.inputValue(),'builtin-duet')
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('shengong.v1.settings')).stylePresets),[])
   await p.locator('.duet-overview > details > summary').click()
   assert.equal(await p.locator('.duet-overview .preset-entry').count(),99)
   assert.equal(await p.locator('.duet-overview [data-on=true]').count(),42)
   await btn('复制为自定义')
   assert.equal(await p.getByLabel('预设名称',{exact:true}).inputValue(),'双人成行 · 副本')
   await btn('全关')
   assert.equal(await p.locator('.preset-entry input:checked').count(),0)
   await preset.selectOption('builtin-duet')
   assert.equal(await p.locator('.duet-overview [data-on=true]').count(),42)
   await preset.selectOption({index:2})
   await p.locator('.settings-preset-block').getByRole('button',{name:'删除',exact:true}).click()
   assert.equal(await preset.inputValue(),'')
   await btn('新建预设')
   await p.locator('[aria-label="预设名称"]').fill('试写')
   await p.locator('select[aria-label="叙事预设"]').selectOption('')
   await btn('完成')
   await p.evaluate(theme=>{
    const key='shengong.v1.settings'
    const prefs=JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key,JSON.stringify({...prefs,theme}))
   },theme)
   await p.reload({waitUntil:'domcontentloaded'})
   await p.locator('.gate-primary').click()
   for(let i=0;i<5;i++)await btn('下一步')
   await p.locator('.name-form input').nth(0).fill('沈')
   await p.locator('.name-form input').nth(1).fill('知秋')
   await p.locator('.name-form input').nth(2).fill('22')
   await btn('入宫')
   await p.locator('.msg-opening').waitFor()
   await p.locator('.palace-painting[data-quality="full"]').first().waitFor()
   const first=await save()
   assert.equal(first.state.player.age,22)
   if(!mobile){
    await shot('02-story')
    await btn('地图')
    const selector=p.locator('[aria-label="切换分区"]')
    const sheets=await selector.locator('option').evaluateAll(options=>options.map(o=>o.value))
    assert.equal(sheets.length,10)
    for(const s of sheets){
     await selector.selectOption(s)
     await p.locator('.map-stage[data-sheet="'+s+'"] .map-building').first().waitFor({state:'attached'})
     if(s==='palace')await shot('04-map')
    }
    assert.deepEqual(await save(),first)
    await btn('关闭')
    const field=p.locator('#brush-input textarea')
    await field.fill('去向太后请安')
    await btn('发送')
    await p.locator('.check-popup[data-ready="true"]').waitFor()
    await shot('05-check')
    await p.locator('.check-popup').getByRole('button',{name:'继续',exact:true}).click()
    await p.locator('.check-popup').waitFor({state:'detached'})
    const next=await save()
    assert.ok(next.state.log.at(-1).rolls.length)
    await btn('设置')
    await btn('开发者')
    const [download]=await Promise.all([p.waitForEvent('download'),btn('导出存档')])
    const data=await readFile(await download.path())
    assert.ok(!data.includes('"apiKey"'))
    assert.equal(JSON.parse(data).state.meta.saveId,first.state.meta.saveId)
    await p.reload({waitUntil:'domcontentloaded'})
    await btn('设置')
    const [choose]=await Promise.all([p.waitForEvent('filechooser'),btn('读档')])
    await choose.setFiles({name:'demo.json',mimeType:'application/json',buffer:data})
    await p.getByText('存档已载入',{exact:true}).first().waitFor({state:'attached'})
    assert.equal((await save()).state.world.slot,next.state.world.slot)
    for(const num of [1,2,79]){
     const {title,body,poem}=endings[num-1]
     const end=structuredClone(first)
     end.state.ending={id:'xi-'+num,title,subtitle:'',text:body,grade:'s',day:1,epitaph:poem,highlights:[]}
     await p.evaluate(file=>localStorage.setItem('shengong.v1.save',JSON.stringify(file)),end)
     await p.reload({waitUntil:'domcontentloaded'})
     await p.locator('.gate-action:not(.gate-primary)').click()
     await p.locator('.ending-title').waitFor()
     assert.equal(await p.locator('.ending-title').textContent(),title)
     await p.locator('.ending-painting,.ending-illustration').first().evaluate(img=>img.decode())
    }
    await btn('返回主菜单')
    const calls=[]
    await p.route('https://demo.invalid/**',async route=>{
      const req=route.request()
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}})
      calls.push(req.method())
      assert.equal(req.headers().authorization,'Bearer test-only')
      assert.equal(req.headers().referer,undefined)
      assert.ok(!req.postData()?.includes('test-only'))
      await route.fulfill({json:req.method()==='GET'?{data:[{id:'mock-1',name:'演示模型'}]}:{choices:[{message:{content:'可用'}}]}})
    })
    await btn('设置')
    await btn('模型连接')
    await p.locator('.model-panel:visible input[placeholder="https://api.example.com/v1"]').first().fill('https://demo.invalid/v1')
    await p.getByLabel('API Key',{exact:true}).first().fill('test-only')
    await btn('获取模型')
    await p.locator('.model-list button').filter({hasText:'演示模型'}).click()
    await btn('测试连接')
    await p.getByText('已收到测试回复',{exact:true}).first().waitFor()
    assert.deepEqual(calls,['GET','POST'])
   }else if(theme==='sandalwood'){
    // Illustrative in-game dialogue, no private saves or API calls.
    const scene=structuredClone(first)
    scene.chat=[{...first.chat.at(-1),variant:undefined,role:'assistant',content:'春雨刚停，檐水还一滴滴落在石阶上。你从廊下经过，看见婉嫔手里拿着一封信，信封上写着你的名字。\n\n婉嫔：「别急着拆。你先看这封口，可是你家里惯用的那枚印？」\n\n你接过来。那半枚海棠花印缺了一瓣，缺口的位置，你再熟悉不过。\n\n沈知秋：「这枚印，去年冬天就丢了。」\n\n婉嫔收了伞，抬眼望向宫门。\n\n婉嫔：「那就好。送信的人还在外头等你的回话。」'}]
    await resume(scene)
    await p.locator('.prose-dialogue-row .painted-face img').first().waitFor()
    await shot('03-dialogue')
   }else{
    await btn('双周见闻')
    await btn('才艺榜')
    await shot('06-bulletin')
   }
   assert.deepEqual(errors,[])
   console.log(width,theme,'OK')
  }catch(e){console.log((await p.locator('body').innerText()).slice(-360),errors.slice(0,5));throw e}
  finally{await p.close()}
 }
}finally{await browser.close();await server?.close()}
