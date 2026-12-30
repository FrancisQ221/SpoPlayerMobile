const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const PACKAGE_NAME = "com.spoplayer.mobile";
const WIDGETS_PKG = `${PACKAGE_NAME}.widgets`;

// ── XML Resources ───────────────────────────────────────────────────────────

const WIDGET_STRINGS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="widget_mini_label">SpoPlayer · Mini Barra (4×1)</string>
  <string name="widget_classic_label">SpoPlayer · Reproductor (4×2)</string>
  <string name="widget_compact_label">SpoPlayer · Portada (2×2)</string>
  <string name="widget_lyrics_label">SpoPlayer · Letras &amp; Accesos (4×3)</string>
</resources>
`;

const WIDGET_INFO_MINI = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:description="@string/widget_mini_label"
  android:initialLayout="@layout/widget_mini_bar"
  android:minWidth="250dp"
  android:minHeight="48dp"
  android:minResizeWidth="180dp"
  android:minResizeHeight="48dp"
  android:previewLayout="@layout/widget_mini_bar"
  android:resizeMode="horizontal"
  android:targetCellWidth="4"
  android:targetCellHeight="1"
  android:updatePeriodMillis="0"
  android:widgetCategory="home_screen" />
`;

const WIDGET_INFO_CLASSIC = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:description="@string/widget_classic_label"
  android:initialLayout="@layout/widget_classic"
  android:minWidth="250dp"
  android:minHeight="120dp"
  android:minResizeWidth="220dp"
  android:minResizeHeight="110dp"
  android:previewLayout="@layout/widget_classic"
  android:resizeMode="horizontal|vertical"
  android:targetCellWidth="4"
  android:targetCellHeight="2"
  android:updatePeriodMillis="0"
  android:widgetCategory="home_screen" />
`;

const WIDGET_INFO_COMPACT = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:description="@string/widget_compact_label"
  android:initialLayout="@layout/widget_compact"
  android:minWidth="120dp"
  android:minHeight="120dp"
  android:minResizeWidth="110dp"
  android:minResizeHeight="110dp"
  android:previewLayout="@layout/widget_compact"
  android:resizeMode="horizontal|vertical"
  android:targetCellWidth="2"
  android:targetCellHeight="2"
  android:updatePeriodMillis="0"
  android:widgetCategory="home_screen" />
`;

const WIDGET_INFO_LYRICS = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:description="@string/widget_lyrics_label"
  android:initialLayout="@layout/widget_lyrics"
  android:minWidth="250dp"
  android:minHeight="180dp"
  android:minResizeWidth="220dp"
  android:minResizeHeight="160dp"
  android:previewLayout="@layout/widget_lyrics"
  android:resizeMode="horizontal|vertical"
  android:targetCellWidth="4"
  android:targetCellHeight="3"
  android:updatePeriodMillis="0"
  android:widgetCategory="home_screen" />
`;

const DRAWABLES = {
  "ic_w_play.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M8,5v14l11,-7z"/>
</vector>`,
  "ic_w_pause.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M6,19h4V5H6v14zM14,5v14h4V5h-4z"/>
</vector>`,
  "ic_w_next.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M6,18l8.5,-6L6,6v12zM16,6v12h2V6h-2z"/>
</vector>`,
  "ic_w_prev.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M6,6h2v12H6zM9.5,12l8.5,6V6z"/>
</vector>`,
  "ic_w_heart_filled.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M12,21.35l-1.45,-1.32C5.4,15.36 2,12.28 2,8.5 2,5.42 4.42,3 7.5,3c1.74,0 3.41,0.81 4.5,2.09C13.09,3.81 14.76,3 16.5,3 19.58,3 22,5.42 22,8.5c0,3.78 -3.4,6.86 -8.55,11.54L12,21.35z"/>
</vector>`,
  "ic_w_heart_outline.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M16.5,3c-1.74,0 -3.41,0.81 -4.5,2.09C10.91,3.81 9.24,3 7.5,3 4.42,3 2,5.42 2,8.5c0,3.78 3.4,6.86 8.55,11.54L12,21.35l1.45,-1.32C18.6,15.36 22,12.28 22,8.5 22,5.42 19.58,3 16.5,3zM12.1,18.55l-0.1,0.1 -0.1,-0.1C7.14,14.24 4,11.39 4,8.5 4,6.5 5.5,5 7.5,5c1.54,0 3.04,0.99 3.57,2.36h1.87C13.46,5.99 14.96,5 16.5,5c2,0 3.5,1.5 3.5,3.5 0,2.89 -3.14,5.74 -7.9,10.05z"/>
</vector>`,
  "ic_w_shuffle.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M10.59,9.17L5.41,4 4,5.41l5.17,5.17 1.42,-1.41zM14.5,4l2.04,2.04L4,18.59 5.41,20 17.96,7.46 20,9.5V4h-5.5zM14.83,13.41l-1.41,1.41 3.13,3.13L14.5,20H20v-5.5l-2.04,2.04 -3.13,-3.13z"/>
</vector>`,
  "ic_w_music.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M12,3v10.55c-0.59,-0.34 -1.27,-0.55 -2,-0.55 -2.21,0 -4,1.79 -4,4s1.79,4 4,4 4,-1.79 4,-4V7h4V3h-6z"/>
</vector>`,
  "ic_w_playlists.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M15,6H3v2h12V6zM15,10H3v2h12v-2zM3,16h8v-2H3v2zM17,6v8.18c-0.31,-0.11 -0.65,-0.18 -1,-0.18 -1.66,0 -3,1.34 -3,3s1.34,3 3,3 3,-1.34 3,-3V8h3V6h-5z"/>
</vector>`,
  "ic_w_radio.xml": `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="M12,10c-1.1,0 -2,0.9 -2,2s0.9,2 2,2 2,-0.9 2,-2 -0.9,-2 -2,-2zM16.24,7.76l-1.42,1.42C15.54,9.9 16,10.9 16,12s-0.46,2.1 -1.18,2.82l1.42,1.42C17.33,15.16 18,13.66 18,12s-0.67,-3.16 -1.76,-4.24zM7.76,7.76C6.67,8.84 6,10.34 6,12s0.67,3.16 1.76,4.24l1.42,-1.42C8.46,14.1 8,13.1 8,12s0.46,-2.1 1.18,-2.82L7.76,7.76zM19.07,4.93l-1.41,1.41C19.1,7.79 20,9.79 20,12s-0.9,4.21 -2.34,5.66l1.41,1.41C20.88,17.26 22,14.76 22,12s-1.12,-5.26 -2.93,-7.07zM4.93,4.93C3.12,6.74 2,9.24 2,12s1.12,5.26 2.93,7.07l1.41,-1.41C4.9,16.21 4,14.21 4,12s0.9,-4.21 2.34,-5.66L4.93,4.93z"/>
</vector>`,
  "widget_default_bg.xml": `<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <corners android:radius="22dp"/>
  <gradient android:angle="315" android:startColor="#09271C" android:endColor="#0D0F13"/>
  <stroke android:width="1dp" android:color="#4000F59B"/>
</shape>`,
  "widget_lyric_box_bg.xml": `<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <corners android:radius="14dp"/>
  <solid android:color="#59000000"/>
  <stroke android:width="1dp" android:color="#1FFFFFFF"/>
</shape>`,
  "widget_shortcut_bg.xml": `<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <corners android:radius="12dp"/>
  <solid android:color="#1FFFFFFF"/>
  <stroke android:width="1dp" android:color="#1AFFFFFF"/>
</shape>`,
  "widget_badge_circle.xml": `<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="#66000000"/>
</shape>`,
};

const LAYOUT_MINI_BAR = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/w_root"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:padding="2dp">

  <ImageView
    android:id="@+id/w_bg"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:scaleType="fitXY"
    android:src="@drawable/widget_default_bg" />

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:paddingStart="10dp"
    android:paddingEnd="10dp"
    android:paddingTop="8dp"
    android:paddingBottom="7dp">

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="0dp"
      android:layout_weight="1"
      android:gravity="center_vertical"
      android:orientation="horizontal">

      <ImageView
        android:id="@+id/w_cover"
        android:layout_width="42dp"
        android:layout_height="42dp"
        android:scaleType="centerCrop"
        android:src="@drawable/ic_w_music" />

      <LinearLayout
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:layout_marginStart="10dp"
        android:layout_marginEnd="6dp"
        android:orientation="vertical">

        <TextView
          android:id="@+id/w_title"
          android:layout_width="match_parent"
          android:layout_height="wrap_content"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="SpoPlayer"
          android:textColor="#FFFFFF"
          android:textSize="13.5sp"
          android:textStyle="bold" />

        <TextView
          android:id="@+id/w_artist"
          android:layout_width="match_parent"
          android:layout_height="wrap_content"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="Toca para abrir"
          android:textColor="#B3FFFFFF"
          android:textSize="11.5sp" />
      </LinearLayout>

      <ImageView
        android:id="@+id/w_btn_like"
        android:layout_width="29dp"
        android:layout_height="29dp"
        android:padding="6dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_heart_outline" />

      <ImageView
        android:id="@+id/w_btn_prev"
        android:layout_width="29dp"
        android:layout_height="29dp"
        android:padding="5dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_prev" />

      <FrameLayout
        android:id="@+id/w_btn_play_wrap"
        android:layout_width="32dp"
        android:layout_height="32dp"
        android:layout_marginStart="2dp"
        android:layout_marginEnd="2dp">

        <ImageView
          android:id="@+id/w_play_bg"
          android:layout_width="match_parent"
          android:layout_height="match_parent"
          android:scaleType="fitXY" />

        <ImageView
          android:id="@+id/w_btn_play_icon"
          android:layout_width="17dp"
          android:layout_height="17dp"
          android:layout_gravity="center"
          android:scaleType="fitCenter"
          android:src="@drawable/ic_w_play" />
      </FrameLayout>

      <ImageView
        android:id="@+id/w_btn_next"
        android:layout_width="29dp"
        android:layout_height="29dp"
        android:padding="5dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_next" />
    </LinearLayout>

    <ImageView
      android:id="@+id/w_progress"
      android:layout_width="match_parent"
      android:layout_height="3dp"
      android:layout_marginTop="5dp"
      android:scaleType="fitXY" />
  </LinearLayout>
</FrameLayout>
`;

const LAYOUT_CLASSIC = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/w_root"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:padding="2dp">

  <ImageView
    android:id="@+id/w_bg"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:scaleType="fitXY"
    android:src="@drawable/widget_default_bg" />

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:padding="14dp">

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:gravity="center_vertical"
      android:orientation="horizontal">

      <ImageView
        android:id="@+id/w_cover"
        android:layout_width="58dp"
        android:layout_height="58dp"
        android:scaleType="centerCrop"
        android:src="@drawable/ic_w_music" />

      <LinearLayout
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:layout_marginStart="12dp"
        android:orientation="vertical">

        <TextView
          android:id="@+id/w_brand"
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:text="● SpoPlayer"
          android:textColor="#00F59B"
          android:textSize="11sp"
          android:textStyle="bold" />

        <TextView
          android:id="@+id/w_title"
          android:layout_width="match_parent"
          android:layout_height="wrap_content"
          android:layout_marginTop="1dp"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="SpoPlayer"
          android:textColor="#FFFFFF"
          android:textSize="15.5sp"
          android:textStyle="bold" />

        <TextView
          android:id="@+id/w_artist"
          android:layout_width="match_parent"
          android:layout_height="wrap_content"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="Reproduce una canción"
          android:textColor="#B3FFFFFF"
          android:textSize="12sp" />
      </LinearLayout>
    </LinearLayout>

    <ImageView
      android:id="@+id/w_progress"
      android:layout_width="match_parent"
      android:layout_height="5dp"
      android:layout_marginTop="10dp"
      android:scaleType="fitXY" />

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:layout_marginTop="3dp"
      android:orientation="horizontal">

      <TextView
        android:id="@+id/w_time_cur"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:text="0:00"
        android:textColor="#99FFFFFF"
        android:textSize="10.5sp" />

      <TextView
        android:id="@+id/w_time_dur"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="0:00"
        android:textColor="#99FFFFFF"
        android:textSize="10.5sp" />
    </LinearLayout>

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:layout_marginTop="6dp"
      android:gravity="center_vertical"
      android:orientation="horizontal">

      <ImageView
        android:id="@+id/w_btn_shuffle"
        android:layout_width="0dp"
        android:layout_height="34dp"
        android:layout_weight="1"
        android:padding="8dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_shuffle" />

      <ImageView
        android:id="@+id/w_btn_prev"
        android:layout_width="0dp"
        android:layout_height="36dp"
        android:layout_weight="1"
        android:padding="7dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_prev" />

      <FrameLayout
        android:id="@+id/w_btn_play_wrap"
        android:layout_width="96dp"
        android:layout_height="36dp"
        android:layout_marginStart="6dp"
        android:layout_marginEnd="6dp">

        <ImageView
          android:id="@+id/w_play_bg"
          android:layout_width="match_parent"
          android:layout_height="match_parent"
          android:scaleType="fitXY" />

        <ImageView
          android:id="@+id/w_btn_play_icon"
          android:layout_width="20dp"
          android:layout_height="20dp"
          android:layout_gravity="center"
          android:scaleType="fitCenter"
          android:src="@drawable/ic_w_play" />
      </FrameLayout>

      <ImageView
        android:id="@+id/w_btn_next"
        android:layout_width="0dp"
        android:layout_height="36dp"
        android:layout_weight="1"
        android:padding="7dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_next" />

      <ImageView
        android:id="@+id/w_btn_like"
        android:layout_width="0dp"
        android:layout_height="34dp"
        android:layout_weight="1"
        android:padding="8dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_heart_outline" />
    </LinearLayout>
  </LinearLayout>
</FrameLayout>
`;

const LAYOUT_COMPACT = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/w_root"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:padding="2dp">

  <ImageView
    android:id="@+id/w_bg"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:scaleType="fitXY"
    android:src="@drawable/widget_default_bg" />

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="12dp">

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="0dp"
      android:layout_weight="1"
      android:gravity="top|end"
      android:orientation="horizontal">

      <TextView
        android:id="@+id/w_brand_dot"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:text="●"
        android:textColor="#00F59B"
        android:textSize="13sp" />

      <ImageView
        android:id="@+id/w_btn_like"
        android:layout_width="28dp"
        android:layout_height="28dp"
        android:background="@drawable/widget_badge_circle"
        android:padding="6dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_heart_outline" />
    </LinearLayout>

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:orientation="vertical">

      <TextView
        android:id="@+id/w_title"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="SpoPlayer"
        android:textColor="#FFFFFF"
        android:textSize="13sp"
        android:textStyle="bold" />

      <TextView
        android:id="@+id/w_artist"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="Música"
        android:textColor="#CCFFFFFF"
        android:textSize="11sp" />

      <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="7dp"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <ImageView
          android:id="@+id/w_btn_prev"
          android:layout_width="0dp"
          android:layout_height="30dp"
          android:layout_weight="1"
          android:padding="5dp"
          android:scaleType="fitCenter"
          android:src="@drawable/ic_w_prev" />

        <FrameLayout
          android:id="@+id/w_btn_play_wrap"
          android:layout_width="34dp"
          android:layout_height="34dp"
          android:layout_marginStart="4dp"
          android:layout_marginEnd="4dp">

          <ImageView
            android:id="@+id/w_play_bg"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:scaleType="fitXY" />

          <ImageView
            android:id="@+id/w_btn_play_icon"
            android:layout_width="18dp"
            android:layout_height="18dp"
            android:layout_gravity="center"
            android:scaleType="fitCenter"
            android:src="@drawable/ic_w_play" />
        </FrameLayout>

        <ImageView
          android:id="@+id/w_btn_next"
          android:layout_width="0dp"
          android:layout_height="30dp"
          android:layout_weight="1"
          android:padding="5dp"
          android:scaleType="fitCenter"
          android:src="@drawable/ic_w_next" />
      </LinearLayout>
    </LinearLayout>
  </LinearLayout>
</FrameLayout>
`;

const LAYOUT_LYRICS = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/w_root"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:padding="2dp">

  <ImageView
    android:id="@+id/w_bg"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:scaleType="fitXY"
    android:src="@drawable/widget_default_bg" />

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="13dp">

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:gravity="center_vertical"
      android:orientation="horizontal">

      <ImageView
        android:id="@+id/w_cover"
        android:layout_width="42dp"
        android:layout_height="42dp"
        android:scaleType="centerCrop"
        android:src="@drawable/ic_w_music" />

      <LinearLayout
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:layout_marginStart="10dp"
        android:layout_marginEnd="6dp"
        android:orientation="vertical">

        <TextView
          android:id="@+id/w_title"
          android:layout_width="match_parent"
          android:layout_height="wrap_content"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="SpoPlayer"
          android:textColor="#FFFFFF"
          android:textSize="13.5sp"
          android:textStyle="bold" />

        <TextView
          android:id="@+id/w_artist"
          android:layout_width="match_parent"
          android:layout_height="wrap_content"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="Reproduce una canción"
          android:textColor="#B3FFFFFF"
          android:textSize="11.5sp" />
      </LinearLayout>

      <ImageView
        android:id="@+id/w_btn_like"
        android:layout_width="32dp"
        android:layout_height="32dp"
        android:padding="7dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_heart_outline" />

      <ImageView
        android:id="@+id/w_btn_prev"
        android:layout_width="30dp"
        android:layout_height="30dp"
        android:padding="5dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_prev" />

      <FrameLayout
        android:id="@+id/w_btn_play_wrap"
        android:layout_width="34dp"
        android:layout_height="34dp"
        android:layout_marginStart="2dp"
        android:layout_marginEnd="2dp">

        <ImageView
          android:id="@+id/w_play_bg"
          android:layout_width="match_parent"
          android:layout_height="match_parent"
          android:scaleType="fitXY" />

        <ImageView
          android:id="@+id/w_btn_play_icon"
          android:layout_width="18dp"
          android:layout_height="18dp"
          android:layout_gravity="center"
          android:scaleType="fitCenter"
          android:src="@drawable/ic_w_play" />
      </FrameLayout>

      <ImageView
        android:id="@+id/w_btn_next"
        android:layout_width="30dp"
        android:layout_height="30dp"
        android:padding="5dp"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_w_next" />
    </LinearLayout>

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="0dp"
      android:layout_weight="1"
      android:layout_marginTop="9dp"
      android:layout_marginBottom="9dp"
      android:background="@drawable/widget_lyric_box_bg"
      android:gravity="center_vertical"
      android:orientation="vertical"
      android:paddingStart="11dp"
      android:paddingEnd="11dp"
      android:paddingTop="8dp"
      android:paddingBottom="8dp">

      <TextView
        android:id="@+id/w_lyric_prev"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:maxLines="1"
        android:text=""
        android:textColor="#66FFFFFF"
        android:textSize="11sp" />

      <TextView
        android:id="@+id/w_lyric_cur"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:layout_marginBottom="2dp"
        android:ellipsize="end"
        android:maxLines="2"
        android:text="Toca para abrir tus letras sincronizadas"
        android:textColor="#00F59B"
        android:textSize="13.5sp"
        android:textStyle="bold" />

      <TextView
        android:id="@+id/w_lyric_next"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:maxLines="1"
        android:text=""
        android:textColor="#80FFFFFF"
        android:textSize="11sp" />
    </LinearLayout>

    <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:orientation="horizontal">

      <LinearLayout
        android:id="@+id/w_shortcut_likes"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:layout_marginEnd="4dp"
        android:background="@drawable/widget_shortcut_bg"
        android:gravity="center"
        android:orientation="vertical"
        android:paddingTop="7dp"
        android:paddingBottom="7dp">

        <ImageView
          android:id="@+id/w_shortcut_likes_icon"
          android:layout_width="16dp"
          android:layout_height="16dp"
          android:src="@drawable/ic_w_heart_filled" />

        <TextView
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:layout_marginTop="2dp"
          android:maxLines="1"
          android:text="Me Gusta"
          android:textColor="#E6FFFFFF"
          android:textSize="10.5sp"
          android:textStyle="bold" />
      </LinearLayout>

      <LinearLayout
        android:id="@+id/w_shortcut_playlists"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:layout_marginStart="2dp"
        android:layout_marginEnd="2dp"
        android:background="@drawable/widget_shortcut_bg"
        android:gravity="center"
        android:orientation="vertical"
        android:paddingTop="7dp"
        android:paddingBottom="7dp">

        <ImageView
          android:id="@+id/w_shortcut_playlists_icon"
          android:layout_width="16dp"
          android:layout_height="16dp"
          android:src="@drawable/ic_w_playlists" />

        <TextView
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:layout_marginTop="2dp"
          android:maxLines="1"
          android:text="Playlists"
          android:textColor="#E6FFFFFF"
          android:textSize="10.5sp"
          android:textStyle="bold" />
      </LinearLayout>

      <LinearLayout
        android:id="@+id/w_shortcut_radio"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:layout_marginStart="4dp"
        android:background="@drawable/widget_shortcut_bg"
        android:gravity="center"
        android:orientation="vertical"
        android:paddingTop="7dp"
        android:paddingBottom="7dp">

        <ImageView
          android:id="@+id/w_shortcut_radio_icon"
          android:layout_width="16dp"
          android:layout_height="16dp"
          android:src="@drawable/ic_w_radio" />

        <TextView
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:layout_marginTop="2dp"
          android:maxLines="1"
          android:text="Radio"
          android:textColor="#E6FFFFFF"
          android:textSize="10.5sp"
          android:textStyle="bold" />
      </LinearLayout>
    </LinearLayout>
  </LinearLayout>
</FrameLayout>
`;

// ── Kotlin Sources ──────────────────────────────────────────────────────────

const KT_STORE = `package ${WIDGETS_PKG}

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class WidgetState(
  val title: String = "SpoPlayer",
  val artist: String = "Toca para abrir",
  val coverUrl: String = "",
  val isPlaying: Boolean = false,
  val isLiked: Boolean = false,
  val shuffle: Boolean = false,
  val positionMs: Long = 0L,
  val durationMs: Long = 0L,
  val lyricPrev: String = "",
  val lyricCur: String = "Toca para abrir tus letras sincronizadas",
  val lyricNext: String = "",
  val fallbackAccent: String = "#00F59B",
  val style: String = "tinted",
  val trackColor: Int = Color.parseColor("#00F59B"),
  val trackDarkBg: Int = Color.parseColor("#09271C"),
)

object SpoPlayerWidgetStore {
  private const val PREFS = "spoplayer_widgets_prefs"
  private const val KEY_STATE = "state_json"
  private const val KEY_STYLE = "widget_style"
  private const val KEY_COLOR_URL = "cached_color_url"
  private const val KEY_ACCENT_INT = "cached_accent_int"
  private const val KEY_DARK_INT = "cached_dark_int"
  private const val COVER_FILE = "widget_cover.jpg"

  private val executor = Executors.newSingleThreadExecutor()

  @Volatile
  private var lastLoadedUrl: String? = null

  @Volatile
  private var cachedCoverBitmap: Bitmap? = null

  fun getStyle(context: Context): String {
    val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return sp.getString(KEY_STYLE, "tinted") ?: "tinted"
  }

  fun setStyle(context: Context, style: String) {
    val normalized = when (style) {
      "glass", "oled", "tinted" -> style
      else -> "tinted"
    }
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_STYLE, normalized)
      .apply()
    SpoPlayerWidgetRenderer.updateAll(context)
  }

  fun readState(context: Context): WidgetState {
    val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val style = sp.getString(KEY_STYLE, "tinted") ?: "tinted"
    val raw = sp.getString(KEY_STATE, null)
    val json = try {
      if (raw.isNullOrBlank()) JSONObject() else JSONObject(raw)
    } catch (_: Exception) {
      JSONObject()
    }
    val fallbackHex = json.optString("fallbackAccent", "#00F59B").ifBlank { "#00F59B" }
    val fallbackAccentInt = try {
      Color.parseColor(fallbackHex)
    } catch (_: Exception) {
      Color.parseColor("#00F59B")
    }
    val cachedAccent = sp.getInt(KEY_ACCENT_INT, fallbackAccentInt)
    val cachedDark = sp.getInt(KEY_DARK_INT, deriveDarkTint(cachedAccent))

    return WidgetState(
      title = json.optString("title", "SpoPlayer").ifBlank { "SpoPlayer" },
      artist = json.optString("artist", "Toca para abrir").ifBlank { "Toca para abrir" },
      coverUrl = json.optString("coverUrl", ""),
      isPlaying = json.optBoolean("isPlaying", false),
      isLiked = json.optBoolean("isLiked", false),
      shuffle = json.optBoolean("shuffle", false),
      positionMs = json.optLong("positionMs", 0L),
      durationMs = json.optLong("durationMs", 0L),
      lyricPrev = json.optString("lyricPrev", ""),
      lyricCur = json.optString("lyricCur", "Toca para abrir tus letras sincronizadas")
        .ifBlank { "Toca para abrir tus letras sincronizadas" },
      lyricNext = json.optString("lyricNext", ""),
      fallbackAccent = fallbackHex,
      style = style,
      trackColor = cachedAccent,
      trackDarkBg = cachedDark,
    )
  }

  fun updateFromJson(context: Context, payloadJson: String) {
    val appCtx = context.applicationContext
    val sp = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val incoming = try { JSONObject(payloadJson) } catch (_: Exception) { return }
    val incomingStyle = incoming.optString("style", "")
    val editor = sp.edit().putString(KEY_STATE, payloadJson)
    if (incomingStyle == "glass" || incomingStyle == "oled" || incomingStyle == "tinted") {
      editor.putString(KEY_STYLE, incomingStyle)
    }
    editor.apply()

    val coverUrl = incoming.optString("coverUrl", "")
    val prevColorUrl = sp.getString(KEY_COLOR_URL, "") ?: ""

    if (coverUrl.isNotBlank() && (coverUrl != prevColorUrl || cachedCoverBitmap == null)) {
      // Update text/controls + download cover & extract dominant color off the RN/main thread
      executor.execute {
        SpoPlayerWidgetRenderer.updateAll(appCtx)
        val bmp = downloadBitmap(coverUrl)
        if (bmp != null) {
          saveCoverToDisk(appCtx, bmp)
          cachedCoverBitmap = bmp
          lastLoadedUrl = coverUrl
          val accent = extractVibrantDominantColor(bmp)
          val darkBg = deriveDarkTint(accent)
          sp.edit()
            .putString(KEY_COLOR_URL, coverUrl)
            .putInt(KEY_ACCENT_INT, accent)
            .putInt(KEY_DARK_INT, darkBg)
            .apply()
          SpoPlayerWidgetRenderer.updateAll(appCtx)
        }
      }
    } else {
      executor.execute {
        SpoPlayerWidgetRenderer.updateAll(appCtx)
      }
    }
  }

  fun getCoverBitmap(context: Context): Bitmap? {
    val mem = cachedCoverBitmap
    if (mem != null && !mem.isRecycled) return mem
    val f = File(context.cacheDir, COVER_FILE)
    if (!f.exists()) return null
    val loaded = try { BitmapFactory.decodeFile(f.absolutePath) } catch (_: Exception) { null }
    if (loaded != null) cachedCoverBitmap = loaded
    return loaded
  }

  private fun saveCoverToDisk(context: Context, bmp: Bitmap) {
    try {
      val f = File(context.cacheDir, COVER_FILE)
      f.outputStream().use { out ->
        bmp.compress(Bitmap.CompressFormat.JPEG, 88, out)
      }
    } catch (_: Exception) {
    }
  }

  fun extractArtworkPalette(rawUrl: String): String? {
    val thumbUrl = toCompactArtworkUrl(rawUrl, 120)
    val bmp = if (rawUrl.isNotBlank() && (rawUrl == lastLoadedUrl || thumbUrl == lastLoadedUrl) && cachedCoverBitmap != null) {
      cachedCoverBitmap
    } else {
      downloadBitmap(thumbUrl, 120)
    } ?: return null
    val accent = extractVibrantDominantColor(bmp)
    val darkBg = deriveDarkTint(accent)
    val accentHex = String.format("#%06X", 0xFFFFFF and accent)
    val darkHex = String.format("#%06X", 0xFFFFFF and darkBg)
    return JSONObject().put("accent", accentHex).put("darkBg", darkHex).toString()
  }

  private fun toCompactArtworkUrl(rawUrl: String, size: Int): String {
    if (rawUrl.isBlank()) return rawUrl
    val lower = rawUrl.lowercase()
    if (lower.contains("googleusercontent.com") || lower.contains("ggpht.com")) {
      val suffix = "=w$size-h$size-l80-rj"
      val wh = Regex("=w\\\\d+-h\\\\d+(?:-[a-zA-Z0-9_-]+)*")
      if (wh.containsMatchIn(rawUrl)) return wh.replace(rawUrl, suffix)
      val s = Regex("=s\\\\d+(?:-[a-zA-Z0-9_-]+)*")
      if (s.containsMatchIn(rawUrl)) return s.replace(rawUrl, suffix)
      return rawUrl + suffix
    }
    if (lower.contains("i.ytimg.com/vi/")) {
      return rawUrl.replace(Regex("/(maxresdefault|sddefault|hqdefault|mqdefault)\\\\.jpg"), if (size <= 160) "/default.jpg" else "/mqdefault.jpg")
    }
    return rawUrl
  }

  private fun downloadBitmap(rawUrl: String, target: Int = 240): Bitmap? {
    var conn: HttpURLConnection? = null
    return try {
      val url = URL(toCompactArtworkUrl(rawUrl, target))
      conn = (url.openConnection() as HttpURLConnection).apply {
        connectTimeout = 5000
        readTimeout = 6000
        doInput = true
        setRequestProperty("User-Agent", "Mozilla/5.0 SpoPlayerMobile")
      }
      conn.connect()
      if (conn.responseCode !in 200..299) return null
      val bytes = conn.inputStream.readBytes()
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
      var sample = 1
      while (bounds.outWidth / sample > target * 2 || bounds.outHeight / sample > target * 2) {
        sample *= 2
      }
      val opts = BitmapFactory.Options().apply {
        inSampleSize = sample
        inPreferredConfig = Bitmap.Config.RGB_565
      }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
    } catch (_: OutOfMemoryError) {
      null
    } catch (_: Exception) {
      null
    } finally {
      try { conn?.disconnect() } catch (_: Exception) {}
    }
  }

  /**
   * Quantized HSV-weighted dominant color extractor for the current song's artwork.
   * Zero external dependencies, runs in <1ms on a 32x32 sample.
   */
  private fun extractVibrantDominantColor(src: Bitmap): Int {
    val sample = Bitmap.createScaledBitmap(src, 32, 32, true)
    val hsv = FloatArray(3)
    // Bucket by 12 hue bins (30 deg each) + track weighted RGB sums
    val bins = 12
    val weightSum = FloatArray(bins)
    val rSum = FloatArray(bins)
    val gSum = FloatArray(bins)
    val bSum = FloatArray(bins)

    var allR = 0f
    var allG = 0f
    var allB = 0f
    var allCount = 0f

    for (y in 0 until sample.height) {
      for (x in 0 until sample.width) {
        val px = sample.getPixel(x, y)
        val r = Color.red(px)
        val g = Color.green(px)
        val b = Color.blue(px)
        Color.RGBToHSV(r, g, b, hsv)
        val sat = hsv[1]
        val valB = hsv[2]
        if (valB < 0.12f) continue
        allR += r; allG += g; allB += b; allCount += 1f
        if (sat < 0.18f || valB > 0.96f) continue
        val bin = ((hsv[0] / 30f).toInt()).coerceIn(0, bins - 1)
        val weight = sat * sat * (0.4f + valB * 0.6f)
        weightSum[bin] += weight
        rSum[bin] += r * weight
        gSum[bin] += g * weight
        bSum[bin] += b * weight
      }
    }
    if (sample !== src) sample.recycle()

    var bestBin = -1
    var bestWeight = 0f
    for (i in 0 until bins) {
      if (weightSum[i] > bestWeight) {
        bestWeight = weightSum[i]
        bestBin = i
      }
    }

    val baseColor = if (bestBin >= 0 && bestWeight > 0.5f) {
      val w = weightSum[bestBin]
      Color.rgb((rSum[bestBin] / w).roundToInt(), (gSum[bestBin] / w).roundToInt(), (bSum[bestBin] / w).roundToInt())
    } else if (allCount > 0f) {
      Color.rgb((allR / allCount).roundToInt(), (allG / allCount).roundToInt(), (allB / allCount).roundToInt())
    } else {
      Color.parseColor("#00F59B")
    }

    // Lift brightness/saturation slightly so buttons & lyric accents pop cleanly on dark cards
    Color.colorToHSV(baseColor, hsv)
    if (hsv[1] > 0.08f) {
      hsv[1] = min(0.92f, max(0.42f, hsv[1] * 1.1f))
      hsv[2] = min(0.96f, max(0.76f, hsv[2] * 1.15f))
    } else {
      hsv[2] = min(0.95f, max(0.82f, hsv[2]))
    }
    return Color.HSVToColor(hsv)
  }

  private fun deriveDarkTint(accent: Int): Int {
    val hsv = FloatArray(3)
    Color.colorToHSV(accent, hsv)
    hsv[1] = min(0.72f, hsv[1] * 0.85f)
    hsv[2] = 0.28f
    return Color.HSVToColor(hsv)
  }

  fun contrastTextFor(bgColor: Int): Int {
    val lum = (0.299 * Color.red(bgColor) + 0.587 * Color.green(bgColor) + 0.114 * Color.blue(bgColor)) / 255.0
    return if (lum > 0.58) Color.parseColor("#0A0D0E") else Color.WHITE
  }

  fun drawBackgroundBitmap(
    width: Int,
    height: Int,
    radiusPx: Float,
    state: WidgetState,
  ): Bitmap {
    val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val rect = RectF(1.5f, 1.5f, width - 1.5f, height - 1.5f)
    val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 2f
    }

    when (state.style) {
      "oled" -> {
        fill.color = Color.argb(246, 6, 6, 9)
        stroke.color = Color.argb(38, 255, 255, 255)
      }
      "glass" -> {
        fill.shader = LinearGradient(
          0f, 0f, width.toFloat(), height.toFloat(),
          Color.argb(214, 24, 28, 36),
          Color.argb(228, 12, 14, 19),
          Shader.TileMode.CLAMP,
        )
        stroke.color = Color.argb(46, 255, 255, 255)
      }
      else -> {
        // Default: dynamic tint extracted from the CURRENT SONG's artwork
        val darkEnd = Color.argb(248, 12, 14, 18)
        fill.shader = LinearGradient(
          0f, 0f, width.toFloat(), height.toFloat(),
          state.trackDarkBg,
          darkEnd,
          Shader.TileMode.CLAMP,
        )
        stroke.color = Color.argb(
          86,
          Color.red(state.trackColor),
          Color.green(state.trackColor),
          Color.blue(state.trackColor),
        )
      }
    }

    canvas.drawRoundRect(rect, radiusPx, radiusPx, fill)
    canvas.drawRoundRect(rect, radiusPx, radiusPx, stroke)
    return bmp
  }

  fun drawSquareBackgroundBitmap(
    size: Int,
    radiusPx: Float,
    cover: Bitmap?,
    state: WidgetState,
  ): Bitmap {
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val rect = RectF(0f, 0f, size.toFloat(), size.toFloat())

    if (cover != null) {
      val shader = BitmapShader(cover, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
      val scale = max(size.toFloat() / cover.width, size.toFloat() / cover.height)
      val dx = (size - cover.width * scale) / 2f
      val dy = (size - cover.height * scale) / 2f
      val matrix = Matrix().apply {
        setScale(scale, scale)
        postTranslate(dx, dy)
      }
      shader.setLocalMatrix(matrix)
      val imgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.shader = shader }
      canvas.drawRoundRect(rect, radiusPx, radiusPx, imgPaint)
    } else {
      val bg = drawBackgroundBitmap(size, size, radiusPx, state)
      canvas.drawBitmap(bg, 0f, 0f, null)
      bg.recycle()
    }

    // Dark bottom scrim so text/controls remain ultra readable
    val scrim = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = LinearGradient(
        0f, 0f, 0f, size.toFloat(),
        intArrayOf(
          Color.argb(65, 0, 0, 0),
          Color.argb(95, 0, 0, 0),
          Color.argb(232, 0, 0, 0),
        ),
        floatArrayOf(0f, 0.45f, 1f),
        Shader.TileMode.CLAMP,
      )
    }
    canvas.drawRoundRect(rect, radiusPx, radiusPx, scrim)

    val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 2.5f
      color = Color.argb(
        92,
        Color.red(state.trackColor),
        Color.green(state.trackColor),
        Color.blue(state.trackColor),
      )
    }
    canvas.drawRoundRect(RectF(1.25f, 1.25f, size - 1.25f, size - 1.25f), radiusPx, radiusPx, stroke)
    return bmp
  }

  fun drawRoundedCover(cover: Bitmap, size: Int, radiusPx: Float): Bitmap {
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val shader = BitmapShader(cover, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    val scale = max(size.toFloat() / cover.width, size.toFloat() / cover.height)
    val dx = (size - cover.width * scale) / 2f
    val dy = (size - cover.height * scale) / 2f
    val matrix = Matrix().apply {
      setScale(scale, scale)
      postTranslate(dx, dy)
    }
    shader.setLocalMatrix(matrix)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.shader = shader }
    canvas.drawRoundRect(RectF(0f, 0f, size.toFloat(), size.toFloat()), radiusPx, radiusPx, paint)
    return out
  }

  fun drawPillBitmap(width: Int, height: Int, color: Int): Bitmap {
    val out = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
    val r = height / 2f
    canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), r, r, paint)
    return out
  }

  fun drawProgressBitmap(width: Int, height: Int, ratio: Float, accentColor: Int): Bitmap {
    val out = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val r = height / 2f
    val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(46, 255, 255, 255) }
    canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), r, r, track)
    val clamped = ratio.coerceIn(0f, 1f)
    if (clamped > 0.01f) {
      val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accentColor }
      val fw = max(height.toFloat(), width * clamped)
      canvas.drawRoundRect(RectF(0f, 0f, fw, height.toFloat()), r, r, fill)
    }
    return out
  }

  fun formatMs(ms: Long): String {
    if (ms <= 0L) return "0:00"
    val totalSec = ms / 1000L
    val mins = totalSec / 60L
    val secs = totalSec % 60L
    return "$mins:\${secs.toString().padStart(2, '0')}"
  }
}
`;

const KT_RENDERER = `package ${WIDGETS_PKG}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import ${PACKAGE_NAME}.MainActivity
import ${PACKAGE_NAME}.R

object SpoPlayerWidgetRenderer {
  const val ACTION_PLAY_PAUSE = "${PACKAGE_NAME}.WIDGET_PLAY_PAUSE"
  const val ACTION_NEXT = "${PACKAGE_NAME}.WIDGET_NEXT"
  const val ACTION_PREV = "${PACKAGE_NAME}.WIDGET_PREV"
  const val ACTION_TOGGLE_LIKE = "${PACKAGE_NAME}.WIDGET_TOGGLE_LIKE"
  const val ACTION_TOGGLE_SHUFFLE = "${PACKAGE_NAME}.WIDGET_TOGGLE_SHUFFLE"

  private fun actionIntent(context: Context, action: String, reqCode: Int): PendingIntent {
    val intent = Intent(context, SpoPlayerWidgetActionReceiver::class.java).apply {
      this.action = action
    }
    return PendingIntent.getBroadcast(
      context,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun openAppIntent(context: Context, uriStr: String, reqCode: Int): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).apply {
      action = Intent.ACTION_VIEW
      data = Uri.parse(uriStr)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    return PendingIntent.getActivity(
      context,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  fun updateAll(context: Context) {
    val mgr = AppWidgetManager.getInstance(context)
    val miniIds = mgr.getAppWidgetIds(ComponentName(context, MiniBarWidgetProvider::class.java))
    val classicIds = mgr.getAppWidgetIds(ComponentName(context, ClassicPlayerWidgetProvider::class.java))
    val compactIds = mgr.getAppWidgetIds(ComponentName(context, CompactCoverWidgetProvider::class.java))
    val lyricsIds = mgr.getAppWidgetIds(ComponentName(context, LyricsShortcutsWidgetProvider::class.java))

    // Zero bitmap allocations when no SpoPlayer widgets are placed on the home screen
    if (miniIds.isEmpty() && classicIds.isEmpty() && compactIds.isEmpty() && lyricsIds.isEmpty()) {
      return
    }

    val state = SpoPlayerWidgetStore.readState(context)

    if (miniIds.isNotEmpty()) {
      try {
        val views = buildMiniBar(context, state)
        miniIds.forEach { id -> mgr.updateAppWidget(id, views) }
      } catch (_: Throwable) {}
    }
    if (classicIds.isNotEmpty()) {
      try {
        val views = buildClassic(context, state)
        classicIds.forEach { id -> mgr.updateAppWidget(id, views) }
      } catch (_: Throwable) {}
    }
    if (compactIds.isNotEmpty()) {
      try {
        val views = buildCompact(context, state)
        compactIds.forEach { id -> mgr.updateAppWidget(id, views) }
      } catch (_: Throwable) {}
    }
    if (lyricsIds.isNotEmpty()) {
      try {
        val views = buildLyrics(context, state)
        lyricsIds.forEach { id -> mgr.updateAppWidget(id, views) }
      } catch (_: Throwable) {}
    }
  }

  private fun applyCommon(views: RemoteViews, context: Context, state: WidgetState) {
    val accent = state.trackColor
    val btnIconColor = SpoPlayerWidgetStore.contrastTextFor(accent)
    views.setTextViewText(R.id.w_title, state.title)
    views.setTextViewText(R.id.w_artist, state.artist)
    views.setImageViewResource(
      R.id.w_btn_play_icon,
      if (state.isPlaying) R.drawable.ic_w_pause else R.drawable.ic_w_play,
    )
    views.setInt(R.id.w_btn_play_icon, "setColorFilter", btnIconColor)
    views.setOnClickPendingIntent(R.id.w_root, openAppIntent(context, "spoplayer://widget/player", 101))
    views.setOnClickPendingIntent(R.id.w_btn_play_wrap, actionIntent(context, ACTION_PLAY_PAUSE, 201))
  }

  fun buildMiniBar(context: Context, state: WidgetState): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_mini_bar)
    applyCommon(views, context, state)

    views.setImageViewBitmap(
      R.id.w_bg,
      SpoPlayerWidgetStore.drawBackgroundBitmap(640, 132, 38f, state),
    )
    val cover = SpoPlayerWidgetStore.getCoverBitmap(context)
    if (cover != null) {
      views.setImageViewBitmap(R.id.w_cover, SpoPlayerWidgetStore.drawRoundedCover(cover, 128, 22f))
    } else {
      views.setImageViewResource(R.id.w_cover, R.drawable.ic_w_music)
    }

    views.setImageViewBitmap(R.id.w_play_bg, SpoPlayerWidgetStore.drawPillBitmap(84, 84, state.trackColor))
    views.setImageViewResource(
      R.id.w_btn_like,
      if (state.isLiked) R.drawable.ic_w_heart_filled else R.drawable.ic_w_heart_outline,
    )
    views.setInt(
      R.id.w_btn_like,
      "setColorFilter",
      if (state.isLiked) state.trackColor else Color.argb(190, 255, 255, 255),
    )
    views.setInt(R.id.w_btn_prev, "setColorFilter", Color.argb(230, 255, 255, 255))
    views.setInt(R.id.w_btn_next, "setColorFilter", Color.argb(230, 255, 255, 255))

    val ratio = if (state.durationMs > 0L) state.positionMs.toFloat() / state.durationMs.toFloat() else 0f
    views.setImageViewBitmap(R.id.w_progress, SpoPlayerWidgetStore.drawProgressBitmap(520, 8, ratio, state.trackColor))

    views.setOnClickPendingIntent(R.id.w_btn_like, actionIntent(context, ACTION_TOGGLE_LIKE, 202))
    views.setOnClickPendingIntent(R.id.w_btn_prev, actionIntent(context, ACTION_PREV, 209))
    views.setOnClickPendingIntent(R.id.w_btn_next, actionIntent(context, ACTION_NEXT, 203))
    return views
  }

  fun buildClassic(context: Context, state: WidgetState): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_classic)
    applyCommon(views, context, state)

    views.setImageViewBitmap(
      R.id.w_bg,
      SpoPlayerWidgetStore.drawBackgroundBitmap(640, 320, 44f, state),
    )
    views.setTextColor(R.id.w_brand, state.trackColor)
    val cover = SpoPlayerWidgetStore.getCoverBitmap(context)
    if (cover != null) {
      views.setImageViewBitmap(R.id.w_cover, SpoPlayerWidgetStore.drawRoundedCover(cover, 160, 28f))
    } else {
      views.setImageViewResource(R.id.w_cover, R.drawable.ic_w_music)
    }

    val ratio = if (state.durationMs > 0L) state.positionMs.toFloat() / state.durationMs.toFloat() else 0f
    views.setImageViewBitmap(R.id.w_progress, SpoPlayerWidgetStore.drawProgressBitmap(560, 12, ratio, state.trackColor))
    views.setTextViewText(R.id.w_time_cur, SpoPlayerWidgetStore.formatMs(state.positionMs))
    views.setTextViewText(R.id.w_time_dur, SpoPlayerWidgetStore.formatMs(state.durationMs))

    views.setImageViewBitmap(R.id.w_play_bg, SpoPlayerWidgetStore.drawPillBitmap(200, 76, state.trackColor))
    views.setInt(
      R.id.w_btn_shuffle,
      "setColorFilter",
      if (state.shuffle) state.trackColor else Color.argb(165, 255, 255, 255),
    )
    views.setInt(R.id.w_btn_prev, "setColorFilter", Color.argb(235, 255, 255, 255))
    views.setInt(R.id.w_btn_next, "setColorFilter", Color.argb(235, 255, 255, 255))
    views.setImageViewResource(
      R.id.w_btn_like,
      if (state.isLiked) R.drawable.ic_w_heart_filled else R.drawable.ic_w_heart_outline,
    )
    views.setInt(
      R.id.w_btn_like,
      "setColorFilter",
      if (state.isLiked) state.trackColor else Color.argb(190, 255, 255, 255),
    )

    views.setOnClickPendingIntent(R.id.w_btn_shuffle, actionIntent(context, ACTION_TOGGLE_SHUFFLE, 204))
    views.setOnClickPendingIntent(R.id.w_btn_prev, actionIntent(context, ACTION_PREV, 205))
    views.setOnClickPendingIntent(R.id.w_btn_next, actionIntent(context, ACTION_NEXT, 206))
    views.setOnClickPendingIntent(R.id.w_btn_like, actionIntent(context, ACTION_TOGGLE_LIKE, 207))
    return views
  }

  fun buildCompact(context: Context, state: WidgetState): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_compact)
    applyCommon(views, context, state)

    val cover = SpoPlayerWidgetStore.getCoverBitmap(context)
    views.setImageViewBitmap(
      R.id.w_bg,
      SpoPlayerWidgetStore.drawSquareBackgroundBitmap(340, 48f, cover, state),
    )
    views.setTextColor(R.id.w_brand_dot, state.trackColor)
    views.setImageViewBitmap(R.id.w_play_bg, SpoPlayerWidgetStore.drawPillBitmap(84, 84, state.trackColor))
    views.setImageViewResource(
      R.id.w_btn_like,
      if (state.isLiked) R.drawable.ic_w_heart_filled else R.drawable.ic_w_heart_outline,
    )
    views.setInt(
      R.id.w_btn_like,
      "setColorFilter",
      if (state.isLiked) state.trackColor else Color.argb(215, 255, 255, 255),
    )
    views.setInt(R.id.w_btn_prev, "setColorFilter", Color.argb(235, 255, 255, 255))
    views.setInt(R.id.w_btn_next, "setColorFilter", Color.argb(235, 255, 255, 255))
    views.setOnClickPendingIntent(R.id.w_btn_like, actionIntent(context, ACTION_TOGGLE_LIKE, 208))
    views.setOnClickPendingIntent(R.id.w_btn_prev, actionIntent(context, ACTION_PREV, 210))
    views.setOnClickPendingIntent(R.id.w_btn_next, actionIntent(context, ACTION_NEXT, 211))
    return views
  }

  fun buildLyrics(context: Context, state: WidgetState): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_lyrics)
    applyCommon(views, context, state)

    views.setImageViewBitmap(
      R.id.w_bg,
      SpoPlayerWidgetStore.drawBackgroundBitmap(640, 460, 44f, state),
    )
    val cover = SpoPlayerWidgetStore.getCoverBitmap(context)
    if (cover != null) {
      views.setImageViewBitmap(R.id.w_cover, SpoPlayerWidgetStore.drawRoundedCover(cover, 128, 22f))
    } else {
      views.setImageViewResource(R.id.w_cover, R.drawable.ic_w_music)
    }

    views.setImageViewBitmap(R.id.w_play_bg, SpoPlayerWidgetStore.drawPillBitmap(84, 84, state.trackColor))
    views.setImageViewResource(
      R.id.w_btn_like,
      if (state.isLiked) R.drawable.ic_w_heart_filled else R.drawable.ic_w_heart_outline,
    )
    views.setInt(
      R.id.w_btn_like,
      "setColorFilter",
      if (state.isLiked) state.trackColor else Color.argb(195, 255, 255, 255),
    )
    views.setInt(R.id.w_btn_prev, "setColorFilter", Color.argb(235, 255, 255, 255))
    views.setInt(R.id.w_btn_next, "setColorFilter", Color.argb(235, 255, 255, 255))
    views.setOnClickPendingIntent(R.id.w_btn_like, actionIntent(context, ACTION_TOGGLE_LIKE, 212))
    views.setOnClickPendingIntent(R.id.w_btn_prev, actionIntent(context, ACTION_PREV, 213))
    views.setOnClickPendingIntent(R.id.w_btn_next, actionIntent(context, ACTION_NEXT, 214))

    views.setTextViewText(R.id.w_lyric_prev, state.lyricPrev)
    views.setViewVisibility(R.id.w_lyric_prev, if (state.lyricPrev.isBlank()) View.GONE else View.VISIBLE)
    views.setTextViewText(R.id.w_lyric_cur, state.lyricCur)
    views.setTextColor(R.id.w_lyric_cur, state.trackColor)
    views.setTextViewText(R.id.w_lyric_next, state.lyricNext)
    views.setViewVisibility(R.id.w_lyric_next, if (state.lyricNext.isBlank()) View.GONE else View.VISIBLE)

    views.setInt(R.id.w_shortcut_likes_icon, "setColorFilter", state.trackColor)
    views.setInt(R.id.w_shortcut_playlists_icon, "setColorFilter", state.trackColor)
    views.setInt(R.id.w_shortcut_radio_icon, "setColorFilter", state.trackColor)

    views.setOnClickPendingIntent(R.id.w_shortcut_likes, openAppIntent(context, "spoplayer://widget/likes", 102))
    views.setOnClickPendingIntent(R.id.w_shortcut_playlists, openAppIntent(context, "spoplayer://widget/playlists", 103))
    views.setOnClickPendingIntent(R.id.w_shortcut_radio, openAppIntent(context, "spoplayer://widget/radio", 104))
    return views
  }
}
`;

const KT_PROVIDERS = `package ${WIDGETS_PKG}

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import ${PACKAGE_NAME}.MainActivity

abstract class BaseSpoPlayerWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    SpoPlayerWidgetRenderer.updateAll(context)
  }
}

class MiniBarWidgetProvider : BaseSpoPlayerWidgetProvider()
class ClassicPlayerWidgetProvider : BaseSpoPlayerWidgetProvider()
class CompactCoverWidgetProvider : BaseSpoPlayerWidgetProvider()
class LyricsShortcutsWidgetProvider : BaseSpoPlayerWidgetProvider()

class SpoPlayerWidgetActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val actionName = when (intent.action) {
      SpoPlayerWidgetRenderer.ACTION_PLAY_PAUSE -> "play_pause"
      SpoPlayerWidgetRenderer.ACTION_NEXT -> "next"
      SpoPlayerWidgetRenderer.ACTION_PREV -> "prev"
      SpoPlayerWidgetRenderer.ACTION_TOGGLE_LIKE -> "toggle_like"
      SpoPlayerWidgetRenderer.ACTION_TOGGLE_SHUFFLE -> "toggle_shuffle"
      else -> return
    }

    val delivered = SpoPlayerWidgetsModule.emitAction(actionName)
    if (!delivered) {
      val launch = Intent(context, MainActivity::class.java).apply {
        action = Intent.ACTION_VIEW
        data = Uri.parse("spoplayer://widget/player")
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
      context.startActivity(launch)
    }
  }
}
`;

const KT_MODULE = `package ${WIDGETS_PKG}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.lang.ref.WeakReference

class SpoPlayerWidgetsModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  companion object {
    private var activeContextRef: WeakReference<ReactApplicationContext>? = null

    @JvmStatic
    fun emitAction(action: String): Boolean {
      val ctx = activeContextRef?.get()
      if (ctx == null) {
        android.util.Log.w("SpoPlayerMedia", "emitAction($action): activeContextRef is null")
        return false
      }
      if (!ctx.hasActiveReactInstance() && !ctx.isBridgeless()) {
        android.util.Log.w("SpoPlayerMedia", "emitAction($action): no active RN instance")
        return false
      }
      return try {
        ctx.emitDeviceEvent("spoplayer_widget_action", action)
        true
      } catch (t: Throwable) {
        android.util.Log.w("SpoPlayerMedia", "emitAction($action) threw: \${t.message}")
        false
      }
    }
  }

  init {
    activeContextRef = WeakReference(reactContext)
  }

  override fun getName(): String = "SpoPlayerWidgets"

  @ReactMethod
  fun updateWidgetState(payloadJson: String) {
    SpoPlayerWidgetStore.updateFromJson(reactApplicationContext, payloadJson)
  }

  @ReactMethod
  fun setWidgetStyle(style: String) {
    SpoPlayerWidgetStore.setStyle(reactApplicationContext, style)
  }

  @ReactMethod
  fun getWidgetStyle(promise: Promise) {
    promise.resolve(SpoPlayerWidgetStore.getStyle(reactApplicationContext))
  }

  @ReactMethod
  fun refreshWidgets() {
    SpoPlayerWidgetRenderer.updateAll(reactApplicationContext)
  }

  @ReactMethod
  fun extractArtworkColor(rawUrl: String, promise: Promise) {
    Thread {
      try {
        val result = SpoPlayerWidgetStore.extractArtworkPalette(rawUrl)
        promise.resolve(result)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }.start()
  }

  @ReactMethod
  fun getNetworkInfo(promise: Promise) {
    try {
      val cm = reactApplicationContext.getSystemService(android.content.Context.CONNECTIVITY_SERVICE)
        as? android.net.ConnectivityManager
      if (cm == null) {
        promise.resolve("""{"type":"unknown","isMetered":false,"systemDataSaver":false}""")
        return
      }
      val active = cm.activeNetwork
      val caps = if (active != null) cm.getNetworkCapabilities(active) else null
      val type = when {
        caps == null -> "offline"
        caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) ||
          caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) -> "wifi"
        caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
        else -> "unknown"
      }
      val isMetered = cm.isActiveNetworkMetered
      val systemDataSaver = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
        cm.restrictBackgroundStatus == android.net.ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED
      } else {
        false
      }
      val json = org.json.JSONObject()
        .put("type", type)
        .put("isMetered", isMetered)
        .put("systemDataSaver", systemDataSaver)
        .toString()
      promise.resolve(json)
    } catch (_: Exception) {
      promise.resolve("""{"type":"unknown","isMetered":false,"systemDataSaver":false}""")
    }
  }
}

class SpoPlayerWidgetsPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(SpoPlayerWidgetsModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

function ensureWrite(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function addWidgetReceiver(app, className, label, xmlResource) {
  app.receiver = app.receiver || [];
  const fullName = `.widgets.${className}`;
  const exists = app.receiver.some((r) => r.$ && r.$["android:name"] === fullName);
  if (exists) return;
  app.receiver.push({
    $: {
      "android:name": fullName,
      "android:exported": "true",
      "android:label": label,
    },
    "intent-filter": [
      {
        action: [{ $: { "android:name": "android.appwidget.action.APPWIDGET_UPDATE" } }],
      },
    ],
    "meta-data": [
      {
        $: {
          "android:name": "android.appwidget.provider",
          "android:resource": xmlResource,
        },
      },
    ],
  });
}

function withSpoPlayerWidgets(config) {
  // 1. Register receivers in AndroidManifest.xml
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application[0];
    addWidgetReceiver(app, "MiniBarWidgetProvider", "@string/widget_mini_label", "@xml/widget_info_mini_bar");
    addWidgetReceiver(app, "ClassicPlayerWidgetProvider", "@string/widget_classic_label", "@xml/widget_info_classic");
    addWidgetReceiver(app, "CompactCoverWidgetProvider", "@string/widget_compact_label", "@xml/widget_info_compact");
    addWidgetReceiver(app, "LyricsShortcutsWidgetProvider", "@string/widget_lyrics_label", "@xml/widget_info_lyrics");

    app.receiver = app.receiver || [];
    const actionReceiverName = ".widgets.SpoPlayerWidgetActionReceiver";
    if (!app.receiver.some((r) => r.$ && r.$["android:name"] === actionReceiverName)) {
      app.receiver.push({
        $: {
          "android:name": actionReceiverName,
          "android:exported": "false",
        },
        "intent-filter": [
          {
            action: [
              { $: { "android:name": `${PACKAGE_NAME}.WIDGET_PLAY_PAUSE` } },
              { $: { "android:name": `${PACKAGE_NAME}.WIDGET_NEXT` } },
              { $: { "android:name": `${PACKAGE_NAME}.WIDGET_PREV` } },
              { $: { "android:name": `${PACKAGE_NAME}.WIDGET_TOGGLE_LIKE` } },
              { $: { "android:name": `${PACKAGE_NAME}.WIDGET_TOGGLE_SHUFFLE` } },
            ],
          },
        ],
      });
    }
    return cfg;
  });

  // 2. Register SpoPlayerWidgetsPackage in MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    const registrationLine = `add(${WIDGETS_PKG}.SpoPlayerWidgetsPackage())`;
    if (!cfg.modResults.contents.includes(registrationLine)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n          ${registrationLine}`,
      );
    }
    return cfg;
  });

  // 3. Generate Kotlin sources & XML resources on prebuild
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      const resDir = path.join(root, "app", "src", "main", "res");
      const ktDir = path.join(
        root,
        "app",
        "src",
        "main",
        "java",
        ...WIDGETS_PKG.split("."),
      );

      ensureWrite(path.join(resDir, "values", "widget_strings.xml"), WIDGET_STRINGS_XML);
      ensureWrite(path.join(resDir, "xml", "widget_info_mini_bar.xml"), WIDGET_INFO_MINI);
      ensureWrite(path.join(resDir, "xml", "widget_info_classic.xml"), WIDGET_INFO_CLASSIC);
      ensureWrite(path.join(resDir, "xml", "widget_info_compact.xml"), WIDGET_INFO_COMPACT);
      ensureWrite(path.join(resDir, "xml", "widget_info_lyrics.xml"), WIDGET_INFO_LYRICS);

      for (const [name, xml] of Object.entries(DRAWABLES)) {
        ensureWrite(path.join(resDir, "drawable", name), xml);
      }

      ensureWrite(path.join(resDir, "layout", "widget_mini_bar.xml"), LAYOUT_MINI_BAR);
      ensureWrite(path.join(resDir, "layout", "widget_classic.xml"), LAYOUT_CLASSIC);
      ensureWrite(path.join(resDir, "layout", "widget_compact.xml"), LAYOUT_COMPACT);
      ensureWrite(path.join(resDir, "layout", "widget_lyrics.xml"), LAYOUT_LYRICS);

      ensureWrite(path.join(ktDir, "SpoPlayerWidgetStore.kt"), KT_STORE);
      ensureWrite(path.join(ktDir, "SpoPlayerWidgetRenderer.kt"), KT_RENDERER);
      ensureWrite(path.join(ktDir, "SpoPlayerWidgetProviders.kt"), KT_PROVIDERS);
      ensureWrite(path.join(ktDir, "SpoPlayerWidgetsModule.kt"), KT_MODULE);

      return cfg;
    },
  ]);

  return config;
}

module.exports = withSpoPlayerWidgets;
