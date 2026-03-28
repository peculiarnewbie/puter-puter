import { For, Show, type JSX } from "solid-js";
import type { Member, SortMode } from "../lib/participants/types";

interface MemberListProps {
  title: string;
  sourceLabel: string;
  canRefresh: boolean;
  members: Member[];
  emptyMessage: string;
  onToggle: (id: string) => void;
  onRefresh: () => void;
  onRemove?: (id: string) => void;
  manualControls?: JSX.Element;
  sortMode: SortMode;
  onSortChange: (mode: SortMode) => void;
}

export default function MemberList(props: MemberListProps) {
  return (
    <div class="member-list">
      <div class="member-list-header">
        <div class="member-list-heading">
          <h2>{props.title}</h2>
          <span class="source-badge">{props.sourceLabel}</span>
        </div>
        <div class="member-list-actions">
          <div class="sort-controls">
            <button
              class="sort-btn"
              classList={{ "sort-btn-active": props.sortMode === "added" }}
              onClick={() => props.onSortChange("added")}
              title="Sort by added time"
            >
              Recent
            </button>
            <button
              class="sort-btn"
              classList={{ "sort-btn-active": props.sortMode === "alpha" }}
              onClick={() => props.onSortChange("alpha")}
              title="Sort alphabetically"
            >
              A–Z
            </button>
          </div>
          <Show when={props.canRefresh}>
            <button class="refresh-btn" onClick={props.onRefresh}>
              Refresh
            </button>
          </Show>
        </div>
      </div>

      <Show when={props.manualControls}>
        <div class="member-list-controls">{props.manualControls}</div>
      </Show>

      <Show
        when={props.members.length > 0}
        fallback={<div class="member-list-empty">{props.emptyMessage}</div>}
      >
        <ul>
          <For each={props.members}>
            {(member) => (
              <li
                class="member-item"
                classList={{ disabled: !member.enabled }}
                onClick={() => props.onToggle(member.id)}
              >
                <div class="member-info">
                  <Show when={member.avatar}>
                    {(avatar) => (
                      <img
                        class="member-avatar"
                        src={avatar()}
                        alt={member.name}
                      />
                    )}
                  </Show>
                  <Show when={!member.avatar}>
                    <div class="member-avatar member-avatar-fallback">
                      {member.name.charAt(0).toUpperCase()}
                    </div>
                  </Show>
                  <span class="member-name">{member.name}</span>
                </div>
                <div
                  class="toggle"
                  classList={{ "toggle-on": member.enabled }}
                >
                  <div class="toggle-knob" />
                </div>
                <Show when={props.onRemove}>
                  {(onRemove) => (
                    <button
                      class="member-remove-btn"
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemove()(member.id);
                      }}
                      aria-label={`Remove ${member.name}`}
                    >
                      Remove
                    </button>
                  )}
                </Show>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}
