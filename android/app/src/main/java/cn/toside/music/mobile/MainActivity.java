package cn.toside.music.mobile;

import android.content.res.Configuration;
import android.os.Bundle;
import android.util.DisplayMetrics;

import androidx.annotation.NonNull;

import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.reactnativenavigation.NavigationActivity;

public class MainActivity extends NavigationActivity {

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // 外屏全屏铺满：沉浸式 flag + 真实尺寸注入 + 容器撑宽，见 FlipWindowHelper
    FlipWindowHelper.applyFullScreenWindow(this);
    FlipWindowHelper.applyRealDisplayMetrics(this);
    FlipWindowHelper.attachLayoutSync(this);
  }

  @Override
  public void onConfigurationChanged(@NonNull Configuration newConfig) {
    super.onConfigurationChanged(newConfig);
    DisplayMetrics real = new DisplayMetrics();
    getWindowManager().getDefaultDisplay().getRealMetrics(real);
    if (FlipWindowHelper.isDebuggable(this)) {
      android.util.Log.d("LXFLIP", "onConfigChanged " + newConfig.screenWidthDp + "x" + newConfig.screenHeightDp
        + "dpi=" + newConfig.densityDpi + " real=" + real.widthPixels + "x" + real.heightPixels + "@" + real.density);
    }
    DisplayMetricsHolder.initDisplayMetrics(this);
    FlipWindowHelper.applyRealDisplayMetrics(this);
    FlipWindowHelper.notifyDimensionsChanged(this);

    // 合盖回到外屏：如果 RNN 栈顶是播放详情页，那个页面是内屏布局，
    // 外屏应该切到专门适配的 FlipPlayDetailActivity。通知 JS 处理。
    if (FlipWindowHelper.isOuterScreen(this)) {
      FlipWindowHelper.emitJsEvent(this, "LXScreenFlipped", true);
    }
  }

}
