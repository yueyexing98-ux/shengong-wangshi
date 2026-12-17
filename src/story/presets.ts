import type {SettingsState} from '../types'

export function selectedPreset(settings:Pick<SettingsState,'stylePresetId'|'stylePresets'>){
  return settings.stylePresets.find(item=>item.id===settings.stylePresetId)
}
