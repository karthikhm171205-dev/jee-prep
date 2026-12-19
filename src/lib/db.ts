import dns from "node:dns";
import mongoose from "mongoose";

export class MongoConfigError extends Error {
  code = "MONGODB_NOT_CONFIGURED";
  constructor(
    message = "MONGODB_URI is not configured. Please add your MongoDB Atlas connection string to .env.local."
  ) {
    super(message);
    this.name = "MongoConfigError";
  }
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
  conn: null,
  promise: null,
};

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

async function connectWithDnsFallback(uri: string): Promise<typeof mongoose> {
  try {
    return await mongoose.connect(uri, {
      bufferCommands: false,
      maxPoolSize: 25,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (
      uri.startsWith("mongodb+srv://") &&
      (msg.includes("querySrv") || msg.includes("ECONNREFUSED"))
    ) {
      // Fallback to public DNS resolvers when local OS/router DNS blocks SRV lookups
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      return await mongoose.connect(uri, {
        bufferCommands: false,
        maxPoolSize: 25,
      });
    }
    throw err;
  }
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    throw new MongoConfigError();
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = connectWithDnsFallback(uri);
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}
