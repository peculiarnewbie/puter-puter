import { createSignal, createEffect, on, onCleanup, For, Show } from "solid-js";
import { animate, createTimeline } from "animejs";
import type { Member } from "../lib/participants/types";

// Fill ~70% of the viewport (matches wheel sizing)
function getRaceSize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Width: 70% of viewport width, at least 400
  const width = Math.max(400, Math.floor(vw * 0.7));
  // Height: 70% of viewport height, at least 200
  const height = Math.max(200, Math.floor(vh * 0.7));
  return { width, height };
}

interface RaceProps {
  members: Member[];
  isSpinning: boolean;
  winner: Member | null;
  onSpinEnd?: () => void;
}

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

export default function Race(props: RaceProps) {
  const racerRefs: Record<string, HTMLDivElement> = {};
  let bgRef: HTMLDivElement | undefined;
  let trackRef: HTMLDivElement | undefined;

  const [landed, setLanded] = createSignal(false);
  const [raceSize, setRaceSize] = createSignal(getRaceSize());

  const onResize = () => setRaceSize(getRaceSize());
  window.addEventListener("resize", onResize);

  // Store active animations for cleanup
  let activeAnimations: any[] = [];

  function cleanup() {
    activeAnimations.forEach((a) => {
      try { a.pause(); } catch {}
    });
    activeAnimations = [];
  }

  onCleanup(() => {
    cleanup();
    window.removeEventListener("resize", onResize);
  });

  // Start race when isSpinning becomes true
  createEffect(
    on(
      () => props.isSpinning,
      (spinning) => {
        if (!spinning || props.members.length === 0 || !props.winner) return;

        cleanup();
        setLanded(false);

        const duration = 20000 + Math.random() * 8000; // 20-28s
        // The "sprint" phase is only the final ~20% — everyone is neck-and-neck until then
        const sprintPhase = 0.80 + Math.random() * 0.05; // 80-85% mark
        const packDuration = duration * sprintPhase;
        const sprintDuration = duration * (1 - sprintPhase);

        const members = props.members;
        const winnerId = props.winner!.id;

        // Get track width for finish line positioning
        const trackWidth = trackRef?.clientWidth ?? 600;
        const finishX = trackWidth - 100;

        // --- Layer 1: Background scroll (keep original speed, loop for full duration) ---
        if (bgRef) {
          const scrollCycleDuration = 6000; // original ~6s feel
          const bgAnim = animate(bgRef, {
            translateX: [0, -trackWidth],
            duration: scrollCycleDuration,
            ease: "linear",
            loop: Math.ceil(duration / scrollCycleDuration),
          });
          activeAnimations.push(bgAnim);
        }

        // --- Single continuous animation per racer: pack jostling → sprint ---
        // No setTimeout — pack and sprint are one seamless set of keyframes
        const packTargetX = finishX * 0.50;

        // Pre-compute loser targets
        const loserTargets = members
          .filter((m) => m.id !== winnerId)
          .map(() => finishX * (0.80 + Math.random() * 0.12));
        let loserIdx = 0;

        members.forEach((member) => {
          const el = racerRefs[member.id];
          if (!el) return;

          // Reset position
          el.style.transform = "translateX(0px)";

          const isWinner = member.id === winnerId;
          const sprintTarget = isWinner ? finishX : loserTargets[loserIdx++];

          // Build pack keyframes (varied per racer)
          const steps = 4 + Math.floor(Math.random() * 10); // 4-13 steps
          const packKeyframes: number[] = [0]; // start at 0
          for (let s = 1; s <= steps; s++) {
            const progress = s / steps;
            const base = packTargetX * progress;
            if (s === steps) {
              // Land near the pack target (±50px)
              packKeyframes.push(packTargetX + (Math.random() - 0.5) * 100);
            } else {
              const jitterAmp = 20 + Math.random() * 40;
              const jitter = (Math.random() - 0.5) * 2 * jitterAmp * (1 - progress * 0.4);
              packKeyframes.push(base + jitter);
            }
          }

          // Append sprint target as the final keyframe
          // The full keyframes array: [0, ...pack jostling..., packTarget, sprintTarget]
          const allKeyframes = [...packKeyframes, sprintTarget];

          // Total keyframes: pack has (steps+1) frames, sprint adds 1 more
          // We want pack to take `packDuration` and sprint to take `sprintDuration`
          // anime.js spaces keyframes evenly, so we use a timeline approach:
          // weight each segment proportionally
          const totalFrames = allKeyframes.length - 1; // number of segments
          const packFrames = packKeyframes.length - 1; // segments in pack phase
          const sprintFrames = 1; // the final segment

          // Build duration-weighted keyframes using offsets (0 to 1)
          // Pack segments share packDuration, sprint segment gets sprintDuration
          const packSegDuration = packDuration / packFrames;
          const sprintSegDuration = sprintDuration;

          // Use a timeline for precise timing control
          const tl = createTimeline({ defaults: { ease: "linear" } });

          let currentTime = 0;
          for (let i = 0; i < totalFrames; i++) {
            const isSprintSeg = i === totalFrames - 1;
            const segDuration = isSprintSeg ? sprintSegDuration : packSegDuration;
            const segEase = isSprintSeg ? "linear" : "inOutSine";

            tl.add(el, {
              translateX: [allKeyframes[i], allKeyframes[i + 1]],
              duration: segDuration,
              ease: segEase,
              onComplete: (isWinner && isSprintSeg) ? () => props.onSpinEnd?.() : undefined,
            }, currentTime);

            currentTime += segDuration;
          }

          activeAnimations.push(tl);
        });
      }
    )
  );

  // Detect landing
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

  /** Compute vertical positions with overlap for 3D stacking effect */
  function getRacerPositions(count: number) {
    const trackH = raceSize().height;
    const circleSize = Math.max(36, Math.min(64, Math.floor(trackH * 0.15)));
    const minSpacing = circleSize * 0.45; // heavy overlap
    const naturalSpacing = circleSize * 0.65;
    const totalNeeded = (count - 1) * naturalSpacing + circleSize;
    const spacing = totalNeeded > trackH
      ? Math.max(minSpacing, (trackH - circleSize) / Math.max(1, count - 1))
      : naturalSpacing;
    const totalHeight = (count - 1) * spacing + circleSize;
    const offsetY = (trackH - totalHeight) / 2;
    return { spacing, offsetY, trackH, circleSize };
  }

  return (
    <div class="race-container">
      <Show
        when={props.members.length > 0}
        fallback={<div class="spinner-empty">Add members to race!</div>}
      >
        {(() => {
          const { spacing, offsetY, trackH, circleSize } = getRacerPositions(props.members.length);
          const { width: trackW } = raceSize();
          return (
            <div
              class="race-track"
              ref={trackRef}
              style={{ height: `${trackH}px`, width: `${trackW}px`, "max-width": "100%" }}
            >
              {/* Scrolling background */}
              <div class="race-background" ref={bgRef} />

              {/* Finish line */}
              <div class="race-finish-line" />

              {/* Stacked racers */}
              <div class="race-lanes">
                <For each={props.members}>
                  {(member, i) => (
                    <div
                      class="race-racer"
                      ref={(el) => (racerRefs[member.id] = el)}
                      style={{
                        top: `${offsetY + i() * spacing}px`,
                        "z-index": props.members.length - i(),
                      }}
                    >
                      <div
                        class="race-racer-avatar"
                        style={{
                          "background-color":
                            SEGMENT_COLORS[i() % SEGMENT_COLORS.length],
                          width: `${circleSize}px`,
                          height: `${circleSize}px`,
                          "font-size": `${Math.floor(circleSize * 0.45)}px`,
                        }}
                      >
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <span class="race-racer-name">{member.name}</span>
                    </div>
                  )}
                </For>
              </div>
            </div>
          );
        })()}
      </Show>

      <Show when={landed()}>
        <div class="winner-label">{props.winner?.name} selected!</div>
      </Show>
    </div>
  );
}
