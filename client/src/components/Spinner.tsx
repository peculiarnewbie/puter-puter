import { createSignal, createEffect, on, onMount, Show } from "solid-js";
import type { Member } from "../lib/participants/types";

interface SpinnerProps {
  members: Member[];
  isSpinning: boolean;
  winner: Member | null;
  onSpinEnd?: () => void;
}

// Fill ~70% of the viewport (capped so it doesn't overflow)
function getWheelSize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const smallest = Math.min(vw, vh);
  // 70% of viewport, at least 300, no upper cap
  return Math.max(300, Math.floor(smallest * 0.7));
}

let WHEEL_SIZE = getWheelSize();

// Alternating segment colors — teal-ish palette inspired by the reference
const SEGMENT_COLORS = [
  "#5b9ea6",
  "#78bcc4",
  "#68adb6",
  "#8ecbd2",
  "#5b9ea6",
  "#9ad4da",
  "#68adb6",
  "#b0dfe4",
];

export default function Spinner(props: SpinnerProps) {
  let canvasRef: HTMLCanvasElement | undefined;
  let rotatorRef: HTMLDivElement | undefined;
  const [rotation, setRotation] = createSignal(0);
  const [transitioning, setTransitioning] = createSignal(false);
  const [spinDuration, setSpinDuration] = createSignal(5);
  const [landed, setLanded] = createSignal(false);
  const [wheelSize, setWheelSize] = createSignal(WHEEL_SIZE);

  // Track cumulative rotation so the wheel always spins forward
  let baseRotation = 0;

  // Resize wheel on window resize
  const handleResize = () => {
    WHEEL_SIZE = getWheelSize();
    setWheelSize(WHEEL_SIZE);
    drawWheel();
  };

  function drawWheel() {
    const canvas = canvasRef;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const members = props.members;
    const size = wheelSize();
    const center = size / 2;
    const radius = center - 4;

    // HiDPI support
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, size, size);

    if (members.length === 0) return;

    const segAngle = (2 * Math.PI) / members.length;

    // Draw segments
    members.forEach((member, i) => {
      const start = -Math.PI / 2 + i * segAngle;
      const end = start + segAngle;

      // Segment fill
      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = SEGMENT_COLORS[i % SEGMENT_COLORS.length];
      ctx.fill();

      // Segment border
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Draw the member name inside the segment
      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(start + segAngle / 2);

      // Pick a readable font size scaled to wheel size
      const baseFontSize = size / 20;
      const fontSize = Math.min(baseFontSize, Math.max(baseFontSize * 0.6, (size * 0.57) / members.length));
      ctx.font = `600 ${fontSize}px "gg sans", "Noto Sans", sans-serif`;
      ctx.fillStyle = "#fff";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      // Truncate name to fit
      const maxW = radius * 0.6;
      let display = member.name;
      while (ctx.measureText(display).width > maxW && display.length > 1) {
        display = display.slice(0, -1);
      }
      if (display !== member.name) display += "\u2026";

      // Add a subtle text shadow for readability
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 3;
      ctx.fillText(display, radius - size * 0.05, 0);
      ctx.shadowBlur = 0;

      ctx.restore();
    });

    // Center hub (scaled)
    ctx.beginPath();
    ctx.arc(center, center, size * 0.05, 0, 2 * Math.PI);
    ctx.fillStyle = "#3a7a82";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  onMount(() => {
    drawWheel();
    window.addEventListener("resize", handleResize);

    // Fire onSpinEnd when the CSS transition finishes
    rotatorRef?.addEventListener("transitionend", (e) => {
      if (e.propertyName === "transform") {
        props.onSpinEnd?.();
      }
    });
  });

  // Redraw when members change
  createEffect(() => {
    props.members;
    drawWheel();
  });

  // Handle spin start
  createEffect(
    on(
      () => props.isSpinning,
      (spinning) => {
        if (!spinning || props.members.length === 0 || !props.winner) return;

        setLanded(false);
        setTransitioning(false);

        // Randomize spin duration between 5-7s each time
        const duration = 5 + Math.random() * 2;
        setSpinDuration(duration);

        const members = props.members;
        const winnerIndex = members.findIndex((m) => m.id === props.winner!.id);
        if (winnerIndex === -1) return;

        const segAngleDeg = 360 / members.length;

        // Land somewhere random within the winner's segment (not always center)
        const segOffset = 0.15 + Math.random() * 0.7; // 15%-85% within segment

        // The angle we want the wheel to stop at (mod 360)
        // Pointer is at top; segment i starts at i*segAngle clockwise from top.
        // To point at winner, the wheel's final rotation mod 360 must equal:
        const desiredMod = ((-(winnerIndex + segOffset) * segAngleDeg) % 360 + 360) % 360;

        // How much further we need from the current base to hit that angle
        const currentMod = ((baseRotation % 360) + 360) % 360;
        const extraNeeded = ((desiredMod - currentMod) % 360 + 360) % 360;

        // Add 8-18 full rotations on top
        const numSpins = 8 + Math.floor(Math.random() * 11);
        const targetAngle = numSpins * 360 + extraNeeded;

        // Jump to current base (no animation), then animate forward
        setRotation(baseRotation);

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setTransitioning(true);
            setRotation(baseRotation + targetAngle);
            baseRotation += targetAngle;
          });
        });
      }
    )
  );

  // Detect landing (spinning stopped + we have a winner)
  createEffect(
    on(
      () => props.isSpinning,
      (spinning) => {
        if (!spinning && props.winner) {
          setTimeout(() => setLanded(true), 150);
        }
      }
    )
  );

  return (
    <div class="spinner-container">
      <Show
        when={props.members.length > 0}
        fallback={<div class="spinner-empty">Add members to spin!</div>}
      >
        <div class="wheel-wrapper">
          {/* Pointer triangle at the top */}
          <div class="wheel-pointer" />

          <div
            ref={rotatorRef}
            class="wheel-rotator"
            style={{
              transform: `rotate(${rotation()}deg)`,
              transition: transitioning()
                ? `transform ${spinDuration()}s cubic-bezier(0.0, 0.4, 0.1, 1)`
                : "none",
            }}
          >
            <canvas ref={canvasRef} />
          </div>
        </div>
      </Show>

      <Show when={landed()}>
        <div class="winner-label">{props.winner?.name} selected!</div>
      </Show>
    </div>
  );
}
