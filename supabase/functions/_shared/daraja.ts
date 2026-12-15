export type DarajaEnvironment = "SANDBOX" | "PRODUCTION";

export function darajaBase(environment: DarajaEnvironment) {
  return environment === "PRODUCTION"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

export function requiredEnvironment() {
  const environment = (Deno.env.get("MPESA_ENVIRONMENT") || "SANDBOX").toUpperCase();
  if (environment !== "SANDBOX" && environment !== "PRODUCTION") {
    throw new Error("Invalid MPESA_ENVIRONMENT");
  }
  const values = {
    environment: environment as DarajaEnvironment,
    consumerKey: Deno.env.get("MPESA_CONSUMER_KEY"),
    consumerSecret: Deno.env.get("MPESA_CONSUMER_SECRET"),
    shortcode: Deno.env.get("MPESA_SHORTCODE"),
    passkey: Deno.env.get("MPESA_PASSKEY"),
    callbackUrl: Deno.env.get("MPESA_CALLBACK_URL"),
  };
  for (const [key, value] of Object.entries(values)) {
    if (!value) throw new Error(`Missing M-Pesa secret: ${key}`);
  }
  return values as typeof values & { consumerKey: string; consumerSecret: string; shortcode: string; passkey: string; callbackUrl: string };
}

export async function darajaAccessToken() {
  const config = requiredEnvironment();
  const credentials = btoa(`${config.consumerKey}:${config.consumerSecret}`);
  const response = await fetch(
    `${darajaBase(config.environment)}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${credentials}` } },
  );
  const body = await response.json();
  if (!response.ok || !body.access_token) throw new Error("Daraja OAuth failed");
  return { accessToken: body.access_token as string, config };
}

export function darajaTimestamp(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;
}

export function darajaPassword(shortcode: string, passkey: string, timestamp: string) {
  return btoa(`${shortcode}${passkey}${timestamp}`);
}

