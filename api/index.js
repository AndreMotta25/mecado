import express from "express";

const app = express();

app.get("/api/integrations/mercado-pago/login", async (req, res) => {
  const host = req.headers.host || "";
  const protocol = "https";
  const base = `${protocol}://${host}`;
  const clientId = req.query.clientId || process.env.MP_CLIENT_ID;
  if (!clientId) {
    res.status(500).send("MP_CLIENT_ID missing");
    return;
  }
  const redirectUri = `${base}/api/integrations/mercado-pago/callback${clientId ? `?clientId=${clientId}` : ""}`;
  const url = new URL("https://auth.mercadopago.com/authorization");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  res.redirect(url.toString());
});

app.get("/api/integrations/mercado-pago/callback", async (req, res) => {
  const host = req.headers.host || "";
  const protocol = "https";
  const base = `${protocol}://${host}`;
  const code = req.query.code;
  const clientId = req.query.clientId || process.env.MP_CLIENT_ID;
  const clientSecret = process.env.MP_CLIENT_SECRET;
  if (!code || !clientId || !clientSecret) {
    res.status(400).send("missing params");
    return;
  }
  const redirectUri = `${base}/api/integrations/mercado-pago/callback${clientId ? `?clientId=${clientId}` : ""}`;
  const tokenRes = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri })
  });
  if (!tokenRes.ok) {
    const t = await tokenRes.text();
    res.status(500).send(t);
    return;
  }
  const data = await tokenRes.json();
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token || "";
  const expiresIn = data.expires_in || 0;
  let userId = "";
  let publicKey = "";
  try {
    const meRes = await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${accessToken}` } });
    if (meRes.ok) {
      const me = await meRes.json();
      userId = String(me.id || me.user_id || "");
      publicKey = me.public_key || me.public_key_prod || me.public_key_test || "";
    }
  } catch {}
  const deeplink = new URL("dyad://mercadopago-oauth-return");
  deeplink.searchParams.set("token", accessToken);
  deeplink.searchParams.set("refreshToken", refreshToken);
  deeplink.searchParams.set("expiresIn", String(expiresIn));
  if (publicKey) deeplink.searchParams.set("publicKey", publicKey);
  if (userId) deeplink.searchParams.set("userId", userId);
  res.redirect(deeplink.toString());
});

export default (req, res) => app(req, res);