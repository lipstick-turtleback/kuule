<script>
  // The line between sky and lake, with a voice standing on it. A new voice
  // grows out of the one before.
  import { idle } from "../lib/idle-levels.js";
  import { barCount, barsOf, drawBars } from "../lib/waveform.js";

  const {
    levels = idle,
    played = 0,
    speaking = false,
    height = 130,
    label,
  } = $props();

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");

  function draw(canvas) {
    let goal = { bars: [], played: 0, lift: 0 };
    let now = { bars: [], played: 0, lift: 0 };
    let begun = 0; // When the first bars started to grow.
    let last = 0;
    let frame = null;

    function move(time) {
      const { bars } = goal;
      if (still.matches) {
        now = { ...goal, bars: [...bars], lift: 0 };
        drawBars(canvas, now.bars, now.played);
        frame = null;
        return;
      }
      begun ||= time;
      // The same speed whatever the screen's frame rate.
      const part = 1 - Math.exp(-Math.min(50, time - last) / 90);
      last = time;
      let moving = false;
      const ease = (from, to) => {
        if (Math.abs(to - from) < 0.002) return to;
        moving = true;
        return from + (to - from) * part;
      };
      // At first the bars grow one after another, from the left.
      const grown = ((time - begun) / 500) * bars.length;
      now.bars = bars.map((bar, i) => {
        if (i > grown) moving = true;
        return i > grown ? 0 : ease(now.bars[i] ?? 0, bar);
      });
      // Sound that starts again starts from the left at once.
      now.played =
        goal.played < now.played ? goal.played : ease(now.played, goal.played);
      now.lift = ease(now.lift, goal.lift);
      drawBars(canvas, now.bars, now.played, now.lift);
      frame = moving ? requestAnimationFrame(move) : null;
    }
    function wake() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(move);
    }

    let width = $state(0);
    const resized = new ResizeObserver(() => {
      const count = barCount(canvas.clientWidth);
      // Another width isn't another voice: no movement.
      if (now.bars.length && count !== now.bars.length)
        now.bars = barsOf(levels.length ? levels : [0], count);
      width = canvas.clientWidth;
      wake();
    });
    resized.observe(canvas);
    dark.addEventListener("change", wake);
    $effect(() => {
      if (!width) return;
      const bars = barsOf(levels.length ? levels : [0], barCount(width));
      goal = { bars, played, lift: speaking ? 0.35 : 0 };
      wake();
    });
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      dark.removeEventListener("change", wake);
    };
  }
</script>

<canvas
  {@attach draw}
  style:--tall="{height * 1.5}px"
  role={label ? "img" : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : "true"}
></canvas>

<style>
  canvas {
    display: block;
    flex: none;
    width: 100%;
    height: var(--tall);
    background: linear-gradient(var(--sky) 66.67%, var(--lake) 66.67%);
    /* wave.js draws with these two: the highlighted part, and the rest. */
    outline: 0 solid var(--amber);
    color: var(--bar);
  }
  /* Small phones, and phones held sideways: the text needs the room. */
  @media (max-height: 640px) {
    canvas {
      height: calc(var(--tall) * 0.6);
    }
  }
  @media (max-height: 460px) {
    canvas {
      height: calc(var(--tall) * 0.35);
    }
  }
</style>
