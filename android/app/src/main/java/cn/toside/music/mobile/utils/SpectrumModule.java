package cn.toside.music.mobile.utils;

import android.media.audiofx.Visualizer;
import android.os.Handler;
import android.os.HandlerThread;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.modules.core.DeviceEventManagerModule;

/**
 * 音频频谱。
 *
 * 洛雪的播放器（react-native-track-player / ExoPlayer）不暴露 audioSessionId，
 * 所以这里用 Visualizer 挂到全局输出混音（session 0）上取 FFT。
 * 需要 RECORD_AUDIO 权限——这是 Android 对第三方读音频的硬要求。
 *
 * 输出是归一化到 0..1 的 N 段能量，通过 DeviceEventEmitter 推给 JS。
 * 取不到数据（无权限 / 系统禁用 session 0）时 resolved 为 false，
 * JS 侧回落到模拟律动，不会卡死。
 */
public class SpectrumModule extends ReactContextBaseJavaModule {

  private static final String EVENT = "LXSpectrumData";

  private Visualizer visualizer;
  private HandlerThread thread;
  private Handler handler;
  private volatile boolean running;
  private int barCount = 24;

  // 对数分频的边界，避免低频挤在头两根、高频一大片空白
  private int[] bandEdges;

  public SpectrumModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "Spectrum";
  }

  @ReactMethod
  public void start(int bars, Promise promise) {
    try {
      barCount = bars > 0 ? bars : 24;
      if (visualizer != null) {
        promise.resolve(true);
        return;
      }
      if (thread == null) {
        thread = new HandlerThread("lx-spectrum");
        thread.start();
        handler = new Handler(thread.getLooper());
      }

      int sessionId = resolveSessionId();
      if (sessionId <= 0) {
        // 播放器还没分配 session（未开始播放），等它就好，先返回 false 让 JS 稍后重试
        promise.resolve(false);
        return;
      }

      visualizer = new Visualizer(sessionId);
      int captureSize = Visualizer.getCaptureSizeRange()[1];
      // 太大拖慢计算，1024 够解析 24 段
      if (captureSize > 1024) captureSize = 1024;
      final int capture = captureSize;
      visualizer.setCaptureSize(capture);
      buildBandEdges(capture);

      visualizer.setDataCaptureListener(new Visualizer.OnDataCaptureListener() {
        @Override
        public void onWaveFormDataCapture(Visualizer vis, byte[] waveform, int rate) {
          // 波形不用，只要 FFT
        }

        @Override
        public void onFftDataCapture(Visualizer vis, byte[] fft, int rate) {
          if (!running) return;
          emit(normalize(fft, capture));
        }
      }, Visualizer.getMaxCaptureRate() / 2, false, true);

      running = true;
      int ret = visualizer.setEnabled(true);
      if (ret != Visualizer.SUCCESS) {
        cleanup();
        promise.resolve(false);
        return;
      }
      promise.resolve(true);
    } catch (Throwable e) {
      cleanup();
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void stop(Promise promise) {
    cleanup();
    promise.resolve(true);
  }

  private void cleanup() {
    running = false;
    if (visualizer != null) {
      try {
        visualizer.setEnabled(false);
        visualizer.release();
      } catch (Throwable ignored) {
      }
      visualizer = null;
    }
  }

  /** 按对数刻度把 FFT bin 分组，得到 barCount 个连续频段 */
  private void buildBandEdges(int captureSize) {
    int usable = captureSize / 2;
    bandEdges = new int[barCount + 1];
    // 20Hz ~ 16kHz 的对数分布，映射到 bin 索引（粗略，采样率未知时按 usable 比例）
    double minBin = 1;
    double maxBin = usable * 0.85;
    for (int i = 0; i <= barCount; i++) {
      double t = (double) i / barCount;
      bandEdges[i] = (int) Math.round(minBin * Math.pow(maxBin / minBin, t));
    }
    // 保证每段至少一个 bin，且严格递增
    for (int i = 1; i <= barCount; i++) {
      if (bandEdges[i] <= bandEdges[i - 1]) bandEdges[i] = bandEdges[i - 1] + 1;
    }
  }

  /**
   * FFT 结果是 [re0, im0, re1, im1, ...]，取模长后按频段求均值，
   * 再用 dB 压缩转成 0..1，避免只有低频在动。
   */
  private double[] normalize(byte[] fft, int captureSize) {
    int usable = Math.min(captureSize / 2, fft.length / 2);
    double[] out = new double[barCount];
    for (int i = 0; i < barCount; i++) {
      int from = Math.min(bandEdges[i], usable - 1);
      int to = Math.min(bandEdges[i + 1], usable);
      if (to <= from) to = from + 1;
      double sum = 0;
      int n = 0;
      for (int b = from; b < to && b < usable; b++) {
        int re = fft[b * 2];
        int im = fft[b * 2 + 1];
        double mag = Math.hypot(re, im);
        sum += mag;
        n++;
      }
      double avg = n > 0 ? sum / n : 0;
      // byte 输入，模长上限约 181，转成 dB 后归一化
      double db = 20 * Math.log10(avg / 181.0 + 1e-6);
      double v = (db + 70) / 70;      // -70dB..0dB -> 0..1
      out[i] = Math.max(0, Math.min(1, v));
    }
    return out;
  }

  private void emit(double[] values) {
    try {
      WritableArray arr = Arguments.createArray();
      for (double v : values) arr.pushDouble(v);
      getReactApplicationContext()
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
        .emit(EVENT, arr);
    } catch (Throwable ignored) {
    }
  }

  /** 供旧架构 RN 使用，避免 DeviceEventEmitter 订阅告警 */
  @ReactMethod
  public void addListener(String eventName) {
  }

  @ReactMethod
  public void removeListeners(Integer count) {
  }

  /**
   * 拿播放器自己的 audio session id。
   *
   * 不能用 Visualizer(0)：Android 10+ 起，普通应用读全局输出混音会被系统静音，
   * 拿到的 FFT 全 0（权限给了也一样）。必须绑定到 ExoPlayer 实际使用的 session。
   *
   * 这个 id 由 react-native-track-player 的 MusicManager 通过 LXPATCH 静态字段暴露
   * （见 node_modules 里的补丁说明）。
   */
  private int resolveSessionId() {
    try {
      Class<?> cls = Class.forName("com.guichaguri.trackplayer.service.MusicManager");
      java.lang.reflect.Field f = cls.getField("lxAudioSessionId");
      Object v = f.get(null);
      if (v instanceof Integer && (Integer) v > 0) return (Integer) v;
    } catch (Throwable e) {
      android.util.Log.d("LXFLIP", "resolveSessionId failed: " + e);
    }
    return 0;
  }
}
