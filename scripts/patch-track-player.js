#!/usr/bin/env node
/**
 * 给 react-native-track-player 打补丁：暴露 ExoPlayer 的 audioSessionId。
 *
 * 为什么需要
 * ----------
 * 外屏播放页的声谱灯要读真实音频数据。Android 10+ 对普通应用做了限制：
 * 用 Visualizer(0) 读「全局输出混音」会被系统静音，拿到的 FFT 恒为 0
 * （给了 RECORD_AUDIO 也一样）。唯一可行的办法是绑定播放器自己的 audioSessionId。
 *
 * 但 track-player 不对外暴露这个 id，所以在它的 MusicManager 里：
 *   1. 加一个 public static volatile int lxAudioSessionId
 *   2. 给 ExoPlayer 注册 Listener，在 onAudioSessionIdChanged 里写入
 *
 * 应用侧的 SpectrumModule 通过反射读取该静态字段，再 new Visualizer(id)。
 *
 * 用法
 * ----
 *   npm run patch:track-player      # 手动
 *   npm install                     # postinstall 会自动跑
 *
 * 幂等：已经打过补丁直接跳过。node_modules 被覆盖后重跑一次即可。
 */

const fs = require('fs')
const path = require('path')

const REL_PATH = path.join(
  'node_modules', 'react-native-track-player', 'android', 'src', 'main', 'java',
  'com', 'guichaguri', 'trackplayer', 'service', 'MusicManager.java',
)

const FIELD_ANCHOR = 'public class MusicManager'
const LISTENER_ANCHOR = [
  '        player.setAudioAttributes(new androidx.media3.common.AudioAttributes.Builder()',
  '                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).setUsage(C.USAGE_MEDIA).build(), shouldHandleAudioFocus);',
  '',
].join('\n')

const FIELD_SNIPPET = [
  '',
  '    /**',
  '     * 当前播放器的 audio session id（洛雪外屏声谱灯补丁）。',
  '     *',
  '     * Android 10+ 禁止普通应用通过 Visualizer(0) 读全局输出混音，',
  '     * 必须绑定播放器自己的 session 才能拿到 FFT 数据。',
  '     */',
  '    public static volatile int lxAudioSessionId = 0;',
  '',
].join('\n')

const LISTENER_SNIPPET = [
  '        // 洛雪补丁：把播放器实际使用的 audio session id 暴露出去，供声谱灯绑定',
  '        player.addListener(new androidx.media3.common.Player.Listener() {',
  '            @Override',
  '            public void onAudioSessionIdChanged(int audioSessionId) {',
  '                lxAudioSessionId = audioSessionId;',
  '            }',
  '        });',
  '',
].join('\n')

const root = path.resolve(__dirname, '..')
const target = path.join(root, REL_PATH)

if (!fs.existsSync(target)) {
  console.log('[patch] 找不到目标文件，先执行 npm install：' + REL_PATH)
  process.exit(0)
}

let src = fs.readFileSync(target, 'utf8')

if (src.includes('lxAudioSessionId')) {
  console.log('[patch] 已打过补丁，跳过')
  process.exit(0)
}

// 1. 注入静态字段
const classIdx = src.indexOf(FIELD_ANCHOR)
if (classIdx < 0) {
  console.error('[patch] 未找到 class 声明，track-player 版本可能变了，需要人工检查')
  process.exit(1)
}
const brace = src.indexOf('{', classIdx)
if (brace < 0) {
  console.error('[patch] class 声明格式异常')
  process.exit(1)
}
src = src.slice(0, brace + 1) + FIELD_SNIPPET + src.slice(brace + 1)

// 2. 注入 listener
const hits = src.split(LISTENER_ANCHOR).length - 1
if (hits !== 1) {
  console.error('[patch] setAudioAttributes 匹配到 ' + hits + ' 处（应为 1），需要人工检查')
  process.exit(1)
}
src = src.replace(LISTENER_ANCHOR, LISTENER_ANCHOR + LISTENER_SNIPPET)

fs.writeFileSync(target, src, 'utf8')
console.log('[patch] 完成：已暴露 lxAudioSessionId')
