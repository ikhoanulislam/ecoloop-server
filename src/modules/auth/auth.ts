import { betterAuth } from "better-auth";
import { z } from "zod";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { MongoClient } from "mongodb";
import { env } from "../../config/env.js";

const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL;

if (!secret || secret.length < 32) {
  throw new Error("Invalid BETTER_AUTH_SECRET");
}

if (!baseURL) {
  throw new Error("BETTER_AUTH_URL is missing");
}

export const authMongoClient = new MongoClient(
  env.MONGODB_URI,
  {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000
  }
);

const db = authMongoClient.db(env.MONGODB_DB_NAME);

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  appName: "EcoLoop",

  secret,
  baseURL,
  basePath: "/api/auth",

  database: mongodbAdapter(db, {
    client: authMongoClient
  }),

  trustedOrigins: [env.CLIENT_URL],

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128
  },

  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: false,
        input: true,
        validator: {
          input: z.string()
            .trim()
            .regex(
              /^(?:\+8801[3-9]\d{8}|01[3-9]\d{8})?$/,
              "Enter a valid Bangladesh mobile number"
            )
        }
      },
      role: {
        type: "string",
        required: true,
        defaultValue: "customer",
        input: false
      }
    }
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            role: "customer"
          }
        })
      }
    }
  },

  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret
          }
        }
      : {},

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24
  },

  plugins: [
    jwt()
  ]
});

export type AuthSession = typeof auth.$Infer.Session;
