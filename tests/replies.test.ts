import test from 'node:test'
import assert from 'node:assert/strict'
import { chatCompletion, completeOnce, modelCatalog, type RequestOptions } from '../src/lib/openai'
import { safeReason } from '../src/stores/health'
import { parseObject } from '../src/ai/modules'

const request:RequestOptions={messages:[{role:'user',content:'请回信'}],settings:{
  stream:true,temperature:0,model:'test',maxTokens:1200,baseUrl:'https://example.invalid/v1',apiKey:'test-key'
}}
const response = (content:unknown, finish_reason='stop')=>({choices:[{message:{content},finish_reason}]})
const event = (data:unknown)=>'data: '+JSON.stringify(data)+'\r\n\r\n'
async function read() {
  let reply=''
  for await(const part of chatCompletion(request))reply+=part
  return reply
}

test('服务忽略流式参数、返回分段数组或完整 JSON 时仍取到可见正文', async context=>{
  const packet=response([{type:'reasoning',text:'内部字段'},{type:'text',text:'旧书'},{type:'output_text',text:'已寄。'}])
  let count=0
  context.mock.method(globalThis,'fetch',async()=>{count++;return new Response(JSON.stringify(packet,null,2))})
  assert.equal(await read(),'旧书已寄。')
  assert.equal(count,1)
})

test('自填完整聊天地址时仍能获取模型，提交时不会拼两次路径',async context=>{
  const settings={...request.settings,baseUrl:'https://example.invalid/v1/chat/completions/'}
  const urls:string[]=[]
  context.mock.method(globalThis,'fetch',async url=>{
    urls.push(String(url))
    return Response.json(String(url).endsWith('/models')?{data:[{id:'model'}]}:response('收到'))
  })
  assert.equal((await modelCatalog(settings))[0].id,'model')
  assert.equal(await completeOnce({...request,settings}),'收到')
  assert.deepEqual(urls,['https://example.invalid/v1/models','https://example.invalid/v1/chat/completions'])
})

test('非流请求收到流，分包中文、思考标签和无换行尾句都能还原',async context=>{
  const source=': ping\n\n'+event({choices:[{delta:{reasoning_content:'隐藏'}}]})+
    ['<th','ink>例子','</thi','nk>回','信'].map(content=>event({choices:[{delta:{content}}]})).join('')+
    event(response('到了')).trim()
  const bytes=new TextEncoder().encode(source)
  context.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({
    start(controller){for(let offset=0;offset<bytes.length;offset+=3)controller.enqueue(bytes.slice(offset,offset+3));controller.close()}
  })))
  assert.equal(await completeOnce(request),'回信到了')
})

test('空内容、上限、错误、非聊天页面和拒答分开提示，不把服务商原文或密钥送入检测面板',async context=>{
  let reply:unknown
  context.mock.method(globalThis,'fetch',async()=>typeof reply==='string'?new Response(reply):Response.json(reply))
  for(const [body,expected] of [
    [response(null),'未给出正文'],[{choices:[]},'候选回复'],[response('','length'),'上限'],[response('','content_filter'),'服务商'],
    [{choices:[{message:{reasoning_content:'test-key'}}]},'推理过程'],[{error:{message:'test-key'}},'接口返回错误'],
    ['<html>test-key</html>','API 地址'],['data: [DONE]','候选回复'],['data: {"choices":','JSON']
  ] as const){
    reply=body
    await assert.rejects(read,err=>safeReason(err).includes(expected) && !safeReason(err).includes('test-key'))
  }
  reply=response('正文片段','length')
  assert.equal(await completeOnce(request),'正文片段')
  await assert.rejects(completeOnce({...request,structured:true}),/上限/)
  assert.doesNotMatch(safeReason(new Error('test-key')),/test-key/)
})

test('模块允许单个对象外的解释和代码框，拒绝残缺或多份结果，行动、摘要和动向失败可区分',()=>{
  assert.deepEqual(parseObject('请看下面的结果。\n\x60\x60\x60json\n{"id":"song"}\n\x60\x60\x60'),{id:'song'})
  assert.throws(()=>parseObject('{"id":'))
  assert.throws(()=>parseObject('{"id":1}{"id":2}'))
  assert.throws(()=>parseObject('[{"id":"invalid"}]'))
  assert.equal(new Set(['动向无效','摘要无效','没有可执行行动'].map(msg=>safeReason(new Error(msg)))).size,3)
})
