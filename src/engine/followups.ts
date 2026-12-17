import type { GameState } from '../types'
import { freshChronicle, known, meet, person, previous, type House } from './chronicle'

interface Followup {
  id: string
  label: string
  hint: string
  people: number[]
  act: () => string
}

// 只在玩家打开「处理事务」时列出。有来由才出现，搁置不结算，选定时再按当局状态核验。
export function followups(s: GameState): Followup[] {
  const { flags: f } = s.player
  const c = s.counters
  const rows: Followup[] = []
  const had = (code: string) => previous(s, code)
  const free = (...codes: string[]) => !codes.some(had)
  const close = (r: number, threshold: number) => known(s,r) && (person(s,r)?.trust ?? 0) >= threshold
  function offer(id:string, label:string, hint:string, people:number[], side:House, result:string, effect?:()=>void) {
    if (had(id) || people.some(r => {
      const n = person(s,r)
      return n && (!n.alive || !n.present || !!f['severed_'+n.id])
    })) return
    rows.push({id,label,hint,people,act:()=>{
      const book = s.chronicle ??= freshChronicle()
      f['deed_'+id] = true
      book.power[side]++
      for (const r of people) meet(s,r)
      effect?.()
      return result
    }})
  }

  if (!f.nursed && close(1,35) && (f.medicine || c.read>=2))
    offer('nurse','去含章殿照看陛下','陛下旧疾复发，尚药院准你入内陪护',[1,10],'朝廷',
      '你照着医嘱换过温帕。等到咳声渐歇，陛下把那本折了角的书往你这边推了推。',()=>{
        f.nursed=true
        meet(s,1,'曾在病中相伴',10)
      })
  if (f.authority && c.duty>=3 && close(3,35) && !f.empress_seat_open && person(s,3)?.present)
    offer('seal','替皇后逐一核准宫人去留','办妥宫人的去留，皇后愿交还凤印，退居别苑',[3,17],'民间',
      '想走的亲手填了归期，愿留的照旧当差。裴静姝翻完最后一页，将凤印交还司仪署，退居别苑。中宫自此空缺。',()=>{
        f.empress_seat_open=true
        meet(s,3,'交印退居')
        const retired=person(s,3)!
        retired.present=false;retired.title='退居皇后';retired.residence='shoukanggong'
      })

  if (c.marks && free('open','private')) {
    offer('open','请御史公开复勘河图','家中的落款也会呈上去，不能再私下核账',[28,26],'民间',
      '梁砚生将乡民量得的水位描在官图上。郑闻秋收下两份图，答应让涉事各家到场对质。')
    offer('private','托家里先查河工副簿','由兄长私下经手，放弃公开复勘',[11,26],'母族',
      '兄长在旧年修祠的账页间翻到了副簿。随后御史也递来了问函，问的正是修祠的这笔开支。')
  }
  if (c.familyCases && free('land','clan','deed')) {
    offer('land','请嫂嫂清点应退的田契','分产前先查田界，把该退的田还给佃户',[31,11],'民间',
      '程玉书把头一户的田界写在契尾，兄长请乡老前去丈量。余契也都封存待核。')
    offer('deed','把分产簿交给家中女眷','嫂嫂和妹妹一同查账，谁出的银子就写谁的名',[31,14],'母族',
      '程玉书把旧账铺满一桌。阿棠找出母亲的陪嫁单，逐笔标明了出资人。')
    offer('clan','托族长统理分契','往后各房的契书，都由族长代签',[30],'母族',
      '族长收齐各房的私印，锁进匣子。往后只用一方族印，钥匙也由他收着。')
  }
  if (c.familyCases>=2 && !f.disgrace && !f.clanLost)
    offer('family','为兄长争取族中推举','请各房联名推举兄长',[11,30],'母族',
      '各房在推举书上落了款。兄长却在回信里问，家印到了手里，往后哪些事他能替旁人做主？')

  if (close(27,50) && free('term','dynasty','votes'))
    offer('regent','联署请宁王暂摄朝事','暂由宁王代行日常政务，日后须还政',[27,1],'朝廷',
      '陛下准宁王暂领摄政印。宗室在交接簿上留了半页，等着记下归还之日。',()=>{
        c.transitions=1
        meet(s,27,'暂摄朝事')
      })
  if (free('term','dynasty','votes')) {
    const regent=had('regent')
    if (close(25,35)) {
      offer('term','与大学士订下任期','相位不得世袭，任满须交印'+(regent?'，宁王也将还政':''),[25,26],'朝廷',
        '陆廷衡写明哪年交印，郑闻秋当场誊了一份留底。'+(regent?'宁王交还摄政印，联署议庭继掌朝政。':''),()=>{
          if(regent){c.transitions=2; meet(s,27,'交还摄政印')}
        })
      offer('dynasty','允陆氏世代执政','相位由陆家世袭，不再议任期或各地公推',[25],'朝廷',
        '契上原本该填交印的年月，如今改填继任者的名姓。陆家遣人取走了盖过印的正本。')
    }
    if (close(26,35))
      offer('votes','托御史征求各地回牒','暂缓定相位，请各地自推议事的人',[26,29],'民间',
        '郑闻秋送出第一批征询书。明棠腾出一座空宅，让远来的代表也有地方落脚。')
  }
  if (f.language || c.voyages || close(34,35) || close(35,35))
    offer('sea','联系澜国使团','请通译转交文书，参与两岸议事',[33,34],'澜海',
      '使团的回函里夹了张议事单。排到两港的事，闻汐特地空出一行，请你亲笔写上主张。')
  if (had('sea') && free('joint','free','sole')) {
    offer('joint','邀王女共议两港','两岸一同审案，事先议定交还期限',[34],'澜海',
      '闻汐在港图上圈定了开堂的地方。她愿意让两国审官同坐一案，听两边船户告状。')
    offer('sole','由澜王独保港约','港口的案子由澜国王庭独断，两岸不再共审',[35],'澜海',
      '澜王亲笔写明独保的条件。两岸送来的第一批诉状，都将转往王庭。')
    offer('free','把归籍的选择交还船户','船户自己定落籍何处，可暂时留空',[38],'民间',
      '孟潮生把户册挨船传了一遍。有人填了两座港的名字，也有人一笔没落，由着那一栏空着。')
  }
  if (had('sea') && c.voyages)
    offer('sail','为自己留一纸远行船契','留下归程的凭据。能否出宫，还要另请准许',[38],'澜海',
      '船主在契上盖了两道戳，一道去程，一道归程。你把它折好，收进随身的信袋。')
  return rows
}
