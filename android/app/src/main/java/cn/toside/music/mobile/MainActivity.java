package cn.toside.music.mobile;

import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import androidx.annotation.NonNull;
import com.facebook.react.ReactNativeHost;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.modules.deviceinfo.DeviceInfoModule;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.reactnativenavigation.NavigationActivity;

public class MainActivity extends NavigationActivity {

  @Override
  public void onConfigurationChanged(@NonNull Configuration newConfig) {
    super.onConfigurationChanged(newConfig);
    DisplayMetricsHolder.initDisplayMetrics(this);
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
      android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
      android.util.Log.d("LXFLIP", "onConfigChanged " + newConfig.screenWidthDp + "x" + newConfig.screenHeightDp
        + "dpi=" + newConfig.densityDpi + " metrics=" + dm.widthPixels + "x" + dm.heightPixels + "@" + dm.density);
    }
    ReactNativeHost host = ((MainApplication) getApplication()).getReactNativeHost();
    if (host.hasInstance()) {
      ReactContext reactContext = host.getReactInstanceManager().getCurrentReactContext();
      if (reactContext != null) {
        DeviceInfoModule deviceInfoModule = reactContext.getNativeModule(DeviceInfoModule.class);
        if (deviceInfoModule != null) {
          deviceInfoModule.emitUpdateDimensionsEvent();
        }
      }
    }
  }

}
