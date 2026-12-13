import { useEffect, useState } from 'react'
import { DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native'

const { Spectrum } = NativeModules as { Spectrum?: {
  start: (bars: number) => Promise<boolean>
  stop: () => Promise<void>
} }

const EVENT = 'LXSpectrumData'

/**
 * 音频频谱数据源。
 *
 * 原生侧用 Visualizer 绑定到播放器自己的 audioSessionId 取 FFT
 * （Android 10+ 不允许读全局混音，必须绑自家 session），
 * 这里只负责申请权限、开关采集，并把能量值直接推给组件。
 */
let permissionAsked = false

const ensurePermission = async() => {
  if (Platform.OS !== 'android') return false
  try {
    if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) return true
    if (permissionAsked) return false
    permissionAsked = true
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: '开启声谱灯',
        message: '用于让胶囊里的声谱灯跟随音乐真实跳动。只读取播放中的音频波形，不会录制或保存任何声音。',
        buttonPositive: '允许',
        buttonNegative: '不用了',
      },
    )
    return result === PermissionsAndroid.RESULTS.GRANTED
  } catch {
    return false
  }
}

/**
 * 返回 bars 个 0..1 的实时能量值。
 *
 * 拿不到真实数据（无权限、播放器未分配 session）时返回空数组，
 * 调用方自行回落到模拟律动。
 *
 * 注意：这里刻意用「原生事件直接 setState」，不用 setInterval 做缓动——
 * 在独立 Activity 的 root view 里计时器不保证被调度，实测会导致画面完全静止。
 */
export const useSpectrum = (bars: number, active: boolean) => {
  const [values, setValues] = useState<number[]>([])

  useEffect(() => {
    if (!active || !Spectrum) {
      setValues([])
      return
    }
    let alive = true
    let last = ''

    const sub = DeviceEventEmitter.addListener(EVENT, (data: number[]) => {
      if (!Array.isArray(data) || !data.length) return
      // 原生 10Hz 推送，做一个轻量的重采样 + 平滑
      const out = new Array(bars)
      for (let i = 0; i < bars; i++) {
        const idx = Math.round(i * (data.length - 1) / Math.max(bars - 1, 1))
        out[i] = data[idx] ?? 0
      }
      const key = out.map(v => Math.round(v * 40)).join(',')
      if (key === last) return
      last = key
      setValues(out)
    })

    void (async() => {
      const granted = await ensurePermission()
      if (!alive || !granted) return
      // 播放器刚启动时 audioSessionId 还没分配，原生会返回 false，重试到拿到为止
      for (let i = 0; i < 40 && alive; i++) {
        let ok = false
        try {
          ok = await Spectrum.start(bars)
        } catch {
          ok = false
        }
        if (ok) return
        await new Promise(resolve => setTimeout(resolve, 250))
      }
    })()

    return () => {
      alive = false
      sub.remove()
      setValues([])
      if (Spectrum) void Spectrum.stop().catch(() => {})
    }
  }, [active, bars])

  return values
}
