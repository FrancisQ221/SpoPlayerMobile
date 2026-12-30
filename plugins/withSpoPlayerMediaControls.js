const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const MARKER = "// SPOPLAYER_MEDIA_CONTROLS_V2";
const PREV_MARKER = "// SPOPLAYER_MEDIA_CONTROLS_V1";

function patchCallbackFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  let content = fs.readFileSync(filePath, "utf8");
  if (content.includes(MARKER)) return true;

  const updated = `${MARKER}
package expo.modules.audio.service

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.view.KeyEvent
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaSession
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

@OptIn(UnstableApi::class)
class AudioMediaSessionCallback(
  private val service: AudioControlsService
) : MediaSession.Callback {
  override fun onConnect(
    session: MediaSession,
    controller: MediaSession.ControllerInfo
  ): MediaSession.ConnectionResult {
    try {
      val availablePlayerCommands = MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS.buildUpon()
        .add(Player.COMMAND_PLAY_PAUSE)
        .add(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
        .add(Player.COMMAND_SEEK_FORWARD)
        .add(Player.COMMAND_SEEK_BACK)
        .add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
        .add(Player.COMMAND_SEEK_TO_PREVIOUS)
        .add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
        .add(Player.COMMAND_SEEK_TO_NEXT)
        .build()

      val availableSessionCommands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()
        .add(SessionCommand(AudioControlsService.ACTION_SEEK_BACKWARD, Bundle.EMPTY))
        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))
        .add(SessionCommand(AudioControlsService.ACTION_PREVIOUS_TRACK, Bundle.EMPTY))
        .add(SessionCommand(AudioControlsService.ACTION_NEXT_TRACK, Bundle.EMPTY))
        .add(SessionCommand(AudioControlsService.ACTION_TOGGLE_LIKE, Bundle.EMPTY))
        .build()

      return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
        .setAvailablePlayerCommands(availablePlayerCommands)
        .setAvailableSessionCommands(availableSessionCommands)
        .build()
    } catch (_: Exception) {
      return MediaSession.ConnectionResult.reject()
    }
  }

  override fun onMediaButtonEvent(
    session: MediaSession,
    controllerInfo: MediaSession.ControllerInfo,
    intent: Intent
  ): Boolean {
    if (intent.action == Intent.ACTION_MEDIA_BUTTON) {
      @Suppress("DEPRECATION")
      val keyEvent = intent.getParcelableExtra<KeyEvent>(Intent.EXTRA_KEY_EVENT)
      if (keyEvent != null && keyEvent.action == KeyEvent.ACTION_DOWN) {
        when (keyEvent.keyCode) {
          KeyEvent.KEYCODE_MEDIA_NEXT -> {
            Log.i("SpoPlayerMedia", "onMediaButtonEvent: NEXT")
            service.nextTrack()
            return true
          }
          KeyEvent.KEYCODE_MEDIA_PREVIOUS -> {
            Log.i("SpoPlayerMedia", "onMediaButtonEvent: PREVIOUS")
            service.previousTrack()
            return true
          }
          KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
          KeyEvent.KEYCODE_HEADSETHOOK -> {
            Log.i("SpoPlayerMedia", "onMediaButtonEvent: PLAY_PAUSE")
            service.togglePlayFromExternal()
            return true
          }
          KeyEvent.KEYCODE_MEDIA_PLAY -> {
            Log.i("SpoPlayerMedia", "onMediaButtonEvent: PLAY")
            service.playFromExternal()
            return true
          }
          KeyEvent.KEYCODE_MEDIA_PAUSE,
          KeyEvent.KEYCODE_MEDIA_STOP -> {
            Log.i("SpoPlayerMedia", "onMediaButtonEvent: PAUSE/STOP")
            service.pauseFromExternal()
            return true
          }
        }
      }
    }
    return super.onMediaButtonEvent(session, controllerInfo, intent)
  }

  override fun onCustomCommand(
    session: MediaSession,
    controller: MediaSession.ControllerInfo,
    command: SessionCommand,
    args: Bundle
  ): ListenableFuture<SessionResult> {
    return when (command.customAction) {
      AudioControlsService.ACTION_SEEK_FORWARD -> {
        service.seekForward()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_SEEK_BACKWARD -> {
        service.seekBackward()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_NEXT_TRACK -> {
        service.nextTrack()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_PREVIOUS_TRACK -> {
        service.previousTrack()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_TOGGLE_LIKE -> {
        service.toggleLikeFromExternal()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      else -> super.onCustomCommand(session, controller, command, args)
    }
  }
}
`;
  fs.writeFileSync(filePath, updated, "utf8");
  return true;
}

function patchServiceFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  let content = fs.readFileSync(filePath, "utf8");
  if (content.includes(MARKER)) return true;

  // Upgrade cleanly if an earlier V1 marker was applied locally
  if (content.includes(PREV_MARKER)) {
    content = content.replace(PREV_MARKER, MARKER);
    if (!content.includes("override fun isCommandAvailable(command: Int): Boolean")) {
      content = content.replace(
        "override fun hasNextMediaItem(): Boolean = true",
        `override fun isCommandAvailable(command: Int): Boolean {
        return when (command) {
          Player.COMMAND_PLAY_PAUSE,
          Player.COMMAND_SEEK_TO_NEXT,
          Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
          Player.COMMAND_SEEK_TO_PREVIOUS,
          Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
          Player.COMMAND_SEEK_TO_DEFAULT_POSITION -> true
          else -> super.isCommandAvailable(command)
        }
      }
      override fun getMaxSeekToPreviousPosition(): Long = 0L
      override fun hasNextMediaItem(): Boolean = true`,
      );
    }
    if (!content.includes('android.util.Log.i("SpoPlayerMedia"')) {
      content = content.replace(
        `  private fun emitToSpoPlayer(action: String): Boolean {
    return try {
      val cls = Class.forName("com.spoplayer.mobile.widgets.SpoPlayerWidgetsModule")
      val companionField = cls.getDeclaredField("Companion")
      val companion = companionField.get(null)
      val method = companion.javaClass.getMethod("emitAction", String::class.java)
      (method.invoke(companion, action) as? Boolean) == true
    } catch (_: Throwable) {
      false
    }
  }`,
        `  private fun emitToSpoPlayer(action: String): Boolean {
    return try {
      val cls = Class.forName("com.spoplayer.mobile.widgets.SpoPlayerWidgetsModule")
      val staticMethod = try {
        cls.getMethod("emitAction", String::class.java)
      } catch (_: NoSuchMethodException) {
        null
      }
      val ok = if (staticMethod != null) {
        (staticMethod.invoke(null, action) as? Boolean) == true
      } else {
        val companion = cls.getDeclaredField("Companion").get(null)
        val method = companion.javaClass.getMethod("emitAction", String::class.java)
        (method.invoke(companion, action) as? Boolean) == true
      }
      android.util.Log.i("SpoPlayerMedia", "emitToSpoPlayer($action) -> $ok")
      ok
    } catch (t: Throwable) {
      android.util.Log.w("SpoPlayerMedia", "emitToSpoPlayer($action) failed: \${t.javaClass.simpleName}: \${t.message}")
      false
    }
  }`,
      );
    }
    fs.writeFileSync(filePath, content, "utf8");
    return true;
  }

  // 1. Add BroadcastReceiver & IntentFilter imports
  content = content.replace(
    "import android.content.Intent",
    "import android.content.BroadcastReceiver\nimport android.content.Intent\nimport android.content.IntentFilter\nimport androidx.core.content.ContextCompat\nimport java.net.HttpURLConnection",
  );

  // 2. Add becoming-noisy receiver field + register in onCreate + unregister in onDestroy
  content = content.replace(
    "private var weakContext: WeakReference<AppContext>? = null",
    `private var weakContext: WeakReference<AppContext>? = null
  private var noisyReceiverRegistered = false
  private val becomingNoisyReceiver = object : BroadcastReceiver() {
    override fun onReceive(ctx: Context?, intent: Intent?) {
      if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
        pauseFromExternal()
      }
    }
  }`,
  );

  content = content.replace(
    "createNotificationChannelIfNeeded()",
    `createNotificationChannelIfNeeded()
    if (!noisyReceiverRegistered) {
      try {
        ContextCompat.registerReceiver(
          this,
          becomingNoisyReceiver,
          IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
          ContextCompat.RECEIVER_NOT_EXPORTED
        )
        noisyReceiverRegistered = true
      } catch (_: Exception) {}
    }`,
  );

  content = content.replace(
    "override fun onDestroy() {\n    super.onDestroy()",
    `override fun onDestroy() {
    if (noisyReceiverRegistered) {
      try { unregisterReceiver(becomingNoisyReceiver) } catch (_: Exception) {}
      noisyReceiverRegistered = false
    }
    super.onDestroy()`,
  );

  // 3. Handle ACTION_TOGGLE_LIKE in onStartCommand
  content = content.replace(
    "ACTION_PREVIOUS_TRACK -> previousTrack()",
    "ACTION_PREVIOUS_TRACK -> previousTrack()\n        ACTION_TOGGLE_LIKE -> toggleLikeFromExternal()",
  );

  // 4. Enable Next / Previous / Play-Pause cleanly on ForwardingPlayer for Bluetooth AVRCP & Dynamic Island
  content = content.replace(
    `      override fun getAvailableCommands(): Player.Commands {
        val commands = super.getAvailableCommands().buildUpon()
        if (isLive) {
          commands.remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
        }
        return commands.build()
      }`,
    `      override fun isCommandAvailable(command: Int): Boolean {
        return when (command) {
          Player.COMMAND_PLAY_PAUSE,
          Player.COMMAND_SEEK_TO_NEXT,
          Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
          Player.COMMAND_SEEK_TO_PREVIOUS,
          Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
          Player.COMMAND_SEEK_TO_DEFAULT_POSITION -> true
          else -> super.isCommandAvailable(command)
        }
      }
      override fun getMaxSeekToPreviousPosition(): Long = 0L
      override fun hasNextMediaItem(): Boolean = true
      override fun hasPreviousMediaItem(): Boolean = true
      override fun seekToNext() { nextTrack() }
      override fun seekToNextMediaItem() { nextTrack() }
      override fun seekToPrevious() { previousTrack() }
      override fun seekToPreviousMediaItem() { previousTrack() }
      override fun seekToDefaultPosition() { seekTo(0) }

      override fun getAvailableCommands(): Player.Commands {
        val commands = super.getAvailableCommands().buildUpon()
          .add(Player.COMMAND_PLAY_PAUSE)
          .add(Player.COMMAND_SEEK_TO_NEXT)
          .add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
          .add(Player.COMMAND_SEEK_TO_PREVIOUS)
          .add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
          .add(Player.COMMAND_SEEK_TO_DEFAULT_POSITION)
        if (isLive) {
          commands.remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
        }
        return commands.build()
      }`,
  );

  // 5. Always wire setSessionActivity so tapping Dynamic Island / Lock Screen / Notification opens SpoPlayer
  content = content.replace(
    /\.setCallback\(AudioMediaSessionCallback\(this@AudioControlsService\)\)\s*\.build\(\)/g,
    `.setCallback(AudioMediaSessionCallback(this@AudioControlsService))
          .apply { buildContentIntent()?.let { setSessionActivity(it) } }
          .build()`,
  );

  // 6. Always show Previous / Play-Pause / Next in custom layout + lock screen (never stuck on -10/+10)
  content = content.replace(
    "if (currentOptions?.showPreviousTrack == true && playable?.supportsPreviousTrack == true) {",
    "if (currentOptions?.showPreviousTrack != false) {",
  );
  content = content.replace(
    "if (currentOptions?.showNextTrack == true && playable?.supportsNextTrack == true) {",
    "if (currentOptions?.showNextTrack != false) {",
  );
  content = content.replace(
    "if (currentOptions?.showPreviousTrack == true && currentPlayable?.supportsPreviousTrack == true) {",
    "if (currentOptions?.showPreviousTrack != false) {",
  );
  content = content.replace(
    "if (currentOptions?.showNextTrack == true && currentPlayable?.supportsNextTrack == true) {",
    "if (currentOptions?.showNextTrack != false) {",
  );

  // 7. Bridge next/previous/like/play/pause directly into JS store via reflection (zero circular Gradle dep)
  content = content.replace(
    `  fun nextTrack() {
    currentPlayable?.takeIf { it.supportsNextTrack }?.nextTrack()
  }

  fun previousTrack() {
    currentPlayable?.takeIf { it.supportsPreviousTrack }?.previousTrack()
  }

  fun supportsNextTrack(): Boolean {
    return currentPlayable?.supportsNextTrack == true
  }

  fun supportsPreviousTrack(): Boolean {
    return currentPlayable?.supportsPreviousTrack == true
  }`,
    `  private fun emitToSpoPlayer(action: String): Boolean {
    return try {
      val cls = Class.forName("com.spoplayer.mobile.widgets.SpoPlayerWidgetsModule")
      val staticMethod = try {
        cls.getMethod("emitAction", String::class.java)
      } catch (_: NoSuchMethodException) {
        null
      }
      val ok = if (staticMethod != null) {
        (staticMethod.invoke(null, action) as? Boolean) == true
      } else {
        val companion = cls.getDeclaredField("Companion").get(null)
        val method = companion.javaClass.getMethod("emitAction", String::class.java)
        (method.invoke(companion, action) as? Boolean) == true
      }
      android.util.Log.i("SpoPlayerMedia", "emitToSpoPlayer($action) -> $ok")
      ok
    } catch (t: Throwable) {
      android.util.Log.w("SpoPlayerMedia", "emitToSpoPlayer($action) failed: \${t.javaClass.simpleName}: \${t.message}")
      false
    }
  }

  fun nextTrack() {
    if (!emitToSpoPlayer("next")) {
      currentPlayable?.takeIf { it.supportsNextTrack }?.nextTrack()
    }
  }

  fun previousTrack() {
    if (!emitToSpoPlayer("prev")) {
      currentPlayable?.takeIf { it.supportsPreviousTrack }?.previousTrack()
    }
  }

  fun toggleLikeFromExternal() {
    emitToSpoPlayer("toggle_like")
  }

  fun togglePlayFromExternal() {
    val playable = currentPlayable ?: return
    val p = playable.player
    appContext?.mainQueue?.launch {
      if (p.isPlaying) {
        p.pause()
      } else if (shouldPlayInSilentMode()) {
        playable.requestPlay()
      }
    }
  }

  fun playFromExternal() {
    val playable = currentPlayable ?: return
    appContext?.mainQueue?.launch {
      if (shouldPlayInSilentMode()) playable.requestPlay()
    }
  }

  fun pauseFromExternal() {
    val p = currentPlayable?.player ?: return
    appContext?.mainQueue?.launch {
      p.pause()
    }
  }

  fun supportsNextTrack(): Boolean = true

  fun supportsPreviousTrack(): Boolean = true`,
  );

  // 8. Optimize artwork download for Dynamic Bar / Bluetooth AVRCP (timeout + RGB_565 + downsample)
  content = content.replace(
    `        try {
          val bitmap = url.openConnection().getInputStream().use {
            BitmapFactory.decodeStream(it)
          }

          if (isActive) {
            callback(bitmap)
          }
        } catch (e: Exception) {`,
    `        var conn: HttpURLConnection? = null
        try {
          conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 5000
            readTimeout = 6000
            doInput = true
          }
          conn.connect()
          val bitmap = if (conn.responseCode in 200..299) {
            val bytes = conn.inputStream.readBytes()
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sample = 1
            while (bounds.outWidth / sample > 512 || bounds.outHeight / sample > 512) {
              sample *= 2
            }
            val opts = BitmapFactory.Options().apply {
              inSampleSize = sample
              inPreferredConfig = Bitmap.Config.RGB_565
            }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
          } else {
            null
          }

          if (isActive) {
            callback(bitmap)
          }
        } catch (_: OutOfMemoryError) {
          if (isActive) callback(null)
        } catch (e: Exception) {`,
  );
  content = content.replace(
    `          if (isActive) {
            callback(null)
          }
        }
      }`,
    `          if (isActive) {
            callback(null)
          }
        } finally {
          try { conn?.disconnect() } catch (_: Exception) {}
        }
      }`,
  );

  // 9. Add ACTION_TOGGLE_LIKE constant
  content = content.replace(
    'const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"',
    'const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"\n    const val ACTION_TOGGLE_LIKE = "expo.modules.audio.action.TOGGLE_LIKE"',
  );

  content = `${MARKER}\n${content}`;
  fs.writeFileSync(filePath, content, "utf8");
  return true;
}

function withSpoPlayerMediaControls(config) {
  return withDangerousMod(config, [
    "android",
    (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const serviceDir = path.join(
        projectRoot,
        "node_modules",
        "expo-audio",
        "android",
        "src",
        "main",
        "java",
        "expo",
        "modules",
        "audio",
        "service",
      );
      patchCallbackFile(path.join(serviceDir, "AudioMediaSessionCallback.kt"));
      patchServiceFile(path.join(serviceDir, "AudioControlsService.kt"));
      return cfg;
    },
  ]);
}

module.exports = withSpoPlayerMediaControls;
