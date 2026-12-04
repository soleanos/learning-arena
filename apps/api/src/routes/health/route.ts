import { getConfig } from "../../config";
import { getStore } from "../../store";
import { json } from "../../server/http";

export async function GET() {
  const config = getConfig();
  let database = "n/a";
  try {
    database = (await getStore().health()) ? "up" : "down";
  } catch {
    database = "down";
  }
  const status = database === "down" ? "degraded" : "ok";
  return json({ status, store: config.storeMode, database, llm: config.llmMode }, status === "ok" ? 200 : 503);
}
