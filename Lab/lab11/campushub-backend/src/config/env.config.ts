type NodeEnv = "development" | "test" | "production";

export interface IAppConfig {
  port: number;
  nodeEnv: NodeEnv;
  mongodbUri: string;
  jwtSecret: string;
  clientOrigins: readonly string[];
}

const NODE_ENVS: readonly NodeEnv[] = ["development", "test", "production"];

function requireEnv(name: string): string {
  // `name` is always a literal from loadConfig(), never request input.
  // eslint-disable-next-line security/detect-object-injection -- see above
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parsePort(raw: string): number {
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `Invalid PORT: "${raw}" is not a TCP port between 1 and 65535`,
    );
  }
  return port;
}

function parseNodeEnv(raw: string): NodeEnv {
  const match = NODE_ENVS.find((candidate) => candidate === raw);
  if (match === undefined) {
    throw new Error(
      `Invalid NODE_ENV: "${raw}" must be one of ${NODE_ENVS.join(" | ")}`,
    );
  }
  return match;
}

// HS256 is only as strong as its key; 32 bytes matches the hash output size.
const MIN_JWT_SECRET_LENGTH = 32;

function parseJwtSecret(raw: string): string {
  if (raw.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `Invalid JWT_SECRET: must be at least ${MIN_JWT_SECRET_LENGTH} characters (try \`openssl rand -hex 32\`)`,
    );
  }
  return raw;
}

function optionalEnv(name: string): string {
  // `name` is always a literal from loadConfig(), never request input.
  // eslint-disable-next-line security/detect-object-injection -- see above
  return process.env[name]?.trim() ?? "";
}

// Comma-separated browser origins allowed to call the API cross-origin. Each entry
// must be an exact origin (scheme://host[:port], no path or trailing slash),
// because the browser compares the Origin header byte for byte.
function parseClientOrigins(raw: string): readonly string[] {
  if (raw === "") {
    return [];
  }
  return raw.split(",").map((entry: string): string => {
    const candidate = entry.trim();
    let origin: string;
    try {
      origin = new URL(candidate).origin;
    } catch {
      origin = "";
    }
    if (origin !== candidate) {
      throw new Error(
        `Invalid CLIENT_ORIGIN entry: "${candidate}" must be an origin such as https://app.example.com`,
      );
    }
    return origin;
  });
}

function loadConfig(): IAppConfig {
  return {
    port: parsePort(requireEnv("PORT")),
    nodeEnv: parseNodeEnv(requireEnv("NODE_ENV")),
    mongodbUri: requireEnv("MONGODB_URI"),
    jwtSecret: parseJwtSecret(requireEnv("JWT_SECRET")),
    clientOrigins: parseClientOrigins(optionalEnv("CLIENT_ORIGIN")),
  };
}

// Evaluated at import time so a missing or malformed variable fails the process
// at startup rather than on the first request that needs it.
export const config: IAppConfig = loadConfig();
