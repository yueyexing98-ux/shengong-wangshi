import type {GameState} from '../types'
import {BAL,RANK_LEVEL} from './data/balance'
import {known,person,previous} from './chronicle'
import {bond,trust,roleOf} from './life'

import {qualifies} from './journey'
import {usedItem} from './inventory'

/** 所有判定只读本局。每个专属事件仍需玩家在当场作答。 */
export function eligible(s:GameState,num:number):boolean{
 if(s.player.flags.clanLost&&[33,40,80,82,83].includes(num))return false
 if(s.journey?.legacy?.includes(num)&&![31,57,60,61].includes(num)&&requirements(s,num,true))return true
 return qualifies(s,num)&&requirements(s,num)
}
export function requirements(s:GameState,num:number,legacy=false):boolean{
 const p=s.player, f=p.flags,c=s.counters,origin=p.creation?.originId
 const {politics:q,intelligence:i,empathy:e,finance:m,martial:w,craft:a}=p.stats6
 const values=Object.values(p.stats6)
 const rank=RANK_LEVEL[p.rank],high=c.high??rank
 const T=(r:number)=>s.player.flags['severed_'+person(s,r)?.id]?0:trust(s,r),K=(r:number)=>known(s,r)
 const had=(code:string)=>previous(s,code)
 const favor=person(s,1)?.affection??0
 const friends=s.npcs.filter(n=>n.alive&&n.met&&n.affection>=60&&(legacy||!f['severed_'+n.id]))
 const consorts=friends.filter(n=>n.role==='consort'||n.role==='empress')
 const close=friends.filter(n=>n.trust>=60)
 const child=(sex:string)=>p.children.filter(x=>x.gender===sex&&x.fatherId==='emperor')
 const boys=child('皇子'),girls=child('公主')
 const son=boys.length>0
 const patron=T(2)>=50&&T(1)>=50
 const council=T(25)>=55&&T(11)>=55
 const mandate=son&&(council||patron)
 const regent=mandate&&q>=15&&i>=12&&council&&!!f.nursed&&!f.betray_1&&!f.soughtReward
 const lover=s.npcs.find(x=>x.id===f.secret_affair&&x.met&&x.alive&&x.present&&x.romance)
 const r=lover?roleOf(lover.id):0
 const love=lover?.affection??0,faith=lover?.trust??0
 const vow=!!r&&!!f['vow_'+r]&&!f['betray_'+r]&&!f['break_'+r]
 const innocent=!f.crime&&!c.betrayed&&!c.plotHits
 const quiet=!c.plotHits&&!c.betrayed&&!f.crime
 const learned=!!f.medicine||!!p.creation?.skillId.startsWith('kitchen')
 const clean=!f.crime&&!f.disgrace&&!f.guarantee&&p.suspicion<80
 const family=had('family')&&had('regent')
 const ally=had('term')||had('dynasty')||had('votes')
 switch(num){
  case 1:return (legacy||!!f.survivedStorm)&&rank===8&&favor>=95&&T(1)>=90&&e>=12&&!!f.nursed&&!f.everAffair&&!f.betray_1
  case 2:return rank>=5&&favor>=95&&(legacy||p.favor>=80)&&c.served>=25&&s.npcs.filter(x=>x.present&&x.alive&&x.role==='consort').every(x=>(legacy?favor:p.favor)>=x.favor)
  case 3:return i>=12&&a>=12&&T(1)>=90&&favor>=70&&c.read>=2
  case 4:return favor>=85&&T(1)<50&&K(20)
  case 5:return c.peak>=90&&favor<20&&!!f.break_1
  case 6:return rank>=4&&T(1)>=70&&favor>=40&&favor<=70&&innocent
  case 7:return c.coldStart>=22&&!!f.nursed&&favor>=85&&T(1)>=85
  case 8:return favor===100&&T(1)===100&&!!f.nursed&&!f.everAffair&&!f.betray_1&&c.read>=2
  case 9:return rank===8&&q>=(legacy?12:16)&&i>=(legacy?10:14)&&!!f.authority&&c.cases>=2&&(legacy||c.governed>=3&&c.palaceFeats>=3)
  case 10:return rank>=5&&rank<8&&q>=(legacy?13:14)&&(legacy||c.governed>=2)&&!!f.authority&&[8,2,3].some(x=>T(x)>=60)
  case 11:return i>=15&&q>=15&&c.cases>=3&&c.allies>=2&&!f.crime
  case 12:return rank===8&&e>=(legacy?15:17)&&(legacy||c.mediations>=3)&&consorts.length>=5&&innocent
  case 13:return rank===8&&(q<=7||!legacy&&!!f.cededSeal)&&!f.authority
  case 14:return high===8&&!!f.crime&&T(1)<20&&T(2)<50
  case 15:return q>=12&&c.betrayed>=3&&close.length===0
  case 16:return high<=3&&i>=14&&q>=14&&m>=12&&c.secrets>=5&&[1,2,3,4,25,27].filter(x=>c['help_'+x]>0).length>=3&&T(8)>=80
  case 17:return mandate&&boys.some(x=>bond(s,x)>=70)
  case 18:return regent
  case 19:return mandate&&i>=14&&e>=14&&!c.control&&boys.some(x=>bond(s,x)>=85&&c['care_'+x.id]>=3)
  case 20:return mandate&&boys.some(x=>bond(s,x)<40&&bond(s,x)>0&&c['rule_'+x.id]>=2)
  case 21:return son&&favor>=50&&T(1)>=40
  case 22:return girls.some(x=>bond(s,x)>=85)
  case 23:return p.children.length>=2&&p.children.every(x=>bond(s,x)>=60)&&!c.control
  case 24:return mandate&&q>=15&&boys.some(x=>bond(s,x)<=20&&c['rule_'+x.id]>=2)
  case 25:return vow&&love>=95&&faith>=90&&p.silver>=800
  case 26:return r===9&&vow&&love>=90&&faith>=90&&w>=12
  case 27:return r===10&&vow&&love>=95&&faith>=85&&i>=10&&learned
  case 28:return vow&&love>=90
  case 29:return vow&&love>=90&&rank===8
  case 30:return vow&&love===100&&faith===100
  case 31:return !!f.secret_affair&&Number(f.secret_heat)>=BAL.secret.endingAt
  case 32:return vow&&c['help_'+r]>=1&&love>=95&&faith>=95&&!!f.disgrace
  case 33:return rank>=6&&c.reputation>=85&&q>=11&&T(11)>=70&&c.familyCases>=1
  case 34:return (p.origin==='bondservant'||origin==='none'||origin?.endsWith('10')===true)&&rank>=6&&c.reputation>=45&&c.familyCases>=2
  case 35:return (p.origin==='sinner'||had('open'))&&i>=13&&q>=10&&c.marks>=3&&K(28)
  case 36:return i>=11&&had('private')&&K(26)
  case 37:return !!f.disgrace&&T(11)<25&&K(14)
  case 38:return !!f.disgrace&&!!f.crime&&T(1)<40&&T(2)<40&&!c.reputation
  case 39:return (origin==='foreign40'||origin==='foreign20')&&T(33)>=40
  case 40:return (legacy||c.familyFeats>=3&&T(31)>=50&&!!f.request_31&&(had('land')||had('deed'))&&c.pupils>=1)&&m>=14&&i>=14&&q>=13&&c.reputation>=90&&c.shops>=1&&c.familyCases>=3
  case 41:return a>=15&&i>=10&&!!f.poem&&!!f.paint&&!!f.chess
  case 42:return a>=(usedItem(s,'qin_leaf')?17:18)&&!!f.music&&K(21)
  case 43:return m>=(legacy?16:17)&&(legacy||!!f.tradeCleared)&&p.silver>=20000&&c.shops>=3&&c.profits>=1&&T(22)>=55
  case 44:return i>=13&&learned&&Math.max(T(10),T(23))>=70&&c.patients>=(usedItem(s,'medical_notes')?4:5)
  case 45:return w>=15&&c.rescues>=2
  case 46:return (legacy||K(38))&&w>=14&&(c.shops>=1||a>=12||learned)
  case 47:return i>=17&&q>=12&&T(1)>=85&&c.cases>=4&&!f.crime
  case 48:return Math.max(...values)===20&&c.master>=1
  case 49:return p.silver>=200&&close.length>0&&clean
  case 50:return consorts.some(n=>{
    const id=roleOf(n.id)
    return n.role==='consort'&&n.affection>=90&&n.trust>=90&&c['help_'+id]>=2&&c['aid_'+id]>=2&&!f['betray_'+id]
  })
  case 51:return p.silver>=800&&clean
  case 52:return c.charity>=3&&K(43)
  case 53:return m>=12&&p.silver>=3000&&c.shops>=1&&!p.children.length&&!p.pregnancy&&clean
  case 54:return rank<=4&&quiet&&[8,17,19,48].some(x=>T(x)>=50)
  case 55:return rank<=3&&!p.children.length&&!close.length&&!c.master&&!c.cases&&p.merit<(legacy&&s.journey?.legacy?.includes(55)?100:65)
  case 56:return c.falls>=3&&c.loss>=1&&close.length>=2
  case 57:return s.world.elapsed>=27*7&&c.neglect>=2&&c.lastNeglect===Math.floor(s.world.elapsed/7)+1
  case 58:return !!f.crime&&p.suspicion>=50
  case 59:return c.unloved>=12&&!p.children.length&&!friends.length&&!c.master
  case 60:return false
  case 61:return !!f.trustedBetrayal&&!!c.betrayer&&K(c.betrayer)
  case 62:return i>=15&&q>=15&&Object.keys(c).filter(k=>k.startsWith('aid_')).reduce((sum,k)=>sum+c[k],0)>=2
  case 63:return (c.peak>=90||high>=5||c.familyCases>=6)&&c.loss>=3&&!!f.disgrace&&favor<20&&!close.length
  case 64:return c.regrets>=3&&({favor:favor<70,power:rank<5,love:!vow,freedom:!had('sail'),survive:!!f.disgrace}[p.ambition])
  case 65:return values.every(x=>x===20)&&high===8&&c.master>=2
  case 66:return (legacy||c.quiet>=3)&&values.every(x=>x<=8)&&!c.served&&!p.children.length&&quiet&&!c.duty&&high<=2&&!f.secret_affair&&!f.disgrace
  case 67:return regent&&q===20&&i>=18&&m>=15&&e>=15&&T(32)>=55&&T(2)>=50&&T(42)>=50
  case 68:return (legacy||!!f.request_25&&!!f.request_26&&had('copies'))&&q>=(legacy?15:17)&&i>=(legacy?13:15)&&T(25)>=(legacy?80:85)&&had('term')
  case 69:return i>=15&&e>=13&&(legacy?had('votes')||had('term'):had('votes')&&!!f.request_29&&!!f.request_26)&&T(29)>=35&&T(25)>=40&&T(26)>=40
  case 70:return q>=12&&T(27)>=75&&(!!f.princeReturned||!!c.help_27)
  case 71:return T(25)>=75&&T(26)<40&&had('dynasty')
  case 72:return ally&&i>=12&&c.secrets>=2&&had('copies')
  case 73:return ally&&had('copies')&&T(24)<40&&T(25)>=50
  case 74:return had('sea')&&had('joint')&&q>=(legacy?14:16)&&m>=(legacy?12:15)&&T(34)>=75&&T(25)>=75
  case 75:return had('sea')&&!!f.language&&i>=14&&e>=12&&T(34)>=50
  case 76:return origin==='foreign40'&&T(34)>=85&&T(46)>=45
  case 77:return girls.some(x=>bond(s,x)>=75)&&e>=13&&had('sea')
  case 78:return had('sole')&&!had('term')&&!had('votes')&&T(35)>=40
  case 79:return had('sea')&&m>=13&&T(38)>=85&&c.voyages>=3&&had('free')
  case 80:return had('family')&&c.reputation>=95&&q>=(legacy?15:17)&&T(11)>=80&&T(32)>=80
  case 81:return c.reputation>=75&&m>=14&&T(14)>=40&&had('deed')
  case 82:return mandate&&family&&T(32)>=40
  case 83:return had('family')&&had('clan')&&T(11)<45&&c.shops>=1
  case 84:return i>=11&&had('land')&&T(11)>=35&&T(31)>=40
  case 85:return T(13)>=85&&T(14)>=35&&T(31)>=35&&had('deed')
  case 86:return (legacy||!!f.tradeCleared&&c.voyages>=3)&&m>=16&&c.shops>=3&&[38,41,37].every(x=>T(x)>=40)
  case 87:return m>=12&&a>=10&&K(39)
  case 88:return (legacy||!!f.tradeCleared&&T(25)>=55&&T(41)>=45)&&p.silver>=30000&&m>=15&&T(22)>=40
  case 89:return !!f.guarantee&&c.shops>=1
  case 90:return a>=15&&i>=12&&K(39)&&c.voyages>=1
  case 91:return p.silver>=800&&c.charity>=1&&c.marks>=1
  case 92:return i>=14&&c.marks>=(usedItem(s,'river_rubbing')?2:3)&&had('open')
  case 93:return i>=13&&a>=13&&T(29)>=40&&K(40)&&c.pupils>=1
  case 94:return a>=12&&e>=11&&c.voices>=3
  case 95:return i>=12&&c.cases>=1&&T(17)>=(usedItem(s,'court_copy')?32:40)
  case 96:return e>=14&&(T(3)>=45||T(29)>=45)&&had('seal')
  case 97:return high<5&&c.rescues>=1&&c.marks>=1
  case 98:return w>=15&&e>=12&&T(32)>=50&&T(46)>=50&&T(33)>=30
  case 99:return had('sea')&&had('dynasty')&&w>=11&&q>=14&&T(27)>=50&&T(34)>=50&&K(9)
  case 100:return !!f.language&&K(14)&&had('sea')&&T(36)>=(usedItem(s,'sea_book')?30:35)
  case 101:return had('term')&&T(25)>=60&&K(7)&&c.cases>=1
  case 102:return c.pupils>=2&&K(14)&&K(23)
  case 103:return c.transitions>=2&&c.voices>=3&&had('copies')
  default:return false
 }
}
