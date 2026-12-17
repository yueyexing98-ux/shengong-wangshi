import type {Season} from '../../types'

export const paintings = {
  春: {
    src: new URL('../../assets/study/scenes/hd/court-spring.webp', import.meta.url).href,
    preview: new URL('../../assets/study/scenes/hd/court-spring-small.webp?inline', import.meta.url).href,
  },
  夏: {
    src: new URL('../../assets/study/scenes/hd/court-summer.webp', import.meta.url).href,
    preview: new URL('../../assets/study/scenes/hd/court-summer-small.webp?inline', import.meta.url).href,
  },
  秋: {
    src: new URL('../../assets/study/scenes/hd/court-autumn.webp', import.meta.url).href,
    preview: new URL('../../assets/study/scenes/hd/court-autumn-small.webp?inline', import.meta.url).href,
  },
  冬: {
    src: new URL('../../assets/study/scenes/hd/court-winter.webp', import.meta.url).href,
    preview: new URL('../../assets/study/scenes/hd/court-winter-small.webp?inline', import.meta.url).href,
  },
}

const cache = new Map<Season, Promise<HTMLImageElement | null>>()

// 角色创建、同一季节的时辰过渡和读档共用一次加载，失败时仍有内嵌的小图。
export function loadCourt(season: Season): Promise<HTMLImageElement | null> {
  const cached = cache.get(season)
  if (cached) return cached
  const next = (async () => {
    for (const [attempt,delay] of [0, 550, 2100].entries()) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay))
      const img = new Image()
      img.fetchPriority = 'high'
      img.decoding = 'async'
      let timer: number | undefined
      try {
        const url = new URL(paintings[season].src)
        if(attempt) url.searchParams.set('retry',String(attempt)) // 让重试绕开浏览器复用的失败响应。
        img.src = url.href
        const timeout = new Promise<never>((_,reject)=>{
          timer=window.setTimeout(()=>reject(new Error('宫景加载超时')),15000)
        })
        await Promise.race([img.decode(),timeout])
        if (img.naturalWidth >= 1600 && img.naturalHeight >= 960 && Math.abs(img.naturalWidth/img.naturalHeight-5/3)<.004) return img
      } catch {
        img.removeAttribute('src')
      } finally {
        clearTimeout(timer)
      }
    }
    cache.delete(season)
    return null
  })()
  cache.set(season, next)
  return next
}
