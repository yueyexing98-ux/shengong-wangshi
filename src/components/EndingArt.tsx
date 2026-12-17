import tea from '../assets/endings/tea.webp'
import crown from '../assets/endings/crown.webp'
import street from '../assets/endings/street.webp'
import mirror from '../assets/endings/mirror.webp'
import cat from '../assets/endings/cat.webp'
import temple from '../assets/endings/temple.webp'
import robe from '../assets/endings/robe.webp'
import sea from '../assets/endings/sea.webp'
import qin from '../assets/endings/qin.webp'
import letters from '../assets/endings/letters.webp'

const endingArt:Readonly<Partial<Record<number,[string,string]>>> = {
  1:[tea,'初雪之夜，白发帝后在窗前围炉煮茶'],
  9:[crown,'凤冠朝服，踏雪登上丹陛'],
  42:[qin,'澧南水上，船家女抚琴'],
  49:[cat,'午后的窗台上，一只猫在竹影下酣睡'],
  51:[street,'走出宫门，第一次在街头买了糖葫芦'],
  52:[temple,'山寺的桃花开了，树下人静看远山'],
  58:[mirror,'铜镜蒙尘，门缝里只余一线光'],
  67:[robe,'晨光落在一件新裁的龙袍上'],
  79:[sea,'碧海之间，蓝船驶向远岛'],
  102:[letters,'灯下的书卷上放着两封学生的来信'],
}

export function EndingArt({endingId, fallback}:{endingId:string;fallback:string}){
  const art=endingArt[Number(endingId?.replace(/^xi-/,''))]
  if(!art)return <img className="ending-painting" src={fallback} alt="" />
  return <img className="ending-illustration" width={1200} height={600} src={art[0]} alt={art[1]}/>
}
