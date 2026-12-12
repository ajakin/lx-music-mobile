// import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import ImageBackground from '@/components/common/ImageBackground'
import { useWindowSize } from '@/utils/hooks'
import { useMemo } from 'react'
import { scaleSizeAbsHR } from '@/utils/pixelRatio'
import { defaultHeaders } from './common/Image'
import SizeView from './SizeView'
import { useBgPic } from '@/store/common/hook'
import { windowSizeTools, getSafeContentSize } from '@/utils/windowSizeTools'

interface Props {
  children: React.ReactNode
  /**
   * 是否让内容铺满整块屏幕。
   *
   * 折叠屏外屏（MIX Flip 2）打开 miui.supportFlipFullScreen=0 后窗口铺满 1208px，
   * 但屏幕右下角有摄像头模组。普通页面保持贴边显示（左侧应用区，右侧是系统时钟），
   * 只有播放详情页这类需要氛围感的页面才铺满整屏。
   */
  fullScreen?: boolean
}

export default ({ children, fullScreen = false }: Props) => {
  const theme = useTheme()
  const windowSize = useWindowSize()
  const pic = useBgPic()
  const blurRadius = Math.max(scaleSizeAbsHR(18), 10)
  const sizeKey = `${windowSize.width}x${windowSize.height}`
  const fullSize = windowSizeTools.getFullSize()
  const safe = getSafeContentSize(windowSize.width, windowSize.height)

  // 普通页面贴边：宽度限制在左侧安全区；播放页铺满整屏。
  const areaWidth = fullScreen ? (fullSize.width || windowSize.width) : safe.width
  const areaHeight = fullSize.height || windowSize.height

  const bgStyle = useMemo(() => ({
    position: 'absolute' as const,
    left: 0,
    top: 0,
    height: areaHeight,
    width: areaWidth,
  }), [areaHeight, areaWidth])

  return (
    <>
      <SizeView />
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <ImageBackground
          style={{ ...bgStyle, backgroundColor: theme['c-content-background'] }}
          source={pic ? { uri: pic, headers: defaultHeaders } : theme['bg-image']}
          resizeMode="cover"
          blurRadius={pic ? blurRadius : undefined}
        >
          {pic ? <View style={{ flex: 1, backgroundColor: theme['c-content-background'], opacity: 0.76 }} /> : null}
        </ImageBackground>
        <View
          key={sizeKey}
          style={{ flex: 1, width: areaWidth, flexDirection: 'column', backgroundColor: pic ? undefined : theme['c-main-background'] }}
        >
          {children}
        </View>
      </View>
    </>
  )
}
