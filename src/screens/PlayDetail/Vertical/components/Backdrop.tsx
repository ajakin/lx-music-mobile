import { memo, useMemo } from 'react'
import { Image as RNImage, StyleSheet, View } from 'react-native'
import Image from '@/components/common/Image'

// 静态图片资源必须走 require（Metro 的 asset 机制），不能改成 import
/* eslint-disable @typescript-eslint/no-var-requires */
const scrimTop = require('../../../../assets/scrim_top.png')
const scrimBottom = require('../../../../assets/scrim_bottom.png')
/* eslint-enable @typescript-eslint/no-var-requires */

/**
 * 播放页全屏背景。
 *
 * 外屏：封面整屏铺满（cover），顶部压一层渐变保证标题可读，
 * 底部再提一点暗，让控制区收得住。整页没有独立「封面卡片」。
 *
 * 内屏：屏幕是 376x896dp 的长条，封面直接 cover 会被裁掉大半，
 * 所以这里只把它当氛围底——加模糊 + 压暗，真正清晰的封面由 Cover 组件居中呈现。
 */
export default memo(({ pic, width, height, blurred = false, dimmed = false }: {
  pic?: string | null
  width: number
  height: number
  /** 内屏用：把封面当作背景氛围，模糊处理避免过度裁切显得突兀 */
  blurred?: boolean
  /** 歌词页用：再压暗一层，保证歌词文字在任何封面上都能看清 */
  dimmed?: boolean
}) => {
  const picStyle = useMemo(() => ({ width, height }), [width, height])
  const topStyle = useMemo(() => ({
    position: 'absolute' as const,
    left: 0,
    top: 0,
    width,
    height: Math.round(height * 0.46),
  }), [width, height])
  const bottomStyle = useMemo(() => ({
    position: 'absolute' as const,
    left: 0,
    bottom: 0,
    width,
    height: Math.round(height * 0.34),
  }), [width, height])

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root]}>
      <Image url={pic} style={picStyle} resizeMode="cover" cache blurRadius={blurred ? (dimmed ? 62 : 46) : undefined} />
      {/* 整体压一点亮度，保证白字在任何封面上都能读 */}
      <View style={blurred ? styles.dimStrong : styles.dim} />
      {/* 歌词页再叠一层，让歌词行的对比度上得来 */}
      {dimmed ? <View style={styles.dimLyric} /> : null}
      <RNImage source={scrimTop} style={topStyle} resizeMode="stretch" />
      <RNImage source={scrimBottom} style={bottomStyle} resizeMode="stretch" />
    </View>
  )
})

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#0b0b10',
    overflow: 'hidden',
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.14)',
  },
  dimStrong: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  dimLyric: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
})
