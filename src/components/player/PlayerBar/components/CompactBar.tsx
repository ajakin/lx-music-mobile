import { memo, useCallback, useRef, useState } from 'react'
import { PanResponder, TouchableOpacity, View } from 'react-native'

import Pic from './Pic'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useIsPlay, usePlayerMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { useBufferProgress } from '@/plugins/player'
import { useLrcPlay } from '@/plugins/lyric'
import { useSettingValue } from '@/store/setting/hook'
import { togglePlay } from '@/core/player/player'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import playerState from '@/store/player/state'
import { LIST_IDS } from '@/config/constant'

/**
 * 折叠屏外屏（内容安全宽 < 300dp）专用的播放条。
 *
 * 原来的单行布局把封面、标题、歌词、时间、三个控制按钮挤在一行里，`scaleSizeW/H`
 * 会乘系统字号倍率，字号一大就互相压住。这里整体换成两行的悬浮卡片：
 *
 *   ┌─────────────────────────────────┐
 *   │ ▓▓  That Girl              ( ⏸ )│
 *   │ ▓▓  You gotta speak…            │
 *   │ 00:12 ─────●─────── 02:56       │
 *   └─────────────────────────────────┘
 *
 * 所有尺寸都是固定 dp，不参与字号缩放；时间轴独占一行，既不会和按钮抢位置，
 * 拖动手势也有完整一行可用。
 */
const CARD_RADIUS = 20
const COVER_SIZE = 44
const COVER_RADIUS = 11
const PLAY_SIZE = 34
const TITLE_SIZE = 13.5
const SUB_SIZE = 10.5
const TIME_SIZE = 10.5
const THUMB = 9

const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v

/** 取第一个非空字符串。空字符串也要跳过，所以不能用 ?? */
const firstNonEmpty = (...values: Array<string | null | undefined>) => {
  for (const v of values) {
    if (v) return v
  }
  return ''
}

/* 卡片面：主题只暴露「内容底色」（它被刻意调成和背景图底部同色，用来填原生底栏），
 * 直接拿来当卡片会和背景糊在一起。这里按主题明暗把它往白/黑推一点，做出层次。 */
const parseRgb = (color: string): [number, number, number] | null => {
  if (color.startsWith('#')) {
    const hex = color.slice(1)
    const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex.slice(0, 6)
    if (full.length !== 6) return null
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ]
  }
  const m = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

const surfaceOf = (base: string) => {
  const rgb = parseRgb(base)
  if (!rgb) return { bg: base, border: 'rgba(0,0,0,0.06)', dark: false }
  const lum = (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 255
  if (lum > 0.6) {
    // 亮色主题：推到接近白，像一张落在渐变天幕上的纸卡
    const mix = (c: number) => Math.round(c + (255 - c) * 0.86)
    return {
      bg: `rgb(${mix(rgb[0])}, ${mix(rgb[1])}, ${mix(rgb[2])})`,
      border: 'rgba(0,0,0,0.05)',
      dark: false,
    }
  }
  // 暗色主题：只提亮一点，靠浅色描边勾出边缘
  const mix = (c: number) => Math.round(c + (255 - c) * 0.10)
  return {
    bg: `rgb(${mix(rgb[0])}, ${mix(rgb[1])}, ${mix(rgb[2])})`,
    border: 'rgba(255,255,255,0.10)',
    dark: true,
  }
}

/** 细进度条，可拖动。视觉高度 3.5dp，触摸区撑到 16dp */
const SeekBar = ({ progress, buffered, duration, seekable, dark }: {
  progress: number
  buffered: number
  duration: number
  seekable: boolean
  dark: boolean
}) => {
  const theme = useTheme()
  const [drag, setDrag] = useState<number | null>(null)
  const widthRef = useRef(1)
  const startRef = useRef(0)
  const valueRef = useRef(0)
  const durationRef = useRef(duration)
  durationRef.current = duration

  const seekableRef = useRef(seekable)
  seekableRef.current = seekable

  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => seekableRef.current,
    onMoveShouldSetPanResponder: () => seekableRef.current,
    onPanResponderGrant: (e) => {
      const p = clamp01(e.nativeEvent.locationX / widthRef.current)
      startRef.current = p
      valueRef.current = p
      setDrag(p)
    },
    onPanResponderMove: (_, g) => {
      const p = clamp01(startRef.current + g.dx / widthRef.current)
      valueRef.current = p
      setDrag(p)
    },
    onPanResponderRelease: () => {
      if (durationRef.current > 0) global.app_event.setProgress(valueRef.current * durationRef.current)
      setDrag(null)
    },
    onPanResponderTerminate: () => { setDrag(null) },
  })).current

  const shown = drag ?? progress
  const trackColor = dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.09)'

  return (
    <View
      style={styles.seekArea}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width
        widthRef.current = w > 0 ? w : 1
      }}
      {...pan.panHandlers}
    >
      <View style={[styles.track, { backgroundColor: trackColor }]}>
        <View style={[styles.fill, { width: `${clamp01(buffered) * 100}%`, backgroundColor: theme['c-primary-light-600-alpha-900'] }]} />
        <View style={[styles.fill, { width: `${clamp01(shown) * 100}%`, backgroundColor: theme['c-primary'] }]} />
      </View>
      {/* 只有真正拖动时才浮出圆点，静止时是一根干净的细线 */}
      {drag != null
        ? (
            <View style={{
              position: 'absolute',
              top: (16 - THUMB) / 2,
              width: THUMB,
              height: THUMB,
              borderRadius: THUMB / 2,
              backgroundColor: theme['c-primary'],
              left: `${clamp01(drag) * 100}%`,
              marginLeft: -THUMB / 2,
            }} />
          )
        : null}
    </View>
  )
}

export default memo(({ isHome }: { isHome: boolean }) => {
  const theme = useTheme()
  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const statusText = useStatusText()
  const { text: lrcText } = useLrcPlay(true)
  const { progress, maxPlayTime, nowPlayTimeStr, maxPlayTimeStr } = useProgress()
  const buffered = useBufferProgress()
  const allowSeek = useSettingValue('common.allowProgressBarSeek')

  const surface = surfaceOf(theme['c-content-background'])

  const title = musicInfo.id ? musicInfo.name : ''
  // 播放中优先显示歌词，没有歌词再退回歌手/状态，信息量更实在
  const sub = firstNonEmpty(
    isPlay ? lrcText : '',
    musicInfo.singer,
    musicInfo.id ? statusText : '',
  )

  const openDetail = useCallback(() => {
    if (!musicInfo.id) return
    navigations.pushPlayDetailScreen(commonState.componentIds.home!)
  }, [musicInfo.id])

  const jumpListPosition = useCallback(() => {
    if (!isHome) return
    const listId = playerState.playMusicInfo.listId
    if (!listId || listId == LIST_IDS.DOWNLOAD) return
    global.app_event.jumpListPosition()
  }, [isHome])

  return (
    <View style={[styles.card, { backgroundColor: surface.bg, borderColor: surface.border }]}>
      <View style={styles.topRow}>
        <Pic isHome={isHome} size={COVER_SIZE} radius={COVER_RADIUS} />
        <TouchableOpacity
          style={styles.texts}
          activeOpacity={0.7}
          onPress={openDetail}
          onLongPress={jumpListPosition}
        >
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.title, { fontSize: TITLE_SIZE, color: theme['c-font'] }]}
          >{title}</Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.sub, { fontSize: SUB_SIZE, color: theme['c-500'] }]}
          >{sub}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.playBtn, { backgroundColor: theme['c-primary'] }]}
          activeOpacity={0.85}
          onPress={togglePlay}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Icon name={isPlay ? 'pause' : 'play'} rawSize={15} color={theme['c-primary-light-1000']} />
        </TouchableOpacity>
      </View>
      <View style={styles.bottomRow}>
        <Text style={[styles.time, { fontSize: TIME_SIZE, color: theme['c-500'] }]}>{nowPlayTimeStr}</Text>
        <SeekBar
          progress={progress}
          buffered={buffered}
          duration={maxPlayTime}
          seekable={allowSeek}
          dark={surface.dark}
        />
        <Text style={[styles.time, styles.timeRight, { fontSize: TIME_SIZE, color: theme['c-500'] }]}>{maxPlayTimeStr}</Text>
      </View>
    </View>
  )
})

// 固定尺寸，不能用 createStyle —— 那套会按系统字号倍率放大，窄屏放不下
const styles = {
  card: {
    marginHorizontal: 6,
    marginBottom: 14,
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 5,
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.10,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
  },
  topRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  },
  texts: {
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 11,
    paddingRight: 9,
    justifyContent: 'center' as const,
  },
  title: {
    includeFontPadding: false,
    fontWeight: '600' as const,
    letterSpacing: 0.1,
  },
  sub: {
    includeFontPadding: false,
    marginTop: 3,
  },
  playBtn: {
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    borderRadius: PLAY_SIZE / 2,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  bottomRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    marginTop: 2,
  },
  time: {
    width: 32,
    includeFontPadding: false,
    fontVariant: ['tabular-nums' as const],
  },
  timeRight: {
    textAlign: 'right' as const,
  },
  seekArea: {
    flexGrow: 1,
    flexShrink: 1,
    height: 16,
    marginHorizontal: 5,
    justifyContent: 'center' as const,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden' as const,
  },
  fill: {
    position: 'absolute' as const,
    left: 0,
    top: 0,
    bottom: 0,
  },
}
