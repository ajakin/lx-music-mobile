import { memo, useMemo } from 'react'
import { Pressable, TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import Progress from '@/components/player/ProgressBar'
import { useBufferProgress } from '@/plugins/player'
import { usePlayerMusicInfo, useProgress, useIsPlay } from '@/store/player/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useStatusbarHeight } from '@/store/common/hook'
import { useWindowSize } from '@/utils/hooks'
import { getSafeContentSize, isOuterFullScreen } from '@/utils/windowSizeTools'
import PlayModeBtn from '../Player/components/MoreBtn/PlayModeBtn'
import MusicAddBtn from '../Player/components/MoreBtn/MusicAddBtn'
import DesktopLyricBtn from '../Player/components/MoreBtn/DesktopLyricBtn'

const PAD = 22
const TITLE_FONT = 23
const ARTIST_FONT = 14
const MAIN_BTN = 54
const SIDE_BTN = 46

const CtlBtn = ({ icon, size, box = SIDE_BTN, onPress }: {
  icon: string
  size: number
  box?: number
  onPress: () => void
}) => (
  <TouchableOpacity
    style={{ width: box, height: box, justifyContent: 'center', alignItems: 'center' }}
    activeOpacity={0.55}
    onPress={onPress}
  >
    <Icon name={icon} color="#fff" rawSize={size} />
  </TouchableOpacity>
)

const ToggleBtn = ({ size = 32 }: { size?: number }) => {
  const isPlay = useIsPlay()
  return (
    <TouchableOpacity
      style={{ width: MAIN_BTN, height: MAIN_BTN, justifyContent: 'center', alignItems: 'center' }}
      activeOpacity={0.55}
      onPress={togglePlay}
    >
      <Icon name={isPlay ? 'pause' : 'play'} color="#fff" rawSize={size} />
    </TouchableOpacity>
  )
}

const TimeRow = ({ now, total, align }: { now: string, total: string, align: 'space-between' | 'center' }) => (
  <View style={{ flexDirection: 'row', justifyContent: align, marginTop: 2 }}>
    <Text size={10} color="rgba(255,255,255,0.55)">{now}</Text>
    <Text size={10} color="rgba(255,255,255,0.55)" style={align === 'center' ? { marginLeft: 12 } : undefined}>{total}</Text>
  </View>
)

const TitleTexts = ({ name, singer, hint }: { name?: string, singer?: string, hint?: boolean }) => (
  <>
    <Text
      numberOfLines={1}
      size={TITLE_FONT}
      color="#fff"
      style={{ fontWeight: '600', letterSpacing: 0.2, textAlign: 'center' }}
    >{name}</Text>
    <Text
      numberOfLines={1}
      size={ARTIST_FONT}
      color="rgba(255,255,255,0.62)"
      style={{ marginTop: 8, textAlign: 'center' }}
    >{singer}</Text>
    {hint
      ? (
          <View style={{
            marginTop: 8,
            width: 26,
            height: 3,
            borderRadius: 2,
            backgroundColor: 'rgba(255,255,255,0.35)',
          }} />
        )
      : null}
  </>
)

/**
 * 播放页信息层 —— 外屏与内屏是两套排布。
 *
 * 外屏（372x428dp）横向空间极度受限、右下角还有摄像头模组：
 * 歌名/作者顶部居中，进度与控制集中到左下角，中间和右侧整块留白给封面。
 *
 * 内屏（376x896dp）是常规竖屏：歌名居中在上、方形封面居中、控制区铺满底部。
 */
export default memo(({
  lyricPage = false,
  onCollapse,
}: {
  /** 是否停在歌词页。外屏歌词页要收起次级功能行、上移标题，并让标题可点回封面 */
  lyricPage?: boolean
  /** 外屏歌词页点标题区回到封面页 */
  onCollapse?: () => void
}) => {
  const musicInfo = usePlayerMusicInfo()
  const statusBarHeight = useStatusbarHeight()
  const { progress, maxPlayTime, nowPlayTimeStr, maxPlayTimeStr } = useProgress()
  const buffered = useBufferProgress()
  const winSize = useWindowSize()

  const outer = isOuterFullScreen(winSize.width, winSize.height)
  const safe = getSafeContentSize(winSize.width, winSize.height)
  // 外屏歌词页：底部只留进度 + 主控，把次级功能行收起来给歌词腾地方
  const compact = outer && lyricPage
  const showCover = !lyricPage

  // 外屏：控制区收在安全列内，避免按钮落进摄像头孔洞。
  // 遮挡侧随旋转变化（竖屏在右、倒转在左），所以用 offsetX 推过去而不是写死左对齐。
  const columnStyle = useMemo(() => ({
    width: safe.width,
    marginLeft: safe.offsetX,
    paddingLeft: PAD,
    paddingRight: PAD,
  }), [safe.offsetX, safe.width])

  // 标题在整屏居中，避开左右两角的悬浮按钮。歌词页把标题上移收紧，给歌词腾高度。
  // 外屏要居中在安全列里：倒转 180° 时摄像头在左上，按整屏居中会把标题压到硬件上。
  const titleStyle = useMemo(() => ({
    width: outer ? safe.width : winSize.width,
    marginLeft: outer ? safe.offsetX : 0,
    paddingTop: statusBarHeight + (outer ? (compact ? 16 : 34) : 26),
    paddingLeft: 58,
    paddingRight: 58,
    alignItems: 'center' as const,
  }), [compact, outer, safe.offsetX, safe.width, statusBarHeight, winSize.width])

  // 内屏封面：宽度留白 3.5 倍边距，同时不超过可用高度的 0.72，避免顶到控制区
  const coverSize = useMemo(() => {
    const availH = winSize.height - statusBarHeight - 96 - 190
    return Math.max(Math.min(winSize.width - 76, availH * 0.92), 120)
  }, [statusBarHeight, winSize.height, winSize.width])

  const mainRow = outer
    ? { flexDirection: 'row' as const, alignItems: 'center' as const, marginTop: 6, marginLeft: -10 }
    : { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, marginTop: 6, gap: 26 }
  const subRow = outer
    ? { flexDirection: 'row' as const, alignItems: 'center' as const, marginTop: 4, marginLeft: -10 }
    : { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, marginTop: 4, gap: 18 }

  return (
    <View pointerEvents="box-none" style={{ flex: 1 }}>
      {/* 顶部：歌名 + 作者（外屏歌词页可点这里收回封面） */}
      {compact && onCollapse
        ? (
            <Pressable style={titleStyle} onPress={onCollapse}>
              <TitleTexts name={musicInfo.name} singer={musicInfo.singer} hint />
            </Pressable>
          )
        : (
            <View style={titleStyle} pointerEvents="box-none">
              <TitleTexts name={musicInfo.name} singer={musicInfo.singer} />
            </View>
          )}

      {/* 中间区：歌词页时整块留空，把空间让给歌词；外屏封面在背景层铺满，无需再画 */}
      {!showCover
        ? <View style={{ flex: 1 }} pointerEvents="none" />
        : outer
          ? <View style={{ flex: 1 }} pointerEvents="none" />
          : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
                <Image
                  url={musicInfo.pic}
                  cache
                  style={{
                    width: coverSize,
                    height: coverSize,
                    borderRadius: 18,
                    backgroundColor: 'rgba(255,255,255,0.06)',
                  }}
                />
              </View>
            )}

      {/* 控制区：外屏在左下角（贴安全列），内屏铺满底部并居中 */}
      <View style={[{ paddingBottom: outer ? 26 : 40 }, outer ? columnStyle : { paddingLeft: 30, paddingRight: 30 }]} pointerEvents="box-none">
        <Progress progress={progress} duration={maxPlayTime} buffered={buffered} />
        <TimeRow now={nowPlayTimeStr} total={maxPlayTimeStr} align={outer ? 'space-between' : 'center'} />

        {/* 主控：上一首 / 播放 / 下一首 */}
        <View style={mainRow}>
          <CtlBtn icon="prevMusic" size={outer ? 28 : 30} onPress={() => { void playPrev() }} />
          <ToggleBtn size={outer ? 32 : 36} />
          <CtlBtn icon="nextMusic" size={outer ? 28 : 30} onPress={() => { void playNext() }} />
        </View>

        {/* 次级功能：播放模式 / 加入歌单 / 桌面歌词。歌词页收起，给歌词腾空间 */}
        {compact
          ? null
          : (
              <View style={subRow}>
                <PlayModeBtn color="#fff" />
                <MusicAddBtn color="#fff" />
                <DesktopLyricBtn color="#fff" />
              </View>
            )}
      </View>
    </View>
  )
})
