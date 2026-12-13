package cn.toside.music.mobile;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;

import com.facebook.react.ReactNativeHost;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.modules.deviceinfo.DeviceInfoModule;
import com.facebook.react.uimanager.DisplayMetricsHolder;

/**
 * MIX Flip 2 外屏全屏的公共处理。
 *
 * 外屏物理 1208x1392，声明 miui.supportFlipFullScreen=0 后 WindowManager 确实给了
 * 1208 的窗口 bounds，但 mAppBounds 仍是贴边的 810x1392，于是：
 * - React Native 的 DisplayMetricsHolder 只拿到 249dp（810/3.25）
 * - 逐层容器被量成 810 宽，flex 布局只填满左半边
 *
 * 解决要三件事一起做：沉浸式 flags、把真实尺寸注入 DisplayMetricsHolder、把铺满型容器撑宽。
 * MainActivity（列表页）和 FlipPlayDetailActivity（播放页）都需要，所以抽到这里。
 */
final class FlipWindowHelper {

  private FlipWindowHelper() {}

  static boolean isDebuggable(Activity activity) {
    return (activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
  }

  /** 沉浸式全屏：不加这些 flag 系统会把内容裁到 mAppBounds(810) */
  static void applyImmersiveMode(Activity activity) {
    View decor = activity.getWindow().getDecorView();
    decor.setSystemUiVisibility(
      View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_FULLSCREEN
        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
    );
  }

  /** 窗口层面的铺满设置，在 onCreate 里调用一次 */
  static void applyFullScreenWindow(Activity activity) {
    WindowManager.LayoutParams lp = activity.getWindow().getAttributes();
    activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FORCE_NOT_FULLSCREEN);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    }
    activity.getWindow().addFlags(
      WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        | WindowManager.LayoutParams.FLAG_FULLSCREEN
        | WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS
    );
    activity.getWindow().setAttributes(lp);
    applyImmersiveMode(activity);
  }

  /**
   * 取当前 JS context。拿不到（实例还没起、Activity 已销毁）时返回 null。
   * 下面几个「往 JS 侧递东西」的方法都要它，样板集中在这里。
   */
  static ReactContext reactContextOf(Activity activity) {
    try {
      ReactNativeHost host = ((MainApplication) activity.getApplication()).getReactNativeHost();
      if (!host.hasInstance()) return null;
      return host.getReactInstanceManager().getCurrentReactContext();
    } catch (Throwable ignored) {
      return null;
    }
  }

  /**
   * 把真实整屏尺寸写进 RN 的 DisplayMetricsHolder，
   * 让 Dimensions / PixelRatio 拿到铺满后的值。返回真实宽度（px）。
   *
   * 必须无条件写入：外屏时它比 mAppBounds 宽（需要纠正），内屏时和外屏值不同
   * （需要恢复成内屏的 1224x2912）。之前只在“更宽”时写入，导致从外屏展开到内屏后
   * RN 一直沿用手写的外屏尺寸，布局按外屏算，看起来就不是内屏的详情页了。
   */
  static int applyRealDisplayMetrics(Activity activity) {
    DisplayMetrics real = new DisplayMetrics();
    activity.getWindowManager().getDefaultDisplay().getRealMetrics(real);
    DisplayMetrics windowDm = activity.getResources().getDisplayMetrics();

    if (real.widthPixels > 0 && real.heightPixels > 0) {
      DisplayMetricsHolder.setWindowDisplayMetrics(real);
      DisplayMetricsHolder.setScreenDisplayMetrics(real);
    }
    if (isDebuggable(activity)) {
      android.util.Log.d("LXFLIP", activity.getClass().getSimpleName() + " real=" + real.widthPixels + "x" + real.heightPixels
        + " window=" + windowDm.widthPixels + "x" + windowDm.heightPixels
        + " density=" + real.density);
    }
    return real.widthPixels;
  }

  /**
   * 把铺满型容器撑到整屏宽度。
   *
   * decorView 是 1208，但中间几层（系统注入的 FrameLayout、RN 的 root）按 mAppBounds
   * 停在 810。只处理 MATCH_PARENT 的容器，避免动到真正的小控件。
   */
  static void widenContentIfNeeded(Activity activity, View decor, int wantW) {
    if (!(decor instanceof ViewGroup)) return;
    ViewGroup group = (ViewGroup) decor;
    boolean anyChanged = false;
    for (int i = 0; i < group.getChildCount(); i++) {
      View child = group.getChildAt(i);
      if (!(child instanceof ViewGroup)) continue;
      if (child.getWidth() <= 0) continue;
      if (child.getWidth() >= wantW - 1) continue;
      ViewGroup.LayoutParams lp = child.getLayoutParams();
      if (lp == null || lp.width != ViewGroup.LayoutParams.MATCH_PARENT) continue;
      lp.width = wantW;
      child.setLayoutParams(lp);
      anyChanged = true;
    }
    if (anyChanged && isDebuggable(activity)) {
      android.util.Log.d("LXFLIP", activity.getClass().getSimpleName() + " widen children to " + wantW);
    }
  }

  /** 给 decorView 挂布局监听，每次尺寸变化都重新注入并撑宽 */
  static void attachLayoutSync(final Activity activity) {
    activity.getWindow().getDecorView().addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
      @Override
      public void onLayoutChange(View v, int left, int top, int right, int bottom,
                                 int oldLeft, int oldTop, int oldRight, int oldBottom) {
        int wantW = applyRealDisplayMetrics(activity);
        widenContentIfNeeded(activity, v, wantW);
      }
    });
  }

  /**
   * 通知 JS 侧尺寸变了。
   *
   * 只改 DisplayMetricsHolder 不够，RN 的 Dimensions 不会自己重新发 change 事件，
   * 内外屏切换时 JS 会停在旧尺寸上。这里主动触发一次 updateDimensions。
   */
  static void notifyDimensionsChanged(Activity activity) {
    ReactContext reactContext = reactContextOf(activity);
    if (reactContext == null) return;
    try {
      DeviceInfoModule module = reactContext.getNativeModule(DeviceInfoModule.class);
      if (module != null) module.emitUpdateDimensionsEvent();
    } catch (Throwable ignored) {
    }
  }

  /**
   * 当前是否在外屏（合盖后的小屏）。
   *
   * 不依赖任何机型常数，只看宽高比：外屏 1208x1392 约 1.15，
   * 内屏 1224x2912 约 2.38，中间留足余量。
   */
  static boolean isOuterScreen(Activity activity) {
    DisplayMetrics real = new DisplayMetrics();
    activity.getWindowManager().getDefaultDisplay().getRealMetrics(real);
    if (real.widthPixels <= 0) return false;
    return (real.heightPixels / (float) real.widthPixels) < 1.45f;
  }

  /** 往 JS 发一个事件，内外屏切换时用来通知 JS 换界面 */
  static void emitJsEvent(Activity activity, String name, Object data) {
    ReactContext reactContext = reactContextOf(activity);
    if (reactContext == null) return;
    try {
      reactContext
        .getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter.class)
        .emit(name, data);
    } catch (Throwable ignored) {
    }
  }

  /** 当前屏幕旋转方向：0/1/2/3 = 0°/90°/180°/270° */
  static int currentRotation(Activity activity) {
    try {
      return activity.getWindowManager().getDefaultDisplay().getRotation();
    } catch (Throwable ignored) {
      return 0;
    }
  }

  /**
   * 监听屏幕旋转。
   *
   * 为什么不能靠 onConfigurationChanged：竖屏和倒转 180° 的
   * Configuration.orientation 都是 PORTRAIT，系统认为配置没变，
   * 压根不回调 onConfigurationChanged，只做一次布局重排。
   * 于是尺寸、孔洞、safe inset 都不会更新，JS 侧完全不知道转过来了。
   *
   * DisplayListener.onDisplayChanged 对任何旋转都会回调，这才是可靠信号。
   * 这里比对 rotation 前后值，真变了才通知 JS，避免无意义刷新。
   *
   * 返回的 DisplayListener 需要调用方在销毁时反注册。
   */
  static android.hardware.display.DisplayManager.DisplayListener watchRotation(final Activity activity) {
    android.hardware.display.DisplayManager manager =
      (android.hardware.display.DisplayManager) activity.getSystemService(Activity.DISPLAY_SERVICE);
    if (manager == null) return null;

    final int[] lastRotation = { currentRotation(activity) };
    android.hardware.display.DisplayManager.DisplayListener listener =
      new android.hardware.display.DisplayManager.DisplayListener() {
        @Override
        public void onDisplayAdded(int displayId) {}

        @Override
        public void onDisplayRemoved(int displayId) {}

        @Override
        public void onDisplayChanged(int displayId) {
          if (displayId != android.view.Display.DEFAULT_DISPLAY) return;
          int rotation = currentRotation(activity);
          if (rotation == lastRotation[0]) return;
          lastRotation[0] = rotation;
          if (isDebuggable(activity)) {
            android.util.Log.d("LXFLIP", activity.getClass().getSimpleName()
              + " rotation -> " + rotation);
          }
          // 旋转后 safe inset 的左右侧会互换（孔洞从右下转到左上），
          // 必须连尺寸一起重新取，JS 才能重排避让
          applyRealDisplayMetrics(activity);
          notifyDimensionsChanged(activity);
          emitJsEvent(activity, "LXScreenRotated", rotation);
        }
      };
    manager.registerDisplayListener(listener, null);
    return listener;
  }

  /** 反注册旋转监听 */
  static void unwatchRotation(Activity activity,
                              android.hardware.display.DisplayManager.DisplayListener listener) {
    if (listener == null) return;
    try {
      android.hardware.display.DisplayManager manager =
        (android.hardware.display.DisplayManager) activity.getSystemService(Activity.DISPLAY_SERVICE);
      if (manager != null) manager.unregisterDisplayListener(listener);
    } catch (Throwable ignored) {
    }
  }
}
