import { memo, useMemo, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { useI18n } from '@/lang'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'
import { useTheme } from '@/store/theme/hook'
import { Icon } from '@/components/common/Icon'
import { confirmDialog, createStyle, exitApp as backHome } from '@/utils/tools'
import { NAV_MENUS } from '@/config/constant'
import type { InitState } from '@/store/common/state'
// import { navigations } from '@/navigation'
// import commonState from '@/store/common/state'
import { exitApp, setNavActiveId } from '@/core/common'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'

const styles = createStyle({
  container: {
    flex: 1,
    // alignItems: 'center',
    // justifyContent: 'center',
    // padding: 10,
  },
  header: {
    paddingTop: 40,
    paddingBottom: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerText: {
    textAlign: 'center',
    marginLeft: 16,
  },
  menus: {
    flex: 1,
  },
  list: {
    paddingTop: 10,
    paddingBottom: 10,
  },
  menuItem: {
    flexDirection: 'row',
    paddingTop: 13,
    paddingBottom: 13,
    paddingLeft: 25,
    paddingRight: 25,
    alignItems: 'center',
    // backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  iconContent: {
    width: 24,
    alignItems: 'center',
  },
  text: {
    paddingLeft: 20,
    // fontWeight: '500',
  },
})

const Header = ({ width }: { width: number }) => {
  const theme = useTheme()
  const statusBarHeight = useStatusbarHeight()
  /* 抽屉宽度随屏幕变：内屏上限 300dp，外屏只有约 175dp（内容宽的 70%）。
   * logo 与外屏文字原来都写死 28，窄抽屉里会把标题撑满一整行，看着特别大。
   * 按设计基准 300dp 等比缩放，下限 0.68（约 19）保证还能看清。
   * 上下留白一起缩，否则外屏 428dp 的高度里 header 会占掉三成。 */
  const scale = Math.min(Math.max(width / 300, 0.68), 1)
  const logoSize = Math.round(28 * scale)
  const metrics = useMemo(() => ({
    paddingTop: Math.round(40 * scale),
    paddingBottom: Math.round(50 * scale),
    gap: Math.round(16 * scale),
  }), [scale])

  return (
    <View style={{ paddingTop: statusBarHeight, backgroundColor: theme['c-primary-light-700-alpha-500'] }}>
      <View style={{ ...styles.header, paddingTop: metrics.paddingTop, paddingBottom: metrics.paddingBottom }}>
        <Icon name="logo" color={theme['c-primary-dark-100-alpha-300']} size={logoSize} />
        <Text style={{ ...styles.headerText, marginLeft: metrics.gap }} size={logoSize} color={theme['c-primary-dark-100-alpha-300']}>LX Music</Text>
      </View>
    </View>
  )
}

type IdType = InitState['navActiveId'] | 'nav_exit' | 'back_home'

const MenuItem = ({ id, icon, onPress }: {
  id: IdType
  icon: string
  onPress: (id: IdType) => void
}) => {
  const t = useI18n()
  const activeId = useNavActiveId()
  const theme = useTheme()

  return activeId == id
    ? <View style={styles.menuItem}>
        <View style={styles.iconContent}>
          <Icon name={icon} size={20} color={theme['c-primary-font-active']} />
        </View>
        <Text style={styles.text} color={theme['c-primary-font']}>{t(id)}</Text>
      </View>
    : <TouchableOpacity style={styles.menuItem} onPress={() => { onPress(id) }}>
        <View style={styles.iconContent}>
          <Icon name={icon} size={20} color={theme['c-font-label']} />
        </View>
        <Text style={styles.text}>{t(id)}</Text>
      </TouchableOpacity>
}

export default memo(() => {
  const theme = useTheme()
  // console.log('render drawer nav')
  const showBackBtn = useSettingValue('common.showBackBtn')
  const showExitBtn = useSettingValue('common.showExitBtn')
  /* 抽屉实际宽度由 DrawerLayoutAndroid 决定（内容宽的 70%，上限 300dp），
   * JS 侧拿不到，用根容器 onLayout 量出来喂给 Header 做等比缩放。 */
  const [drawerWidth, setDrawerWidth] = useState(0)

  const handlePress = (id: IdType) => {
    switch (id) {
      case 'nav_exit':
        void confirmDialog({
          message: global.i18n.t('exit_app_tip'),
          confirmButtonText: global.i18n.t('list_remove_tip_button'),
        }).then(isExit => {
          if (!isExit) return
          exitApp('Exit Btn')
        })
        return
      case 'back_home':
        backHome()
        return
    }

    global.app_event.changeMenuVisible(false)
    setNavActiveId(id)
  }


  return (
    <View
      style={{ ...styles.container, backgroundColor: theme['c-content-background'] }}
      onLayout={(e) => {
        const width = e.nativeEvent.layout.width
        if (width > 0 && width !== drawerWidth) setDrawerWidth(width)
      }}
    >
      <Header width={drawerWidth || 300} />
      <ScrollView style={styles.menus}>
        <View style={styles.list}>
          {NAV_MENUS.map(menu => <MenuItem key={menu.id} id={menu.id} icon={menu.icon} onPress={handlePress} />)}
        </View>
      </ScrollView>

      {
        showBackBtn ? <MenuItem id="back_home" icon="home" onPress={handlePress} /> : null
      }
      {
        showExitBtn ? <MenuItem id="nav_exit" icon="exit2" onPress={handlePress} /> : null
      }
    </View>
  )
})

