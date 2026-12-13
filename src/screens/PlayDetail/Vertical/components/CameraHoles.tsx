import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { windowSizeTools } from '@/utils/windowSizeTools'
import { useSpectrum } from '@/utils/spectrum'
import { layoutFor, type CameraLayout } from './cameraLayout'

/**
 * 声波包络：从胶囊中心向两端递增，中心最短、靠近孔洞最长。
 * 数值是之前按网易云外屏实测归一化出来的 12 档（内→外），
 * 只当「形状上限」，真实频谱决定当前长度，所以既有向外的声场感，又真的跟着音乐跳。
 */
const ENVELOPE = [0.096, 0.106, 0.139, 0.154, 0.202, 0.25, 0.308, 0.404, 0.529, 0.654, 0.808, 1]
const MAX_BARS = 26

const BAR_THICKNESS = 2
const BAR_GAP = 1.8
const BAR_COLOR = 'rgba(255,255,255,0.78)'
/** 最长的一根条占音谱区的比例，留点空隙不顶到孔洞 */
const MAX_LEN_RATIO = 0.94

/** 按 0..1 位置从 ENVELOPE 线性插值，与条数无关 */
const envelopeAt = (t: number) => {
  const pos = Math.max(0, Math.min(1, t)) * (ENVELOPE.length - 1)
  const i = Math.floor(pos)
  const f = pos - i
  const a = ENVELOPE[i] ?? 0
  const b = ENVELOPE[i + 1] ?? a
  return a + (b - a) * f
}

/**
 * 摄像头孔洞装饰：一块贴合两个镜头的纯黑胶囊 + 里面的音谱。
 *
 * 为什么还要盖黑洞：截屏时系统孔洞不出现在图里，分享出去就是一块残缺画面。
 * 黑块取两个孔的并集（上下两个圆 + 中间那段），不多盖一个像素；
 * 音谱落在黑块内部，白条才有对比度，也不会悬空在封面上。
 *
 * 只有系统确实报了孔洞矩形（外屏）才渲染，内屏 camRects 为空，什么都不画。
 */
export default memo(({ active }: { active: boolean }) => {
  const [layout, setLayout] = useState<CameraLayout | null>(null)

  const read = useCallback(() => {
    const size = windowSizeTools.getSize()
    setLayout(layoutFor(
      windowSizeTools.getCamRects(),
      size.width,
      size.height,
    ))
  }, [])

  // 尺寸 / 孔洞 / 旋转变化都要重新定位（三者都会触发 onSizeChanged）
  useEffect(() => {
    read()
    return windowSizeTools.onSizeChanged(() => { read() })
  }, [read])

  const spectrum = useSpectrum(MAX_BARS, active)
  const hasReal = spectrum.length > 0

  // 拿不到真实频谱时用正弦兜底，保证暂停/无权限也有形态
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!active || hasReal) {
      if (!active) setTick(0)
      return
    }
    const startedAt = Date.now()
    const timer = setInterval(() => {
      setTick(((Date.now() - startedAt) % 2400) / 2400)
    }, 60)
    return () => { clearInterval(timer) }
  }, [active, hasReal])

  const bars = useMemo(() => {
    const box = layout?.spectrum
    if (!box) return []
    const vertical = box.axis === 'vertical'
    const span = vertical ? box.w : box.h
    const maxLen = (vertical ? box.h : box.w) * MAX_LEN_RATIO
    const step = BAR_THICKNESS + BAR_GAP
    const count = Math.max(3, Math.min(MAX_BARS, Math.floor(span / step)))
    const half = (count - 1) / 2
    // 让整排条在区域内居中
    const offsetBase = (span - (count * step - BAR_GAP)) / 2

    const items = []
    for (let i = 0; i < count; i++) {
      const dist = Math.abs(i - half)
      const envelope = envelopeAt(half > 0 ? dist / half : 0)
      let level: number
      if (hasReal) {
        // 镜像：对称位置用同一份能量，视觉上是一整条声谱而不是各跳各的
        const mirror = count - 1 - i
        const raw = ((spectrum[i] ?? 0) + (spectrum[mirror] ?? 0)) / 2
        level = 0.14 + 0.86 * Math.pow(raw, 0.8)
      } else {
        level = active ? 0.92 + 0.08 * Math.sin(tick * Math.PI * 2 + dist * 0.62) : 0.6
      }
      // 静音/暂停时留下的最短也有个底，形状不会塌成一条线
      const len = Math.max(maxLen * 0.08, maxLen * envelope * level)
      const offset = offsetBase + i * step
      items.push(
        <View
          key={i}
          style={{
            position: 'absolute',
            borderRadius: BAR_THICKNESS / 2,
            backgroundColor: BAR_COLOR,
            ...(vertical
              ? { left: offset, top: (box.h - len) / 2, width: BAR_THICKNESS, height: len }
              : { top: offset, left: (box.w - len) / 2, width: len, height: BAR_THICKNESS }),
          }}
        />,
      )
    }
    return items
  }, [layout, spectrum, hasReal, active, tick])

  if (!layout) return null
  const { block } = layout
  // stadium：圆角取胶囊宽度的一半，两个圆和中间那段自然连成一体
  const radius = Math.min(block.w, block.h) / 2

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={{
          position: 'absolute',
          // 外扩 1dp：孔洞边缘有高光，正好贴合时纯黑会被切成两半
          left: block.x - 1,
          top: block.y - 1,
          width: block.w + 2,
          height: block.h + 2,
          borderRadius: radius + 1,
          backgroundColor: '#000',
        }}
      >
        {layout.spectrum
          ? (
              <View
                style={{
                  position: 'absolute',
                  // 音谱坐标是屏幕坐标系，放进胶囊后要减掉胶囊原点
                  left: layout.spectrum.x - block.x + 1,
                  top: layout.spectrum.y - block.y + 1,
                  width: layout.spectrum.w,
                  height: layout.spectrum.h,
                }}
              >
                {bars}
              </View>
            )
          : null}
      </View>
    </View>
  )
})
