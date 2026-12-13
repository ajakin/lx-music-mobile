import { memo, useRef } from 'react'
import { TouchableOpacity, View } from 'react-native'

import { pop } from '@/navigation'
import StatusBar from '@/components/common/StatusBar'
import { Icon } from '@/components/common/Icon'
import { HEADER_HEIGHT as _HEADER_HEIGHT, NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { scaleSizeH } from '@/utils/pixelRatio'
import commonState from '@/store/common/state'
import SettingPopup, { type SettingPopupType } from '../../components/SettingPopup'
import { useStatusbarHeight } from '@/store/common/hook'
import { getSafeContentSize } from '@/utils/windowSizeTools'
import { useWindowSize } from '@/utils/hooks'
import { closeFlipPlayDetail } from '@/utils/nativeModules/utils'
import { flipStandalone } from '@/standalone/state'

export const HEADER_HEIGHT = scaleSizeH(_HEADER_HEIGHT)

const ICON_BTN = 40

const FloatBtn = ({ icon, onPress }: { icon: string, onPress: () => void }) => (
  <TouchableOpacity
    style={{ width: ICON_BTN, height: ICON_BTN, justifyContent: 'center', alignItems: 'center' }}
    activeOpacity={0.6}
    onPress={onPress}
  >
    <Icon name={icon} color="#fff" rawSize={20} />
  </TouchableOpacity>
)

/**
 * 播放页顶部悬浮操作层。
 *
 * 网易云的标题是居中的、没有常驻返回键；这里保留返回与设置两个按钮，
 * 用悬浮方式叠在封面之上，不占布局高度。
 */
export default memo(() => {
  const popupRef = useRef<SettingPopupType>(null)
  const statusBarHeight = useStatusbarHeight()
  const winSize = useWindowSize()
  /* 外层横向范围收在安全列里。
   * 返回键在最左侧，倒转 180° 时摄像头正好在左上，不避让就会被硬件挡住。
   * left 取遮挡侧偏移、right 取遮挡宽度，两种方向都能正确落在安全列内
   * （竖屏：left=0 right=122；倒转：left=122 right=0）。 */
  const safe = getSafeContentSize(winSize.width, winSize.height)

  const back = () => {
    // 外屏播放页跑在独立 Activity 里，RNN 栈里没有它，直接 finish 回主界面
    if (flipStandalone.isActive) {
      void closeFlipPlayDetail()
      return
    }
    void pop(commonState.componentIds.playDetail!)
  }
  const showSetting = () => {
    popupRef.current?.show()
  }

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: safe.offsetX,
        right: safe.edge == 'right' ? safe.inset : 0,
        top: 0,
        paddingTop: statusBarHeight,
      }}
      nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_header}
    >
      <StatusBar />
      <View
        pointerEvents="box-none"
        style={{ height: ICON_BTN, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}
      >
        <FloatBtn icon="chevron-left" onPress={back} />
        <FloatBtn icon="slider" onPress={showSetting} />
      </View>
      <SettingPopup ref={popupRef} direction="vertical" />
    </View>
  )
})
