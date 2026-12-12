import { useRef, useImperativeHandle, forwardRef, useState, useEffect } from 'react'
import Modal, { type MusicAddModalType as ModalType, type MusicAddModalProps as ModalProps, type SelectInfo } from './MusicAddModal'

export interface MusicAddModalProps {
  onAdded?: ModalProps['onAdded']
}
export interface MusicAddModalType {
  show: (info: SelectInfo) => void
}

export default forwardRef<MusicAddModalType, MusicAddModalProps>(({ onAdded }, ref) => {
  const musicAddModalRef = useRef<ModalType>(null)
  const [visible, setVisible] = useState(false)
  const pendingRef = useRef<SelectInfo | null>(null)

  useImperativeHandle(ref, () => ({
    show(listInfo) {
      if (visible) {
        musicAddModalRef.current?.show(listInfo)
        return
      }
      // 首次调用：先记下参数并挂载 Modal，等挂载完成（useEffect）再真正展示。
      // 原写法用 requestAnimationFrame 抢挂载，在独立 Activity 的 root view 里
      // 时机不稳定，会静默丢失这次调用（表现就是点了没反应）。
      pendingRef.current = listInfo
      setVisible(true)
    },
  }))

  useEffect(() => {
    if (!visible || !pendingRef.current) return
    const info = pendingRef.current
    pendingRef.current = null
    musicAddModalRef.current?.show(info)
  }, [visible])

  return (
    visible
      ? <Modal ref={musicAddModalRef} onAdded={onAdded} />
      : null
  )
})
