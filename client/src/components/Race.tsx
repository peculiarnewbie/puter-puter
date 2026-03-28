import { createSignal, createEffect, on, onCleanup, For, Show } from "solid-js";
import { animate, createTimeline } from "animejs";
import type { Member } from "../lib/participants/types";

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

/** Generate random bobbing keyframes for a racer */
function generateBobbingKeyframes(count: number, amplitude: number) {
  const keyframes: number[] = [];
  for (let i = 0; i < count; i++) {
    keyframes.push((Math.random() - 0.5) * 2 * amplitude);
  }
  return keyframes;
}

export default function Race(props: RaceProps) {
  const racerRefs: Record<string, HTMLDivElement> = {};
  let bgRef: HTMLDivElement | undefined;
  let trackRef: HTMLDivElement | undefined;

  const [landed, setLanded] = createSignal(false);

  // Store active animations for cleanup
  let activeAnimations: any[] = [];

  function cleanup() {
    activeAnimations.forEach((a) => {
      try { a.pause(); } catch {}
    });
    activeAnimations = [];
  }

  onCleanup(cleanup);

  // Start race when isSpinning becomes true
  createEffect(
    on(
      () => props.isSpinning,
      (spinning) => {
        if (!spinning || props.members.length === 0 || !props.winner) return;

        cleanup();
        setLanded(false);

        const duration = 5000 + Math.random() * 2000; // 5-7s
        // The "sprint" phase is only the final ~20% — everyone is neck-and-neck until then
        const sprintPhase = 0.80 + Math.random() * 0.05; // 80-85% mark
        const packDuration = duration * sprintPhase;
        const sprintDuration = duration * (1 - sprintPhase);

        const members = props.members;
        const winnerId = props.winner!.id;

        // Get track width for finish line positioning
        const trackWidth = trackRef?.clientWidth ?? 600;
        const finishX = trackWidth - 100;

        // --- Layer 1: Background scroll ---
        if (bgRef) {
          const bgAnim = animate(bgRef, {
            translateX: [0, -trackWidth],
            duration: duration,
            ease: "linear",
          });
          activeAnimations.push(bgAnim);
        }

        // --- Layer 2: Pack racing — everyone moves together with jostling ---
        const packAnims: any[] = [];
        // The pack moves forward together to ~70% of the finish line
        const packTargetX = finishX * 0.70;

        members.forEach((member) => {
          const el = racerRefs[member.id];
          if (!el) return;

          // Reset position
          el.style.transform = "translateX(0px) translateY(0px)";

          // Forward movement with random bobbing baked in — everyone stays close
          const xKeyframes: number[] = [];
          const steps = 12;
          for (let s = 0; s <= steps; s++) {
            const progress = s / steps;
            const base = packTargetX * progress;
            // Random jostling: ±25px, tighter toward the end
            const jitter = (Math.random() - 0.5) * 50 * (1 - progress * 0.5);
            xKeyframes.push(base + jitter);
          }

          const yKeyframes = generateBobbingKeyframes(12, 6);

          const moveX = animate(el, {
            translateX: xKeyframes,
            duration: packDuration,
            ease: "inOutSine",
          });

          const moveY = animate(el, {
            translateY: yKeyframes,
            duration: packDuration * 0.6,
            ease: "inOutQuad",
            loop: true,
          });

          packAnims.push({ el, moveX, moveY, member });
          activeAnimations.push(moveX, moveY);
        });

        // --- Layer 3: Sprint to the finish — tight race, winner barely wins ---
        setTimeout(() => {
          // Stop Y bobbing
          packAnims.forEach(({ moveY }) => {
            try { moveY.pause(); } catch {}
          });

          // Assign close final positions for everyone
          // Non-winners end up at 90-99% of the finish — it looks super tight
          const loserPositions = members
            .filter((m) => m.id !== winnerId)
            .map(() => finishX * (0.88 + Math.random() * 0.10));

          let loserIdx = 0;

          members.forEach((member) => {
            const el = racerRefs[member.id];
            if (!el) return;

            const isWinner = member.id === winnerId;
            // Everyone sprints for roughly the same duration — no early stoppers
            const memberSprintDuration = sprintDuration * (0.90 + Math.random() * 0.10);

            if (isWinner) {
              // Winner crosses the finish line
              const winAnim = animate(el, {
                translateX: finishX,
                translateY: 0,
                duration: memberSprintDuration,
                ease: "inQuad", // accelerates into the finish
                onComplete: () => {
                  props.onSpinEnd?.();
                },
              });
              activeAnimations.push(winAnim);
            } else {
              // Losers sprint hard but fall just short
              const finalX = loserPositions[loserIdx++];
              // Use easeOutQuad — they decelerate only slightly at the very end
              const driftAnim = animate(el, {
                translateX: finalX,
                translateY: 0,
                duration: memberSprintDuration,
                ease: "outQuad",
              });
              activeAnimations.push(driftAnim);
            }
          });
        }, packDuration);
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
    // Fixed track height, racers overlap to always fit
    const trackH = 260;
    const circleSize = 48;
    const minSpacing = circleSize * 0.45; // heavy overlap
    const naturalSpacing = circleSize * 0.65;
    const totalNeeded = (count - 1) * naturalSpacing + circleSize;
    const spacing = totalNeeded > trackH
      ? Math.max(minSpacing, (trackH - circleSize) / Math.max(1, count - 1))
      : naturalSpacing;
    const totalHeight = (count - 1) * spacing + circleSize;
    const offsetY = (trackH - totalHeight) / 2;
    return { spacing, offsetY, trackH };
  }

  return (
    <div class="race-container">
      <Show
        when={props.members.length > 0}
        fallback={<div class="spinner-empty">Add members to race!</div>}
      >
        {(() => {
          const { spacing, offsetY, trackH } = getRacerPositions(props.members.length);
          return (
            <div
              class="race-track"
              ref={trackRef}
              style={{ height: `${trackH}px` }}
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
