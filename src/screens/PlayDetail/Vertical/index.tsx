import { memo, useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { View, AppState, StyleSheet, ScrollView, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native'

import Header from './components/Header'
import Info from './components/Info'
import Backdrop from './components/Backdrop'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import Lyric from './Lyric'
import CameraHoles from './components/CameraHoles'
import { usePlayerMusicInfo, useIsPlay } from '@/store/player/hook'
import { useWindowSize, useSafeContentSize } from '@/utils/hooks'
import { isOuterFullScreen } from '@/utils/windowSizeTools'
import { useStatusbarHeight } from '@/store/common/hook'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import commonState, { type InitState as CommonState } from '@/store/common/state'
import { playPageStore } from '@/standalone/playPage'
// import { useTheme } from '@/store/theme/hook'

// global.iskeep = false
// 当前「在位」的播放页实例。换乘时新旧两个实例会同时短暂存活，
// 只有最后挂载的那个有资格写页码 / 落位，旧实例（正在销毁）一律闭嘴。
let activeToken = 0

export default memo(({ componentId }: { componentId: string }) => {
  // const theme = useTheme()
  /* 只在首次渲染时取一次继承页。
   *
   * 不能写成 useRef(playPageStore.consume())：useRef 的参数表达式每次渲染都会求值，
   * 于是每次重渲染都调一次 consume()。换乘时旧界面（外屏 Activity / 内屏 RNN 页）
   * 会因为尺寸变化先重渲染几次，把还没被新界面取走的标记 consume 成 null，
   * 新界面再取就只能是 null → 落到封面页，表现就是「歌词页换乘变详情页」。 */
  const initialPageRef = useRef<number | null | undefined>(undefined)
  if (initialPageRef.current === undefined) {
    initialPageRef.current = playPageStore.consume()
  }
  /* 本次挂载的实例令牌。挂载序号最大者即「在位实例」。
   * 换乘时旧实例还会因为尺寸变化重渲染一两次，如果不管它，
   * 它的落位 effect 会拿自己那份 initialPage（可能是 0）把共享页码写回 0，
   * 表现就是「外屏→内屏正常，内屏→外屏又回封面页」。 */
  const tokenRef = useRef(0)
  if (tokenRef.current === 0) tokenRef.current = ++activeToken
  const isActive = () => tokenRef.current === activeToken

  const initialPage = initialPageRef.current == 1 ? 1 : 0

  const [pageIndex, setPageIndex] = useState(initialPage)
  const [lyricMounted, setLyricMounted] = useState(initialPage == 1)
  const showLyricRef = useRef(initialPage == 1)
  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const { width: winWidth, height: winHeight } = useWindowSize()
  const outer = isOuterFullScreen(winWidth, winHeight)
  const isLyricPage = pageIndex == 1
  const statusBarHeight = useStatusbarHeight()

  // 统一的翻页落点：管状态、管常亮、管歌词按需挂载
  const pageRef = useRef(initialPage)
  /* 页码只能被「用户手势」或「按钮」改动，绝不能被布局改动。
   *
   * 之前几版都在猜「这是不是换屏引起的重排」：比尺寸、看时间戳、看方向。
   * 全部失败，因为换盖那一瞬间的原生时序是：
   *   onConfigurationChanged → PagerView 重排 → onPageSelected(0) → 桥接送到 JS
   * 而尺寸信号（notifyDimensionsChanged → Dimensions 事件 → SizeView 重新测量
   * → windowSizeTools.setWindowSize）走的是另一条更长的链路。
   * 实测日志里 onPageSelected(0) 比任何尺寸信号都早到，此时 getSize() 还是旧值，
   * 尺寸比较判据直接失效；`flip` 事件更是 15ms 后才来 —— 等它已经来不及了。
   *
   * 所以放弃「识别重排」，改成「只认用户手势」：
   * 重排永远只发生在布局期，不会先有 dragging 状态，这条界线不依赖任何时序。
   */
  const draggingRef = useRef(false)

  const applyPage = useCallback((index: number) => {
    // 旧实例（已不是在位实例）不再改任何状态，避免它把共享页码写回旧值
    if (!isActive()) return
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
  /* 按钮翻页：这是用户的显式操作，直接落状态。
   * 不能只靠滚动回调，因为滚动回调现在只认手势拖动。 */
  const goPage = useCallback((index: number) => {
    applyPage(index)
    scrollRef.current?.scrollTo({ x: index == 1 ? winWidth : 0, animated: true })
  }, [applyPage, winWidth])

  /* 只落位一个容器。
   * 外屏只有 ScrollView、内屏只有 PagerView，所以用 else 而不是两个都调：
   * 在容器切换的中间态里两个 ref 可能都非空，往正在卸载的 PagerView 上
   * setPage 会触发 ViewPager2 的 requestLayout 循环，主线程会被锁住
   * （实测直接 ANR，进程被杀后表现成「黑屏 + 跳列表页」）。 */
  const winWidthRef = useRef(winWidth)
  winWidthRef.current = winWidth
  const scrollToPage = useCallback((index: number) => {
    const x = index == 1 ? Math.max(winWidthRef.current, 1) : 0
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ x, animated: false })
      return
    }
    /* 内屏必须用 setPageWithoutAnimation。
     * setPage 是带过渡动画的：挂载瞬间从第 0 页滑到第 1 页，而此刻歌词页
     * 内容还没绘制完，滑过去就是一片空白 —— 这就是「第一次展开卡一下空白」。
     * 落位是「直接出现在该到的那一页」，不该有动画。 */
    const pager = pagerRef.current
    if (!pager) return
    if (pager.setPageWithoutAnimation) pager.setPageWithoutAnimation(index == 1 ? 1 : 0)
    else pager.setPage(index == 1 ? 1 : 0)
  }, [])

  /* 换乘进来时直接落位到继承的页。
   *
   * 三条硬约束：
   * 1. 只有「在位实例」能落位。换乘时旧实例还会因为尺寸变化重渲染一两次，
   *    容器随之从 ScrollView 换成 PagerView，它也会想落位 ——
   *    那正是在一个马上要被销毁的容器上瞎滚，既没意义还可能触发 ANR。
   * 2. 这里绝不写 playPageStore。共享页码代表「用户翻到了哪一页」，
   *    只有手势 / 按钮能改。旧实例若在这里 set(0)，就正好把刚继承来的
   *    歌词页冲掉，表现就是「内屏→外屏又回封面页」。
   * 3. 落位要重试：ScrollView 带 pagingEnabled，首次 scrollTo 常打在内容
   *    还没量完的时刻而静默失效（offset 仍是 0），所以要多个时间点重复落。
   */
  const landedKeyRef = useRef('')
  const containerKey = outer ? 'outer' : 'inner'
  useEffect(() => {
    if (!isActive()) return
    if (initialPage != 1) {
      landedKeyRef.current = containerKey
      playPageStore.unlock()
      return
    }
    if (landedKeyRef.current === containerKey) return
    landedKeyRef.current = containerKey
    /* 内屏 PagerView 只要挂上就能落位，两次足够；
     * 外屏 ScrollView 要等内容量完，多试几次才不会静默失败。 */
    const delays = containerKey == 'outer' ? [60, 160, 320, 560] : [40, 200]
    const timers: Array<ReturnType<typeof setTimeout>> = []
    for (const delay of delays) {
      timers.push(setTimeout(() => {
        if (isActive()) scrollToPage(1)
      }, delay))
    }
    timers.push(setTimeout(() => {
      playPageStore.unlock()
    }, 700))
    screenkeepAwake()
    return () => { for (const timer of timers) clearTimeout(timer) }
  }, [containerKey, initialPage, scrollToPage])

  const commitScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // 宽度为 0 时除出来是 Infinity，换算成页码会误判成封面页
    if (winWidth <= 0) return
    // 用滚动位置实时判断落在哪一页：不依赖 momentum 回调，也不依赖定时器
    applyPage(Math.round(e.nativeEvent.contentOffset.x / winWidth))
  }
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // 只有用户手指在拖时才认，布局重排产生的 offset 变化一律忽略
    if (draggingRef.current) commitScroll(e)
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
    // 同上：只认手势拖动产生的翻页，程序化 setPage / 布局重排一律忽略
    if (draggingRef.current) applyPage(nativeEvent.position)
  }
  const onPageScrollStateChanged = (e: NativeSyntheticEvent<{ pageScrollState: string }>) => {
    switch (e.nativeEvent.pageScrollState) {
      // 只有 'dragging' 是人类手指，'settling' 也可能来自重排，不能当依据
      case 'dragging':
        draggingRef.current = true
        break
      case 'idle':
        draggingRef.current = false
        break
    }
  }

  /* 外屏歌词要待在摄像头孔洞之外的安全列里，否则文字会被硬件遮挡。
   * 遮挡在哪一侧由系统 safe inset 决定：竖屏在右，倒转 180° 在左，
   * 所以宽度和水平偏移都取自 getSafeContentSize，不能写死左边。
   * 用 hook 而不是 useMemo(w, h)：倒转 180° 时宽高不变、只有安全边换了左右，
   * 以宽高为依赖不会重算，内容就会压到摄像头上。 */
  const outerSafe = useSafeContentSize()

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
          lineWidth={outer ? outerSafe.width - 28 : undefined}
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
            onScrollBeginDrag={() => { draggingRef.current = true }}
            onScrollEndDrag={commitScroll}
            onMomentumScrollEnd={(e) => {
              commitScroll(e)
              draggingRef.current = false
            }}
          >
            <View style={{ width: winWidth, height: winHeight }} />
            {/* 歌词行由 lineWidth 锁在安全列内，容器仍占满一页保证分页对齐。
                offsetX 把整列推到没有摄像头的那一侧：竖屏遮挡在右（偏移 0），
                倒转 180° 遮挡在左（右移一个遮挡宽度）。 */}
            <View style={{ width: winWidth, height: winHeight, overflow: 'hidden', paddingLeft: outerSafe.offsetX }}>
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
            onPageScrollStateChanged={onPageScrollStateChanged}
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

      {/* 摄像头孔洞：两个贴合的纯黑圆 + 中间的音谱。只在外屏有孔洞时渲染 */}
      {outer ? <CameraHoles active={isPlay} /> : null}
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
