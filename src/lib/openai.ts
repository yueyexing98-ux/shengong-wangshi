import type { ApiSettings, ModelChoice } from '../types'

/**
 * OpenAI 兼容协议的极简客户端。
 *
 * 只依赖 fetch，不引入 SDK：DeepSeek / 智谱 / OpenAI / Ollama / 自建网关
 * 都能用同一套配置。服务端需要允许浏览器跨域请求。
 */

export interface RequestOptions {
  settings: ApiSettings
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  signal?: AbortSignal
  maxTokensOverride?: number
  structured?: boolean
  onTruncated?: () => void
  recoverNarration?: boolean
}

function apiRoot(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i,'')
}

function joinUrl(baseUrl: string, path: string): string {
  const base = apiRoot(baseUrl)
  if (!base) throw new Error('尚未配置 API 地址')
  return `${base}${path}`
}

function assertConfigured(settings: ApiSettings): void {
  if (!settings.baseUrl.trim()) throw new Error('尚未配置 API 地址，请到「设置」里填写')
  if (!settings.model.trim()) throw new Error('尚未配置模型名称，请到「设置」里填写')
}

async function describeHttpError(res: Response): Promise<string> {
  let detail = ''
  try {
    const text = await res.text()
    try {
      const json = JSON.parse(text) as { error?: { message?: string } | string; message?: string }
      if (typeof json.error === 'string') detail = json.error
      else detail = json.error?.message ?? json.message ?? text
    } catch {
      detail = text
    }
  } catch {
    /* 读不出响应体就算了 */
  }
  detail = detail.slice(0, 400)

  const hint =
    res.status === 401
      ? '密钥无效或已过期。'
      : res.status === 403
        ? '密钥没有该模型的权限。'
        : res.status === 404
          ? '找不到接口或模型。请核对服务商给出的地址和完整模型 ID。'
          : res.status === 429
            ? '请求过于频繁，或账户额度不足。'
            : res.status >= 500
              ? '模型服务暂时不可用，请稍后重试。'
              : ''
  return `请求失败 ${res.status} ${res.statusText}${hint ? '：' + hint : ''}${detail ? `\n${detail}` : ''}`
}

function networkHint(err: unknown): Error {
  if (err instanceof DOMException && err.name === 'AbortError') return err as Error
  const message = err instanceof Error ? err.message : String(err)
  return new Error(
    `网络请求失败：${message}\n` +
      '请检查网络、API 地址和服务商是否允许网页直接连接。\n' +
      '仅在运行游戏项目的电脑上，才可使用本机启动的转发服务。手机里的 127.0.0.1 指向手机本身。',
  )
}

function buildBody(opts: RequestOptions, stream: boolean, maxTokens: number) {
  const model = opts.settings.model.trim()
  const root = apiRoot(opts.settings.baseUrl)
  // 仅对官方已知支持的模型使用扩展参数，兼容网关仍按通用协议发包。
  const openAI = /^https:\/\/api\.openai\.com\/v1$/i.test(root) && /^(?:o[134]|gpt-5)(?:[.-]|$)/i.test(model)
  const deepSeek = /^https:\/\/api\.deepseek\.com(?:\/v1)?$/i.test(root) && /^deepseek-(?:v[34]|chat|reasoner)/i.test(model)
  return {
    model,
    messages: opts.messages,
    ...(openAI ? {max_completion_tokens:maxTokens} : {temperature:opts.settings.temperature,max_tokens:maxTokens}),
    ...(opts.recoverNarration && deepSeek ? {thinking:{type:'disabled'}} : {}),
    stream,
  }
}

export class ReplyError extends Error {}
export class ReasoningOnlyError extends ReplyError {}

function visibleText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) {
    if (content && typeof content==='object' && 'type' in content) return visibleText([content])
    return ''
  }
  return content.map(part => {
    if (typeof part === 'string') return part
    if (!part || part.thought || (part.type && !['text', 'output_text'].includes(part.type))) return ''
    return typeof part.text === 'string' ? part.text : typeof part.text?.value === 'string' ? part.text.value : ''
  }).join('')
}

function hasReasoning(content:unknown):boolean {
  if (Array.isArray(content)) return content.some(hasReasoning)
  if (!content || typeof content!=='object') return false
  const part=content as {type?:string;thought?:boolean}
  return !!part.thought || /^(reasoning|reasoning_text|thinking|redacted_thinking)$/.test(part.type??'')
}

async function* packets(response: Response) {
  if (!response.body) throw new ReplyError('接口未返回响应体')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let complete = false
  try {
    while (!complete) {
      const { done, value } = await reader.read()
      complete = done
      buffer += decoder.decode(value, { stream: !done })
      if (/^\s*(?:\{|\[)/.test(buffer)) {
        if (done) yield buffer.trim()
        continue
      }
      const rows = buffer.split(/\r?\n/)
      buffer = done ? '' : rows.pop() ?? ''
      for (const raw of rows) {
        const line = raw.trim()
        if (!line || /^(?:event:|id:|retry:|:)/.test(line)) continue
        if (!line.startsWith('data:')) throw new ReplyError('接口返回的不是聊天数据，请检查 API 地址')
        const data = line.slice(5).trim()
        if (data === '[DONE]') return
        if (data) yield data
      }
    }
  } finally {
    if (!complete) void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

async function* receive(opts: RequestOptions, stream: boolean) {
  assertConfigured(opts.settings)
  let response: Response
  try {
    response = await fetch(joinUrl(opts.settings.baseUrl, '/chat/completions'), {
      redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(stream ? { Accept: 'text/event-stream' } : {}),
        ...(opts.settings.apiKey.trim() ? { Authorization: 'Bearer ' + opts.settings.apiKey.trim() } : {}),
      },
      body: JSON.stringify(buildBody(opts, stream, opts.maxTokensOverride ?? opts.settings.maxTokens)),
      signal: opts.signal,
    })
  } catch (err) {
    throw networkHint(err)
  }
  if (!response.ok) throw new Error(await describeHttpError(response))
  let reasoning = false
  let hidden = ''
  let visible = ''
  let tail = ''
  let received = false
  let foundChoice = false
  let finish = ''
  for await (const data of packets(response)) {
    let packet
    try {
      packet = JSON.parse(data)
    } catch {
      throw new ReplyError('接口数据不完整，无法读取 JSON')
    }
    if (packet?.error) throw new ReplyError('接口返回错误，请检查模型权限、额度或服务状态')
    const choice = packet?.choices?.[0]
    const delta = choice?.delta, message = choice?.message
    finish = choice?.finish_reason || finish
    if (message?.refusal || delta?.refusal || finish === 'content_filter') throw new ReplyError('服务商未提供本次内容，请调整输入')
    const usage=packet?.usage
    reasoning ||= Boolean(delta?.reasoning_content || delta?.reasoning || message?.reasoning_content || message?.reasoning ||
      hasReasoning(message?.content) || hasReasoning(delta?.content) || hasReasoning(packet?.output) ||
      usage?.completion_tokens_details?.reasoning_tokens>0 || usage?.output_tokens_details?.reasoning_tokens>0)
    // 有的中转同时给出推理增量和最终 message，有的在最后一包重发整篇。
    // 只读明确的可见正文，任何 reasoning 字段都不能作为正文或下一次请求的上下文。
    const piece = visibleText(delta?.content) || visibleText(delta?.output_text)
    const full = visibleText(message?.content) || visibleText(message?.output_text) ||
      visibleText(choice?.text) || visibleText(packet?.output_text) ||
      (Array.isArray(packet?.output) ? packet.output.filter((p:{type?:string})=>p?.type==='message')
        .map((p:{content?:unknown})=>visibleText(p.content)).join('') : '')
    if (!choice && !full) continue
    foundChoice = true
    tail += piece || (visible && full.startsWith(visible) ? full.slice(visible.length) : full)
    while (tail) {
      const lower = tail.toLowerCase()
      const tags = hidden ? ['</'+hidden+'>'] : ['<think>','<thinking>']
      const tag = tags.filter(t=>lower.includes(t)).sort((a,b)=>lower.indexOf(a)-lower.indexOf(b))[0]
      let length = tag ? lower.indexOf(tag) : tail.length
      if (!tag) {
        const start = lower.lastIndexOf('<')
        if (start >= 0 && tags.some(t=>t.startsWith(lower.slice(start)))) length = start
      }
      if (!hidden && length) {
        const text = tail.slice(0, length)
        visible += text
        received ||= !!text.trim()
        yield text
      }
      tail = tail.slice(length)
      if (!tag) break
      reasoning = true
      hidden = hidden ? '' : tag.slice(1,-1)
      tail = tail.slice(tag.length)
    }
  }
  if (tail && !hidden) {
    received ||= !!tail.trim()
    yield tail
  }
  if (!received && reasoning && (!finish || ['length','stop'].includes(finish))) {
    throw new ReasoningOnlyError(finish==='length' ? '推理过程已用尽输出上限，没能写出正文。请调高上限或改用普通对话模型' :
      '模型只返回了推理过程。请关闭深度思考，或换用普通对话模型')
  }
  if (finish === 'length' && (!received || opts.structured)) throw new ReplyError('输出达到 token 上限，请提高上限或改用非推理模型')
  if(finish==='length')opts.onTruncated?.()
  if (received) return
  if (finish === 'tool_calls') throw new ReplyError('模型只返回了工具调用，请切换到对话模型')
  throw new ReplyError(foundChoice ? '模型未给出正文，请重试或更换模型' : '接口没有给出候选回复，请核对 API 地址和模型 ID')
}

export async function completeOnce(opts: RequestOptions): Promise<string> {
  let reply = ''
  for await (const delta of receive(opts, false)) reply += delta
  return reply
}

export async function* streamCompletion(opts: RequestOptions): AsyncGenerator<string, void, unknown> {
  yield* receive(opts, true)
}

export async function* chatCompletion(opts: RequestOptions): AsyncGenerator<string, void, unknown> {
  if (opts.settings.stream) {
    yield* streamCompletion(opts)
  } else {
    const text = await completeOnce(opts)
    if (text) yield text
  }
}

export async function testConnection(settings: ApiSettings, signal?: AbortSignal): Promise<string> {
  const reply = await completeOnce({
    settings: { ...settings, stream: false, temperature: 0 },
    messages: [{ role: 'user', content: '只回复两个字：可用' }],
    maxTokensOverride: Math.min(1024,settings.maxTokens), signal,
  })
  if (!reply?.trim()) throw new Error('模型返回空内容')
  return reply.trim()
}

export async function modelCatalog(settings: ApiSettings, signal?: AbortSignal): Promise<ModelChoice[]> {
  const base = apiRoot(settings.baseUrl)
  if (!base) throw new Error('还没有填 API 地址')

  let res: Response
  try {
    res = await fetch(`${base}/models`, {
      redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
      method: 'GET', signal,
      headers: {
        Accept: 'application/json',
        ...(settings.apiKey.trim() ? { Authorization: `Bearer ${settings.apiKey.trim()}` } : {}),
      },
    })
  } catch (err) {
    throw networkHint(err)
  }

  if (!res.ok) throw new Error(await describeHttpError(res))

  const json: unknown = await res.json()
  const raw: unknown[] = Array.isArray(json)
    ? json
    : Array.isArray((json as { data?: unknown[] })?.data)
      ? ((json as { data: unknown[] }).data ?? [])
      : Array.isArray((json as { models?: unknown[] })?.models)
        ? ((json as { models: unknown[] }).models ?? [])
        : []

  const records = new Map<string, ModelChoice>()
  for (const value of raw) {
    const row = typeof value === 'string' ? { id: value } : value as Record<string, unknown> | null
    const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
    const name = text(row?.display_name) || text(row?.displayName) || text(row?.name)
    const id = text(row?.id) || text(row?.model) || name
    if (!id) continue
    const detail = [name, text(row?.owned_by)].filter((part, i, all) => part && part !== id && all.indexOf(part) === i)
    if (!records.has(id) || detail.length) records.set(id, { id, name: detail.join(' · ') })
  }
  if (!records.size) throw new Error('接口没有返回可用模型，请手填完整 ID')
  return [...records.values()].sort((a,b) => a.id.localeCompare(b.id))
}
