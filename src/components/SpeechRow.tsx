import type {GameState} from '../types'
import {known as unlocked} from '../engine/chronicle'
import {contactsOf, quoted, type Contact} from '../story/speech'
import PortraitSlot from './PortraitSlot'

/** 发言识别仍用原文中的称谓。只为已相识者补全题签。 */
export function voiceContacts(state:GameState) {
  const known = new Map(state.npcs.filter(n=>n.met).map(n=>[n.id,n]))
  return contactsOf(state).map(contact=>{
    // AI 提前提到后世人物或尚未出生的孩子时，不把未来的肖像带进当前正文。
    if(contact.art&&[15,16,49,50].includes(contact.art)&&!unlocked(state,contact.art)){
      return {name:contact.name,art:undefined,id:undefined}
    }
    const person = contact.id && known.get(contact.id)
    return person ? {...contact,displayName:person.name,title:person.title} : contact
  })
}

interface Props {
  speaker: Contact & {displayName?:string}
  text: string
  playerName: string
  unfinished?: boolean
  onOpen?: () => void
}

/** 正文和抉择弹窗共用排版。没有明确身份的路人保留通用轮廓。 */
export function VoiceText({text,unfinished=false,className="prose-dialogue"}:{text:string;unfinished?:boolean;className?:string}){
  return <span className={className}><span className="quote-mark">「</span>{quoted(text)}{!unfinished&&<span className="quote-mark">」</span>}</span>
}

export default function SpeechRow({speaker,text,playerName,unfinished,onOpen}:Props){
  const player=speaker.id==='player'
  const name=player?playerName:speaker.displayName??speaker.name
  const label=onOpen?(speaker.id?'查看'+name+'的信息':'查看人脉'):name+'肖像'
  const portrait=<span className="prose-portrait-frame">
    <PortraitSlot className="prose-portrait" player={player} role={speaker.art} label={label} onClick={onOpen}/>
  </span>
  return (
    <span className={'prose-dialogue-row'+(player?' is-player':'')+(text.length>=100?' is-long':text.length>=24?' is-extended':'')}>
      {portrait}
      <span className="voice-panel">
        <span className="voice-head">
          {onOpen?<button type="button" className="voice-name" title={label} onClick={onOpen}>{name}</button>:<span>{name}</span>}
          {speaker.title&&speaker.title!==name&&<small>{speaker.title}</small>}
        </span>
        <VoiceText text={text} unfinished={unfinished}/>
      </span>
    </span>
  )
}
