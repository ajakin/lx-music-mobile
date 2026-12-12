/**
 * 外屏播放页（独立 Activity）的状态标记。
 *
 * 播放页在外屏上跑在一个单独的 Activity 里（FlipPlayDetailActivity），
 * 目的是让 MIUI 的时钟悬浮层只出现在主界面、不出现在播放页。
 * 这带来一个副作用：播放页内部所有依赖 RNN componentId 的导航调用都会失效，
 * 需要用原生 finish 代替。这个标记就是给那些地方做分支判断用的。
 */
let active = false

export const flipStandalone = {
  get isActive() {
    return active
  },
  enter() {
    active = true
  },
  exit() {
    active = false
  },
}
