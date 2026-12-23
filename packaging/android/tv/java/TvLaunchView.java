package vn.zzzstream.app;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.media.MediaPlayer;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

/**
 * 3D logo intro backed by a pre-rendered 720p H.264 Baseline (0 B-frames) video (R.raw.tv_intro)
 * rendered directly from the existing app logo with synced audio. Preloads MediaPlayer immediately
 * so the first frame appears as fast as possible on low-end Amlogic boxes, while keeping the home
 * screen hidden underneath until both the intro completes (or OK skips it) and home_ready fires.
 */
final class TvLaunchView extends FrameLayout implements TextureView.SurfaceTextureListener {
    static final int CANVAS = Color.BLACK;
    private static final long MAX_TOTAL_WAIT_MS = 7000L;
    private static final long PREPARE_FALLBACK_MS = 5200L;
    private static final long PLAYBACK_FALLBACK_MS = 3200L;

    private final TextureView textureView;
    private final ProgressBar waitSpinner;
    private MediaPlayer mediaPlayer;
    private Surface surface;
    private boolean playerPrepared;
    private boolean playbackStarted;
    private boolean videoDone;
    private boolean homeReady;
    private boolean skipRequested;
    private boolean closing;

    private final Runnable videoFallback = () -> {
        videoDone = true;
        tryFinish();
    };

    private final Runnable hardTimeout = () -> {
        videoDone = true;
        homeReady = true;
        tryFinish();
    };

    TvLaunchView(Context context) {
        super(context);
        setBackgroundColor(CANVAS);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);

        textureView = new TextureView(context);
        textureView.setOpaque(true);
        textureView.setSurfaceTextureListener(this);
        addView(textureView, new LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));

        // Red loading indicator shown only if the network takes longer than the 2.6s intro
        waitSpinner = new ProgressBar(context);
        waitSpinner.setIndeterminate(true);
        if (waitSpinner.getIndeterminateDrawable() != null) {
            waitSpinner.getIndeterminateDrawable().setColorFilter(
                0xffe50914, android.graphics.PorterDuff.Mode.SRC_IN);
        }
        waitSpinner.setVisibility(GONE);
        int spinnerSize = Math.round(44 * getResources().getDisplayMetrics().density);
        LayoutParams spinnerLp = new LayoutParams(spinnerSize, spinnerSize, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        spinnerLp.bottomMargin = Math.round(44 * getResources().getDisplayMetrics().density);
        addView(waitSpinner, spinnerLp);

        postDelayed(videoFallback, PREPARE_FALLBACK_MS);
        postDelayed(hardTimeout, MAX_TOTAL_WAIT_MS);
        preloadMediaPlayer();
    }

    private void preloadMediaPlayer() {
        if (closing || videoDone || mediaPlayer != null) return;
        MediaPlayer mp = new MediaPlayer();
        mediaPlayer = mp;
        try (AssetFileDescriptor afd = getResources().openRawResourceFd(R.raw.tv_intro)) {
            if (afd == null) {
                videoDone = true;
                tryFinish();
                return;
            }
            mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            mp.setVolume(1.0f, 1.0f);
            mp.setLooping(false);
            mp.setOnVideoSizeChangedListener((player, vw, vh) ->
                applyAspectFit(textureView.getWidth(), textureView.getHeight(), vw, vh));
            mp.setOnPreparedListener(player -> {
                if (closing || mediaPlayer != player) {
                    return;
                }
                playerPrepared = true;
                tryStartPlayback();
            });
            mp.setOnCompletionListener(player -> {
                videoDone = true;
                tryFinish();
            });
            mp.setOnErrorListener((player, what, extra) -> {
                videoDone = true;
                tryFinish();
                return true;
            });
            mp.prepareAsync();
        } catch (Exception ignored) {
            videoDone = true;
            tryFinish();
        }
    }

    private void tryStartPlayback() {
        if (closing || videoDone || playbackStarted || !playerPrepared || surface == null || mediaPlayer == null) {
            return;
        }
        try {
            mediaPlayer.setSurface(surface);
            applyAspectFit(textureView.getWidth(), textureView.getHeight(),
                mediaPlayer.getVideoWidth(), mediaPlayer.getVideoHeight());
            removeCallbacks(videoFallback);
            postDelayed(videoFallback, PLAYBACK_FALLBACK_MS);
            playbackStarted = true;
            mediaPlayer.start();
        } catch (Exception ignored) {
            videoDone = true;
            tryFinish();
        }
    }

    void onHomeReady() {
        homeReady = true;
        if (videoDone || skipRequested) {
            tryFinish();
        }
    }

    /** Pressing OK skips the intro immediately once the home screen is ready. */
    void requestSkip() {
        skipRequested = true;
        if (homeReady) {
            tryFinish();
        }
    }

    void forceClose() {
        videoDone = true;
        homeReady = true;
        tryFinish();
    }

    private void tryFinish() {
        if (closing) return;
        if (!homeReady) {
            if (videoDone && waitSpinner.getVisibility() != VISIBLE) {
                waitSpinner.setVisibility(VISIBLE);
            }
            return;
        }
        closing = true;
        removeCallbacks(videoFallback);
        removeCallbacks(hardTimeout);
        waitSpinner.setVisibility(GONE);
        animate().alpha(0f).setDuration(240).setInterpolator(new DecelerateInterpolator())
            .withEndAction(() -> {
                releasePlayer();
                setVisibility(GONE);
                if (getParent() instanceof ViewGroup parent) parent.removeView(this);
            }).start();
    }

    private void applyAspectFit(int viewW, int viewH, int videoW, int videoH) {
        if (viewW <= 0 || viewH <= 0 || videoW <= 0 || videoH <= 0) return;
        float viewRatio = (float) viewW / viewH;
        float videoRatio = (float) videoW / videoH;
        float scaleX = 1f;
        float scaleY = 1f;
        if (videoRatio > viewRatio) {
            scaleY = viewRatio / videoRatio;
        } else {
            scaleX = videoRatio / viewRatio;
        }
        Matrix matrix = new Matrix();
        matrix.setScale(scaleX, scaleY, viewW / 2f, viewH / 2f);
        textureView.setTransform(matrix);
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture st, int width, int height) {
        if (closing || videoDone) return;
        if (surface != null) {
            try { surface.release(); } catch (Exception ignored) {}
        }
        surface = new Surface(st);
        if (mediaPlayer == null) {
            preloadMediaPlayer();
        }
        tryStartPlayback();
    }

    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture st, int width, int height) {
        if (mediaPlayer != null && playerPrepared) {
            applyAspectFit(width, height, mediaPlayer.getVideoWidth(), mediaPlayer.getVideoHeight());
        }
    }

    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture st) {
        releasePlayer();
        return true;
    }

    @Override public void onSurfaceTextureUpdated(SurfaceTexture st) {
        // No per-frame work on UI thread.
    }

    private void releasePlayer() {
        playerPrepared = false;
        playbackStarted = false;
        MediaPlayer mp = mediaPlayer;
        mediaPlayer = null;
        if (mp != null) {
            try {
                if (mp.isPlaying()) mp.stop();
            } catch (IllegalStateException ignored) {
                // Already stopped or released.
            }
            try {
                mp.release();
            } catch (Exception ignored) {
                // Best-effort cleanup.
            }
        }
        Surface s = surface;
        surface = null;
        if (s != null) {
            try {
                s.release();
            } catch (Exception ignored) {
                // Best-effort cleanup.
            }
        }
    }

    @Override protected void onDetachedFromWindow() {
        removeCallbacks(videoFallback);
        removeCallbacks(hardTimeout);
        animate().cancel();
        releasePlayer();
        super.onDetachedFromWindow();
    }
}
