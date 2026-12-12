import { useImperativeHandle, forwardRef, useMemo, useRef } from 'react'
import { View, TouchableHighlight } from 'react-native'

import Modal, { type ModalType } from './Modal'
import { Icon } from '@/components/common/Icon'
import { useKeyboard, useWindowSize } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { getSafeContentSize } from '@/utils/windowSizeTools'
import Text from './Text'
import { scaleSizeH } from '@/utils/pixelRatio'

const HEADER_HEIGHT = 20
const styles = createStyle({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalView: {
    // 实际宽高在渲染时按内容安全区动态计算，见组件内 box
    borderRadius: 4,
    elevation: 3,
  },
  header: {
    flexGrow: 0,
    flexShrink: 0,
    flexDirection: 'row',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    height: HEADER_HEIGHT,
  },
  title: {
    paddingLeft: 5,
    paddingRight: 25,
    lineHeight: HEADER_HEIGHT,
  },
  closeBtn: {
    position: 'absolute',
    right: 0,
    borderTopRightRadius: 4,
    flexGrow: 0,
    flexShrink: 0,
    height: HEADER_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
})

export interface DialogProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: string
  children: React.ReactNode | React.ReactNode[]
  height?: number | `${number}%`
}

export interface DialogType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<DialogType, DialogProps>(({
  onHide,
  keyHide = true,
  bgHide = true,
  closeBtn = true,
  title = '',
  children,
  height,
}: DialogProps, ref) => {
  const theme = useTheme()
  const { keyboardShown, keyboardHeight } = useKeyboard()
  const modalRef = useRef<ModalType>(null)
  const winSize = useWindowSize()

  /* 弹窗宽度必须按「内容安全区」算，不能按整屏算。
   * 外屏右侧有 122dp 摄像头禁区，用 90% 屏宽会把弹窗右半边压到禁区里被物理遮挡，
   * 放大字体后更明显（按钮文字变长，溢出更严重）。
   * 标题栏高度同理：固定 20dp 装不下放大后的标题，会被裁成半行。 */
  const box = useMemo(() => {
    const safe = getSafeContentSize(winSize.width, winSize.height)
    const maxW = Math.max(Math.round(safe.width * 0.92), 1)
    return {
      maxWidth: maxW,
      minWidth: Math.min(Math.round(safe.width * 0.6), maxW),
      maxHeight: Math.round(winSize.height * 0.78),
      headerHeight: scaleSizeH(HEADER_HEIGHT),
    }
  }, [winSize.width, winSize.height])

  useImperativeHandle(ref, () => ({
    setVisible(visible: boolean) {
      modalRef.current?.setVisible(visible)
    },
  }))

  const closeBtnComponent = useMemo(() => {
    return closeBtn
      ? <TouchableHighlight style={{ ...styles.closeBtn, width: box.headerHeight, height: box.headerHeight }} underlayColor={theme['c-primary-dark-200-alpha-600']} onPress={() => modalRef.current?.setVisible(false)}>
          <Icon name="close" color={theme['c-primary-dark-500-alpha-500']} size={10} />
        </TouchableHighlight>
      : null
  }, [box.headerHeight, closeBtn, theme])

  return (
    <Modal onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor="rgba(50,50,50,.3)" ref={modalRef}>
      <View style={{ ...styles.centeredView, paddingBottom: keyboardShown ? keyboardHeight : 0 }}>
        <View style={[
          styles.modalView,
          { maxWidth: box.maxWidth, minWidth: box.minWidth, maxHeight: box.maxHeight, height, backgroundColor: theme['c-content-background'] },
        ]} onStartShouldSetResponder={() => true}>
          <View style={{ ...styles.header, height: box.headerHeight, backgroundColor: theme['c-primary-light-100-alpha-100'] }}>
            <Text style={{ ...styles.title, lineHeight: box.headerHeight, paddingRight: box.headerHeight + 5 }} size={13} color={theme['c-primary-light-1000']} numberOfLines={1}>{title}</Text>
            {closeBtnComponent}
          </View>
          {children}
        </View>
      </View>
    </Modal>
  )
})
