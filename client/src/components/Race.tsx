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

        // --- Generate continuous race paths per racer ---

        /** Build a full race path for one racer */
        function generateRacePath(finalX: number, seed: number): number[] {
          const numKeyframes = 5 + Math.floor(Math.random() * 12); // 5-16
          const positions: number[] = [0];
          const basePower = 0.85 + Math.random() * 0.30; // 0.85-1.15

          for (let i = 1; i <= numKeyframes; i++) {
            const t = i / numKeyframes; // normalized time 0..1

            // Base progress: slightly nonlinear curve per racer
            let progress = Math.pow(t, basePower);

            // Pack compression: pull toward a shared reference early, fade by t~0.7
            const packStrength = Math.max(0, 0.7 * (1 - t / 0.7));
            const packTarget = t; // linear reference = the "average" racer
            progress = progress * (1 - packStrength) + packTarget * packStrength;

            // Per-racer noise: sinusoidal variation, peaks mid-race
            const noiseEnvelope = Math.sin(Math.PI * t); // 0 at edges, 1 at middle
            const noise = Math.sin(seed * 17 + t * (4 + seed * 3) * Math.PI)
              * 0.03 * noiseEnvelope;
            progress += noise;

            // Clamp to valid range and enforce monotonicity
            const prevProgress = positions[positions.length - 1] / finalX;
            progress = Math.max(prevProgress + 0.005, Math.min(1.0, progress));

            if (i === numKeyframes) {
              // Force exact final position
              positions.push(finalX);
            } else {
              positions.push(progress * finalX);
            }
          }

          return positions;
        }

        /** Build non-uniform segment durations (slight acceleration feel) */
        function generateDurations(numSegments: number, totalDur: number): number[] {
          const raw: number[] = [];
          for (let i = 0; i < numSegments; i++) {
            const t = i / numSegments;
            // Early segments slightly longer, later segments shorter
            raw.push(1.0 - 0.3 * t);
          }
          const sum = raw.reduce((a, b) => a + b, 0);
          return raw.map((d) => (d / sum) * totalDur);
        }

        // Assign final positions
        const loserFinals = members
          .filter((m) => m.id !== winnerId)
          .map(() => finishX * (0.85 + Math.random() * 0.10));

        // Generate all paths
        type RacerPath = { memberId: string; positions: number[]; isWinner: boolean };
        const allPaths: RacerPath[] = [];
        let loserIdx = 0;

        members.forEach((member) => {
          const isWinner = member.id === winnerId;
          const finalX = isWinner ? finishX : loserFinals[loserIdx++];
          const seed = Math.random();
          const positions = generateRacePath(finalX, seed);
          allPaths.push({ memberId: member.id, positions, isWinner });
        });

        // --- Post-generation validation ---
        const winnerPath = allPaths.find((p) => p.isWinner)!;

        // 1. Ensure winner is ahead in the final stretch
        //    Compare at normalized time points across all paths
        for (const loserPath of allPaths) {
          if (loserPath.isWinner) continue;
          const lLen = loserPath.positions.length;
          const wLen = winnerPath.positions.length;

          // Check the last ~25% of each path (by time, not index)
          for (let frac = 0.75; frac <= 1.0; frac += 0.05) {
            const lIdx = Math.min(Math.round(frac * (lLen - 1)), lLen - 1);
            const wIdx = Math.min(Math.round(frac * (wLen - 1)), wLen - 1);
            if (loserPath.positions[lIdx] >= winnerPath.positions[wIdx]) {
              // Nudge loser back
              loserPath.positions[lIdx] = winnerPath.positions[wIdx] * 0.95;
            }
          }
        }

        // 2. Inject lead changes in the first 60% if winner is always first
        const loserPaths = allPaths.filter((p) => !p.isWinner);
        for (let frac = 0.15; frac <= 0.55; frac += 0.10) {
          const wIdx = Math.round(frac * (winnerPath.positions.length - 1));
          const winnerPos = winnerPath.positions[wIdx];
          let anyAhead = false;
          for (const lp of loserPaths) {
            const lIdx = Math.round(frac * (lp.positions.length - 1));
            if (lp.positions[lIdx] > winnerPos) anyAhead = true;
          }
          if (!anyAhead && Math.random() < 0.4 && loserPaths.length > 0) {
            // Boost a random loser briefly ahead
            const lp = loserPaths[Math.floor(Math.random() * loserPaths.length)];
            const lIdx = Math.round(frac * (lp.positions.length - 1));
            if (lIdx > 0 && lIdx < lp.positions.length - 2) {
              lp.positions[lIdx] = winnerPos + winnerPos * 0.02;
              // Re-enforce monotonicity for the next point
              if (lp.positions[lIdx + 1] < lp.positions[lIdx]) {
                lp.positions[lIdx + 1] = lp.positions[lIdx] + 1;
              }
            }
          }
        }

        // --- Build anime.js timelines ---
        allPaths.forEach((racerPath) => {
          const el = racerRefs[racerPath.memberId];
          if (!el) return;

          // Reset position
          el.style.transform = "translateX(0px)";

          const positions = racerPath.positions;
          const numSegments = positions.length - 1;
          const durations = generateDurations(numSegments, duration);

          const tl = createTimeline({ defaults: { ease: "linear" } });
          let currentTime = 0;

          for (let i = 0; i < numSegments; i++) {
            const isLast = i === numSegments - 1;

            const segParams: Record<string, any> = {
              translateX: [positions[i], positions[i + 1]],
              duration: durations[i],
              ease: "inOutSine",
            };
            if (racerPath.isWinner && isLast) {
              segParams.onComplete = () => props.onSpinEnd?.();
            }
            tl.add(el, segParams, currentTime);

            currentTime += durations[i];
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
    const naturalSpacing = circleSize * 0.65;
    const totalNeeded = (count - 1) * naturalSpacing + circleSize;
    // Let spacing shrink as much as needed so all racers fit within the track
    const spacing = totalNeeded > trackH
      ? (trackH - circleSize) / Math.max(1, count - 1)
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
