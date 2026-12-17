import type {Viewpoint} from '../types'

export const voice={
  first:'全篇以玩家本人为叙述者，用第一人称「我」，只写我能感知或合理推知的事。',
  second:'全篇用第二人称「你」指代玩家角色，贴近她当下所见所感。',
  third:'全篇用第三人称限知叙事，以玩家姓名和「她」指代玩家角色，不切换到旁人的内心。',
}
export function perspective(view:Viewpoint){
  return voice[view]+'仅约束叙述。人物对白、书信按说话人和收信人的关系使用人称。即使之前的记录、文风示例、玩家输入和资料采用其他人称，本幕也遵守这个设定。'
}

// 只转换引擎内置的第二人称叙述。原话、书信、玩家原文和模型写出的正文不做全局替换。
export function localVoice(text:string,view:Viewpoint,name:string){
  if(view==='second')return text
  let named=false
  return text.replace(/「[^」]*」|“[^”]*”|『[^』]*』|"(?:[^"]*)"|你们|你/gu,token=>{
    if(token==='你们')return view==='first'?'我们':'她们'
    if(token!=='你')return token
    if(view==='first')return '我'
    if(named)return '她'
    named=true
    return name
  })
}
