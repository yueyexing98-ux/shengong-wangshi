import { ATLAS, entrance } from '../../engine/data/mapAtlas'
import { LOCATION_BY_ID } from '../../engine/data/locations'

export function mapLabels(sheetId: string, width: number,
  size: { clientWidth: number; clientHeight: number }, current: string, selected: string | null) {
  const scaled = width
  const priority = (id: string) => id === selected ? 0 : id === current ? 1 : entrance(id) ? 2 : 3
  const points = [...ATLAS[sheetId].points].sort(([first], [second]) => priority(first) - priority(second))
  const placed: { x: number; y: number; half: number }[] = []
  const compact = size.clientWidth < 500 || scaled < 500
  const scale = Math.min(1, Math.max(0.7, scaled / 308))
  return points.map(([id, left, top]) => {
    const name = ATLAS[id]?.title ?? LOCATION_BY_ID[id].name
    const here = id === current
    const half = (name.length * (compact ? 6.5 : 7.5) + (compact ? 8 : 11) + (here ? 10 : 0) + (entrance(id) ? 6 : 0)) * scale
    const height = (compact ? 14 : 16) * scale
    const horizontal = Math.max(0, scaled / 2 - half - 3)
    const vertical = Math.max(0, scaled / 3 - height - 3)
    const offsetX = Math.min(horizontal, Math.max(-horizontal, (left - 50) * scaled / 100))
    const offsetY = Math.min(vertical, Math.max(-vertical, (top - 50) * scaled / 150))
    const screenX = offsetX
    const screenY = offsetY
    const clipped = Math.abs(screenX) + half > size.clientWidth / 2 || Math.abs(screenY) + height > size.clientHeight / 2
    const overlap = placed.some(other => Math.abs(screenX - other.x) < half + other.half &&
      Math.abs(screenY - other.y) < height * 2 + 1)
    if (!clipped && !overlap) placed.push({ x: screenX, y: screenY, half })
    return {
      id, name, here, compact, hidden: clipped || overlap,
      style: {
        left: 50 + offsetX * 100 / scaled + '%',
        top: 50 + offsetY * 150 / scaled + '%',
        transform: `translate(-50%,-50%) scale(${scale})`,
      },
    }
  })
}
