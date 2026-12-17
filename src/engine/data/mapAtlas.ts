import type { MapId } from './locations'

export type Landmark = readonly [
  id: string, labelX: number, labelY: number,
  buildingLeft: number, buildingTop: number, buildingRight: number, buildingBottom: number,
]
interface MapSheet {
  title: string
  mapId: MapId
  points: Landmark[]
}

export const ATLAS: Record<string, MapSheet> = {
  palace: {
    title: '昭明城', mapId: 'palace',
    points: [
      ['west', 19, 25, 6, 6, 31, 27],
      ['axis', 50, 21, 34, 6, 66, 38],
      ['east', 81, 25, 69, 6, 96, 27],
      ['garden', 16, 57, 4, 31, 28, 60],
      ['offices', 83, 56, 71, 30, 95, 59],
      ['court', 50, 71, 32, 40, 68, 72],
    ],
  },
  axis: {
    title: '内廷中轴', mapId: 'palace',
    points: [
      ['shenwumen', 22, 26, 5, 0, 40, 26],
      ['yuhuayuan', 79, 23, 61, 4, 96, 26],
      ['kunninggong', 27, 51, 9, 30, 46, 51],
      ['jiaotaidian', 78, 55, 66, 26, 90, 55],
      ['qianqinggong', 32, 91, 7, 55, 56, 92],
      ['qianqingmen', 81, 88, 68, 64, 94, 88],
    ],
  },
  court: {
    title: '外朝', mapId: 'palace',
    points: [
      ['baohedian', 24, 24, 5, 0, 41, 22],
      ['zhonghedian', 84, 26, 72, 1, 95, 25],
      ['taihedian', 51, 55, 29, 22, 72, 56],
      ['taihemen', 19, 80, 5, 58, 34, 80],
      ['wumen', 76, 91, 55, 59, 98, 96],
    ],
  },
  west: {
    title: '西六宫', mapId: 'palace',
    points: [
      ['xianfugong', 18, 36, 8, 7, 27, 37],
      ['changchungong', 50, 35, 38, 5, 60, 35],
      ['chuxiugong', 83, 36, 72, 3, 95, 36],
      ['taijidian', 14, 78, 0, 46, 25, 79],
      ['yikungong', 48, 81, 30, 53, 68, 81],
      ['yongshougong', 84, 82, 73, 45, 96, 82],
    ],
  },
  east: {
    title: '东六宫', mapId: 'palace',
    points: [
      ['zhongcuigong', 18, 35, 5, 5, 31, 35],
      ['yonghegong', 50, 36, 40, 0, 60, 36],
      ['jingyanggong', 85, 35, 67, 4, 96, 35],
      ['jingrengong', 19, 82, 4, 46, 32, 82],
      ['chengqiangong', 48, 82, 34, 45, 61, 80],
      ['yanxigong', 80, 75, 68, 42, 91, 74],
    ],
  },
  garden: {
    title: '西苑内廷', mapId: 'palace',
    points: [
      ['lenggong', 19, 28, 7, 4, 28, 28],
      ['yuhuage', 50, 30, 40, 0, 62, 31],
      ['yangxindian', 79, 27, 68, 4, 93, 27],
      ['xihuamen', 14, 61, 3, 28, 22, 61],
      ['shoukanggong', 46, 57, 32, 35, 57, 56],
      ['cininggong', 80, 61, 64, 29, 98, 61],
      ['xinzheku', 23, 91, 4, 68, 39, 94],
      ['huanyiju', 79, 88, 64, 65, 99, 92],
    ],
  },
  offices: {
    title: '东苑衙署', mapId: 'palace',
    points: [
      ['jingshifang', 17, 30, 7, 10, 25, 30],
      ['changyinge', 50, 38, 34, 0, 66, 34],
      ['donghuamen', 86, 30, 73, 2, 99, 30],
      ['neiwufu', 23, 61, 6, 34, 39, 61],
      ['yushanfang', 76, 61, 58, 35, 95, 61],
      ['taiyiyuan', 24, 88, 5, 64, 37, 89],
      ['shenxingsi', 80, 90, 58, 64, 99, 92],
    ],
  },
  realm: {
    title: '天下', mapId: 'outside',
    points: [
      ['mulan', 12, 25, 3, 8, 15, 18],
      ['chengde', 43, 23, 33, 5, 54, 18],
      ['keerqin', 66, 39, 60, 20, 74, 33],
      ['shengjing', 89, 31, 83, 13, 98, 26],
      ['wutaishan', 15, 52, 8, 33, 20, 49],
      ['hills', 50, 55, 36, 33, 60, 51],
      ['jiangnan', 49, 84, 40, 68, 57, 84],
    ],
  },
  hills: {
    title: '京畿', mapId: 'outside',
    points: [
      ['xishan', 14, 16, 6, 1, 20, 18],
      ['xiangshan', 54, 20, 43, 1, 63, 16],
      ['wenquan', 86, 27, 80, 9, 97, 24],
      ['city', 50, 62, 34, 36, 66, 56],
      ['tanzhesi', 14, 92, 3, 70, 23, 89],
      ['tongzhou', 46, 78, 34, 81, 59, 94],
      ['tianjin', 79, 92, 65, 74, 93, 90],
    ],
  },
  city: {
    title: '镜京', mapId: 'outside',
    points: [
      ['shichahai', 14, 42, 1, 22, 29, 45],
      ['zijincheng', 50, 10, 38, 14, 62, 25],
      ['guozijian', 85, 44, 72, 21, 98, 45],
      ['zhengyangmen', 50, 51, 36, 26, 64, 66],
      ['liulichang', 16, 88, 0, 58, 29, 91],
      ['dashilan', 50, 86, 29, 66, 72, 94],
      ['tianqiao', 84, 81, 72, 54, 98, 89],
    ],
  },
}

// 镜京的昭明城既是一处可查阅的地点，也是内廷各区的唯一入口。
export function entrance(id: string) {
  return id === 'zijincheng' ? 'palace' : ATLAS[id] ? id : undefined
}
export const PARENT_SHEET: Record<string, string> = {}
for (const [sheet, { points }] of Object.entries(ATLAS)) {
  for (const [id] of points) {
    if (PARENT_SHEET[id]) throw new Error(`地图地点或分区重复：${id}`)
    PARENT_SHEET[id] = sheet
    if (id === 'zijincheng') PARENT_SHEET.palace = sheet
  }
}

export function ancestry(sheetId: string) {
  const result: string[] = []
  for (let parent = PARENT_SHEET[sheetId]; parent; parent = PARENT_SHEET[parent]) result.unshift(parent)
  return result
}

export function currentMarker(sheetId: string, locationId: string) {
  let marker = locationId
  while (PARENT_SHEET[marker] && PARENT_SHEET[marker] !== sheetId) {
    marker = PARENT_SHEET[marker]
  }
  if (PARENT_SHEET[marker] !== sheetId) return ''
  return marker === 'palace' ? 'zijincheng' : marker
}
