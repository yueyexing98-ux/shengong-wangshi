import test from 'node:test'
import assert from 'node:assert/strict'
import { ATLAS, entrance, ancestry, PARENT_SHEET, currentMarker } from '../src/engine/data/mapAtlas'
import { LOCATIONS, LOCATION_BY_ID } from '../src/engine/data/locations'
import { mapLabels } from '../src/components/hub/mapLabels'

test('舆图从总览可到达每个分区，所有地点都有唯一建筑或地标', () => {
  const visited = new Set<string>()
  const ids: string[] = []
  function walk(key: string) {
    assert.ok(!visited.has(key), '分区有重复入口或循环 ' + key)
    visited.add(key)
    const sheet = ATLAS[key]
    for (const [id, left, top, west, north, east, south] of sheet.points) {
      assert.ok(left > 0 && left < 100 && top > 0 && top < 100)
      assert.ok(west >= 0 && north >= 0 && south <= 100 && east <= 100)
      assert.ok(west < left && left < east && north < south)
      assert.equal(PARENT_SHEET[id], key)
      if (ATLAS[id]) {
        assert.equal(ATLAS[id].mapId, sheet.mapId)
        walk(id)
      } else {
        assert.equal(LOCATION_BY_ID[id].mapId, sheet.mapId)
        ids.push(id)
        const next=entrance(id)
        if(next)walk(next)
      }
    }
  }
  walk('realm')
  assert.equal(visited.size, Object.keys(ATLAS).length)
  assert.deepEqual(ids.sort(), LOCATIONS.map(place => place.id).sort())
})

test('每组建筑点击范围互不重叠，地图上的名称唯一', () => {
  const names = new Set<string>()
  for (const sheet of Object.values(ATLAS)) {
    for (const [index, [id, , , left, top, right, bottom]] of sheet.points.entries()) {
      const name = ATLAS[id]?.title ?? LOCATION_BY_ID[id].name
      assert.ok(!names.has(name), '重名地点或入口 ' + name)
      names.add(name)
      for (const [other, , , west, north, east, south] of sheet.points.slice(index + 1)) {
        assert.ok(right <= west || bottom <= north || east <= left || south <= top, id + ' 与 ' + other + ' 重叠')
      }
    }
  }
})

test('宫外城内地点只有天下、京畿、镜京这一条父级路径，跨图不会误标', () => {
  assert.equal(PARENT_SHEET.city, 'hills')
  assert.equal(PARENT_SHEET.hills, 'realm')
  assert.equal(PARENT_SHEET.realm, undefined)
  assert.equal(currentMarker('realm', 'dashilan'), 'hills')
  assert.equal(currentMarker('hills', 'dashilan'), 'city')
  assert.equal(currentMarker('city', 'dashilan'), 'dashilan')
  assert.equal(currentMarker('palace', 'dashilan'), '')
  assert.equal(currentMarker('realm', 'jingrengong'), 'hills')
  assert.equal(currentMarker('hills', 'jingrengong'), 'city')
  assert.equal(currentMarker('city', 'jingrengong'), 'zijincheng')
  assert.deepEqual(ancestry('east'),['realm','hills','city','palace'])
})

test('小屏与桌面全图中各分区地标均可见，优先保留当前位置', () => {
  for (const [key, sheet] of Object.entries(ATLAS)) {
    for (const width of [274, 300, 372, 430, 499, 500, 820]) {
      for (const [current] of sheet.points) {
        const labels = mapLabels(key, width, { clientWidth: width, clientHeight: width / 1.5 }, current, null)
        assert.deepEqual(labels.filter(label => label.hidden).map(label => label.name), [], key + ' ' + width + ' ' + current)
      }
    }
  }
})


test('搜索定位保持原有建筑坐标与比例', () => {
  for (const key of Object.keys(ATLAS)) {
    const labels = (focus:string|null) => mapLabels(key, 390, {clientWidth:390, clientHeight:260}, '', focus)
    for (const point of labels(null)) assert.deepEqual(labels(point.id)[0].style, point.style)
  }
})
