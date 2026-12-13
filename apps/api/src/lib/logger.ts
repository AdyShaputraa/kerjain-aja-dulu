import pino, { type DestinationStream, type Logger, type LoggerOptions } from "pino";

const REDACTION_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-csrf-token']",
  "res.headers['set-cookie']",
  "authorization",
  "*.authorization",
  "cookie",
  "*.cookie",
  "set-cookie",
  "*.set-cookie",
  "password",
  "*.password",
  "passwordHash",
  "*.passwordHash",
  "token",
  "*.token",
  "accessToken",
  "*.accessToken",
  "refreshToken",
  "*.refreshToken",
  "csrfToken",
  "*.csrfToken",
  "secret",
  "*.secret",
];

function defaultLogLevel(): string {
  if (process.env["NODE_ENV"] === "test") {
    return "silent";
  }

  return process.env["LOG_LEVEL"] ?? "info";
}

export function createLogger(options: LoggerOptions = {}, destination?: DestinationStream): Logger {
  return pino(
    {
      level: defaultLogLevel(),
      base: { service: "api" },
      redact: {
        paths: REDACTION_PATHS,
        censor: "[redacted]",
      },
      ...options,
    },
    destination,
  );
}

export const logger = createLogger();
