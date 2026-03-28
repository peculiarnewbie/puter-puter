import { createSignal, onMount, Show } from "solid-js";
import MemberList from "./components/MemberList";
import ManualParticipantControls from "./components/ManualParticipantControls";
import Spinner from "./components/Spinner";
import Race from "./components/Race";
import SpinButton from "./components/SpinButton";
import ModeSelector from "./components/ModeSelector";
import { createManualResolvedSource, resolveParticipantSource } from "./lib/participants/source";
import { DiscordUnavailableError } from "./lib/participants/providers/discord";
import type { ManualParticipantSource } from "./lib/participants/providers/manual";
import type { Member, ParticipantSource, ParticipantSourceState, SortMode, GameMode } from "./lib/participants/types";

export default function App() {
  const [members, setMembers] = createSignal<Member[]>([]);
  const [isSpinning, setIsSpinning] = createSignal(false);
  const [winner, setWinner] = createSignal<Member | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [participantSource, setParticipantSource] = createSignal<ParticipantSource | null>(null);
  const [participantSourceState, setParticipantSourceState] = createSignal<ParticipantSourceState | null>(null);
  const [sortMode, setSortMode] = createSignal<SortMode>("added");
  const [gameMode, setGameMode] = createSignal<GameMode>("wheel");

  const enabledMembers = () => members().filter((m) => m.enabled);

  const sortedMembers = () => {
    const sorted = [...members()];
    if (sortMode() === "alpha") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    // "added" keeps the original insertion order (already sorted by addedAt from storage)
    return sorted;
  };

  function currentManualSource(): ManualParticipantSource | null {
    const source = participantSource();
    if (source?.kind !== "manual") {
      return null;
    }

    return source as ManualParticipantSource;
  }

  function applyMembers(fetched: Member[]) {
    const current = members();
    const merged = fetched.map((member) => {
      const existing = current.find((candidate) => candidate.id === member.id);
      return existing ? { ...member, enabled: existing.enabled } : member;
    });

    setMembers(merged);
    setError(null);
  }

  async function switchToManualSource() {
    const resolved = createManualResolvedSource();
    await resolved.source.init();
    setParticipantSource(resolved.source);
    setParticipantSourceState(resolved.state);
    return resolved.source;
  }

  async function refreshMembers() {
    let source = participantSource();
    if (!source) {
      return;
    }

    try {
      const fetched = await source.listMembers(members());
      applyMembers(fetched);
    } catch (err) {
      if (err instanceof DiscordUnavailableError && source.kind === "discord") {
        source = await switchToManualSource();
        const fetched = await source.listMembers(members());
        applyMembers(fetched);
        return;
      }

      console.error("Failed to fetch members:", err);
      setError("Failed to load participants");
    }
  }

  function toggleMember(id: string) {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
    );
  }

  function handleSpin() {
    const pool = enabledMembers();
    if (pool.length < 2) return;

    // Pick the winner upfront
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    setWinner(null);

    // Small delay to reset the reel, then set winner + spinning together
    requestAnimationFrame(() => {
      setWinner(chosen);
      setIsSpinning(true);
    });
  }

  function handleSpinEnd() {
    setIsSpinning(false);
  }

  function reset() {
    setWinner(null);
  }

  async function handleAddParticipant(name: string) {
    const source = currentManualSource();
    if (!source) {
      return;
    }

    await source.addParticipant(name);
    await refreshMembers();
  }

  async function handleRemoveParticipant(id: string) {
    const source = currentManualSource();
    if (!source) {
      return;
    }

    await source.removeParticipant(id);
    setMembers((prev) => prev.filter((member) => member.id !== id));
    if (winner()?.id === id) {
      setWinner(null);
    }
  }

  onMount(async () => {
    try {
      const resolved = await resolveParticipantSource();
      setParticipantSource(resolved.source);
      setParticipantSourceState(resolved.state);
      await refreshMembers();
    } catch (err) {
      console.error("Init failed:", err);
      setError("Failed to initialize participants");
    } finally {
      setLoading(false);
    }
  });

  return (
    <div class="app">
      <h1 class="title">puter-puter</h1>

      <Show when={error()}>
        <div class="error">{error()}</div>
      </Show>

      <Show when={loading()}>
        <div class="loading">Loading participants...</div>
      </Show>

      <Show when={!loading() && !error()}>
        <ModeSelector
          mode={gameMode()}
          onModeChange={setGameMode}
          disabled={isSpinning()}
        />

        <Show when={gameMode() === "wheel"}>
          <Spinner
            members={enabledMembers()}
            isSpinning={isSpinning()}
            winner={winner()}
            onSpinEnd={handleSpinEnd}
          />
        </Show>

        <Show when={gameMode() === "race"}>
          <Race
            members={enabledMembers()}
            isSpinning={isSpinning()}
            winner={winner()}
            onSpinEnd={handleSpinEnd}
          />
        </Show>

        <Show when={!isSpinning() && winner()}>
          <div class="winner-actions">
            <button class="reset-btn" onClick={reset}>
              Clear
            </button>
            <button
              class="disable-winner-btn"
              onClick={() => {
                const w = winner();
                if (w) {
                  toggleMember(w.id);
                  setWinner(null);
                }
              }}
            >
              Disable {winner()!.name}
            </button>
          </div>
        </Show>

        <SpinButton
          onClick={handleSpin}
          disabled={isSpinning() || enabledMembers().length < 2}
          isSpinning={isSpinning()}
          label={gameMode() === "race" ? "Race!" : "Spin!"}
          activeLabel={gameMode() === "race" ? "Racing..." : "Spinning..."}
        />

        <MemberList
          title={`Participants (${members().length})`}
          sourceLabel={participantSourceState()?.label ?? "Unknown"}
          canRefresh={participantSourceState()?.canRefresh ?? false}
          members={sortedMembers()}
          onToggle={toggleMember}
          onRefresh={refreshMembers}
          sortMode={sortMode()}
          onSortChange={setSortMode}
          emptyMessage={participantSourceState()?.kind === "manual"
            ? "No participants yet."
            : "No participants found. Press Refresh."}
          onRemove={participantSourceState()?.kind === "manual" ? handleRemoveParticipant : undefined}
          manualControls={participantSourceState()?.kind === "manual"
            ? <ManualParticipantControls onAdd={handleAddParticipant} />
            : undefined}
        />
      </Show>
    </div>
  );
}
