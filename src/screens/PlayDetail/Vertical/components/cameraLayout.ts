import type { CameraRect } from '@/utils/windowSizeTools'

/** 一个镜头孔：圆心 + 半径（dp，窗口坐标系） */
export interface Hole {
  cx: number
  cy: number
  r: number
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** 音谱排布区域（dp） */
export interface SpectrumBox extends Box {
  /** 条的朝向：vertical = 竖条沿 x 排布；horizontal = 横条沿 y 排布 */
  axis: 'vertical' | 'horizontal'
}

export interface CameraLayout {
  holes: Hole[]
  /** 两孔并集盒：整块纯黑胶囊，把两个孔和中间那段一起盖住 */
  block: Box
  spectrum: SpectrumBox | null
}

/**
 * 系统只报一个外包框时的推算参数（都按框的尺寸取比例）。
 *
 * 为什么需要：DisplayCutout 对 MIX Flip 2 外屏只给合并矩形
 * Rect(810,664-1208,1392)（122x224dp），拿不到两个镜头孔各自的矩形。
 * 这里按模组外观比例估算，实机对齐后如需微调，只改这三个数。
 */
const PRESET = {
  /** 镜头半径 = min(框宽, 框高) * radiusRatio → 122 * 0.28 ≈ 34dp */
  radiusRatio: 0.28,
  /** 两孔中心距 = 框高 * centerGapRatio → 224 * 0.64 ≈ 143dp */
  centerGapRatio: 0.64,
  /** 音谱在胶囊里左右留白 = 胶囊宽 * spectrumInsetRatio */
  spectrumInsetRatio: 0.05,
  /**
   * 黑块宽度 = 合并框宽 * blockWidthRatio。
   * 比两圆直径宽一圈：参考网易云的胶囊本来就比孔洞宽，
   * 留出的左右边距正好给音谱条垫底，孔洞本身仍由圆精确盖住。
   */
  blockWidthRatio: 0.73,
}

export const CAMERA_PRESET = PRESET

const isValid = (rect: CameraRect) => rect.right > rect.left && rect.bottom > rect.top

/**
 * 把系统给的孔洞矩形转成「黑胶囊 + 音谱」的排布参数。
 *
 * 纯函数，不碰状态。
 * - camRects 已是 dp，与铺满全屏的容器坐标系一致
 * - 两个及以上矩形：各取圆心半径
 * - 只有一个矩形：系统合并了，按 PRESET 在框内排两个圆
 * - 黑块取两圆的并集（stadium 形状），只盖两个孔和中间那段
 * - 音谱朝向由两孔连线方向决定，所以旋转后不用另写一套布局：
 *   孔洞矩形本身随方向变化，这里读到的几何已经是新的
 */
export const layoutFor = (
  camRects: CameraRect[],
  screenW: number,
  screenH: number,
): CameraLayout | null => {
  const rects = (camRects ?? []).filter(isValid)
  if (!rects.length || screenW <= 0 || screenH <= 0) return null

  const holes: Hole[] = []

  if (rects.length >= 2) {
    const sorted = [...rects].sort((a, b) => a.top - b.top || a.left - b.left)
    for (const rect of sorted) {
      const w = rect.right - rect.left
      const h = rect.bottom - rect.top
      holes.push({
        cx: (rect.left + rect.right) / 2,
        cy: (rect.top + rect.bottom) / 2,
        r: Math.min(w, h) / 2,
      })
    }
  } else {
    const rect = rects[0]
    const w = rect.right - rect.left
    const h = rect.bottom - rect.top
    const cx = (rect.left + rect.right) / 2
    const cy = (rect.top + rect.bottom) / 2
    const r = Math.round(Math.min(w, h) * PRESET.radiusRatio)

    if (h >= w) {
      // 竖长框：两孔上下排（外屏竖屏就是这个方向）
      const d = Math.round(h * PRESET.centerGapRatio) / 2
      holes.push({ cx, cy: cy - d, r })
      holes.push({ cx, cy: cy + d, r })
    } else {
      const d = Math.round(w * PRESET.centerGapRatio) / 2
      holes.push({ cx: cx - d, cy, r })
      holes.push({ cx: cx + d, cy, r })
    }
  }

  const minX = Math.min(...holes.map(h => h.cx - h.r))
  const maxX = Math.max(...holes.map(h => h.cx + h.r))
  const minY = Math.min(...holes.map(h => h.cy - h.r))
  const maxY = Math.max(...holes.map(h => h.cy + h.r))

  // 黑块宽度可以参考框宽放大，圆本身不动（圆只负责精确盖住孔洞）
  const sourceW = Math.min(...rects.map(r => r.right - r.left))
  const holeW = maxX - minX
  const targetW = Math.max(holeW, Math.round(sourceW * PRESET.blockWidthRatio))
  const growX = (targetW - holeW) / 2

  const block: Box = {
    x: minX - growX,
    y: minY,
    w: targetW,
    h: maxY - minY,
  }

  if (holes.length < 2) return { holes, block, spectrum: null }

  const [a, b] = holes
  const vertical = Math.abs(b.cy - a.cy) >= Math.abs(b.cx - a.cx)
  const padX = Math.round(block.w * PRESET.spectrumInsetRatio)

  if (vertical) {
    // 音谱只占两个孔之间的空隙，条再长也顶不到孔洞
    const gapTop = Math.min(a.cy + a.r, b.cy + b.r)
    const gapBottom = Math.max(a.cy - a.r, b.cy - b.r)
    return {
      holes,
      block,
      spectrum: {
        x: block.x + padX,
        y: gapTop,
        w: block.w - padX * 2,
        h: Math.max(gapBottom - gapTop, 8),
        axis: 'vertical',
      },
    }
  }

  const gapLeft = Math.min(a.cx + a.r, b.cx + b.r)
  const gapRight = Math.max(a.cx - a.r, b.cx - b.r)
  return {
    holes,
    block,
    spectrum: {
      x: gapLeft,
      y: block.y + padX,
      w: Math.max(gapRight - gapLeft, 8),
      h: block.h - padX * 2,
      axis: 'horizontal',
    },
  }
}
