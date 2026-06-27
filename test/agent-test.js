/**
 * 🧟 ZombieCoder Agent Test Suite
 * ================================
 * 
 * প্রতিটি এজেন্টকে তাদের আইডি ধরে POST /zombie/chat এ রিকোয়েস্ট পাঠায়।
 * ২ টাইপের টেস্ট:
 *   1. স্বাভাবিক কথোপকথন (তাদের পরিচয় জানতে চাওয়া)
 *   2. টুল ব্যবহার করে এক্সিকিউশন (যদি পাওয়া যায়)
 * 
 * "এক্সিকিউশন হচ্ছে ফর্মালিটি — লজিক ঠিক থাকলে এক্সিকিউশন হবেই"
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.ZOMBIE_API_URL || 'http://localhost:9999';
const DOCS_DIR = path.join(__dirname, 'documentation');
const REPORT_FILE = path.join(__dirname, 'agent-test-report.json');

// ─── Agent Definitions ──────────────────────────────────────
const AGENTS = [
  { id: 1, name: 'architect',   display: 'Solution Architect',   model: 'nemotron-3-ultra-free',  tokenCost: 'medium' },
  { id: 2, name: 'engineer',    display: 'Development Engineer',  model: 'deepseek-v4-flash-free', tokenCost: 'low' },
  { id: 3, name: 'qa',          display: 'Quality Assurance',     model: 'big-pickle',             tokenCost: 'medium' },
  { id: 4, name: 'docs',        display: 'Documentation',         model: 'mimo-v2.5-free',         tokenCost: 'very-low' },
  { id: 5, name: 'ops',         display: 'Operations',            model: 'nemotron-3-ultra-free',  tokenCost: 'medium' },
];

const TESTS = [
  // টেস্ট ১: পরিচয় (সব এজেন্টের জন্য)
  { type: 'identity', prompt: 'তুমি কে? তোমার আইডি কি? তোমার মালিক কে?' },
  // টেস্ট ২: প্রোজেক্ট আইডিয়া (যদি টুল ব্যবহার করতে পারে)
  { type: 'reasoning', prompt: 'Explain how you would architect a microservices-based e-commerce platform in 3 bullet points.' },
];

// ─── HTTP Request Helper ────────────────────────────────────
function postChat(agent, prompt) {
  return new Promise((resolve, reject) => {
    const url = new URL('/zombie/chat', BASE_URL);
    const body = JSON.stringify({ agent: agent.name, prompt });

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 30000,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve({ error: 'Failed to parse response', raw: data.substring(0, 200) });
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.write(body);
    req.end();
  });
}

// ─── Format Duration ────────────────────────────────────────
function fmtDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

// ─── Generate Agent HTML Page ───────────────────────────────
function generateAgentHtml(agent, results) {
  const identityResult = results.find(r => r.type === 'identity');
  const reasoningResult = results.find(r => r.type === 'reasoning');
  
  const identityResp = identityResult?.response || '⚠️ No response';
  const reasoningResp = reasoningResult?.response || '⚠️ No response';
  const identityTime = identityResult?.duration_ms || 0;
  const reasoningTime = reasoningResult?.duration_ms || 0;
  const identityModel = identityResult?.model || agent.model;
  const reasoningModel = reasoningResult?.model || agent.model;

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Agent #${agent.id}: ${agent.display} — ZombieCoder Test Report</title>
<style>
:root{--bg:#0a0a0a;--card:#111827;--border:#1e293b;--text:#e2e8f0;--muted:#64748b;--green:#22c55e;--blue:#3b82f6;--purple:#a855f7;--yellow:#eab308;--orange:#f97316}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text);padding:20px;max-width:900px;margin:0 auto}
h1{font-size:1.5rem;margin-bottom:4px;display:flex;align-items:center;gap:10px}
h1 .badge{background:var(--purple);color:#fff;padding:2px 10px;border-radius:999px;font-size:.7rem}
.sub{color:var(--muted);font-size:.85rem;margin-bottom:20px}
.card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:16px}
.card h2{font-size:.9rem;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:16px}
.stat{text-align:center;padding:16px;background:var(--card);border:1px solid var(--border);border-radius:8px}
.stat .val{font-size:1.5rem;font-weight:700;color:var(--green)}
.stat .lbl{font-size:.7rem;color:var(--muted);text-transform:uppercase;margin-top:4px}
.test-result{padding:12px;border-radius:8px;margin-bottom:12px;font-size:.85rem;line-height:1.6}
.test-result.identity{border-left:3px solid var(--blue);background:rgba(59,130,246,.08)}
.test-result.reasoning{border-left:3px solid var(--purple);background:rgba(168,85,247,.08)}
.test-result .meta{display:flex;gap:16px;font-size:.75rem;color:var(--muted);margin-bottom:8px}
.test-result .label{font-weight:600;margin-bottom:6px}
.identity .label{color:var(--blue)}
.reasoning .label{color:var(--purple)}
code{background:rgba(255,255,255,.05);padding:2px 6px;border-radius:4px;font-size:.8rem}
.footer{margin-top:30px;padding-top:16px;border-top:1px solid var(--border);font-size:.75rem;color:var(--muted);text-align:center}
</style>
</head>
<body>
<h1>🧟 Agent #${agent.id}: ${agent.display} <span class="badge">${agent.name}</span></h1>
<div class="sub">${agent.model} • Owner: Sahon Srabon (Developer Zone, Dhaka, Bangladesh)</div>

<div class="grid">
  <div class="stat"><div class="val">${fmtDuration(identityTime)}</div><div class="lbl">Identity Response</div></div>
  <div class="stat"><div class="val">${fmtDuration(reasoningTime)}</div><div class="lbl">Reasoning Response</div></div>
  <div class="stat"><div class="val" style="color:var(--blue)">${identityModel}</div><div class="lbl">Identity Model</div></div>
  <div class="stat"><div class="val" style="color:var(--purple)">${reasoningModel}</div><div class="lbl">Reasoning Model</div></div>
</div>

<div class="card">
  <h2>🧪 Test 1: Identity / পরিচয়</h2>
  <div class="test-result identity">
    <div class="meta"><span>⚡ ${fmtDuration(identityTime)}</span><span>🤖 ${identityModel}</span></div>
    <div class="label">📝 Prompt: "${TESTS[0].prompt}"</div>
    <div style="margin-top:8px">${identityResp.replace(/\n/g, '<br>')}</div>
  </div>
</div>

<div class="card">
  <h2>🧪 Test 2: Reasoning / চিন্তা</h2>
  <div class="test-result reasoning">
    <div class="meta"><span>⚡ ${fmtDuration(reasoningTime)}</span><span>🤖 ${reasoningModel}</span></div>
    <div class="label">📝 Prompt: "${TESTS[1].prompt}"</div>
    <div style="margin-top:8px">${reasoningResp.replace(/\n/g, '<br>')}</div>
  </div>
</div>

<div class="card">
  <h2>📋 Agent Details</h2>
  <table style="width:100%;font-size:.85rem">
    <tr><td style="padding:6px 0;color:var(--muted)">ID</td><td>${agent.id}</td></tr>
    <tr><td style="padding:6px 0;color:var(--muted)">Name</td><td>${agent.name}</td></tr>
    <tr><td style="padding:6px 0;color:var(--muted)">Display Name</td><td>${agent.display}</td></tr>
    <tr><td style="padding:6px 0;color:var(--muted)">Model</td><td><code>${agent.model}</code></td></tr>
    <tr><td style="padding:6px 0;color:var(--muted)">Token Cost</td><td>${agent.tokenCost}</td></tr>
    <tr><td style="padding:6px 0;color:var(--muted)">Owner</td><td>Sahon Srabon — Developer Zone, Dhaka, Bangladesh</td></tr>
  </table>
</div>

<div class="footer">ZombieCoder by Sahon Srabon • Haq Mawla Normalizer 🧟 • ${new Date().toISOString().substring(0,10)}</div>
</body>
</html>`;
}

// ─── Generate Main HTML Report ──────────────────────────────
function generateMainHtml(allResults) {
  const totalTests = allResults.length;
  const passed = allResults.filter(r => r.status === 'success').length;
  const failed = totalTests - passed;
  const avgTime = Math.round(allResults.reduce((s, r) => s + (r.duration_ms || 0), 0) / totalTests);

  const agentRows = AGENTS.map(a => {
    const agentResults = allResults.filter(r => r.agent === a.name);
    const ident = agentResults.find(r => r.type === 'identity');
    const reas = agentResults.find(r => r.type === 'reasoning');
    return {
      ...a,
      identity: ident?.status || 'error',
      reasoning: reas?.status || 'error',
      identTime: ident?.duration_ms || 0,
      reasTime: reas?.duration_ms || 0,
    };
  });

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ZombieCoder Agent Test Report — ${new Date().toISOString().substring(0,10)}</title>
<style>
:root{--bg:#0a0a0a;--card:#111827;--border:#1e293b;--text:#e2e8f0;--muted:#64748b;--green:#22c55e;--blue:#3b82f6;--purple:#a855f7;--red:#ef4444;--orange:#f97316}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text);padding:20px;max-width:1000px;margin:0 auto}
h1{font-size:1.5rem;margin-bottom:4px}
.sub{color:var(--muted);font-size:.85rem;margin-bottom:20px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:20px}
.stat{text-align:center;padding:16px;background:var(--card);border:1px solid var(--border);border-radius:8px}
.stat .val{font-size:1.8rem;font-weight:700}
.stat .lbl{font-size:.7rem;color:var(--muted);text-transform:uppercase;margin-top:4px}
.card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:16px}
.card h2{font-size:.9rem;color:var(--muted);text-transform:uppercase;margin-bottom:12px}
table{width:100%;border-collapse:collapse;font-size:.85rem}
th{text-align:left;padding:10px 12px;font-size:.7rem;text-transform:uppercase;color:var(--muted);border-bottom:1px solid var(--border)}
td{padding:10px 12px;border-bottom:1px solid var(--border)}
.badge{display:inline-flex;padding:2px 10px;border-radius:999px;font-size:.7rem;font-weight:600;text-transform:uppercase}
.badge-ok{background:rgba(34,197,94,.15);color:var(--green)}
.badge-fail{background:rgba(239,68,68,.15);color:var(--red)}
.link{color:var(--blue);text-decoration:none;font-weight:500}
.link:hover{text-decoration:underline}
.footer{margin-top:30px;padding-top:16px;border-top:1px solid var(--border);font-size:.75rem;color:var(--muted);text-align:center}
</style>
</head>
<body>
<h1>🧟 ZombieCoder Agent Test Report</h1>
<div class="sub">${new Date().toISOString().substring(0,10)} • ${totalTests} tests • ${passed} passed • ${failed} failed • Avg ${fmtDuration(avgTime)}</div>

<div class="grid">
  <div class="stat"><div class="val" style="color:var(--green)">${passed}</div><div class="lbl">Passed</div></div>
  <div class="stat"><div class="val" style="color:var(--red)">${failed}</div><div class="lbl">Failed</div></div>
  <div class="stat"><div class="val">${AGENTS.length}</div><div class="lbl">Agents</div></div>
  <div class="stat"><div class="val" style="color:var(--blue)">${fmtDuration(avgTime)}</div><div class="lbl">Avg Response</div></div>
</div>

<div class="card">
  <h2>Agent Results</h2>
  <table>
    <thead><tr><th>#</th><th>Agent</th><th>Display Name</th><th>Model</th><th>Identity</th><th>Reasoning</th><th>Details</th></tr></thead>
    <tbody>
      ${agentRows.map(a => `
      <tr>
        <td>${a.id}</td>
        <td><strong>${a.name}</strong></td>
        <td>${a.display}</td>
        <td><code>${a.model}</code></td>
        <td><span class="badge ${a.identity === 'success' ? 'badge-ok' : 'badge-fail'}">${a.identity === 'success' ? '✅' : '❌'} ${fmtDuration(a.identTime)}</span></td>
        <td><span class="badge ${a.reasoning === 'success' ? 'badge-ok' : 'badge-fail'}">${a.reasoning === 'success' ? '✅' : '❌'} ${fmtDuration(a.reasTime)}</span></td>
        <td><a class="link" href="./${a.name}.html">📄 View →</a></td>
      </tr>`).join('')}
    </tbody>
  </table>
</div>

<div class="card">
  <h2>System Identity</h2>
  <p style="font-size:.85rem;color:var(--muted)">
    <strong style="color:var(--text)">Owner:</strong> Sahon Srabon<br>
    <strong style="color:var(--text)">Organization:</strong> Developer Zone<br>
    <strong style="color:var(--text)">Location:</strong> Dhaka, Bangladesh<br>
    <strong style="color:var(--text)">Normalizer:</strong> Haq Mawla 🧟<br>
    <strong style="color:var(--text)">Endpoint:</strong> <code>POST /zombie/chat</code> with <code>{agent: "name", prompt: "..."}</code>
  </p>
</div>

<div class="footer">ZombieCoder by Sahon Srabon • ${new Date().toISOString().substring(0,10)}</div>
</body>
</html>`;
}

// ─── Generate JSON Report ───────────────────────────────────
function generateJsonReport(allResults) {
  const totalTests = allResults.length;
  const passed = allResults.filter(r => r.status === 'success').length;
  const failed = totalTests - passed;
  
  return {
    report: {
      title: 'ZombieCoder Agent Test Report',
      timestamp: new Date().toISOString(),
      system: {
        owner: 'Sahon Srabon',
        organization: 'Developer Zone',
        location: 'Dhaka, Bangladesh',
        normalizer: 'Haq Mawla 🧟',
      },
      summary: {
        total_tests: totalTests,
        passed,
        failed,
        pass_rate: totalTests > 0 ? Math.round((passed / totalTests) * 100) : 0,
        avg_duration_ms: Math.round(allResults.reduce((s, r) => s + (r.duration_ms || 0), 0) / totalTests),
      },
      agents: AGENTS.map(a => {
        const agentResults = allResults.filter(r => r.agent === a.name);
        return {
          id: a.id,
          name: a.name,
          display: a.display,
          model: a.model,
          tests: agentResults.map(r => ({
            type: r.type,
            status: r.status,
            duration_ms: r.duration_ms,
            model_used: r.model,
            response_preview: r.response ? r.response.substring(0, 100) : null,
          })),
        };
      }),
    },
  };
}

// ─── Test Runner ────────────────────────────────────────────
async function runAll() {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║       🧟 ZombieCoder Agent Test Suite                    ║');
  console.log('║       Owner: Sahon Srabon (Developer Zone, Dhaka)        ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Agents: ${AGENTS.length}, Tests per agent: ${TESTS.length}`);
  console.log('');

  const allResults = [];

  for (const agent of AGENTS) {
    console.log(`━━━ Agent #${agent.id}: ${agent.name} (${agent.display}) ━━━`);
    
    for (const test of TESTS) {
      const start = Date.now();
      process.stdout.write(`  ${test.type === 'identity' ? '🧪' : '🧠'} Testing ${test.type}... `);
      
      try {
        const result = await postChat(agent, test.prompt);
        const duration = Date.now() - start;
        const status = result.response ? 'success' : 'error';
        
        if (status === 'success') {
          console.log(`✅ ${(duration / 1000).toFixed(1)}s`);
        } else {
          console.log(`❌ ${result.error || 'empty response'}`);
        }

        allResults.push({
          agent: agent.name,
          agent_id: agent.id,
          type: test.type,
          prompt: test.prompt,
          status,
          duration_ms: duration,
          model: result.model || agent.model,
          response: result.response || result.error || 'No response',
        });

        // Brief response preview
        if (result.response) {
          const preview = result.response.replace(/\n/g, ' ').substring(0, 100);
          console.log(`     → ${preview}...`);
        }
      } catch (err) {
        console.log(`❌ ERROR: ${err.message}`);
        allResults.push({
          agent: agent.name,
          agent_id: agent.id,
          type: test.type,
          prompt: test.prompt,
          status: 'error',
          duration_ms: Date.now() - start,
          model: agent.model,
          response: `Error: ${err.message}`,
        });
      }
    }
    console.log('');
  }

  // ─── Generate All Outputs ──────────────────────────────────
  console.log('━━━ Generating Reports ━━━');

  // 1. JSON Report
  const jsonReport = generateJsonReport(allResults);
  fs.writeFileSync(REPORT_FILE, JSON.stringify(jsonReport, null, 2));
  console.log(`  ✅ JSON Report: ${REPORT_FILE}`);

  // 2. Individual Agent HTML pages
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  for (const agent of AGENTS) {
    const agentResults = allResults.filter(r => r.agent === agent.name);
    const html = generateAgentHtml(agent, agentResults);
    const filePath = path.join(DOCS_DIR, `${agent.name}.html`);
    fs.writeFileSync(filePath, html);
    console.log(`  ✅ ${agent.name}.html -> ${filePath}`);
  }

  // 3. Main HTML Report
  const mainHtml = generateMainHtml(allResults);
  const mainPath = path.join(DOCS_DIR, 'index.html');
  fs.writeFileSync(mainPath, mainHtml);
  console.log(`  ✅ Report Index: ${mainPath}`);

  // 4. Summary to console
  const passed = allResults.filter(r => r.status === 'success').length;
  const failed = allResults.filter(r => r.status !== 'success').length;
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║                     FINAL REPORT                        ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log(`║  Total Tests: ${allResults.length.toString().padStart(4)}                              ║`);
  console.log(`║  Passed:      ${passed.toString().padStart(4)}                              ║`);
  console.log(`║  Failed:      ${failed.toString().padStart(4)}                              ║`);
  console.log(`║  Rate:        ${Math.round((passed / allResults.length) * 100).toString().padStart(3)}%                                 ║`);
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('');
  console.log('📂 Open the report:');
  console.log(`     file://${mainPath}`);
  console.log('');

  return allResults;
}

// ─── Run ────────────────────────────────────────────────────
runAll().catch(err => {
  console.error('❌ Fatal:', err.message);
  process.exit(1);
});
