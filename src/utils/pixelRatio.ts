/**
 * Created by qianxin on 17/6/1.
 * 屏幕工具类
 * ui设计基准,iphone 6
 * width:375
 * height:667
 */
import { Dimensions, PixelRatio } from 'react-native'
import { windowSizeTools } from './windowSizeTools'

// 高保真的宽度和高度
const designWidth = 375.0
const designHeight = 667.0
// 折叠屏外屏这类窄屏，按 375 基准等比缩小会把 15sp 压到 9dp，字太小太细。
// 给逻辑缩放设一个下限，保证文字与控件仍有足够可读性。
const minScaleDp = 0.88

let cachedWidth = -1
let cachedHeight = -1
let cachedPixelRatio = -1
let cachedFontScale = -1

let screenW = 375.0
let screenH = 667.0
let fontScale = 1
let pixelRatio = 1
let screenPxW = 375.0
let screenPxH = 667.0
let scale = 1

function syncMetrics() {
  const rawSize = windowSizeTools.getSize()
  const win = rawSize.width && rawSize.height ? rawSize : Dimensions.get('window')
  const pr = PixelRatio.get()
  const fs = PixelRatio.getFontScale()
  if (
    win.width === cachedWidth &&
    win.height === cachedHeight &&
    pr === cachedPixelRatio &&
    fs === cachedFontScale
  ) {
    return
  }
  cachedWidth = win.width
  cachedHeight = win.height
  cachedPixelRatio = pr
  cachedFontScale = fs

  screenW = win.width
  screenH = win.height
  if (screenW > screenH) {
    const temp = screenW
    screenW = screenH
    screenH = temp
  }
  fontScale = fs
  pixelRatio = pr
  screenPxW = PixelRatio.getPixelSizeForLayoutSize(screenW)
  screenPxH = PixelRatio.getPixelSizeForLayoutSize(screenH)

  const scaleW = screenPxW / designWidth
  const scaleH = screenPxH / designHeight
  const rawDp = Math.min(scaleW, scaleH, 3.1) / pixelRatio
  scale = Math.max(rawDp, minScaleDp) * pixelRatio
  if (__DEV__) console.log('[LX] syncMetrics', win.width, win.height, 'pr', pr, 'scaleDp', (scale / pixelRatio).toFixed(3))
}

/**
 * 设置text
 * @param size  px
 * @returns dp
 */
export function getTextSize(size: number) {
  syncMetrics()
  let scaleWidth = screenW / designWidth
  let scaleHeight = screenH / designHeight
  // 与 scaleSizeH/W 保持同一下限，避免窄屏上字号比控件还小
  let textScale = Math.max(Math.min(scaleWidth, scaleHeight, 1.3), minScaleDp)
  size = Math.floor(size * textScale / fontScale)
  return size
}
export function setSpText(size: number) {
  return getTextSize(size) * global.lx.fontSize
}

/**
 * 设置高度
 * @param size  px
 * @returns dp
 */
export function scaleSizeH(size: number) {
  syncMetrics()
  let scaleHeight = size * scale
  size = Math.floor(scaleHeight / pixelRatio)
  return size * global.lx.fontSize
}

/**
 * 设置宽度
 * @param size  px
 * @returns dp
 */
export function scaleSizeW(size: number) {
  syncMetrics()
  let scaleWidth = size * scale
  size = Math.floor(scaleWidth / pixelRatio)
  return size * global.lx.fontSize
}


export const scaleSizeWR = (size: number) => {
  return size * 2 - scaleSizeW(size)
}

export const scaleSizeHR = (size: number) => {
  return size * 2 - scaleSizeH(size)
}

export const scaleSizeAbsHR = (size: number) => {
  syncMetrics()
  let scaleHeight = size * scale
  return size * 2 - Math.floor(scaleHeight / pixelRatio)
}
