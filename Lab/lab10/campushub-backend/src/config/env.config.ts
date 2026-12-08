type NodeEnv = "development" | "test" | "production";

export interface IAppConfig {
  port: number;
  nodeEnv: NodeEnv;
  mongodbUri: string;
  jwtSecret: string;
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

function loadConfig(): IAppConfig {
  return {
    port: parsePort(requireEnv("PORT")),
    nodeEnv: parseNodeEnv(requireEnv("NODE_ENV")),
    mongodbUri: requireEnv("MONGODB_URI"),
    jwtSecret: parseJwtSecret(requireEnv("JWT_SECRET")),
  };
}

// Evaluated at import time so a missing or malformed variable fails the process
// at startup rather than on the first request that needs it.
export const config: IAppConfig = loadConfig();
