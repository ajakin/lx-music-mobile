/**
 * 内外屏两套播放页共享的「当前是第几页」。
 *
 * 外屏播放页（独立 Activity）和内屏播放页（RNN 页面）是两个互不相识的
 * React root，样式重置、尺寸刷新都和对方无关，唯一的共享点是这个模块级状态。
 *
 * 换乘时（展开 / 合盖）由 screenFlip 调 markInherit() 打上标记，
 * 新挂载的那个界面 consume() 一次拿到上一套界面停留的页，于是
 * 「歌词页 → 歌词页、封面页 → 封面页」才对得上。
 *
 * 为什么需要 inherit 标记而不是无脑读 get()：
 * 从列表直接点进播放页时应该从封面开始，不能继承上次可能停在歌词页的残留。
 *
 * 为什么还要 freeze：
 * 换乘那一瞬间窗口尺寸会变（372x428 ↔ 376x896），两套界面的滚动容器都会
 * 重新布局并回调一次「当前页」：
 * - 外屏 ScrollView 的 contentOffset 被归 0，用新的 winWidth 一除还是 0
 * - 内屏 PagerView 重排后回调 onPageSelected(0)
 * 这两个 0 都发生在 markInherit() 之后、新界面 consume() 之前，
 * 会把刚留出去的页码覆盖成封面页，表现就是「歌词页换乘过去变详情页」。
 * 所以换乘一开始就冻结写入，等新界面落位完成再解冻。
 */
let currentPage = 0
let shouldInherit = false
let frozen = false
let unfreezeTimer: ReturnType<typeof setTimeout> | null = null

/** 兜底解冻：落位回调万一没跑到，不能让页面同步永久失效 */
const UNFREEZE_TIMEOUT = 1500

const unfreeze = () => {
  frozen = false
  if (unfreezeTimer != null) {
    clearTimeout(unfreezeTimer)
    unfreezeTimer = null
  }
}

export const playPageStore = {
  get: () => currentPage,
  set: (page: number) => {
    // 换乘窗口内的尺寸抖动不能改写要继承的页码
    if (frozen) return
    currentPage = page == 1 ? 1 : 0
  },
  /** 换乘开始：把当前页留给即将挂载的另一套界面，并挡住过程中的抖动 */
  markInherit: () => {
    shouldInherit = true
    frozen = true
    if (unfreezeTimer != null) clearTimeout(unfreezeTimer)
    unfreezeTimer = setTimeout(unfreeze, UNFREEZE_TIMEOUT)
  },
  /** 新界面挂载时调用，只有一次生效 */
  consume: (): number | null => {
    if (!shouldInherit) return null
    shouldInherit = false
    return currentPage
  },
  /** 新界面落位完成后解冻，之后恢复正常的页码同步 */
  unlock: unfreeze,
}
