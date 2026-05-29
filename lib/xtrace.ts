import { MemoryClient } from "@xtraceai/memory";

let client: MemoryClient | null = null;

export function getXTraceClient(): MemoryClient {
  if (!client) {
    client = new MemoryClient({
      apiKey: process.env.XTRACE_API_KEY!,
      orgId: process.env.XTRACE_ORG_ID!,
    });
  }
  return client;
}
