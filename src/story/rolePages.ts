import cast from '../engine/data/cast.json'
import dossiers from './roleDossiers.json'

const byName: Record<string, (typeof dossiers)[keyof typeof dossiers]> = dossiers

const identityText: Record<number,string> = {
  0:'姓名、年岁与家世依本局所选',11:'34岁，枢院选曹任职，与主角同姓',
  12:'曾任河工属员，身世依本局出身而定',13:'53岁，外祖家绸庄传人',14:'16岁，家中次女',
  15:'出生后见于家谱，名字依本局记录',16:'出生后见于家谱，封号依本局记录',
  17:'22岁，随侍身边的掌事宫女',18:'18岁，最初在曲芳苑当差',20:'已故，承曜帝少年知己',
  26:'41岁，都察院御史',27:'27岁，承曜帝之弟',28:'61岁，曾供职河署',
  29:'31岁，与宁王同宗',30:'63岁，堂叔祖，执掌族印',31:'32岁，承祐之妻',
  32:'48岁，镇守北境',33:'45岁，出使大晞，常往返两岸',35:'58岁，澜国国君',
  39:'38岁，绣坊东家之女，善绘船图',44:'50岁，刑部会审官，与顾行舟不同宗',
  48:'16岁，三月初入宫',50:'登基时23岁，出身宗室旁支',51:'25岁，掌旧宫衣箱与针线',
}

// 编辑页保留抉择供作者查阅。叙事只读小传，事件结果由当局纪事与私事记录提供。
export const rolePages = cast.map(x => {
  const d = byName[x.name]
  const child = x.r === 15 || x.r === 16
  const measure = child ? '出生时的' : x.r === 0 ? '默认' : x.r === 20 ? '生前的' : ''
  // 人物志中宁王与明棠的年龄和长幼称谓相冲，世界书只叙宗亲关系。
  const identity = '【身份】' + (identityText[x.r] ?? x.age)
  const size = '【身高和体重】' + measure + '身高约' + d.cm + '厘米，体重约' + d.kg + '公斤。'
  const look = '【外貌和穿着】' + d.appearance
  const nature = '【性格】' + d.personality
  const life = '【个人经历】' + d.life
  const voice = '【说话和行为习惯】' + d.voice
  const bond = '【相处方式】' + d.bond
  const wish = '【主要动机】' + d.goal
  const sample = '【' + (child ? '成年后' : '') + '对白示例】' + x.line
  const bio = [identity, size, look, nature, life, voice, bond, wish]
  const plan = '【可能的剧情（尚未发生）】' + d.plot
  const content = [...bio, sample, plan].join('\n')
  const prompt = child ? [size, look, nature, life, voice, bond] : x.r === 0 ? bio : [...bio, sample]
  return {
    content,
    identity:identityText[x.r] ?? x.age,
    appearance:d.appearance,
    cm:d.cm,
    goal:d.goal,
    prompt: prompt.join('\n'),
    brief: [nature, voice, child || x.r === 0 ? bond : wish].join('\n'),
    // 旧版即使只改过启用状态也会保存整条正文。严格匹配旧预设，保留手写改动。
    legacy: [x.age,x.history,'人物抉择（仅为动机，不代表已发生）'+x.event,'口吻示例 '+x.line].join('\n'),
  }
})
