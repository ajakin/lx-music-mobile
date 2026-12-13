import { memo, useCallback, useRef, useEffect } from 'react'
import { type LayoutChangeEvent, StyleSheet, View, StatusBar, Dimensions, AppState, DeviceEventEmitter, type AppStateStatus } from 'react-native'
import commonState from '@/store/common/state'
import { setStatusbarHeight } from '@/core/common'
import { windowSizeTools, sameRect } from '@/utils/windowSizeTools'
import { getRealWindowSize } from '@/utils/nativeModules/utils'

/**
 * 状态栏高度（dp）。
 *
 * 本 App 的 Activity 都是沉浸式的（FLAG_LAYOUT_NO_LIMITS + FULLSCREEN），
 * 内容会画到状态栏下面，所以「窗口高度 == 布局高度」并不能说明没有状态栏。
 * 优先用原生读到的系统状态栏高度；为 0 时只看是否外屏来决定要不要补。
 */
const getStatusbarHeight = (height: number, statusBarInset = 0) => {
  if (statusBarInset > 0) return statusBarInset
  // 外屏（372x428 这类短屏）铺满整屏，必须自己让出状态栏；内屏由 RNN 处理
  const isOuter = height >= 320 && height <= 500
  if (!isOuter) return 0
  return StatusBar.currentHeight ?? 24
}

export default memo(() => {
  const viewRef = useRef<View>(null)
  const currentHeightRef = useRef(commonState.statusbarHeight)
  const sizeRef = useRef<[number, number]>([0, 0])
  const probesRef = useRef<Array<ReturnType<typeof setTimeout>>>([])

  /**
   * 应用一次尺寸。
   *
   * force 用于「窗口宽高没变、但遮罩方位变了」的情况：竖屏倒转 180° 时
   * 1208x1392 完全不变，去重会把这次刷新挡掉，insets 和孔洞就停在上一个
   * 方向，内容压到摄像头上。旋转事件下来时必须强制重读。
   */
  const applySize = useCallback((width: number, height: number, force = false) => {
    const w = Math.round(width)
    const h = Math.round(height)
    if (!w || !h) return
    if (!force && sizeRef.current[0] === w && sizeRef.current[1] === h) return
    sizeRef.current = [w, h]

    void getRealWindowSize().then(real => {
      const window = Dimensions.get('window')
      const density = real?.density && real.density > 0 ? real.density : window.scale
      // 整屏尺寸（背景可用）
      const fullW = real && real.width > 0 ? Math.round(real.width / density) : w
      const fullH = real && real.height > 0 ? Math.round(real.height / density) : h
      // 摄像头模组占用的安全边距。MIX Flip 2 外屏竖屏时是屏幕右下角一块
      // 398x728px 的区域，系统以 DisplayCutout right inset 的形式给出；
      // 倒转 180° 后模组转到左上，同一块区域变成 left inset。
      // 两侧都要下发，不能只取 right —— 否则旋转后内容会压到摄像头上。
      const insetRight = real ? Math.round(real.cutoutRight / density) : 0
      const insetLeft = real ? Math.round(real.cutoutLeft / density) : 0
      const insetTop = real ? Math.round(real.cutoutTop / density) : 0
      const insetBottom = real ? Math.round(real.cutoutBottom / density) : 0
      const statusBarInset = real ? Math.round(real.statusBarInset / density) : 0
      // 摄像头孔洞的实际矩形（dp）。外屏有两个镜头孔，全部下发；
      // 若系统合并成一个外包框，列表里就只有一项。
      const camRects = real?.camRects?.length
        ? real.camRects.map(rect => ({
          left: Math.round(rect.left / density),
          top: Math.round(rect.top / density),
          right: Math.round(rect.right / density),
          bottom: Math.round(rect.bottom / density),
        }))
        : []
      const camera = camRects.length
        ? camRects[0]
        : real && real.camRight > 0
          ? {
              left: Math.round(real.camLeft / density),
              top: Math.round(real.camTop / density),
              right: Math.round(real.camRight / density),
              bottom: Math.round(real.camBottom / density),
            }
          : { left: 0, top: 0, right: 0, bottom: 0 }

      const barHeight = getStatusbarHeight(fullH, statusBarInset)
      if (currentHeightRef.current !== barHeight) {
        currentHeightRef.current = barHeight
        setStatusbarHeight(barHeight)
      }
      const currentSize = windowSizeTools.getSize()
      // 尺寸不变但孔洞/旋转变了（翻转后同尺寸）也要下发，否则黑洞会停在上一个方向
      const camChanged = !sameRect(windowSizeTools.getCamera(), camera) ||
        windowSizeTools.getCamRects().length !== camRects.length ||
        windowSizeTools.getRotation() !== (real?.rotation ?? 0)
      if (currentSize.width !== fullW || currentSize.height !== fullH || camChanged) {
        windowSizeTools.setWindowSize(
          fullW,
          fullH,
          { width: fullW, height: fullH },
          { top: insetTop, right: insetRight, bottom: insetBottom, left: insetLeft },
          camera,
          camRects,
          real?.rotation ?? 0,
        )
      }
    })
  }, [])

  const handleLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    applySize(layout.width, layout.height)
  }, [applySize])

  // 折叠屏内外屏接力时 onLayout 可能不会触发（root view 未被重新布局），
  // 用 measureInWindow 主动测量兜底，尺寸语义与 onLayout 一致。
  const measureNow = useCallback((force = false) => {
    viewRef.current?.measureInWindow((_x, _y, width, height) => {
      applySize(width, height, force)
    })
  }, [applySize])

  /**
   * 接力瞬间布局要过几帧才稳定，单次测量会拿到中间值。
   * 用一串有限次复测覆盖这段窗口（而不是常驻轮询——那样每秒都要跨 bridge
   * 问一次原生尺寸，白白耗电还刷日志）。
   */
  const clearProbes = useCallback(() => {
    for (const timer of probesRef.current) clearTimeout(timer)
    probesRef.current = []
  }, [])
  const probeBurst = useCallback((delays = [0, 120, 400, 900], force = false) => {
    clearProbes()
    probesRef.current = delays.map(delay => setTimeout(() => { measureNow(force) }, delay))
  }, [clearProbes, measureNow])

  useEffect(() => {
    probeBurst()

    const appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') probeBurst()
    })

    const dimensionsSub = Dimensions.addEventListener('change', () => { probeBurst() })

    /* 屏幕旋转。原生用 DisplayManager 监听 rotation 变化后发这个事件，
     * 因为倒转 180° 时 Configuration.orientation 仍是 PORTRAIT，
     * onConfigurationChanged 压根不回调，Dimensions 也不会变。
     *
     * 这里不能走 measureNow：旋转瞬间窗口尺寸没变，measureInWindow 未必会回调，
     * 而且宽度本来就没变，直接用记下的尺寸强制重读孔洞和安全边即可。
     * 延迟几次是因为原生侧 getRealMetrics / cutout 有时要过一两帧才跟上。 */
    const rotationSub = DeviceEventEmitter.addListener('LXScreenRotated', () => {
      for (const delay of [0, 120, 400]) {
        probesRef.current.push(setTimeout(() => {
          const [w, h] = sizeRef.current
          if (w && h) applySize(w, h, true)
        }, delay))
      }
    })

    const handleSettingUpdate = (keys: Array<keyof LX.AppSetting>) => {
      if (!keys.includes('common.alwaysKeepStatusbarHeight') || !sizeRef.current[1]) return
      // sizeRef 存的是 [width, height]，这里要的是高度
      const height = getStatusbarHeight(sizeRef.current[1])

      if (currentHeightRef.current != height) {
        currentHeightRef.current = height
        setStatusbarHeight(height)
      }
    }
    global.state_event.on('configUpdated', handleSettingUpdate)

    return () => {
      clearProbes()
      appStateSub.remove()
      dimensionsSub.remove()
      rotationSub.remove()
      global.state_event.off('configUpdated', handleSettingUpdate)
    }
  }, [applySize, clearProbes, probeBurst])

  return (<View ref={viewRef} style={StyleSheet.absoluteFill} onLayout={handleLayout} />)
})
