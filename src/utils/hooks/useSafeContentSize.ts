import { useEffect, useState } from 'react'
import { getSafeContentSize, type SafeContentSize, windowSizeTools } from '@/utils/windowSizeTools'

/**
 * 内容安全区（已扣掉摄像头遮挡的那一侧，并给出该侧的偏移）。
 *
 * 为什么要单独做一个 hook，而不是 `useMemo(() => getSafeContentSize(w, h), [w, h])`：
 * 竖屏倒转 180° 时窗口宽高完全不变（1208x1392），只有 safe inset 从右换到左。
 * 以宽高为依赖的 useMemo 不会重算，安全列就停在上一个方向，内容压在摄像头上。
 * 这里订阅 windowSizeTools 的变更通知，insets / 孔洞 / 旋转任一变化都会刷新。
 */
export default (): SafeContentSize => {
  const read = (): SafeContentSize => {
    const size = windowSizeTools.getSize()
    return getSafeContentSize(size.width, size.height)
  }
  const [safe, setSafe] = useState<SafeContentSize>(read)

  useEffect(() => {
    setSafe(read())
    return windowSizeTools.onSizeChanged(() => { setSafe(read()) })
  }, [])

  return safe
}
