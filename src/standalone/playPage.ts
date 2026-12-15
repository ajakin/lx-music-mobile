/**
 * 内外屏两套播放页共享的「当前是第几页」。
 *
 * 外屏播放页（独立 Activity）和内屏播放页（RNN 页面）是两个互不相识的
 * React root，样式重置、尺寸刷新都和对方无关，唯一的共享点是这个模块级状态。
 *
 * 换乘时（展开 / 合盖）由 screenFlip 调 markInherit() 冻结写入，新挂载的
 * 那个界面 consume() 拿到上一套界面停留的页，于是「歌词页 → 歌词页、
 * 封面页 → 封面页」才对得上。
 *
 * 为什么不需要一次性的 inherit 标记：
 * 换乘时尺寸变化会让 PageContent 的 key 变化（key 是宽高组合），旧屏幕自己
 * 先重挂载出一个新播放页实例，如果把继承值当成一次性标记，就会被这个马上
 * 要销毁的实例提前取走，真正切过去的新屏幕只能读到 0 → 落回封面页。
 * 现在「当前页」本来就只在用户翻页时写入，显式从列表打开播放页时
 * pushPlayDetailScreen 会先 set(0)，所以直接读当前页即可。
 *
 * 为什么还要 freeze：
 * 换乘那一瞬间窗口尺寸会变（372x428 ↔ 376x896），两套界面的滚动容器都会
 * 重新布局并回调一次「当前页」：
 * - 外屏 ScrollView 的 contentOffset 被归 0，用新的 winWidth 一除还是 0
 * - 内屏 PagerView 重排后回调 onPageSelected(0)
 * 这两个 0 都发生在 markInherit() 之后、新界面落位之前，
 * 会把刚留出去的页码覆盖成封面页，表现就是「歌词页换乘过去变详情页」。
 * 所以换乘一开始就冻结写入，等新界面落位完成再解冻。
 */
let currentPage = 0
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
  /** 换乘开始：保留当前页并挡住过程中的尺寸抖动写入 */
  markInherit: () => {
    frozen = true
    if (unfreezeTimer != null) clearTimeout(unfreezeTimer)
    unfreezeTimer = setTimeout(unfreeze, UNFREEZE_TIMEOUT)
  },
  /** 新界面挂载时读取要落位的页。换乘期间可能有旧屏幕的临时重挂载，不能写成一次性的 */
  consume: (): number => currentPage,
  /** 新界面落位完成后解冻，之后恢复正常的页码同步 */
  unlock: unfreeze,
}
