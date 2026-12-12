import { memo, useMemo } from 'react'
import { View } from 'react-native'
import { useKeyboard, useWindowSize } from '@/utils/hooks'

import Pic from './components/Pic'
import Title from './components/Title'
import PlayInfo from './components/PlayInfo'
import ControlBtn from './components/ControlBtn'
import CompactBar from './components/CompactBar'
import { createStyle } from '@/utils/tools'
import { getSafeContentSize } from '@/utils/windowSizeTools'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'


export default memo(({ isHome = false }: { isHome?: boolean }) => {
  const { keyboardShown } = useKeyboard()
  const theme = useTheme()
  const autoHidePlayBar = useSettingValue('common.autoHidePlayBar')
  const winSize = useWindowSize()

  /* 折叠屏外屏安全宽只有约 249dp，横排塞不下「封面 + 标题 + 歌词 + 时间 + 三个按钮」，
   * 字号一大就会互相压住，所以窄屏整体换成 CompactBar（两行卡片）。 */
  const compact = getSafeContentSize(winSize.width, winSize.height).width < 300

  const playerComponent = useMemo(() => (
    <View style={{ ...styles.container, backgroundColor: theme['c-content-background'] }}>
      <Pic isHome={isHome} />
      <View style={styles.center}>
        <Title isHome={isHome} />
        <PlayInfo isHome={isHome} />
      </View>
      <View style={styles.right}>
        <ControlBtn />
      </View>
    </View>
  ), [theme, isHome])

  if (autoHidePlayBar && keyboardShown) return null

  return compact ? <CompactBar isHome={isHome} /> : playerComponent
})


const styles = createStyle({
  container: {
    width: '100%',
    paddingVertical: 5,
    paddingLeft: 5,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 10,
  },
  center: {
    flexDirection: 'column',
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 5,
    height: '100%',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 0,
    paddingLeft: 5,
    paddingRight: 5,
  },
})
