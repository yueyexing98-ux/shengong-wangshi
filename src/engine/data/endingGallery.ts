import previews from './endingPreviews.json'
export const GROUP_NAMES=['帝王情爱','权力宫斗','子嗣传承','禁忌之恋','家族荣辱','个人成就','平凡自由','悲剧命运','命数之外','朝臣与宗室','海外与故国','母族与外戚','商路与百工','河山与民生','边境与后世']
export const groupOf=(num:number)=>num<68?Math.floor((num-1)/8):9+Math.floor((num-68)/6)
export const ENDING_GROUPS=GROUP_NAMES.map((name,i)=>({name,items:previews.filter(f=>groupOf(f.num)===i)}))
export {previews}

