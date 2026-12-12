import { useEffect } from 'react'
import { AppRegistry } from 'react-native'

import PlayDetail from '@/screens/PlayDetail'
import { setComponentId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'
import { flipStandalone } from './state'

/**
 * 原生 FlipPlayDetailActivity 挂载的模块名，必须与 Java 侧一致。
 */
export const FLIP_PLAY_DETAIL_MODULE = 'LXFlipPlayDetail'

/**
 * 独立 Activity 里的播放页。
 *
 * 复用主界面已经跑起来的 JS context（同一个 ReactInstanceManager），
 * 所以 store、播放器状态、封面主色缓存全都直接可用，不用重新初始化。
 * componentId 是伪造的：RNN 里并不存在这个 screen，只用来满足内部
 * setComponentId / useNavigationComponentDidAppear 的取值。
 */
const COMPONENT_ID = '__flip_play_detail__'

const FlipPlayDetailRoot = () => {
  useEffect(() => {
    flipStandalone.enter()
    setComponentId(COMPONENT_IDS.playDetail, COMPONENT_ID)
    return () => {
      flipStandalone.exit()
    }
  }, [])

  return <PlayDetail componentId={COMPONENT_ID} />
}

AppRegistry.registerComponent(FLIP_PLAY_DETAIL_MODULE, () => FlipPlayDetailRoot)
