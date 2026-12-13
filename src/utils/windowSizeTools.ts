import { Dimensions, StatusBar } from 'react-native'
import { getWindowSize as getWindowSizeRaw } from './nativeModules/utils'
// import { log } from './log'

export type SizeHandler = (size: { width: number, height: number }) => void
export const getWindowSize = async() => {
  return getWindowSizeRaw().then((size) => {
    const scale = Dimensions.get('window').scale
    size.width = size.width / scale
    size.height = size.height / scale
    return size
  })
}

/**
 * 折叠屏外屏（MIX Flip 2）的尺寸模型。
 *
 * 物理 1208x1392，520dpi / density 3.25，即 372x428dp。
 * 打开 miui.supportFlipFullScreen=0 后窗口铺满整屏，但屏幕右下角有摄像头模组，
 * 系统 DisplayCutout 给出的安全边距是 right=398px（约 122dp）。
 *
 * 因此同时维护两种尺寸：
 * - size / fullSize：整屏 372x428dp，用于铺背景、氛围光
 * - insets：摄像头遮挡边距，getSafeContentSize() 给出内容安全宽度（约 250dp）
 */
export interface ScreenInsets {
  top: number
  right: number
  bottom: number
  left: number
}

/** 摄像头孔洞矩形（dp，屏幕坐标系）。保留是为了需要精确避让时能拿到孔洞位置。 */
export interface CameraRect {
  left: number
  top: number
  right: number
  bottom: number
}

// 判定为外屏的条件：短边 >= 320dp（正常手机最小宽度）且长边明显偏短
const OUTER_SCREEN_MAX_HEIGHT_DP = 500

/** 判定是否为折叠屏外屏（例如 MIX Flip 2 合盖后的 372x428dp） */
export const isOuterFullScreen = (width: number, height: number) => {
  const short = Math.min(width, height)
  const long = Math.max(width, height)
  return short >= 320 && long <= OUTER_SCREEN_MAX_HEIGHT_DP
}

/**
 * 返回当前屏幕可安全排布内容的区域（dp）。
 *
 * 外屏全屏时一侧是摄像头模组，内容压上去会被物理遮挡，这里扣掉那一侧。
 * 普通页面用它做布局；播放详情页可以让背景铺满整屏，只在排版时避让。
 *
 * 遮挡在哪一侧由系统给的 safe inset 决定，不能写死右边：
 * - 竖屏（rotation=0）孔洞在右下 → safeInsetRight=122dp
 * - 倒转 180°（rotation=2）孔洞转到左上 → safeInsetLeft=122dp
 * 所以 amount 取左右两者中较大的那个，edge 指出是哪一侧，
 * 调用方用 edge 决定内容靠哪边对齐（用 offsetX）。
 */
export interface SafeContentSize {
  /** 可用内容宽度（已扣掉摄像头遮挡） */
  width: number
  height: number
  /** 内容区相对于整屏左边缘的偏移。避让左侧时为遮挡宽度，否则为 0 */
  offsetX: number
  /** 遮挡所在侧；没有遮挡时为 null */
  edge: 'left' | 'right' | null
  /** 遮挡宽度（dp），无遮挡为 0 */
  inset: number
}

export const getSafeContentSize = (width: number, height: number): SafeContentSize => {
  const { left, right } = windowSizeTools.insets
  if (!isOuterFullScreen(width, height) || (left <= 0 && right <= 0)) {
    return { width, height, offsetX: 0, edge: null, inset: 0 }
  }
  // 同一时刻只可能有一侧有孔洞；万一两侧都有，按较宽的那侧避让
  const edge: 'left' | 'right' = left >= right ? 'left' : 'right'
  const inset = Math.max(left, right)
  return {
    width: Math.max(width - inset, 1),
    height,
    offsetX: edge == 'left' ? inset : 0,
    edge,
    inset,
  }
}

/** 兼容旧调用：只要宽度和右侧遮挡（垂直外屏的常见情况） */
export const getSafeWidth = (width: number, height: number) => {
  const safe = getSafeContentSize(width, height)
  return { width: safe.width, height: safe.height, insetRight: safe.inset }
}

const emptyInsets: ScreenInsets = { top: 0, right: 0, bottom: 0, left: 0 }
const emptyCamera: CameraRect = { left: 0, top: 0, right: 0, bottom: 0 }
const noopListeners: SizeHandler[] = []

export const sameRect = (a: CameraRect, b: CameraRect) =>
  a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom

export const windowSizeTools = {
  size: {
    width: 0,
    height: 0,
  },
  fullSize: {
    width: 0,
    height: 0,
  },
  insets: emptyInsets,
  camera: emptyCamera,
  /** 全部非空孔洞矩形（dp，屏幕坐标系）。外屏是两个镜头孔。 */
  camRects: [] as CameraRect[],
  /** 屏幕旋转方向：0/1/2/3 = 0°/90°/180°/270° */
  rotation: 0,
  version: 0,
  listeners: noopListeners,
  getSize() {
    return this.size
  },
  getFullSize() {
    return this.fullSize
  },
  getInsets() {
    return this.insets
  },
  getCamera() {
    return this.camera
  },
  getCamRects() {
    return this.camRects
  },
  getRotation() {
    return this.rotation
  },
  getVersion() {
    return this.version
  },
  onSizeChanged(handler: SizeHandler) {
    this.listeners.push(handler)

    return () => {
      this.listeners.splice(this.listeners.indexOf(handler), 1)
    }
  },
  async init() {
    const size = await getWindowSize()
    // log.info('win size', size)
    if (size.width) {
      this.size = size
      this.fullSize = { ...size }
    } else {
      const window = Dimensions.get('window')
      // log.info('Dimensions window size', window)
      this.size = {
        width: Math.round(window.width),
        height: Math.round(window.height) + (StatusBar.currentHeight ?? 0),
      }
      this.fullSize = { ...this.size }
    }
    this.version++
    // console.log('init windowSizeTools')
    return size
  },
  setWindowSize(
    width: number,
    height: number,
    full?: { width: number, height: number },
    insets?: ScreenInsets,
    camera?: CameraRect,
    camRects?: CameraRect[],
    rotation?: number,
  ) {
    this.size = {
      width: Math.round(width),
      height: Math.round(height),
    }
    this.fullSize = full
      ? { width: Math.round(full.width), height: Math.round(full.height) }
      : { ...this.size }
    if (insets) this.insets = insets
    if (camera) {
      this.camera = {
        left: Math.round(camera.left),
        top: Math.round(camera.top),
        right: Math.round(camera.right),
        bottom: Math.round(camera.bottom),
      }
    }
    if (camRects) {
      this.camRects = camRects.map(rect => ({
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
      }))
    }
    if (rotation != null) this.rotation = rotation
    this.version++
    for (const handler of this.listeners) handler(this.size)
  },
}
