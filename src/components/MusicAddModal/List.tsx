import { useMemo, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import Text from '@/components/common/Text'
import { useMyList } from '@/store/list/hook'
import ListItem, { styles as listStyles } from './ListItem'
import CreateUserList from './CreateUserList'
import { useWindowSize } from '@/utils/hooks'
import { getSafeContentSize } from '@/utils/windowSizeTools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import { scaleSizeW } from '@/utils/pixelRatio'

const styles = createStyle({
  list: {
    paddingLeft: 15,
    paddingRight: 2,
    paddingBottom: 5,
    flexDirection: 'row',
    flexWrap: 'wrap',
    // backgroundColor: 'rgba(0,0,0,0.2)'
    // justifyContent: 'center',
  },
})


const EditListItem = ({ itemWidth }: {
  itemWidth: number
}) => {
  const [isEdit, setEdit] = useState(false)
  const theme = useTheme()
  const t = useI18n()

  return (
    <View style={{ ...listStyles.listItem, width: itemWidth }}>
      <TouchableOpacity
        style={{ ...listStyles.button, borderColor: theme['c-primary-light-200-alpha-700'], borderStyle: 'dashed' }}
        onPress={() => { setEdit(true) }}
      >
        <Text style={{ opacity: isEdit ? 0 : 1 }} numberOfLines={1} size={14} color={theme['c-button-font']}>{t('list_create')}</Text>
      </TouchableOpacity>
      {
        isEdit
          ? <CreateUserList isEdit={isEdit} onHide={() => { setEdit(false) }} />
          : null
      }
    </View>
  )
}

export default ({ musicInfo, onPress }: {
  musicInfo: LX.Music.MusicInfo
  onPress: (listInfo: LX.List.MyListInfo) => void
}) => {
  const windowSize = useWindowSize()
  const allList = useMyList()
  const itemWidth = useMemo(() => {
    // 按内容安全区（外屏要扣掉摄像头禁区）算，不能直接用整屏宽度，
    // 否则按钮会溢出到禁区下面被物理遮挡。
    const safe = getSafeContentSize(windowSize.width, windowSize.height)
    // 与 Dialog 的 maxWidth（92%）保持一致，留一点余量给弹窗内边距
    let w = Math.floor(safe.width * 0.92 - (styles.list.paddingLeft + styles.list.paddingRight))
    let n = Math.floor(w / scaleSizeW(150))
    if (n > 10) n = 10
    if (n < 1) n = 1
    return Math.floor((w - 1) / n)
  }, [windowSize])

  return (
    // flexShrink 必须给，否则字体放大后列表总高超过 Dialog 的 maxHeight 时，
    // 末尾的「新建列表」按钮会被直接裁掉且无法滚动出来。
    <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
      <View style={styles.list} onStartShouldSetResponder={() => true}>
        { allList.map(info => <ListItem key={info.id} listInfo={info} musicInfo={musicInfo} onPress={onPress} width={itemWidth} />) }
        <EditListItem itemWidth={itemWidth} />
      </View>
    </ScrollView>
  )
}
