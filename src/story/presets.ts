import type {SettingsState,StylePreset} from '../types'
import duet from './duet.json'

// 社区版预设独立于自定义列表。本机只记选择，不把整份预设重复写入设置。
export const duetPreset:StylePreset={
  id:'builtin-duet',
  name:duet.name,
  builtin:true,
  mode:duet.mode==='game'?'game':'novel',
  entries:duet.entries.map((entry,index)=>({...entry,id:'duet-'+index})),
}

export function selectedPreset(settings:Pick<SettingsState,'stylePresetId'|'stylePresets'>){
  return settings.stylePresetId===duetPreset.id ? duetPreset :
    settings.stylePresets.find(item=>item.id===settings.stylePresetId)
}
