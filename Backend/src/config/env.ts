import { z } from "zod";

const DEV_RAZORPAY_KEY_SECRET = "test_razorpay_key_secret";
const DEV_RAZORPAY_WEBHOOK_SECRET = "test_razorpay_webhook_secret";

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5001),
    MONGODB_URI: z.string().trim().min(1, "MONGODB_URI is required"),
    JWT_SECRET: z
      .string()
      .min(1, "JWT_SECRET is required"),
    CORS_ORIGIN: z.string().trim().optional(),
    RAZORPAY_KEY_ID: z.string().trim().default("rzp_test_placeholder"),
    RAZORPAY_KEY_SECRET: z.string().trim().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional(),
    JSON_BODY_LIMIT: z.string().trim().default("1mb"),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(50),
    SENSITIVE_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      if (!data.RAZORPAY_KEY_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["RAZORPAY_KEY_SECRET"],
          message: "RAZORPAY_KEY_SECRET is required in production",
        });
      }
      if (!data.RAZORPAY_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["RAZORPAY_WEBHOOK_SECRET"],
          message: "RAZORPAY_WEBHOOK_SECRET is required in production",
        });
      }
      if (!data.CORS_ORIGIN) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["CORS_ORIGIN"],
          message: "CORS_ORIGIN allowlist is required in production",
        });
      }
    }
  });

export interface AppEnv {
  NODE_ENV: "development" | "test" | "production";
  PORT: number;
  MONGODB_URI: string;
  JWT_SECRET: string;
  CORS_ORIGINS: string[];
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
  JSON_BODY_LIMIT: string;
  RATE_LIMIT_WINDOW_MS: number;
  AUTH_RATE_LIMIT_MAX: number;
  SENSITIVE_RATE_LIMIT_MAX: number;
}

let cachedEnv: AppEnv | null = null;

export const loadEnv = (): AppEnv => {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  const corsOrigins = data.CORS_ORIGIN
    ? data.CORS_ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];

  cachedEnv = {
    NODE_ENV: data.NODE_ENV,
    PORT: data.PORT,
    MONGODB_URI: data.MONGODB_URI,
    JWT_SECRET: data.JWT_SECRET,
    CORS_ORIGINS: corsOrigins,
    RAZORPAY_KEY_ID: data.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: data.RAZORPAY_KEY_SECRET || DEV_RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET:
      data.RAZORPAY_WEBHOOK_SECRET || DEV_RAZORPAY_WEBHOOK_SECRET,
    JSON_BODY_LIMIT: data.JSON_BODY_LIMIT,
    RATE_LIMIT_WINDOW_MS: data.RATE_LIMIT_WINDOW_MS,
    AUTH_RATE_LIMIT_MAX: data.AUTH_RATE_LIMIT_MAX,
    SENSITIVE_RATE_LIMIT_MAX: data.SENSITIVE_RATE_LIMIT_MAX,
  };

  return cachedEnv;
};

export const resetEnvCacheForTest = (): void => {
  cachedEnv = null;
};
