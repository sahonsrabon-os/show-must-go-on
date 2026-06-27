const Database = require("better-sqlite3");
const db = new Database(".zombiecoder/state.db", { readonly: true });

console.log("=== Models with 'free' in name ===");
const q = db.prepare("SELECT model_id, tier, is_free, provider_id FROM provider_models WHERE model_id LIKE '%-free' OR model_id LIKE '%free'").all();
q.forEach(r => console.log(" ", r.model_id, "|", r.provider_id, "| tier:", r.tier, "| free:", r.is_free));

console.log("\n=== ALL FREE MODELS ===");
const free = db.prepare("SELECT model_id, provider_id, tier FROM provider_models WHERE tier='free' ORDER BY provider_id, model_id").all();
console.log("Total:", free.length);
free.forEach(r => console.log(" ", r.provider_id, "|", r.model_id));

console.log("\n=== OpenCode FREE models detail ===");
db.prepare("SELECT model_id, tier, capabilities, supports_tools FROM provider_models WHERE provider_id='opencode' AND tier='free'").all().forEach(r =>
  console.log(" ", r.model_id, "| tools:", r.supports_tools, "| caps:", r.capabilities)
);

console.log("\n=== PROVIDER -> MODELS count ===");
db.prepare("SELECT p.id, p.name, COUNT(pm.id) as cnt, SUM(CASE WHEN pm.tier='free' THEN 1 ELSE 0 END) as free_cnt FROM providers p LEFT JOIN provider_models pm ON pm.provider_id = p.id GROUP BY p.id ORDER BY p.priority DESC").all().forEach(r =>
  console.log(" ", r.id, "|", r.name, "| models:", r.cnt, "| free:", r.free_cnt)
);

console.log("\n=== MODELS table sample ===");
db.prepare("SELECT model_id, tier, is_free, capabilities FROM models ORDER BY provider, category LIMIT 15").all().forEach(r =>
  console.log(" ", r.model_id, "| tier:", r.tier, "| free:", r.is_free, "| caps:", r.capabilities)
);

// Check agent_profiles and agent_personas
console.log("\n=== AGENT PROFILES ===");
const ap = db.prepare("SELECT * FROM agent_profiles").all();
console.log("Count:", ap.length);
ap.forEach(r => console.log(" ", r.id, r.name, r.preferred_model_id, r.preferred_provider_id));

console.log("\n=== AGENT PERSONAS ===");
db.prepare("SELECT * FROM agent_personas").all().forEach(r => console.log(" ", r.persona_id, r.name));

// Check provider_mapping for stale entries
console.log("\n=== PROVIDER MAPPING ===");
db.prepare("SELECT * FROM provider_mapping ORDER BY priority DESC").all().forEach(r =>
  console.log(" ", r.id, r.model_pattern, "->", r.provider_name, r.backend_url, r.is_active ? "ON" : "OFF")
);

console.log("\n=== USAGE STATS (top 5) ===");
db.prepare("SELECT model, COUNT(*) as req, SUM(prompt_tokens + completion_tokens) as tokens FROM usage_stats GROUP BY model ORDER BY req DESC LIMIT 5").all().forEach(r =>
  console.log(" ", r.model, "| req:", r.req, "| tokens:", r.tokens)
);

db.close();
