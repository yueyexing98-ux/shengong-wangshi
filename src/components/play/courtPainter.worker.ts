import {shadeCourt} from './courtPalette'

// 只接收本地原画的像素与光照参数，不访问存档。
self.onmessage=({data})=>{
  const {id,frame,watch,weather,season}=data
  const result=shadeCourt(frame,watch,weather,season)
  const transfer:Transferable[]=[result.frame.data.buffer]
  if(result.air)transfer.push(result.air.buffer)
  self.postMessage({id,result},{transfer})
}
