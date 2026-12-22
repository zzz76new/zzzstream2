package vn.zzzstream.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.TextView;

final class TvLaunchView extends FrameLayout {
    static final int CANVAS = 0xff131319;
    private final Runnable dismiss = this::skip;
    private boolean closing;

    TvLaunchView(Context context) {
        super(context);
        setBackgroundColor(CANVAS);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        int size = Math.round(getResources().getDisplayMetrics().heightPixels * 0.24f);
        View moon = new View(context) {
            private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            private final Path shape = new Path();

            @Override protected void onSizeChanged(int w, int h, int oldW, int oldH) {
                float r = w / 2f;
                paint.setColor(0xffe11d48);
                shape.reset();
                shape.addCircle(r, r, r, Path.Direction.CW);
                Path cutout = new Path();
                cutout.addCircle(r * 1.38f, r * 0.62f, r * 0.88f, Path.Direction.CW);
                shape.op(cutout, Path.Op.DIFFERENCE);
            }

            @Override protected void onDraw(Canvas canvas) {
                canvas.drawPath(shape, paint);
            }
        };
        addView(moon, new LayoutParams(size, size, Gravity.CENTER));
        moon.setAlpha(0);
        moon.setScaleX(0.76f);
        moon.setScaleY(0.76f);
        moon.animate().alpha(1).scaleX(1).scaleY(1).setDuration(300)
            .setInterpolator(new DecelerateInterpolator()).start();

        for (int index = 0; index < 3; index++) {
            TextView z = new TextView(context);
            z.setText("Z");
            z.setTypeface(Typeface.DEFAULT_BOLD);
            z.setTextColor(Color.WHITE);
            z.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, size * (0.17f + 0.04f * index));
            z.setGravity(Gravity.CENTER);
            addView(z, new LayoutParams(size / 3, size / 3, Gravity.CENTER));
            z.setTranslationX(size * (0.02f + index * 0.19f));
            float y = size * (0.04f - index * 0.19f);
            z.setTranslationY(y + size * 0.13f);
            z.setAlpha(0);
            z.animate().translationY(y).alpha(1).setDuration(300).setStartDelay(275 + index * 235L)
                .setInterpolator(new DecelerateInterpolator()).start();
        }
        postDelayed(dismiss, 1940);
    }

    void skip() {
        if (closing) return;
        closing = true;
        removeCallbacks(dismiss);
        animate().alpha(0).setDuration(220).setInterpolator(new DecelerateInterpolator())
            .withEndAction(() -> {
                if (getParent() instanceof ViewGroup parent) parent.removeView(this);
            }).start();
    }

    @Override protected void onDetachedFromWindow() {
        removeCallbacks(dismiss);
        for (int index = 0; index < getChildCount(); index++) getChildAt(index).animate().cancel();
        super.onDetachedFromWindow();
    }

    static View skeleton(Context context) {
        return new View(context) {
            private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

            @Override protected void onDraw(Canvas canvas) {
                canvas.drawColor(CANVAS);
                float w = getWidth(), h = getHeight();
                paint.setColor(0xff272730);
                canvas.drawRoundRect(w * .12f, h * .08f, w * .55f, h * .15f, 20, 20, paint);
                canvas.drawRoundRect(w * .12f, h * .2f, w * .94f, h * .51f, 20, 20, paint);
                for (int i = 0; i < 5; i++) {
                    float x = w * (.12f + .166f * i);
                    canvas.drawRoundRect(x, h * .56f, x + w * .15f, h * .94f, 14, 14, paint);
                }
            }
        };
    }
}
