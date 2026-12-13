import { AppState, NativeEventEmitter, NativeModules } from 'react-native'

const { UtilsModule } = NativeModules

export const exitApp = UtilsModule.exitApp

export const getSupportedAbis = UtilsModule.getSupportedAbis

export const installApk = (filePath: string, fileProviderAuthority: string) => UtilsModule.installApk(filePath, fileProviderAuthority)


export const screenkeepAwake = () => {
  if (global.lx.isScreenKeepAwake) return
  global.lx.isScreenKeepAwake = true
  UtilsModule.screenkeepAwake()
}
export const screenUnkeepAwake = () => {
  // console.log('screenUnkeepAwake')
  if (!global.lx.isScreenKeepAwake) return
  global.lx.isScreenKeepAwake = false
  UtilsModule.screenUnkeepAwake()
}

export const getWIFIIPV4Address = UtilsModule.getWIFIIPV4Address as () => Promise<string>

export const getDeviceName = async(): Promise<string> => {
  return UtilsModule.getDeviceName().then((deviceName: string) => deviceName || 'Unknown')
}

export const isNotificationsEnabled = UtilsModule.isNotificationsEnabled as () => Promise<boolean>

export const requestNotificationPermission = async() => new Promise<boolean>((resolve) => {
  let subscription = AppState.addEventListener('change', (state) => {
    if (state != 'active') return
    subscription.remove()
    setTimeout(() => {
      void isNotificationsEnabled().then(resolve)
    }, 1000)
  })
  UtilsModule.openNotificationPermissionActivity().then((result: boolean) => {
    if (result) return
    subscription.remove()
    resolve(false)
  })
})

export const shareText = async(shareTitle: string, title: string, text: string): Promise<void> => {
  UtilsModule.shareText(shareTitle, title, text)
}

export const getSystemLocales = async(): Promise<string> => {
  return UtilsModule.getSystemLocales()
}

export const onScreenStateChange = (handler: (state: 'ON' | 'OFF') => void): () => void => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UtilsModule)
  const eventListener = eventEmitter.addListener('screen-state', event => {
    handler(event.state as 'ON' | 'OFF')
  })

  return () => {
    eventListener.remove()
  }
}

export const getWindowSize = async(): Promise<{ width: number, height: number }> => {
  return UtilsModule.getWindowSize()
}

/**
 * 在外屏打开独立的播放详情页 Activity。
 *
 * 为什么不用 RNN 的 push：播放页需要隐藏 MIUI 的系统时钟悬浮层，
 * 而这个开关是 Activity 级声明、只在启动时读一次，运行时改不了。
 * 独立 Activity 才能做到「列表页有钟、播放页无钟」。
 */
export const openFlipPlayDetail = async(): Promise<boolean> => {
  try {
    return await UtilsModule.openFlipPlayDetail()
  } catch (err) {
    console.log('[LX] openFlipPlayDetail failed', err)
    return false
  }
}

/** 关闭独立播放页 Activity，回到带时钟的主界面 */
export const closeFlipPlayDetail = async(): Promise<boolean> => {
  try {
    return await UtilsModule.closeFlipPlayDetail()
  } catch (err) {
    console.log('[LX] closeFlipPlayDetail failed', err)
    return false
  }
}

/**
 * 返回窗口真实绘制尺寸（像素）。
 *
 * 折叠屏外屏全屏时系统给窗口 1208x1392，但 App 可用区(mAppBounds)仍是贴边的 810，
 * React Native 的 Dimensions 因此只拿到 249dp。用这个接口拿实际宽高做布局。
 */
/** 一个摄像头孔洞的矩形（px，屏幕坐标系） */
export interface CamRect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export const getRealWindowSize = async(): Promise<{
  width: number
  height: number
  displayWidth: number
  displayHeight: number
  density: number
  cutoutLeft: number
  cutoutTop: number
  cutoutRight: number
  cutoutBottom: number
  /** 第一个孔洞矩形（px，屏幕坐标系），兼容旧字段 */
  camLeft: number
  camTop: number
  camRight: number
  camBottom: number
  /** 全部非空孔洞矩形，外屏通常是两个镜头孔（也可能是系统合并后的一个外包框） */
  camRects: CamRect[]
  /** 屏幕旋转方向：0/1/2/3 = 0°/90°/180°/270° */
  rotation: number
  statusBarInset: number
} | null> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return
    return await UtilsModule.getRealWindowSize()
  } catch (err) {
    console.log('[LX] getRealWindowSize failed', err)
    return null
  }
}

export const onWindowSizeChange = (handler: (size: { width: number, height: number }) => void): () => void => {
  UtilsModule.listenWindowSizeChanged()
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UtilsModule)
  const eventListener = eventEmitter.addListener('screen-size-changed', event => {
    handler(event as { width: number, height: number })
  })

  return () => {
    eventListener.remove()
  }
}

export const isIgnoringBatteryOptimization = async(): Promise<boolean> => {
  return UtilsModule.isIgnoringBatteryOptimization()
}

export const requestIgnoreBatteryOptimization = async() => new Promise<boolean>((resolve) => {
  let subscription = AppState.addEventListener('change', (state) => {
    if (state != 'active') return
    subscription.remove()
    setTimeout(() => {
      void isIgnoringBatteryOptimization().then(resolve)
    }, 1000)
  })
  UtilsModule.requestIgnoreBatteryOptimization().then((result: boolean) => {
    if (result) return
    subscription.remove()
    resolve(false)
  })
})
