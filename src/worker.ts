import { Hono } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  ASSETS: Fetcher;
  CLIENT_ID: string;
  CLIENT_SECRET: string;
};

type TokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.use("/api/*", cors());

app.get("/api/config", (c) => {
  return c.json({ clientId: c.env.CLIENT_ID });
});

app.post("/api/token", async (c) => {
  const body = await c.req.json().catch(() => null) as { code?: string } | null;
  const code = body?.code;

  if (!code) {
    return c.json({ error: "Missing code" }, 400);
  }

  const response = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: c.env.CLIENT_ID,
      client_secret: c.env.CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
    }),
  });

  const data = await response.json<TokenResponse>().catch(() => ({
    error: "invalid_response",
  }));

  if (!response.ok) {
    console.error("Discord token exchange failed", data);
    return new Response(JSON.stringify(data), {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }

  return c.json({ access_token: data.access_token });
});

app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Bindings>;
