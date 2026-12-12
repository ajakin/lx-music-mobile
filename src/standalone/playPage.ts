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
 */
let currentPage = 0
let shouldInherit = false

export const playPageStore = {
  get: () => currentPage,
  set: (page: number) => {
    currentPage = page == 1 ? 1 : 0
  },
  /** 换乘开始：把当前页留给即将挂载的另一套界面 */
  markInherit: () => {
    shouldInherit = true
  },
  /** 新界面挂载时调用，只有一次生效 */
  consume: (): number | null => {
    if (!shouldInherit) return null
    shouldInherit = false
    return currentPage
  },
}
