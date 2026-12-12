import { memo, useCallback, useRef, useEffect } from 'react'
import { type LayoutChangeEvent, StyleSheet, View, StatusBar, Dimensions, AppState, type AppStateStatus } from 'react-native'
import commonState from '@/store/common/state'
import settingState from '@/store/setting/state'
import { setStatusbarHeight } from '@/core/common'
import { windowSizeTools, getWindowSize } from '@/utils/windowSizeTools'

const getStatusbarHeight = (winHeight: number, layoutHeight: number) => {
  const height = (!settingState.setting['common.alwaysKeepStatusbarHeight'] &&
          parseFloat(winHeight.toFixed(2)) >= parseFloat(layoutHeight.toFixed(2)))
    ? 0
    : (StatusBar.currentHeight ?? 0)

  return height
}

export default memo(() => {
  const viewRef = useRef<View>(null)
  const currentHeightRef = useRef(commonState.statusbarHeight)
  const sizeRef = useRef<[number, number]>([0, 0])
  const lastLayoutRef = useRef<{ width: number, height: number } | null>(null)

  const applySize = useCallback((width: number, height: number) => {
    const w = Math.round(width)
    const h = Math.round(height)
    if (!w || !h) return
    if (sizeRef.current[0] === w && sizeRef.current[1] === h) return
    sizeRef.current = [w, h]
    lastLayoutRef.current = { width: w, height: h }

    void getWindowSize().then(size => {
      const barHeight = getStatusbarHeight(size.height || h, h)
      if (currentHeightRef.current !== barHeight) {
        currentHeightRef.current = barHeight
        setStatusbarHeight(barHeight)
      }
      const currentSize = windowSizeTools.getSize()
      if (currentSize.width !== w || currentSize.height !== h) {
        windowSizeTools.setWindowSize(w, h)
      }
    })
  }, [])

  const handleLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    applySize(layout.width, layout.height)
  }, [applySize])

  // 折叠屏内外屏接力时 onLayout 可能不会触发（root view 未被重新布局），
  // 用 measureInWindow 主动测量兜底，尺寸语义与 onLayout 一致。
  const measureNow = useCallback(() => {
    viewRef.current?.measureInWindow((_x, _y, width, height) => {
      applySize(width, height)
    })
  }, [applySize])

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    const startPolling = () => {
      if (timer) return
      timer = setInterval(measureNow, 600)
    }
    const stopPolling = () => {
      if (!timer) return
      clearInterval(timer)
      timer = null
    }
    measureNow()
    startPolling()

    const appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        measureNow()
        startPolling()
      } else {
        stopPolling()
      }
    })

    const dimensionsSub = Dimensions.addEventListener('change', () => {
      // 接力后布局可能晚几帧才稳定，多次采样
      measureNow()
      setTimeout(measureNow, 120)
      setTimeout(measureNow, 400)
    })

    const handleSettingUpdate = (keys: Array<keyof LX.AppSetting>) => {
      if (!keys.includes('common.alwaysKeepStatusbarHeight') || !sizeRef.current[1]) return
      const height = getStatusbarHeight(sizeRef.current[0], sizeRef.current[1])

      if (currentHeightRef.current != height) {
        currentHeightRef.current = height
        setStatusbarHeight(height)
      }
    }
    global.state_event.on('configUpdated', handleSettingUpdate)

    return () => {
      stopPolling()
      appStateSub.remove()
      dimensionsSub.remove()
      global.state_event.off('configUpdated', handleSettingUpdate)
    }
  }, [measureNow])
  return (<View ref={viewRef} style={StyleSheet.absoluteFill} onLayout={handleLayout} />)
}, () => true)
