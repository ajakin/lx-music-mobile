package cn.toside.music.mobile;

import android.os.Bundle;

import androidx.annotation.Nullable;

import com.facebook.react.ReactInstanceManager;
import com.facebook.react.ReactNativeHost;
import com.facebook.react.ReactRootView;

/**
 * 外屏播放详情页。
 *
 * 为什么需要独立 Activity：MIUI 的 `miui.supportFlipWatchOverlayGroupView`
 * 是 Activity 级声明、只在启动时读一次，运行时改不了。
 * 列表页需要 true（右侧保留时钟，形成贴边观感），播放页需要 false（整屏沉浸）。
 *
 * 这里不用 ReactActivity，而是直接挂 ReactRootView 到主界面已创建的
 * ReactInstanceManager 上：两个 root view 共享同一个 JS context，
 * store / 播放器状态 / 封面主色缓存都是同一份，不需要重新初始化 JS。
 */
public class FlipPlayDetailActivity extends android.app.Activity {

  private static final String MODULE_NAME = "LXFlipPlayDetail";

  private ReactRootView rootView;
  private ReactInstanceManager instanceManager;
  /** 上次恢复 JS 运行时的时间，避免 onResume / onWindowFocusChanged 连续重复反射 */
  private long lastResumeAt = 0;

  @Override
  protected void onCreate(@Nullable Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    FlipWindowHelper.applyFullScreenWindow(this);
    FlipWindowHelper.applyRealDisplayMetrics(this);

    ReactNativeHost host = ((MainApplication) getApplication()).getReactNativeHost();
    instanceManager = host.getReactInstanceManager();

    rootView = new ReactRootView(this);
    rootView.startReactApplication(instanceManager, MODULE_NAME, new Bundle());
    setContentView(rootView);

    // root 视图挂上后再设一次，确保 MATCH_PARENT 的容器被撑到整屏
    rootView.post(() -> {
      FlipWindowHelper.applyRealDisplayMetrics(this);
      // 首次 onResume 时 TimingModule 可能还没构建完，等 root 挂载后再补一次
      resumeJsRuntime();
    });
    FlipWindowHelper.attachLayoutSync(this);
  }

  @Override
  protected void onResume() {
    super.onResume();
    bindCurrentActivity();
    resumeJsRuntime();
    FlipWindowHelper.applyRealDisplayMetrics(this);
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    // 拿到焦点时再确认一次 JS 定时器是活的（系统可能在某些切换窗口里重放过 onHostPause）
    if (hasFocus) resumeJsRuntime();
  }

  /**
   * 把 JS 运行时从「宿主已暂停」里拉回来。
   *
   * 这个独立 Activity 盖住主界面时，RN 走的是 onHostPause 分支，
   * 于是有两样东西被掐掉：
   *
   * 1. AppStateModule：JS 侧 AppState 变成 background，useProgress 之类的
   *    isActive 过滤会直接停摆（表现：进度卡在 00:01）。
   * 2. JavaTimerManager（TimingModule 持有）：isPaused=true 并清掉帧回调，
   *    setTimeout / setInterval / requestAnimationFrame 全部不再触发。
   *    歌词解析器 lrc-file-parser 正是用 requestAnimationFrame 逐行推进的，
   *    这就是「歌词页挂上去了但不跟唱」的根因。
   *
   * 不能直接调 ReactInstanceManager.onHostResume：RNN 注册的
   * LifecycleEventListener 会把 currentActivity 强转 NavigationActivity 而崩溃。
   * 所以这里只反射调用这两个模块自己的 onHostResume()，绕开生命周期广播。
   */
  private void resumeJsRuntime() {
    if (instanceManager == null) return;
    // onResume 和 onWindowFocusChanged 会紧挨着触发，200ms 内重复调用没有意义。
    // 注意只有真的恢复成功才记时间：模块还没构建好（返回 null）时要允许下次重试。
    long now = android.os.SystemClock.elapsedRealtime();
    if (now - lastResumeAt < 200) return;
    try {
      com.facebook.react.bridge.ReactContext reactContext = instanceManager.getCurrentReactContext();
      if (reactContext == null) return;

      boolean done = false;
      com.facebook.react.modules.appstate.AppStateModule appState =
        reactContext.getNativeModule(com.facebook.react.modules.appstate.AppStateModule.class);
      if (appState != null) {
        appState.onHostResume();
        done = true;
      }

      com.facebook.react.modules.core.TimingModule timing =
        reactContext.getNativeModule(com.facebook.react.modules.core.TimingModule.class);
      if (timing != null) {
        timing.onHostResume();
        done = true;
      }
      if (done) lastResumeAt = now;
    } catch (Throwable ignored) {
    }
  }

  /**
   * 让 ReactContext 认为当前 Activity 是这个播放页。
   *
   * 不能调 ReactInstanceManager.onHostResume：RNN 注册了 LifecycleEventListener，
   * 里面会把 currentActivity 强转成 NavigationActivity，直接抛 ClassCastException。
   * 这里只改 ReactContext 的内部引用，不动 lifecycle 状态、也不通知监听者。
   *
   * 不这么做的话 RN 的 Modal 会拿主界面当宿主 Activity，
   * Dialog 被挂到被盖住的窗口上，表现就是「点了没反应」。
   */
  private void bindCurrentActivity() {
    if (instanceManager == null) return;
    try {
      com.facebook.react.bridge.ReactContext reactContext = instanceManager.getCurrentReactContext();
      if (reactContext == null) return;
      java.lang.reflect.Field field = com.facebook.react.bridge.ReactContext.class
        .getDeclaredField("mCurrentActivity");
      field.setAccessible(true);
      field.set(reactContext, new java.lang.ref.WeakReference<>(this));
    } catch (Throwable ignored) {
    }
  }

  @Override
  public void onConfigurationChanged(android.content.res.Configuration newConfig) {
    super.onConfigurationChanged(newConfig);
    // 内外屏切换：先让系统刷新 resources，再注入真实尺寸并通知 JS
    com.facebook.react.uimanager.DisplayMetricsHolder.initDisplayMetrics(this);
    FlipWindowHelper.applyRealDisplayMetrics(this);
    FlipWindowHelper.notifyDimensionsChanged(this);

    // 外屏播放页被展开到内屏：这块 UI 是为 372x428 的小屏设计的，
    // 内屏应该回到 RNN 的常规播放详情页。通知 JS 做切换（关掉本 Activity + push RNN 页面）。
    if (!FlipWindowHelper.isOuterScreen(this)) {
      FlipWindowHelper.emitJsEvent(this, "LXScreenFlipped", false);
    }
  }

  @Override
  protected void onDestroy() {
    if (rootView != null) {
      ReactRootView view = rootView;
      rootView = null;
      view.unmountReactApplication();
    }
    super.onDestroy();
  }
}
