export function isFullscreen(): boolean {
  return Boolean(document.fullscreenElement)
}

export async function toggleFullscreen(): Promise<boolean> {
  if (document.fullscreenElement) {
    await document.exitFullscreen()
    return false
  }
  await document.documentElement.requestFullscreen()
  return true
}
