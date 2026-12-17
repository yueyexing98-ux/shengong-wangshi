export const playerFaces=[
  {name:'清和',look:'鹅蛋脸，眉尾微扬，浅笑时左颊有个小酒窝。'},
  {name:'明艳',look:'凤眼浓眉，鼻梁高挺，唇色如朱。'},
  {name:'清冷',look:'清秀长脸，内双细目，眼下一颗泪痣。'},
  {name:'娇俏',look:'圆脸，眼睛大而明亮，额前碎发轻软。'},
  {name:'英气',look:'蜜色肌肤，剑眉直而浓，脸庞轮廓分明。'},
  {name:'疏朗',look:'细弯眉，琥珀色眼睛，鼻梁上有几颗浅雀斑。'},
] as const
export function faceIndex(value?:number){
  return typeof value==='number'&&Number.isInteger(value)&&playerFaces[value]?value:0
}
