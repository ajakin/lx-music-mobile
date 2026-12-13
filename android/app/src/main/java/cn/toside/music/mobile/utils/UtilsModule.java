package cn.toside.music.mobile.utils;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.app.LocaleManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.os.LocaleListCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;

import java.io.File;
import java.io.InputStream;
import java.util.Locale;
import java.util.Objects;

public class UtilsModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext reactContext;

  private int listenerCount = 0;

  UtilsEvent utilsEvent;

  UtilsModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    utilsEvent = new UtilsEvent(reactContext);
    registerScreenBroadcastReceiver();
  }

  @Override
  public String getName() {
    return "UtilsModule";
  }

  @ReactMethod
  public void addListener(String eventName) {
    if (listenerCount == 0) {
      // Set up any upstream listeners or background tasks as necessary
    }

    listenerCount += 1;
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    listenerCount -= count;
    if (listenerCount == 0) {
      // Remove upstream listeners, stop unnecessary background tasks
    }
  }

  private void registerScreenBroadcastReceiver() {
    final IntentFilter theFilter = new IntentFilter();
    /** System Defined Broadcast */
    theFilter.addAction(Intent.ACTION_SCREEN_ON);
    theFilter.addAction(Intent.ACTION_SCREEN_OFF);

    BroadcastReceiver screenOnOffReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        String strAction = intent.getAction();

        WritableMap params = Arguments.createMap();

        switch (Objects.requireNonNull(strAction)) {
          case Intent.ACTION_SCREEN_OFF:

            params.putString("state", "OFF");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
          case Intent.ACTION_SCREEN_ON:
            params.putString("state", "ON");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
        }
      }
    };

    reactContext.registerReceiver(screenOnOffReceiver, theFilter);
  }

  @ReactMethod
  public void exitApp() {
    // https://github.com/wumke/react-native-exit-app/blob/master/android/src/main/java/com/github/wumke/RNExitApp/RNExitAppModule.java
    // android.os.Process.killProcess(android.os.Process.myPid());

    // https://stackoverflow.com/questions/6330200/how-to-quit-android-application-programmatically
    Activity currentActivity = reactContext.getCurrentActivity();
    Log.d("Utils", "Exit app...");
    if (currentActivity == null) {
      Log.d("Utils", "killProcess");
      android.os.Process.killProcess(android.os.Process.myPid());
    } else {
      currentActivity.finishAndRemoveTask();
      System.exit(0);
    }
  }

  @ReactMethod
  public void getSupportedAbis(Promise promise) {
    // https://github.com/react-native-device-info/react-native-device-info/blob/ff8f672cb08fa39a887567d6e23e2f08778e8340/android/src/main/java/com/learnium/RNDeviceInfo/RNDeviceModule.java#L877
    WritableArray array = new WritableNativeArray();
    for (String abi : Build.SUPPORTED_ABIS) {
      array.pushString(abi);
    }
    promise.resolve(array);
  }

  @ReactMethod
  public void installApk(String filePath, String fileProviderAuthority, Promise promise) {
    // https://github.com/mikehardy/react-native-update-apk/blob/master/android/src/main/java/net/mikehardy/rnupdateapk/RNUpdateAPK.java
    File file = new File(filePath);
    if (!file.exists()) {
      Log.e("Utils", "installApk: file doe snot exist '" + filePath + "'");
      // FIXME this should take a promise and fail it
      promise.reject("Utils", "installApk: file doe snot exist '" + filePath + "'");
      return;
    }

    if (Build.VERSION.SDK_INT >= 24) {
      // API24 and up has a package installer that can handle FileProvider content:// URIs
      Uri contentUri;
      try {
        contentUri = FileProvider.getUriForFile(getReactApplicationContext(), fileProviderAuthority, file);
      } catch (Exception e) {
        // FIXME should be a Promise.reject really
        Log.e("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'", e);
        promise.reject("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'");
        return;
        // throw e;
      }
      Intent installApp = new Intent(Intent.ACTION_INSTALL_PACKAGE);
      installApp.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      installApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      installApp.setData(contentUri);
      installApp.putExtra(Intent.EXTRA_INSTALLER_PACKAGE_NAME, reactContext.getApplicationInfo().packageName);
      reactContext.startActivity(installApp);
      promise.resolve(null);
    } else {
      // Old APIs do not handle content:// URIs, so use an old file:// style
      String cmd = "chmod 777 " + file;
      try {
        Runtime.getRuntime().exec(cmd);
      } catch (Exception e) {
        // e.printStackTrace();
        Log.e("Utils", "installApk exception : " + e.getMessage(), e);
        promise.reject("Utils", e.getMessage());
      }
      Intent intent = new Intent(Intent.ACTION_VIEW);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      intent.setDataAndType(Uri.parse("file://" + file), "application/vnd.android.package-archive");
      reactContext.startActivity(intent);
      promise.resolve(null);
    }
  }

  @ReactMethod
  public void screenkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  @ReactMethod
  public void screenUnkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  /**
   Gets the device's WiFi interface IP address
   @return device's WiFi IP if connected to WiFi, else '0.0.0.0'
   */
  @ReactMethod
  public void getWIFIIPV4Address(final Promise promise) throws Exception {
    // https://github.com/pusherman/react-native-network-info/blob/master/android/src/main/java/com/pusherman/networkinfo/RNNetworkInfo.java
    WifiManager wifi = (WifiManager) reactContext.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    new Thread(new Runnable() {
      public void run() {
        try {
          WifiInfo info = wifi.getConnectionInfo();
          int ipAddress = info.getIpAddress();
          @SuppressLint("DefaultLocale") String stringip = String.format("%d.%d.%d.%d", (ipAddress & 0xff), (ipAddress >> 8 & 0xff),
            (ipAddress >> 16 & 0xff), (ipAddress >> 24 & 0xff));
          promise.resolve(stringip);
        }catch (Exception e) {
          promise.resolve(null);
        }
      }
    }).start();
  }

  // https://stackoverflow.com/a/26117646
  @ReactMethod
  public void getDeviceName(final Promise promise) {
    String manufacturer = Build.MANUFACTURER;
    String model = Build.MODEL;
    if (model.startsWith(manufacturer)) {
      promise.resolve(capitalize(model));
    } else {
      promise.resolve(capitalize(manufacturer) + " " + model);
    }
  }
  private String capitalize(String s) {
    if (s == null || s.isEmpty()) {
      return "";
    }
    char first = s.charAt(0);
    if (Character.isUpperCase(first)) {
      return s;
    } else {
      return Character.toUpperCase(first) + s.substring(1);
    }
  }

  @ReactMethod
  public void isNotificationsEnabled(final Promise promise) {
    new Thread(() -> {
      boolean enabled = NotificationPermissionUtil.isNotificationsEnabled(
        reactContext.getApplicationContext());
      promise.resolve(enabled);
    }).start();
  }

  @ReactMethod
  public void openNotificationPermissionActivity(Promise promise) {
    new Thread(() -> {
      boolean result = NotificationPermissionUtil.openNotificationPermissionActivity(
        reactContext.getApplicationContext());
      promise.resolve(result);
    }).start();
  }

  @ReactMethod
  public void shareText(String shareTitle, String title, String text) {
    Intent shareIntent = new Intent(Intent.ACTION_SEND);
    shareIntent.setType("text/plain");
    shareIntent.putExtra(Intent.EXTRA_TEXT,text);
    shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
    Objects.requireNonNull(reactContext.getCurrentActivity()).startActivity(Intent.createChooser(shareIntent, shareTitle));
  }

  // https://stackoverflow.com/questions/73463341/in-per-app-language-how-to-get-app-locale-in-api-33-if-system-locale-is-diffe
  @ReactMethod
  public void getSystemLocales(Promise promise) {
    Locale locale = null;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      LocaleListCompat list = LocaleManagerCompat.getSystemLocales(reactContext);
      if (!list.isEmpty()) {
        locale = list.get(0);
      } else {
        promise.resolve(null);
        return;
      }
    } else {
      locale = Locale.getDefault();
    }
    if (locale == null) {
      promise.resolve("");
      return;
    }

    // 格式化成 zh_cn、en_us 等
    String language = locale.getLanguage(); // zh, en
    String country = locale.getCountry();   // CN, US
    String localeStr;

    if (!country.isEmpty()) {
      localeStr = language.toLowerCase() + "_" + country.toLowerCase();
    } else {
      localeStr = language.toLowerCase();
    }

    promise.resolve(localeStr);
  }

  /**
   * 打开外屏专用的播放详情页 Activity。
   *
   * 播放页需要隐藏 MIUI 的时钟悬浮层，而那个开关是 Activity 级声明、只在启动时读一次，
   * 所以只能放到独立的 Activity 里。JS 侧不再用 RNN push 打开播放页。
   */
  @ReactMethod
  public void openFlipPlayDetail(Promise promise) {
    try {
      Activity activity = reactContext.getCurrentActivity();
      if (activity == null) {
        promise.reject("ERROR", "no current activity");
        return;
      }
      android.content.Intent intent = new android.content.Intent(activity, cn.toside.music.mobile.FlipPlayDetailActivity.class);
      activity.startActivity(intent);
      activity.overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("ERROR", e);
    }
  }

  /**
   * 关闭外屏播放详情页，回到主界面（列表页带时钟）。
   *
   * finish 之前必须把 ReactContext.mCurrentActivity 交还给主界面：
   * JS 拿到 resolve 后会立刻调 RNN 的 Navigation.push 打开内屏播放页，
   * 而 NavigationModule.activity() 会把当前 Activity 强转成 NavigationActivity。
   * 如果此时还指向 FlipPlayDetailActivity 就直接 ClassCastException 崩溃。
   */
  @ReactMethod
  public void closeFlipPlayDetail(Promise promise) {
    try {
      Activity activity = reactContext.getCurrentActivity();
      if (activity instanceof cn.toside.music.mobile.FlipPlayDetailActivity) {
        cn.toside.music.mobile.FlipPlayDetailActivity.restoreHostActivity();
        activity.finish();
        activity.overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
      }
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("ERROR", e);
    }
  }

  /**
   * 返回窗口真实的绘制尺寸。
   *
   * 折叠屏外屏全屏模式下（supportFlipFullScreen=0），WindowManager 给窗口 1208x1392，
   * 但 mAppBounds 仍是贴边的 810x1392，导致 React Native 的 Dimensions 只拿到 249dp。
   * 这里直接读 decorView 的实际宽高，拿到真实铺满后的尺寸，让 JS 能按整屏布局。
   */
  @ReactMethod
  public void getRealWindowSize(Promise promise) {
    WritableMap params = Arguments.createMap();
    Activity currentActivity = reactContext.getCurrentActivity();
    if (currentActivity == null) {
      params.putInt("width", 0);
      params.putInt("height", 0);
      promise.resolve(params);
      return;
    }
    View decorView = currentActivity.getWindow().getDecorView();
    int width = decorView.getWidth();
    int height = decorView.getHeight();
    android.util.Log.d("LXFLIP", "getRealWindowSize called decor=" + width + "x" + height);
    if (width <= 0 || height <= 0) {
      Rect rect = new Rect();
      currentActivity.getWindow().getWindowManager().getDefaultDisplay().getRectSize(rect);
      width = rect.width();
      height = rect.height();
    }
    android.util.DisplayMetrics dm = new android.util.DisplayMetrics();
    currentActivity.getWindowManager().getDefaultDisplay().getRealMetrics(dm);
    android.util.Log.d("LXFLIP", "realWindow decor=" + width + "x" + height
      + " display=" + dm.widthPixels + "x" + dm.heightPixels + " density=" + dm.density);
    params.putInt("width", width);
    params.putInt("height", height);
    params.putInt("displayWidth", dm.widthPixels);
    params.putInt("displayHeight", dm.heightPixels);
    params.putDouble("density", dm.density);

    // 屏幕挖孔（折叠屏外屏的摄像头模组）的安全边距，单位 px。
    // MIX Flip 2 外屏表现为右侧一条 398px 宽的竖带，内容压上去会被摄像头遮挡。
    int cutoutLeft = 0, cutoutTop = 0, cutoutRight = 0, cutoutBottom = 0;
    // 摄像头孔洞的实际矩形（px，屏幕坐标系），用于把孔包进装饰图形里
    int camLeft = 0, camTop = 0, camRight = 0, camBottom = 0;
    // 所有非空孔洞矩形，按调用方给的顺序原样返回，让 JS 自己决定怎么用
    WritableArray camRects = Arguments.createArray();
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
      android.view.WindowInsets insets = decorView.getRootWindowInsets();
      if (insets != null) {
        android.view.DisplayCutout cutout = insets.getDisplayCutout();
        if (cutout != null) {
          cutoutLeft = cutout.getSafeInsetLeft();
          cutoutTop = cutout.getSafeInsetTop();
          cutoutRight = cutout.getSafeInsetRight();
          cutoutBottom = cutout.getSafeInsetBottom();
          try {
            // getBoundingRects() 返回的是按边排列的槽位（上、下、左、右），
            // 没孔洞的那一边是空矩形 Rect(0,0,0,0)，必须过滤掉。
            // 这里把全部非空矩形都吐给 JS，而不是只取第一个——
            // 外屏有两个镜头孔，需要知道它们各自的矩形才能分别画。
            java.util.List<Rect> rects = cutout.getBoundingRects();
            if (rects != null) {
              int index = 0;
              for (Rect rect : rects) {
                android.util.Log.d("LXFLIP", "cutout rect[" + index + "]="
                  + rect.left + "," + rect.top + "," + rect.right + "," + rect.bottom
                  + " size=" + rect.width() + "x" + rect.height());
                index++;
                if (rect.width() <= 0 || rect.height() <= 0) continue;
                WritableMap item = Arguments.createMap();
                item.putInt("left", rect.left);
                item.putInt("top", rect.top);
                item.putInt("right", rect.right);
                item.putInt("bottom", rect.bottom);
                item.putInt("width", rect.width());
                item.putInt("height", rect.height());
                camRects.pushMap(item);
                if (camLeft == 0 && camTop == 0 && camRight == 0 && camBottom == 0) {
                  camLeft = rect.left;
                  camTop = rect.top;
                  camRight = rect.right;
                  camBottom = rect.bottom;
                }
              }
            }
          } catch (Throwable ignored) {
          }
        }
      }
    }
    // 屏幕旋转方向：0/1/2/3 = 0°/90°/180°/270°，孔洞坐标随坐标系变化，
    // JS 侧需要它来决定黑洞和音谱怎么排布
    int rotation = 0;
    try {
      rotation = currentActivity.getWindowManager().getDefaultDisplay().getRotation();
    } catch (Throwable ignored) {
    }
    // 状态栏高度优先取系统资源，沉浸式模式下 window insets 常被清成 0
    int statusBarInset = 0;
    int resId = reactContext.getResources().getIdentifier("status_bar_height", "dimen", "android");
    if (resId > 0) statusBarInset = reactContext.getResources().getDimensionPixelSize(resId);
    android.util.Log.d("LXFLIP", "insets cutout=" + cutoutLeft + "," + cutoutTop + ","
      + cutoutRight + "," + cutoutBottom + " statusBar=" + statusBarInset
      + " cam=" + camLeft + "," + camTop + "," + camRight + "," + camBottom
      + " rotation=" + rotation + " camRectCount=" + camRects.size());
    params.putInt("cutoutLeft", cutoutLeft);
    params.putInt("cutoutTop", cutoutTop);
    params.putInt("cutoutRight", cutoutRight);
    params.putInt("cutoutBottom", cutoutBottom);
    params.putInt("camLeft", camLeft);
    params.putInt("camTop", camTop);
    params.putInt("camRight", camRight);
    params.putInt("camBottom", camBottom);
    params.putArray("camRects", camRects);
    params.putInt("rotation", rotation);
    params.putInt("statusBarInset", statusBarInset);
    promise.resolve(params);
  }

  @ReactMethod
  public void getWindowSize(Promise promise) {
    WritableMap params = Arguments.createMap();

    Activity currentActivity = reactContext.getCurrentActivity();
    if (currentActivity == null) {
      params.putInt("width", 0);
      params.putInt("height", 0);
      promise.resolve(params);
      return;
    }
    // 获取当前应用可用区域大小
    Window window = currentActivity.getWindow();
    Rect rect = new Rect();
    window.getDecorView().getWindowVisibleDisplayFrame(rect);
    // 沉浸式全屏（supportFlipFullScreen=0）下 getWindowVisibleDisplayFrame 会返回
    // 200000x200000 这类无效值，必须校验，否则 JS 侧会拿到 61538dp 的荒谬尺寸。
    android.util.DisplayMetrics realDm = new android.util.DisplayMetrics();
    currentActivity.getWindowManager().getDefaultDisplay().getRealMetrics(realDm);
    int maxW = realDm.widthPixels * 2 + 100;
    int maxH = realDm.heightPixels * 2 + 100;
    int w = rect.width();
    int h = rect.height();
    if (w <= 0 || w > maxW || h <= 0 || h > maxH) {
      // 兜底：用真实屏幕尺寸
      w = realDm.widthPixels;
      h = realDm.heightPixels;
    }
    params.putInt("width", w);
    params.putInt("height", h);
    promise.resolve(params);
  }

  @ReactMethod
  public void isIgnoringBatteryOptimization(Promise promise) {
    new Thread(() -> {
      boolean result = BatteryOptimizationUtil.isIgnoringBatteryOptimization(
        reactContext.getApplicationContext(),
        reactContext.getPackageName()
      );
      promise.resolve(result);
    }).start();
  }

  @ReactMethod
  public void requestIgnoreBatteryOptimization(Promise promise) {
    new Thread(() -> {
      try {
        boolean result = BatteryOptimizationUtil.requestIgnoreBatteryOptimization(
          reactContext.getApplicationContext(),
          reactContext.getPackageName()
        );
        promise.resolve(result);
      } catch (Exception e) {
        promise.reject("ERROR", e);
      }
    }).start();
  }
}
