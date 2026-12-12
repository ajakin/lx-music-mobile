import { memo, useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { View, AppState, StyleSheet, ScrollView, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native'

import Header from './components/Header'
import Info from './components/Info'
import Backdrop from './components/Backdrop'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import Lyric from './Lyric'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useWindowSize } from '@/utils/hooks'
import { isOuterFullScreen, getSafeContentSize } from '@/utils/windowSizeTools'
import { useStatusbarHeight } from '@/store/common/hook'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import commonState, { type InitState as CommonState } from '@/store/common/state'
import { playPageStore } from '@/standalone/playPage'
// import { useTheme } from '@/store/theme/hook'

// global.iskeep = false
export default memo(({ componentId }: { componentId: string }) => {
  // const theme = useTheme()
  // 内外屏换乘时继承对方停留的页；从列表进来时为 null，一律从封面开始
  const initialPageRef = useRef(playPageStore.consume())
  const initialPage = initialPageRef.current == 1 ? 1 : 0
  const [pageIndex, setPageIndex] = useState(initialPage)
  const [lyricMounted, setLyricMounted] = useState(initialPage == 1)
  const showLyricRef = useRef(initialPage == 1)
  const musicInfo = usePlayerMusicInfo()
  const { width: winWidth, height: winHeight } = useWindowSize()
  const outer = isOuterFullScreen(winWidth, winHeight)
  const isLyricPage = pageIndex == 1
  const statusBarHeight = useStatusbarHeight()

  // 统一的翻页落点：管状态、管常亮、管歌词按需挂载
  const pageRef = useRef(initialPage)
  const applyPage = useCallback((index: number) => {
    const page = index == 1 ? 1 : 0
    // 滚动过程中会高频回调，没真的换页就什么都不做，避免反复调原生常亮接口
    if (pageRef.current == page && showLyricRef.current == (page == 1)) return
    pageRef.current = page
    showLyricRef.current = page == 1
    // 记到共享状态里，换乘后另一套界面照这个值落位
    playPageStore.set(page)
    setPageIndex(page)
    if (page == 1) {
      // 歌词页首次进入才挂载，避免一开始就解析歌词
      setLyricMounted(true)
      screenkeepAwake()
    } else {
      screenUnkeepAwake()
    }
  }, [])

  /* ---------------- 外屏分页 ----------------
   * 外屏播放页跑在独立 Activity 的 ReactRootView 里，ViewPager2 在那里收不到
   * 手势（按钮能点，但滑不动）；JS 侧的 rAF / Animated 补间也不可靠
   * （定时器不调度，页面会卡在半路）。所以外屏改用系统 ScrollView 的横向分页：
   * 滚动位置和回弹全在原生层完成，JS 只负责在被翻到哪一页时切状态。
   */
  const scrollRef = useRef<ScrollView>(null)
  const pagerRef = useRef<PagerView>(null)
  const goPage = useCallback((index: number) => {
    scrollRef.current?.scrollTo({ x: index == 1 ? winWidth : 0, animated: true })
  }, [winWidth])

  /* 换乘进来时直接落位到继承的页。
   * 外屏是原生 ScrollView + pagingEnabled，内屏是 PagerView，两者都要等
   * 容器完成首次布局后才能滚动，所以延迟一点再滚。 */
  useEffect(() => {
    // 挂载即校准共享状态：从列表进来时是封面页，别把上次残留的歌词页带出去
    playPageStore.set(initialPage)
    if (initialPage != 1) return
    const timer = setTimeout(() => {
      if (outer) scrollRef.current?.scrollTo({ x: winWidth, animated: false })
      else pagerRef.current?.setPage(1)
      screenkeepAwake()
    }, 60)
    return () => { clearTimeout(timer) }
  // 只在挂载时落位一次
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // 用滚动位置实时判断落在哪一页：不依赖 momentum 回调，也不依赖定时器
    applyPage(Math.round(e.nativeEvent.contentOffset.x / winWidth))
  }

  // 歌词区避让：顶部是标题栏，底部是控制区，不能让歌词压上去
  const lyricBox = useMemo(() => {
    // 外屏歌词页会把次级功能行收起来，标题也上移，底部只留进度 + 主控
    const titleH = outer
      ? statusBarHeight + 16 + 58
      : statusBarHeight + 26 + 62
    const controlsH = outer ? 112 : 190
    const availH = Math.max(winHeight - titleH - controlsH, 80)
    return {
      paddingTop: titleH,
      paddingBottom: controlsH,
      // 首行留白：让当前句停在歌词区偏上的位置
      spaceHeight: Math.round(availH * 0.32),
    }
  }, [outer, statusBarHeight, winHeight])

  const onPageSelected = ({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    applyPage(nativeEvent.position)
  }

  // 外屏歌词必须待在摄像头孔洞左侧的安全列里，否则文字会被硬件遮挡
  const outerSafeWidth = useMemo(
    () => getSafeContentSize(winWidth, winHeight).width,
    [winWidth, winHeight],
  )

  useEffect(() => {
    let appstateListener = AppState.addEventListener('change', (state) => {
      switch (state) {
        case 'active':
          if (showLyricRef.current && !commonState.componentIds.comment) screenkeepAwake()
          break
        case 'background':
          screenUnkeepAwake()
          break
      }
    })

    const handleComponentIdsChange = (ids: CommonState['componentIds']) => {
      if (ids.comment) screenUnkeepAwake()
      else if (AppState.currentState == 'active') screenkeepAwake()
    }

    global.state_event.on('componentIdsUpdated', handleComponentIdsChange)

    return () => {
      global.state_event.off('componentIdsUpdated', handleComponentIdsChange)
      appstateListener.remove()
      screenUnkeepAwake()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const lyricNode = lyricMounted
    ? (
        <Lyric
          paddingTop={lyricBox.paddingTop}
          paddingBottom={lyricBox.paddingBottom}
          // 内屏沿用原来的「首尾留白 = 容器宽度」自适应，不改原有观感
          spaceHeight={outer ? lyricBox.spaceHeight : undefined}
          light={outer}
          fontScale={outer ? 1.12 : 1}
          lineWidth={outer ? outerSafeWidth - 28 : undefined}
        />
      )
    : null

  return (
    <View style={styles.root}>
      {/* 全屏背景：外屏封面页铺满清晰封面；歌词页模糊压暗，把画面让给文字；内屏模糊当氛围底 */}
      <Backdrop
        pic={musicInfo.pic}
        width={winWidth}
        height={winHeight}
        blurred={!outer || isLyricPage}
        dimmed={outer && isLyricPage}
      />

      {outer
        ? (
          /* 外屏：横向两页，原生 ScrollView 分页 */
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            bounces={false}
            style={StyleSheet.absoluteFill}
            scrollEventThrottle={16}
            onScroll={handleScroll}
            onMomentumScrollEnd={handleScroll}
          >
            <View style={{ width: winWidth, height: winHeight }} />
            {/* 歌词行由 lineWidth 锁在摄像头左侧的安全列内，容器仍占满一页保证分页对齐 */}
            <View style={{ width: winWidth, height: winHeight, overflow: 'hidden' }}>
              {lyricNode}
            </View>
          </ScrollView>
          )
        : (
          /* 内屏：常规 PagerView，第 0 页封面态、第 1 页歌词 */
          <PagerView
            ref={pagerRef}
            style={StyleSheet.absoluteFill}
            onPageSelected={onPageSelected}
          >
            <View key="cover" collapsable={false} style={styles.page} />
            <View key="lyric" collapsable={false} style={styles.page}>
              {lyricNode}
            </View>
          </PagerView>
          )}

      {/* 顶部信息层：标题 / 艺人 / 进度 / 控制。歌词页时不画封面，避免和歌词叠在一起 */}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <Info
          lyricPage={isLyricPage}
          // 外屏歌词页：点标题区回到封面页
          onCollapse={outer ? () => { goPage(0) } : undefined}
        />
      </View>

      {/* 返回 / 设置悬浮按钮 */}
      <Header />
    </View>
  )
})

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0b0b10',
  },
  page: {
    flex: 1,
  },
})
