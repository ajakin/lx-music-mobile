import { DeviceEventEmitter } from 'react-native'
import { closeFlipPlayDetail, openFlipPlayDetail } from '@/utils/nativeModules/utils'
import { pop } from '@/navigation/utils'
import commonState from '@/store/common/state'
import { flipStandalone } from './state'
import { playPageStore } from './playPage'

/**
 * 内外屏切换时在「两套播放页」之间换乘。
 *
 * 两套界面的差异只在「系统时钟悬浮层」：
 * - 外屏（合盖 372x428）MIUI 会盖一层时钟/天气，播放页要全屏沉浸就得隐藏它，
 *   而 `miui.supportFlipWatchOverlayGroupView` 是 Activity 级声明、只在启动时读一次，
 *   所以外屏播放页必须跑在独立 Activity（FlipPlayDetailActivity，overlay=false）。
 * - 内屏没有那层悬浮层，用 RNN 页面栈里的常规详情页即可。
 *
 * 所以展开/合盖不能只改尺寸，必须换到对应的那一套界面，
 * 否则会出现「内屏里显示的还是外屏那套窄版播放页」的问题。
 * 原生在两个 Activity 的 onConfigurationChanged 里发 LXScreenFlipped 事件，这里负责接。
 */
let inited = false

export const initScreenFlip = () => {
  if (inited) return
  inited = true
  DeviceEventEmitter.addListener('LXScreenFlipped', (outer: boolean) => {
    void handleFlip(outer)
  })
}

const handleFlip = async(outer: boolean) => {
  // 动态引入，避免启动早期和 navigation 形成循环依赖
  const { navigations } = await import('@/navigation')
  console.log('[LXFLIP] flip -> outer=', outer, 'page=', playPageStore.get())

  if (!outer) {
    // 外屏播放页被展开到内屏：关掉独立 Activity，改用 RNN 的常规详情页
    if (!flipStandalone.isActive) return
    // 把当前停留的页（封面 / 歌词）交给内屏，保证「歌词→歌词、封面→封面」
    playPageStore.markInherit()
    await closeFlipPlayDetail()
    const homeId = commonState.componentIds.home
    if (homeId) navigations.pushPlayDetailScreen(homeId, true, false)
    return
  }

  // 内屏详情页被合到外屏：收掉 RNN 页面，改用外屏专用的独立 Activity
  const detailId = commonState.componentIds.playDetail
  if (!detailId || flipStandalone.isActive) return
  playPageStore.markInherit()
  await pop(detailId)
  await openFlipPlayDetail()
}
