import { DiscordSDK } from "@discord/embedded-app-sdk";
import type { Member, ParticipantSource } from "../types";

type DiscordVoiceState = {
  nick?: string | null;
  user?: {
    id?: string;
    avatar?: string | null;
    global_name?: string | null;
    username?: string | null;
  };
};

type DiscordChannelResponse = {
  voice_states?: DiscordVoiceState[];
};

export class DiscordUnavailableError extends Error {
  constructor(message = "Discord is unavailable") {
    super(message);
    this.name = "DiscordUnavailableError";
  }
}

async function getClientId(): Promise<string> {
  const response = await fetch("/api/config");

  if (!response.ok) {
    throw new DiscordUnavailableError("Failed to load Discord config");
  }

  const data = await response.json() as { clientId?: string };

  if (!data.clientId) {
    throw new DiscordUnavailableError("Missing Discord client ID");
  }

  return data.clientId;
}

function normalizeInitError(error: unknown): Error {
  if (error instanceof DiscordUnavailableError) {
    return error;
  }

  if (error instanceof Error) {
    return error;
  }

  return new Error("Unknown Discord initialization error");
}

function mapVoiceStateToMember(voiceState: DiscordVoiceState): Member | null {
  const user = voiceState.user;
  if (!user?.id) {
    return null;
  }

  const name = voiceState.nick || user.global_name || user.username || "Unknown";
  const avatar = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`
    : null;

  return {
    id: user.id,
    name,
    avatar,
    enabled: true,
  };
}

export function createDiscordParticipantSource(): ParticipantSource {
  let discordSdk: DiscordSDK | null = null;

  return {
    kind: "discord",
    label: "Discord",
    async init() {
      const clientId = await getClientId();

      try {
        discordSdk = new DiscordSDK(clientId);
        await discordSdk.ready();
      } catch (error) {
        throw new DiscordUnavailableError(
          `Discord SDK unavailable: ${normalizeInitError(error).message}`
        );
      }

      try {
        const { code } = await discordSdk.commands.authorize({
          client_id: clientId,
          response_type: "code",
          state: "",
          prompt: "none",
          scope: ["identify", "guilds"],
        });

        const response = await fetch("/api/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });

        const data = await response.json().catch(() => ({})) as { access_token?: string };

        if (!response.ok || !data.access_token) {
          throw new Error("Failed to exchange Discord access token");
        }

        await discordSdk.commands.authenticate({ access_token: data.access_token });
      } catch (error) {
        throw normalizeInitError(error);
      }
    },
    async listMembers() {
      if (!discordSdk) {
        throw new Error("Discord SDK not initialized");
      }

      const channelId = discordSdk.channelId;
      if (!channelId) {
        throw new DiscordUnavailableError("No Discord channel ID available");
      }

      const channel = await discordSdk.commands.getChannel({
        channel_id: channelId,
      }) as DiscordChannelResponse;

      if (!channel.voice_states) {
        return [];
      }

      return channel.voice_states
        .map(mapVoiceStateToMember)
        .filter((member): member is Member => member !== null);
    },
    supportsRefresh() {
      return true;
    },
  };
}
