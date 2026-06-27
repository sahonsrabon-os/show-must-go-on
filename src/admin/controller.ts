import { Request, Response } from 'express';
import { getService } from '../controllers/openaiController';
import { getStateDb } from '../services/stateDb';
import { getIdentity } from '../services/identityService';
import { getConfiguredSources, getActiveModels, setCatalogModelActive, syncModelCatalog } from '../services/providerCatalog';
import { deleteModelById, updateModelById } from '../services/stateDb';
import {
  getProviderMapping, getUsageStats, getUsageByDay,
  getSessions, getConversations, getConversationDetail, getModelList,
  getEditorConnections, getEditorConnectionStats, upsertProviderMapping, deleteProviderMapping,
  deleteSession, deleteAllSessions, deleteConversation, deleteAllConversations, clearUsageStats,
  setModelPriority, getModelsWithPriority, getModelUsage,
} from './db';

function escapeHtml(s: string | undefined | null): string {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

function layout(title: string, body: string, activePage: string): string {
  const navCategories = [
    {
      category: 'Core',
      items: [
        { id: 'overview', label: 'Dashboard', icon: '📊' },
        { id: 'providers', label: 'Providers', icon: '🔌' },
        { id: 'models', label: 'Models', icon: '🤖' },
        { id: 'test', label: 'API Test', icon: '🧪' },
      ],
    },
    {
      category: 'Development',
      items: [
        { id: 'chat', label: 'Chat', icon: '💬' },
        { id: 'agent', label: 'Agent', icon: '🧠' },
        { id: 'docs', label: 'Docs', icon: '📖' },
      ],
    },
    {
      category: 'Data',
      items: [
        { id: 'mapping', label: 'Routing', icon: '🗺️' },
        { id: 'sessions', label: 'Sessions', icon: '📡' },
        { id: 'conversations', label: 'Conversations', icon: '📝' },
        { id: 'usage', label: 'Usage', icon: '📈' },
      ],
    },
    {
      category: 'System',
      items: [
        { id: 'monitor', label: 'Monitor', icon: '🔴' },
      ],
    },
  ];

  const navHtml = navCategories.map(cat => `
    <div class="nav-category">
      <div class="nav-category-label">${cat.category}</div>
      ${cat.items.map(p => `
        <a href="/admin/dashboard/${p.id}" class="nav-item${p.id === activePage ? ' active' : ''}" data-page="${p.id}">
          <span class="nav-icon">${p.icon}</span>
          <span class="nav-label">${p.label}</span>
        </a>
      `).join('')}
    </div>
  `).join('');

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)} - Proxi Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/admin/static/admin.css">
<style>
/* Minimal overrides only — main styles in admin.css */
:root {
  --background: 0 0% 3.9%;
  --foreground: 0 0% 98%;
  --card: 0 0% 5.5%;
  --card-foreground: 0 0% 98%;
  --primary: 0 0% 98%;
  --primary-foreground: 0 0% 9%;
  --secondary: 0 0% 9%;
  --secondary-foreground: 0 0% 98%;
  --muted: 0 0% 9%;
  --muted-foreground: 0 0% 63.9%;
  --accent: 0 0% 14.9%;
  --accent-foreground: 0 0% 98%;
  --destructive: 0 72% 51%;
  --destructive-foreground: 0 0% 98%;
  --border: 0 0% 14.9%;
  --input: 0 0% 14.9%;
  --ring: 0 0% 83.1%;
  --radius: 0.5rem;
  --sidebar-bg: 0 0% 5.5%;
  --sidebar-border: 0 0% 14.9%;
  --sidebar-active: 0 0% 98%;
  --green: 142 76% 36%;
  --yellow: 38 92% 50%;
  --red: 0 84% 60%;
  --blue: 217 91% 60%;
  --purple: 270 76% 58%;
  --orange: 25 95% 53%;
}

/* ═══ Reset & Base ═════════════════════════════════════ */
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter',-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:hsl(var(--background));color:hsl(var(--foreground));display:flex;min-height:100vh;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}

/* ═══ Sidebar ══════════════════════════════════════════ */
.sidebar{width:260px;background:hsl(var(--sidebar-bg));border-right:1px solid hsl(var(--sidebar-border));flex-shrink:0;position:fixed;top:0;left:0;bottom:0;overflow-y:auto;z-index:10;display:flex;flex-direction:column}
.sidebar::-webkit-scrollbar{width:4px}
.sidebar::-webkit-scrollbar-thumb{background:hsl(var(--border));border-radius:4px}
.sidebar-header{padding:20px 16px 16px;border-bottom:1px solid hsl(var(--sidebar-border))}
.sidebar-header h1{font-size:1.05rem;font-weight:700;color:hsl(var(--foreground));letter-spacing:-0.02em}
.sidebar-header .sub{font-size:.7rem;color:hsl(var(--muted-foreground));margin-top:3px;text-transform:uppercase;letter-spacing:0.05em}
.sidebar-nav{flex:1;padding:12px 8px;overflow-y:auto}
.nav-category{margin-bottom:16px}
.nav-category-label{padding:4px 12px;font-size:.65rem;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:hsl(var(--muted-foreground));margin-bottom:4px}
.nav-item{display:flex;align-items:center;gap:10px;padding:8px 12px;color:hsl(var(--muted-foreground));font-size:.85rem;font-weight:500;border-radius:var(--radius);transition:all .15s;margin-bottom:2px}
.nav-item:hover{background:hsl(var(--accent));color:hsl(var(--accent-foreground))}
.nav-item.active{background:hsl(var(--accent));color:hsl(var(--foreground));font-weight:600}
.nav-icon{font-size:1rem;width:20px;text-align:center;flex-shrink:0}
.sidebar-footer{padding:12px 16px;border-top:1px solid hsl(var(--sidebar-border));font-size:.7rem;color:hsl(var(--muted-foreground))}

/* ═══ Main Content ════════════════════════════════════ */
.main{flex:1;margin-left:260px;padding:24px 32px;max-width:calc(100vw - 260px);min-height:100vh}

/* ═══ Page Header ═════════════════════════════════════ */
.page-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;flex-wrap:wrap;gap:12px}
.page-header h2{font-size:1.5rem;font-weight:700;color:hsl(var(--foreground));letter-spacing:-0.02em}
.page-header .subtitle{font-size:.85rem;color:hsl(var(--muted-foreground));margin-top:4px}

/* ═══ Cards ═══════════════════════════════════════════ */
.card{background:hsl(var(--card));border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 2px);padding:20px;margin-bottom:16px}
.card h3{font-size:.8rem;font-weight:600;color:hsl(var(--muted-foreground));margin-bottom:14px;text-transform:uppercase;letter-spacing:0.06em}

/* ═══ Stat Grid ═══════════════════════════════════════ */
.stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-bottom:24px}
.stat-card{background:hsl(var(--card));border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 2px);padding:20px;position:relative;overflow:hidden}
.stat-card::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,hsl(var(--blue)),hsl(var(--purple)))}
.stat-card.green::before{background:linear-gradient(90deg,hsl(var(--green)),hsl(142,76%,46%))}
.stat-card.yellow::before{background:linear-gradient(90deg,hsl(var(--yellow)),hsl(38,92%,60%))}
.stat-card.red::before{background:linear-gradient(90deg,hsl(var(--red)),hsl(0,84%,70%))}
.stat-value{font-size:1.75rem;font-weight:700;color:hsl(var(--foreground));letter-spacing:-0.02em}
.stat-label{font-size:.7rem;color:hsl(var(--muted-foreground));text-transform:uppercase;letter-spacing:0.06em;margin-top:6px;font-weight:500}
.stat-icon{position:absolute;top:16px;right:16px;font-size:1.2rem;opacity:.5}

/* ═══ Tables ══════════════════════════════════════════ */
.table-wrapper{overflow-x:auto;border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 2px)}
table{width:100%;border-collapse:collapse;font-size:.85rem}
thead{background:hsl(var(--muted))}
th{text-align:left;padding:10px 16px;font-size:.7rem;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:hsl(var(--muted-foreground));white-space:nowrap;border-bottom:1px solid hsl(var(--border))}
td{padding:10px 16px;border-bottom:1px solid hsl(var(--border));vertical-align:middle}
tr:last-child td{border-bottom:none}
tbody tr{transition:background .15s}
tbody tr:hover{background:hsl(var(--accent) / 0.3)}
code{font-family:"SF Mono","Fira Code",monospace;font-size:.8rem;background:hsl(var(--muted));padding:2px 6px;border-radius:4px;color:hsl(142,76%,56%)}

/* ═══ Badges ══════════════════════════════════════════ */
.badge{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:9999px;font-size:.7rem;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;line-height:1}
.badge-opencode{background:hsl(var(--purple) / 0.2);color:hsl(270,76%,72%);border:1px solid hsl(var(--purple) / 0.3)}
.badge-groq{background:hsl(var(--green) / 0.2);color:hsl(142,76%,56%);border:1px solid hsl(var(--green) / 0.3)}
.badge-openai{background:hsl(160,84%,39% / 0.2);color:hsl(160,84%,55%);border:1px solid hsl(160,84%,39% / 0.3)}
.badge-gemini{background:hsl(var(--blue) / 0.2);color:hsl(217,91%,70%);border:1px solid hsl(var(--blue) / 0.3)}
.badge-ollama{background:hsl(var(--orange) / 0.2);color:hsl(25,95%,65%);border:1px solid hsl(var(--orange) / 0.3)}
.badge-other{background:hsl(var(--muted));color:hsl(var(--muted-foreground));border:1px solid hsl(var(--border))}
.badge-success{background:hsl(var(--green) / 0.2);color:hsl(142,76%,56%);border:1px solid hsl(var(--green) / 0.3)}
.badge-warning{background:hsl(var(--yellow) / 0.2);color:hsl(38,92%,65%);border:1px solid hsl(var(--yellow) / 0.3)}
.badge-error{background:hsl(var(--red) / 0.2);color:hsl(0,84%,70%);border:1px solid hsl(var(--red) / 0.3)}
.badge-neutral{background:hsl(var(--muted));color:hsl(var(--muted-foreground));border:1px solid hsl(var(--border))}

/* ═══ Progress ════════════════════════════════════════ */
.progress{height:6px;background:hsl(var(--muted));border-radius:9999px;overflow:hidden;margin-top:6px}
.progress-bar{height:100%;border-radius:9999px;transition:width .3s}
.progress-bar.green{background:hsl(var(--green))}
.progress-bar.yellow{background:hsl(var(--yellow))}
.progress-bar.red{background:hsl(var(--red))}
.progress-bar.blue{background:hsl(var(--blue))}

/* ═══ Status Dots ═════════════════════════════════════ */
.status-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;flex-shrink:0}
.status-dot.online{background:hsl(var(--green));box-shadow:0 0 8px hsl(var(--green) / 0.5)}
.status-dot.offline{background:hsl(var(--muted-foreground) / 0.3)}
.status-dot.warning{background:hsl(var(--yellow))}

/* ═══ Buttons ═════════════════════════════════════════ */
.btn{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border:1px solid hsl(var(--border));border-radius:var(--radius);background:hsl(var(--secondary));color:hsl(var(--secondary-foreground));cursor:pointer;font-size:.8rem;font-weight:500;font-family:inherit;transition:all .15s;line-height:1}
.btn:hover{background:hsl(var(--accent));border-color:hsl(var(--muted-foreground) / 0.3)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.btn-primary{background:hsl(var(--foreground));color:hsl(var(--background));border-color:hsl(var(--foreground))}
.btn-primary:hover{opacity:.9}
.btn-danger{background:hsl(var(--destructive));color:hsl(var(--destructive-foreground));border-color:hsl(var(--destructive))}
.btn-danger:hover{opacity:.9}
.btn-success{background:hsl(var(--green));color:#fff;border-color:hsl(var(--green))}
.btn-success:hover{opacity:.9}
.btn-ghost{background:transparent;border-color:transparent;color:hsl(var(--muted-foreground))}
.btn-ghost:hover{background:hsl(var(--accent));color:hsl(var(--foreground))}
.btn-sm{padding:4px 10px;font-size:.75rem}

/* ═══ Filter Bar ══════════════════════════════════════ */
.filter-bar{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;align-items:center}
.filter-bar input,.filter-bar select{padding:7px 12px;border:1px solid hsl(var(--border));border-radius:var(--radius);background:hsl(var(--background));color:hsl(var(--foreground));font-size:.85rem;font-family:inherit}
.filter-bar input:focus,.filter-bar select:focus{outline:none;border-color:hsl(var(--ring));box-shadow:0 0 0 2px hsl(var(--ring) / 0.2)}
.filter-bar input::placeholder{color:hsl(var(--muted-foreground) / 0.5)}

/* ═══ Empty State ═════════════════════════════════════ */
.empty-state{text-align:center;padding:48px 20px;color:hsl(var(--muted-foreground))}
.empty-state .icon{font-size:2.5rem;margin-bottom:12px;opacity:.5}
.empty-state p{font-size:.9rem}

/* ═══ Spinner ═════════════════════════════════════════ */
.spinner{display:inline-block;width:20px;height:20px;border:2px solid hsl(var(--border));border-top-color:hsl(var(--foreground));border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}

/* ═══ Toast ═══════════════════════════════════════════ */
.toast{position:fixed;bottom:20px;right:20px;padding:12px 20px;border-radius:var(--radius);color:#fff;font-size:.85rem;font-weight:500;z-index:100;opacity:0;transition:opacity .3s;box-shadow:0 4px 12px rgba(0,0,0,.3)}
.toast.show{opacity:1}
.toast.success{background:hsl(var(--green))}
.toast.error{background:hsl(var(--destructive))}

/* ═══ Modal ═══════════════════════════════════════════ */
.modal-overlay{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.7);backdrop-filter:blur(4px);z-index:50;display:none;align-items:center;justify-content:center}
.modal-overlay.show{display:flex}
.modal-content{background:hsl(var(--card));border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 4px);padding:24px;max-width:700px;width:90%;max-height:80vh;overflow-y:auto;box-shadow:0 16px 48px rgba(0,0,0,.4)}
.modal-content h3{margin-bottom:16px;color:hsl(var(--foreground));font-size:1.1rem;font-weight:600}
.modal-close{float:right;cursor:pointer;color:hsl(var(--muted-foreground));font-size:1.2rem;background:none;border:none;padding:4px;line-height:1}
.modal-close:hover{color:hsl(var(--foreground))}

/* ═══ Provider Cards ══════════════════════════════════ */
.provider-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-bottom:24px}
.provider-card{background:hsl(var(--card));border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 2px);padding:20px;transition:all .2s}
.provider-card:hover{border-color:hsl(var(--ring) / 0.4)}
.provider-card.active{border-color:hsl(var(--green) / 0.5)}
.provider-card .header{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.provider-card .name{font-size:1rem;font-weight:600;color:hsl(var(--foreground))}
.provider-card .status{font-size:.7rem;padding:3px 10px;border-radius:9999px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em}
.provider-card .status.active{background:hsl(var(--green) / 0.2);color:hsl(142,76%,56%)}
.provider-card .status.disabled{background:hsl(var(--muted));color:hsl(var(--muted-foreground))}
.provider-card .meta{font-size:.8rem;color:hsl(var(--muted-foreground));margin-bottom:10px}
.provider-card .models-list{max-height:140px;overflow-y:auto;font-size:.8rem}
.provider-card .model-item{display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid hsl(var(--border))}
.provider-card .model-item:last-child{border-bottom:none}

/* ═══ Chat ════════════════════════════════════════════ */
.chat-container{display:flex;flex-direction:column;height:calc(100vh - 180px);background:hsl(var(--background));border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 2px);overflow:hidden}
.chat-header{padding:12px 16px;background:hsl(var(--card));border-bottom:1px solid hsl(var(--border));display:flex;justify-content:space-between;align-items:center}
.chat-header select{padding:6px 10px;border:1px solid hsl(var(--border));border-radius:var(--radius);background:hsl(var(--background));color:hsl(var(--foreground));font-size:.85rem;font-family:inherit}
.chat-messages{flex:1;overflow-y:auto;padding:16px}
.chat-message{margin-bottom:16px;display:flex;gap:12px}
.chat-message.user{flex-direction:row-reverse}
.chat-message .avatar{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.9rem;flex-shrink:0;font-weight:600}
.chat-message.user .avatar{background:hsl(var(--blue));color:#fff}
.chat-message.assistant .avatar{background:hsl(var(--green));color:#fff}
.chat-message.system .avatar{background:hsl(var(--muted));color:hsl(var(--muted-foreground))}
.chat-message .bubble{max-width:70%;padding:10px 14px;border-radius:12px;font-size:.9rem;line-height:1.6}
.chat-message.user .bubble{background:hsl(var(--blue));color:#fff;border-bottom-right-radius:4px}
.chat-message.assistant .bubble{background:hsl(var(--card));color:hsl(var(--foreground));border:1px solid hsl(var(--border));border-bottom-left-radius:4px}
.chat-message.system .bubble{background:hsl(var(--muted));color:hsl(var(--muted-foreground));font-style:italic;font-size:.8rem}
.chat-input{padding:12px 16px;background:hsl(var(--card));border-top:1px solid hsl(var(--border));display:flex;gap:8px}
.chat-input textarea{flex:1;padding:8px 12px;border:1px solid hsl(var(--border));border-radius:var(--radius);background:hsl(var(--background));color:hsl(var(--foreground));font-size:.9rem;resize:none;min-height:40px;max-height:120px;font-family:inherit}
.chat-input textarea:focus{outline:none;border-color:hsl(var(--ring));box-shadow:0 0 0 2px hsl(var(--ring) / 0.2)}
.chat-input button{padding:8px 16px;border:none;border-radius:var(--radius);background:hsl(var(--foreground));color:hsl(var(--background));cursor:pointer;font-size:.9rem;font-weight:500;font-family:inherit}
.chat-input button:hover{opacity:.9}
.chat-input button:disabled{background:hsl(var(--muted));color:hsl(var(--muted-foreground));cursor:not-allowed}

/* ═══ Tabs ════════════════════════════════════════════ */
.tabs{display:flex;gap:2px;background:hsl(var(--muted));border-radius:var(--radius);padding:3px;margin-bottom:16px;width:fit-content}
.tab{padding:6px 14px;border-radius:calc(var(--radius) - 2px);font-size:.8rem;font-weight:500;color:hsl(var(--muted-foreground));cursor:pointer;transition:all .15s;background:transparent;border:none;font-family:inherit}
.tab:hover{color:hsl(var(--foreground))}
.tab.active{background:hsl(var(--card));color:hsl(var(--foreground));box-shadow:0 1px 2px rgba(0,0,0,.2)}

/* ═══ Responsive ══════════════════════════════════════ */
@media(max-width:768px){
  .sidebar{width:60px}
  .sidebar .nav-label,.sidebar .nav-category-label,.sidebar-header h1,.sidebar-header .sub,.sidebar-footer{display:none}
  .nav-item{justify-content:center;padding:10px}
  .nav-icon{width:auto}
  .main{margin-left:60px;max-width:calc(100vw - 60px);padding:16px}
  .stat-grid{grid-template-columns:repeat(2,1fr)}
  .provider-grid{grid-template-columns:1fr}
}
</style>
</head>
<body>
<div class="sidebar">
  <div class="sidebar-header">
    <h1>⚡ Proxi</h1>
    <div class="sub">Admin Dashboard</div>
  </div>
  <nav class="sidebar-nav">
    ${navHtml}
  </nav>
  <div class="sidebar-footer">ZombieCoder v2.0</div>
</div>
<div class="main" id="main-content">
  ${body}
</div>
<script src="/admin/static/admin.js" defer></script>
</body>
</html>`;
}

// ─── CONTROLLER HANDLERS ──────────────────────────────────

export function handleAdminDashboard(req: Request, res: Response) {
  res.send(layout('Overview', '', 'overview'));
}

export function handleAdminPage(req: Request, res: Response) {
  const page = req.params.page || 'overview';
  const validPages = ['overview', 'providers', 'models', 'test', 'chat', 'mapping', 'sessions', 'conversations', 'usage', 'monitor', 'agent', 'docs'];
  const p = validPages.includes(page) ? page : 'overview';
  res.send(layout(p.charAt(0).toUpperCase() + p.slice(1), '', p));
}

// ─── API HANDLERS ─────────────────────────────────────────

function refreshRuntimeModelsFromDb() {
  const service = getService() as any;
  if (!service) return;
  const dbModels = getActiveModels();
  service.models = dbModels.map((m: any) => ({
    id: m.model_id || m.id,
    object: 'model' as const,
    created: m.created || Math.floor(Date.now() / 1000),
    owned_by: m.owned_by || m.provider || 'unknown',
    context_window: m.context_window || 0,
    max_tokens: m.max_tokens || 0,
    category: m.category || 'other',
    provider: m.provider,
    source_name: m.source_name,
    source_kind: m.source_kind,
    base_url: m.base_url,
    api_key_env: m.api_key_env,
    source_model_id: m.source_model_id,
    status: m.status || 'active',
    is_active: Number(m.is_active || 0) === 1,
    is_free: Number(m.is_free || 0) === 1,
  }));
}

export async function handleAdminStats(req: Request, res: Response) {
  try {
    const service = getService();
    const identity = getIdentity();
    const models = service?.getModels() || [];
    const usage = getUsageStats(14);
    const daily = getUsageByDay(14);
    const sessions = getSessions();
    const conversations = getConversations();

    const modelsByProvider: Record<string, number> = {};
    models.forEach(m => { const p = m.owned_by || 'unknown'; modelsByProvider[p] = (modelsByProvider[p] || 0) + 1; });

    const uptimeMs = service ? Date.now() - service.startedAtMs : 0;
    const uptimeDays = Math.floor(uptimeMs / 86400000);
    const uptimeHours = Math.floor((uptimeMs % 86400000) / 3600000);
    const uptimeMins = Math.floor((uptimeMs % 3600000) / 60000);

    res.json({
      models_count: models.length,
      total_requests: usage.reduce((s: number, r: any) => s + (r.total_requests || 0), 0),
      sessions_active: sessions.filter((s: any) => s.status === 'active').length,
      conversations: conversations.length,
      providers: Object.keys(modelsByProvider).length,
      uptime_formatted: uptimeDays > 0 ? `${uptimeDays}d ${uptimeHours}h` : uptimeHours > 0 ? `${uptimeHours}h ${uptimeMins}m` : `${uptimeMins}m`,
      usage_by_day: daily,
      models_by_provider: Object.entries(modelsByProvider).map(([provider, count]) => ({ provider, count })),
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminModels(req: Request, res: Response) {
  try {
    const db = getStateDb();
    const dbModels = db ? getModelList() : [];
    const service = getService();
    const runtimeModels = service?.getModels() || [];
    const runtimeIds = new Set(runtimeModels.map((m: any) => m.id));

    const enriched = dbModels.map((m: any) => ({
      id: m.model_id,
      owned_by: m.owned_by,
      category: m.category || 'other',
      context_window: m.context_window || 0,
      max_tokens: m.max_tokens || 0,
      provider: m.provider || m.source_name || m.owned_by || 'unknown',
      source_name: m.source_name || m.provider || 'unknown',
      source_kind: m.source_kind || 'openai-compatible',
      base_url: m.base_url || '',
      api_key_env: m.api_key_env || '',
      source_model_id: m.source_model_id || m.model_id,
      status: m.status || (m.is_active ? 'active' : 'disabled'),
      is_active: Number(m.is_active || 0) === 1,
      is_free: Number(m.is_free || 0) === 1,
      sync_status: m.sync_status || 'unknown',
      last_synced_at: m.last_synced_at || null,
      runtime_available: runtimeIds.has(m.model_id),
    }));

    res.json({
      total: enriched.length,
      models: enriched,
      sources: getConfiguredSources().map((s) => ({
        name: s.name, label: s.label, kind: s.kind,
        base_url: s.baseUrl, api_key_env: s.apiKeyEnv || null,
        enabled: s.enabled, priority: s.priority,
      })),
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminModelsSync(req: Request, res: Response) {
  try {
    const purge = req.query.purge !== '0';
    const result = await syncModelCatalog({ purge });
    const service = getService();
    if (service) await service.initialize();
    res.json({ ok: true, total: result.total, sources: result.sources.map((s) => s.name), errors: result.errors });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminModelActive(req: Request, res: Response) {
  try {
    const modelId = req.params.id;
    const isActive = req.body?.is_active !== false && req.body?.is_active !== 'false' && req.body?.is_active !== 0;
    setCatalogModelActive(modelId, isActive);
    refreshRuntimeModelsFromDb();
    res.json({ ok: true, model_id: modelId, is_active: isActive });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminMapping(req: Request, res: Response) {
  try {
    const db = getStateDb();
    const rules = db ? getProviderMapping(db) : [];
    const service = getService();
    const models = service?.getModels() || [];
    const activeModels = db ? getModelList().filter((m: any) => Number(m.is_active || 0) === 1) : [];
    const editorConnections = db ? getEditorConnections(db, 100) : [];
    const editorStats = db ? getEditorConnectionStats(db) : { total: 0, active: 0, editors: [] };
    res.json({ rules, activeModels, editorConnections, editorStats });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminMappingSave(req: Request, res: Response) {
  try {
    const { id, model_pattern, provider_name, backend_url, priority, is_active } = req.body || {};
    if (!model_pattern || !provider_name) return res.status(400).json({ error: 'model_pattern and provider_name required' });
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });
    const result = upsertProviderMapping(db, { id: id ? Number(id) : undefined, model_pattern: String(model_pattern), provider_name: String(provider_name), backend_url: backend_url ? String(backend_url) : null, priority: Number(priority ?? 0), is_active: is_active === false ? false : true });
    res.json({ ok: true, result });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminMappingDelete(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'invalid id' });
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });
    deleteProviderMapping(db, id);
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminModelUpdate(req: Request, res: Response) {
  try {
    const modelId = req.params.id;
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });
    const body = req.body || {};
    updateModelById(db, modelId, {
      owned_by: body.owned_by ?? body.provider ?? undefined,
      category: body.category ?? undefined,
      context_window: body.context_window !== undefined ? Number(body.context_window) : undefined,
      max_tokens: body.max_tokens !== undefined ? Number(body.max_tokens) : undefined,
      provider: body.provider ?? undefined,
      source_name: body.source_name ?? undefined,
      source_kind: body.source_kind ?? undefined,
      base_url: body.base_url ?? undefined,
      api_key_env: body.api_key_env ?? undefined,
      source_model_id: body.source_model_id ?? undefined,
      is_active: body.is_active !== undefined ? !(body.is_active === false || body.is_active === 'false' || body.is_active === 0) : undefined,
      status: body.status ?? undefined,
      is_free: body.is_free !== undefined ? !(body.is_free === false || body.is_free === 'false' || body.is_free === 0) : undefined,
      sync_status: body.sync_status ?? undefined,
      sync_error: body.sync_error ?? undefined,
      last_synced_at: body.last_synced_at ?? undefined,
    });
    refreshRuntimeModelsFromDb();
    res.json({ ok: true, model_id: modelId });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminModelDelete(req: Request, res: Response) {
  try {
    const modelId = req.params.id;
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });
    deleteModelById(db, modelId);
    refreshRuntimeModelsFromDb();
    res.json({ ok: true, model_id: modelId });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminSessions(req: Request, res: Response) {
  try { res.json(getSessions(100)); } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminConversations(req: Request, res: Response) {
  try { res.json(getConversations(100)); } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminConversationDetail(req: Request, res: Response) {
  try {
    const messages = getConversationDetail(req.params.id);
    if (!messages) return res.status(404).json({ error: 'Not found' });
    res.json(messages);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminUsage(req: Request, res: Response) {
  try {
    const models = getUsageStats(7);
    const daily = getUsageByDay(14);
    const total_requests = models.reduce((s: number, r: any) => s + (r.total_requests || 0), 0);
    const total_prompt_tokens = models.reduce((s: number, r: any) => s + (r.total_prompt_tokens || 0), 0);
    const total_completion_tokens = models.reduce((s: number, r: any) => s + (r.total_completion_tokens || 0), 0);
    const total_duration = models.reduce((s: number, r: any) => s + (r.total_duration_ms || 0), 0);
    const avgDuration = total_requests > 0 ? Math.round(total_duration / total_requests) + 'ms' : '0ms';
    res.json({ total_requests, total_prompt_tokens, total_completion_tokens, models_used: models.length, avg_duration: avgDuration, models, daily });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminIdentity(req: Request, res: Response) {
  try {
    const identity = getIdentity();
    res.json(identity?.system_identity || { name: 'ZombieCoder', version: '2.0.0' });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── DELETE / CLEANUP ─────────────────────────────────────
export async function handleAdminDeleteSession(req: Request, res: Response) {
  try {
    const id = req.params.id;
    if (id === 'all') {
      const result = deleteAllSessions();
      return res.json({ ok: true, ...result });
    }
    deleteSession(id);
    res.json({ ok: true, session_id: id });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminDeleteConversation(req: Request, res: Response) {
  try {
    const id = req.params.id;
    if (id === 'all') {
      const result = deleteAllConversations();
      return res.json({ ok: true, ...result });
    }
    deleteConversation(id);
    res.json({ ok: true, conversation_id: id });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminClearUsage(req: Request, res: Response) {
  try {
    const result = clearUsageStats();
    res.json({ ok: true, ...result });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── MODEL PRIORITY ──────────────────────────────────────
export async function handleAdminModelPriority(req: Request, res: Response) {
  try {
    const modelId = req.params.id;
    const priority = Number(req.body?.priority ?? 0);
    setModelPriority(modelId, Math.max(0, Math.min(10, priority)));
    res.json({ ok: true, model_id: modelId, priority });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminModelUsage(req: Request, res: Response) {
  try {
    const modelId = req.params.id;
    const usage = getModelUsage(modelId);
    res.json(usage || { model_id: modelId, total_requests: 0 });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── REAL-TIME MONITORING ────────────────────────────────
export async function handleAdminMonitorSSE(req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const sendEvent = (event: string, data: any) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Send initial snapshot
  const service = getService();
  const db = getStateDb();
  const models = service?.getModels() || [];
  const sessions = db ? getSessions(10) : [];
  sendEvent('snapshot', {
    models_count: models.length,
    uptime_ms: service ? Date.now() - service.startedAtMs : 0,
    sessions: sessions.slice(0, 5),
  });

  // Send periodic updates
  const interval = setInterval(() => {
    try {
      const svc = getService();
      const logs = svc?.getLogs() || [];
      const recent = logs.slice(-5);
      sendEvent('update', {
        timestamp: new Date().toISOString(),
        models_count: svc?.getModels().length || 0,
        uptime_ms: svc ? Date.now() - svc.startedAtMs : 0,
        recent_logs: recent,
      });
    } catch { /* ignore */ }
  }, 3000);

  req.on('close', () => {
    clearInterval(interval);
    res.end();
  });
}

// ═══════════════════════════════════════════════════════════════
// PROVIDER ORCHESTRATION ADMIN
// ═══════════════════════════════════════════════════════════════

// ─── List Providers with full details ─────────────────────
export async function handleAdminProvidersList(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.json({ providers: [], models: [], costs: [] });

    const providers = db.prepare(`SELECT * FROM providers ORDER BY priority DESC`).all() as any[];
    const models = db.prepare(`SELECT * FROM provider_models WHERE is_active = 1 ORDER BY provider_id, category, model_id`).all() as any[];

    // Group models by provider
    const modelsByProvider: Record<string, any[]> = {};
    for (const m of models) {
      if (!modelsByProvider[m.provider_id]) modelsByProvider[m.provider_id] = [];
      modelsByProvider[m.provider_id].push(m);
    }

    // Calculate per-provider cost from usage_stats
    const costs = db.prepare(`
      SELECT
        provider,
        SUM(requests) as total_requests,
        SUM(tokens_prompt) as total_prompt_tokens,
        SUM(tokens_completion) as total_completion_tokens,
        ROUND(SUM(tokens_prompt) * 0.00001 + SUM(tokens_completion) * 0.00002, 4) as estimated_cost_usd
      FROM usage_stats
      WHERE timestamp >= datetime('now', '-30 days')
      GROUP BY provider
    `).all() as any[];

    res.json({
      providers: providers.map(p => ({
        ...p,
        capabilities: typeof p.capabilities === 'string' ? JSON.parse(p.capabilities || '{}') : p.capabilities,
        models: modelsByProvider[p.id] || [],
        model_count: (modelsByProvider[p.id] || []).length,
      })),
      models,
      costs,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Get Single Provider ────────────────────────────────
export async function handleAdminProviderGet(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.json({ provider: null });

    const id = req.params.id;
    const provider = db.prepare(`SELECT * FROM providers WHERE id = ?`).get(id) as any;
    if (!provider) return res.status(404).json({ error: 'Provider not found' });

    const models = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? ORDER BY category, model_id`).all(id) as any[];
    const costs = db.prepare(`
      SELECT SUM(requests) as total_requests, SUM(tokens_prompt) as total_prompt_tokens,
             SUM(tokens_completion) as total_completion_tokens,
             ROUND(SUM(tokens_prompt) * 0.00001 + SUM(tokens_completion) * 0.00002, 4) as estimated_cost_usd
      FROM usage_stats WHERE provider = ? AND timestamp >= datetime('now', '-30 days')
    `).get(id) as any;

    res.json({
      provider: {
        ...provider,
        capabilities: typeof provider.capabilities === 'string' ? JSON.parse(provider.capabilities || '{}') : provider.capabilities,
        models,
        model_count: models.length,
      },
      costs: costs || { total_requests: 0, total_prompt_tokens: 0, total_completion_tokens: 0, estimated_cost_usd: 0 },
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Save Provider (create/update) ───────────────────────
export async function handleAdminProviderSave(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const { id, name, type, base_url, api_key_env, api_key, priority, capabilities, rate_limit_rpm, rate_limit_tpm } = req.body || {};
    if (!id || !name || !base_url) return res.status(400).json({ error: 'id, name, base_url required' });

    // Input validation: sanitize and validate fields
    const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const safeName = String(name).replace(/[<>"'`]/g, '').slice(0, 128);
    const safeType = String(type || 'openai-compatible').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
    const safeUrl = String(base_url).slice(0, 2048);
    if (!safeUrl.startsWith('http://') && !safeUrl.startsWith('https://')) {
      return res.status(400).json({ error: 'base_url must be http:// or https://' });
    }
    const safeKeyEnv = api_key_env ? String(api_key_env).replace(/[^A-Z0-9_]/g, '').slice(0, 128) : null;
    const safeApiKey = api_key ? String(api_key).slice(0, 512) : null;
    const safePriority = Math.min(Math.max(Number(priority) || 0, 0), 1000);
    const safeRateRpm = rate_limit_rpm ? Math.min(Math.max(Number(rate_limit_rpm), 1), 100000) : null;
    const safeRateTpm = rate_limit_tpm ? Math.min(Math.max(Number(rate_limit_tpm), 1), 10000000) : null;

    db.prepare(`
      INSERT INTO providers(id, name, type, base_url, api_key_env, api_key, priority, capabilities, rate_limit_rpm, rate_limit_tpm, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, type=excluded.type, base_url=excluded.base_url,
        api_key_env=excluded.api_key_env, api_key=excluded.api_key,
        priority=excluded.priority, capabilities=excluded.capabilities,
        rate_limit_rpm=excluded.rate_limit_rpm, rate_limit_tpm=excluded.rate_limit_tpm,
        updated_at=CURRENT_TIMESTAMP
    `).run(safeId, safeName, safeType, safeUrl, safeKeyEnv, safeApiKey, safePriority, JSON.stringify(capabilities || {}), safeRateRpm, safeRateTpm);

    res.json({ ok: true, id: safeId });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Delete Provider ─────────────────────────────────────
export async function handleAdminProviderDelete(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });
    const id = req.params.id;
    db.prepare(`DELETE FROM providers WHERE id = ?`).run(id);
    db.prepare(`DELETE FROM provider_models WHERE provider_id = ?`).run(id);
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Toggle Provider Active/Inactive ─────────────────────
export async function handleAdminProviderToggle(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });
    const id = req.params.id;
    const { is_active } = req.body || {};
    db.prepare(`UPDATE providers SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(is_active ? 1 : 0, id);
    res.json({ ok: true, id, is_active });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Test Provider (actual request, not health check) ────
export async function handleAdminProviderTest(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const id = req.params.id;
    const provider = db.prepare(`SELECT * FROM providers WHERE id = ?`).get(id) as any;
    if (!provider) return res.status(404).json({ error: 'Provider not found' });

    // Resolve API key
    const apiKey = provider.api_key || (provider.api_key_env ? process.env[provider.api_key_env] : '') || '';
    const baseUrl = provider.base_url.replace(/\/+$/, '');
    const testModel = req.body?.model || '';

    // Find first available chat-capable model for this provider (prefer active, fallback to any)
    let models = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? AND is_active = 1 AND category IN ('fast','balanced','powerful') ORDER BY is_free DESC, category LIMIT 1`).all(id) as any[];
    if (!models.length) {
      models = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? AND category IN ('fast','balanced','powerful') ORDER BY is_free DESC, category LIMIT 1`).all(id) as any[];
    }
    if (!models.length) {
      models = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? ORDER BY category LIMIT 1`).all(id) as any[];
    }
    const model = testModel || models[0]?.model_id;
    if (!model) return res.status(400).json({ error: 'No models available for this provider' });

    // Make actual test request
    const startTime = Date.now();
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Say "Hello from ' + id + '" in exactly 5 words.' }],
        max_tokens: 50,
        temperature: 0,
      }),
    });

    const durationMs = Date.now() - startTime;
    const body = await resp.json();

    if (!resp.ok) {
      // Update health status
      db.prepare(`UPDATE providers SET health_status = 'error', last_health_check = CURRENT_TIMESTAMP, error_count = error_count + 1 WHERE id = ?`).run(id);
      return res.json({
        ok: false,
        status: resp.status,
        duration_ms: durationMs,
        model,
        error: body?.error?.message || body?.error || JSON.stringify(body).slice(0, 500),
      });
    }

    // Update health status
    db.prepare(`UPDATE providers SET health_status = 'healthy', last_health_check = CURRENT_TIMESTAMP, error_count = 0 WHERE id = ?`).run(id);

    res.json({
      ok: true,
      status: 200,
      duration_ms: durationMs,
      model,
      response: body?.choices?.[0]?.message?.content || 'No content',
      usage: body?.usage || null,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Sync Provider Models ────────────────────────────────
export async function handleAdminProviderSync(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const id = req.params.id;
    const provider = db.prepare(`SELECT * FROM providers WHERE id = ?`).get(id) as any;
    if (!provider) return res.status(404).json({ error: 'Provider not found' });

    const apiKey = provider.api_key || (provider.api_key_env ? process.env[provider.api_key_env] : '') || '';
    const baseUrl = provider.base_url.replace(/\/+$/, '');

    // Try to fetch models from API
    let fetchedModels: any[] = [];
    try {
      const resp = await fetch(`${baseUrl}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
      });
      if (resp.ok) {
        const json = await resp.json();
        fetchedModels = Array.isArray(json?.data) ? json.data : [];
      }
    } catch {
      // Some providers don't have /models endpoint
    }

    // Store fetched models (no duplicates)
    let added = 0;
    let skipped = 0;
    for (const m of fetchedModels) {
      const modelId = String(m.id || '').trim();
      if (!modelId) { skipped++; continue; }

      const existing = db.prepare(`SELECT id FROM provider_models WHERE provider_id = ? AND model_id = ?`).get(id, modelId);
      if (existing) { skipped++; continue; }

      const category = inferCategory(modelId);
      db.prepare(`
        INSERT INTO provider_models(id, provider_id, model_id, context_window, max_output_tokens, category, supports_tools, supports_vision, supports_streaming, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        ON CONFLICT(id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
      `).run(
        `${id}:${modelId}`, id, modelId,
        m.context_window || inferContextWindow(category, modelId),
        m.max_tokens || inferMaxTokens(category, modelId),
        category,
        !modelId.includes('embed') && !modelId.includes('whisper') ? 1 : 0,
        modelId.includes('vision') || modelId.includes('gpt-4o') ? 1 : 0,
        1,
      );
      added++;
    }

    // Update provider health
    db.prepare(`UPDATE providers SET health_status = 'healthy', last_health_check = CURRENT_TIMESTAMP WHERE id = ?`).run(id);

    res.json({ ok: true, fetched: fetchedModels.length, added, skipped, provider: id });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Sync All Providers ──────────────────────────────────
export async function handleAdminProviderSyncAll(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const providers = db.prepare(`SELECT * FROM providers WHERE is_active = 1`).all() as any[];
    const results: any[] = [];

    for (const provider of providers) {
      try {
        const apiKey = provider.api_key || (provider.api_key_env ? process.env[provider.api_key_env] : '') || '';
        const baseUrl = provider.base_url.replace(/\/+$/, '');

        let fetchedModels: any[] = [];
        try {
          const resp = await fetch(`${baseUrl}/models`, {
            headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
          });
          if (resp.ok) {
            const json = await resp.json();
            fetchedModels = Array.isArray(json?.data) ? json.data : [];
          }
        } catch { /* skip */ }

        let added = 0;
        for (const m of fetchedModels) {
          const modelId = String(m.id || '').trim();
          if (!modelId) continue;
          const existing = db.prepare(`SELECT id FROM provider_models WHERE provider_id = ? AND model_id = ?`).get(provider.id, modelId);
          if (existing) continue;

          const category = inferCategory(modelId);
          db.prepare(`
            INSERT INTO provider_models(id, provider_id, model_id, context_window, max_output_tokens, category, supports_tools, supports_vision, supports_streaming, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            ON CONFLICT(id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
          `).run(`${provider.id}:${modelId}`, provider.id, modelId, m.context_window || 0, m.max_tokens || 0, category, 1, modelId.includes('vision') ? 1 : 0, 1);
          added++;
        }

        results.push({ id: provider.id, fetched: fetchedModels.length, added, ok: true });
      } catch (err: any) {
        results.push({ id: provider.id, error: err.message, ok: false });
      }
    }

    res.json({ ok: true, providers: results });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Test Model (actual chat request) ────────────────────
export async function handleAdminModelTest(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const modelId = req.params.id;
    const { message, max_tokens, temperature, stream } = req.body || {};

    // Find provider for this model
    const modelRow = db.prepare(`SELECT * FROM provider_models WHERE model_id = ? AND is_active = 1 LIMIT 1`).get(modelId) as any;
    if (!modelRow) return res.status(404).json({ error: 'Model not found or inactive' });

    const provider = db.prepare(`SELECT * FROM providers WHERE id = ?`).get(modelRow.provider_id) as any;
    if (!provider) return res.status(404).json({ error: 'Provider not found' });

    const apiKey = provider.api_key || (provider.api_key_env ? process.env[provider.api_key_env] : '') || '';
    const baseUrl = provider.base_url.replace(/\/+$/, '');

    // If stream requested, use streaming response
    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: modelId,
          messages: [{ role: 'user', content: message || 'Hello! Say something brief.' }],
          max_tokens: max_tokens || 200,
          temperature: temperature ?? 0.7,
          stream: true,
        }),
      });

      if (!resp.ok) {
        const errBody = await resp.text();
        res.write(`data: ${JSON.stringify({ error: errBody.slice(0, 500) })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }

      const reader = resp.body?.getReader();
      if (!reader) { res.end(); return; }

      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              res.write(line + '\n');
            }
          }
        }
        if (buffer.trim()) res.write(buffer + '\n');
      } catch { /* ignore */ }
      res.write('data: [DONE]\n\n');
      return res.end();
    }

    // Non-streaming test
    const startTime = Date.now();
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content: message || 'Hello! Say something brief.' }],
        max_tokens: max_tokens || 200,
        temperature: temperature ?? 0.7,
      }),
    });

    const durationMs = Date.now() - startTime;
    const body = await resp.json();

    if (!resp.ok) {
      return res.json({
        ok: false,
        status: resp.status,
        duration_ms: durationMs,
        error: body?.error?.message || JSON.stringify(body).slice(0, 500),
      });
    }

    res.json({
      ok: true,
      status: 200,
      duration_ms: durationMs,
      model: body?.model || modelId,
      response: body?.choices?.[0]?.message?.content || 'No content',
      usage: body?.usage || null,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Auto Routing Test ───────────────────────────────────
export async function handleAdminAutoRouteTest(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const { message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message required' });

    // Get all active models with their providers
    const models = db.prepare(`
      SELECT pm.*, p.base_url, p.api_key, p.api_key_env, p.health_status
      FROM provider_models pm
      JOIN providers p ON pm.provider_id = p.id
      WHERE pm.is_active = 1 AND p.is_active = 1
    `).all() as any[];

    // Smart selection scoring
    const scored = models.map(m => {
      let score = 50;
      if (m.is_free) score += 20;
      if (m.category === 'fast') score += 15;
      if (m.category === 'balanced') score += 5;
      if (m.health_status === 'healthy') score += 10;
      if (m.supports_tools) score += 5;
      return { ...m, score };
    });

    scored.sort((a, b) => b.score - a.score);

    // Return top 5 recommendations
    const recommendations = scored.slice(0, 5).map(s => ({
      provider_id: s.provider_id,
      model_id: s.model_id,
      score: s.score,
      category: s.category,
      is_free: s.is_free,
      health: s.health_status,
    }));

    res.json({
      ok: true,
      input_length: message.length,
      total_models: models.length,
      recommendations,
      selected: recommendations[0] || null,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Set Default Model ───────────────────────────────────
export async function handleAdminSetDefaultModel(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'state db not initialized' });

    const { model_id } = req.body || {};
    if (!model_id) return res.status(400).json({ error: 'model_id required' });

    // Store in a config table or update model priority
    db.prepare(`
      INSERT INTO model_rate_limits(model_id, priority, updated_at)
      VALUES (?, 10, CURRENT_TIMESTAMP)
      ON CONFLICT(model_id) DO UPDATE SET priority=10, updated_at=CURRENT_TIMESTAMP
    `).run(model_id);

    // Also update the service's active model
    const service = getService();
    if (service) {
      (service as any)._defaultModel = model_id;
    }

    res.json({ ok: true, default_model: model_id });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Get Provider Cost Stats ─────────────────────────────
export async function handleAdminProviderCosts(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.json({ costs: [], total: { requests: 0, tokens: 0, cost: 0 } });

    // Use real pricing from pricing module
    const { calculateCost, getAllPricing } = require('../providers/pricing');

    const rawCosts = db.prepare(`
      SELECT
        provider,
        model_id,
        SUM(requests) as total_requests,
        SUM(tokens_prompt) as total_prompt_tokens,
        SUM(tokens_completion) as total_completion_tokens,
        MAX(timestamp) as last_used
      FROM usage_stats
      WHERE timestamp >= datetime('now', '-30 days')
      GROUP BY provider, model_id
      ORDER BY total_requests DESC
    `).all() as any[];

    // Calculate real costs using pricing data
    let totalCost = 0;
    let totalTokens = 0;
    let totalRequests = 0;

    const costs = rawCosts.map((row: any) => {
      const usage = {
        prompt_tokens: row.total_prompt_tokens,
        completion_tokens: row.total_completion_tokens,
        total_tokens: row.total_prompt_tokens + row.total_completion_tokens,
      };
      const costInfo = calculateCost(row.provider, row.model_id, usage);
      const cost = costInfo ? costInfo.totalCost : (usage.total_tokens * 0.00001);
      totalCost += cost;
      totalTokens += usage.total_tokens;
      totalRequests += row.total_requests;

      return {
        provider: row.provider,
        model_id: row.model_id,
        total_requests: row.total_requests,
        total_prompt_tokens: row.total_prompt_tokens,
        total_completion_tokens: row.total_completion_tokens,
        estimated_cost_usd: cost,
        is_free: costInfo?.isFree || false,
        last_used: row.last_used,
      };
    });

    res.json({
      costs,
      total: { requests: totalRequests, tokens: totalTokens, cost: totalCost },
      pricingModels: getAllPricing().length,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Provider Tools ──────────────────────────────────────
export async function handleAdminProviderTools(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.json({ tools: [], summary: [] });

    const providerId = req.query.provider_id as string;
    const tools = providerId
      ? db.prepare(`SELECT * FROM provider_tools WHERE provider_id = ? ORDER BY tool_type, tool_name`).all(providerId)
      : db.prepare(`SELECT * FROM provider_tools ORDER BY provider_id, tool_type, tool_name`).all();

    // Group by provider
    const byProvider: Record<string, any[]> = {};
    for (const t of tools as any[]) {
      if (!byProvider[t.provider_id]) byProvider[t.provider_id] = [];
      byProvider[t.provider_id].push(t);
    }

    res.json({ tools, byProvider });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

export async function handleAdminProviderToolTest(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.status(500).json({ error: 'Database not initialized' });

    const { id: provider_id, type: tool_type } = req.params;
    const { message } = req.body || {};

    // Get provider
    const provider = db.prepare(`SELECT * FROM providers WHERE id = ?`).get(provider_id) as any;
    if (!provider) return res.status(404).json({ error: 'Provider not found' });

    const apiKey = provider.api_key || (provider.api_key_env ? process.env[provider.api_key_env] : '') || '';
    const baseUrl = provider.base_url.replace(/\/+$/, '');

    // Get a model for this provider (prefer active, fallback to any)
    let model = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? AND is_active = 1 AND category IN ('fast','balanced','powerful') LIMIT 1`).get(provider_id) as any;
    if (!model) model = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? AND category IN ('fast','balanced','powerful') LIMIT 1`).get(provider_id) as any;
    if (!model) model = db.prepare(`SELECT * FROM provider_models WHERE provider_id = ? ORDER BY category LIMIT 1`).get(provider_id) as any;
    if (!model) return res.status(400).json({ error: 'No models available for this provider' });

    const startTime = Date.now();

    // Test based on tool type
    switch (tool_type) {
      case 'chat': {
        const resp = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
          body: JSON.stringify({
            model: model.model_id,
            messages: [{ role: 'user', content: message || 'Say hello in 3 words.' }],
            max_tokens: 50,
          }),
        });
        const data = await resp.json();
        const duration = Date.now() - startTime;
        if (!resp.ok) return res.json({ ok: false, duration_ms: duration, error: data?.error?.message || 'Failed' });
        return res.json({ ok: true, duration_ms: duration, response: data?.choices?.[0]?.message?.content, model: model.model_id });
      }
      case 'streaming': {
        const resp = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
          body: JSON.stringify({
            model: model.model_id,
            messages: [{ role: 'user', content: message || 'Say hello.' }],
            max_tokens: 50,
            stream: true,
          }),
        });
        const duration = Date.now() - startTime;
        if (!resp.ok) return res.json({ ok: false, duration_ms: duration, error: 'Stream failed' });
        return res.json({ ok: true, duration_ms: duration, model: model.model_id, note: 'Stream started successfully' });
      }
      case 'tool_call': {
        const resp = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
          body: JSON.stringify({
            model: model.model_id,
            messages: [{ role: 'user', content: message || 'What is the weather in Dhaka?' }],
            tools: [{ type: 'function', function: { name: 'get_weather', description: 'Get weather', parameters: { type: 'object', properties: { city: { type: 'string' } } } } }],
            max_tokens: 100,
          }),
        });
        const data = await resp.json();
        const duration = Date.now() - startTime;
        if (!resp.ok) return res.json({ ok: false, duration_ms: duration, error: data?.error?.message || 'Failed' });
        const toolCalls = data?.choices?.[0]?.message?.tool_calls;
        return res.json({ ok: true, duration_ms: duration, has_tool_calls: !!(toolCalls?.length), tool_calls: toolCalls, model: model.model_id });
      }
      default:
        return res.status(400).json({ error: 'Unknown tool_type: ' + tool_type });
    }
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── Get Provider Capabilities (for test page dropdown) ──
export async function handleAdminProviderCapabilities(req: Request, res: Response) {
  try {
    const db = getStateDb();
    if (!db) return res.json({ providers: [] });

    const providers = db.prepare(`SELECT * FROM providers WHERE is_active = 1 ORDER BY priority DESC`).all() as any[];

    const result = providers.map(p => {
      let caps: any = {};
      try { caps = typeof p.capabilities === 'string' ? JSON.parse(p.capabilities) : (p.capabilities || {}); } catch {}

      const tools = db.prepare(`SELECT * FROM provider_tools WHERE provider_id = ?`).all(p.id) as any[];
      const toolTypes = [...new Set(tools.map(t => t.tool_type))];

      return {
        id: p.id,
        name: p.name,
        health: p.health_status,
        capabilities: {
          streaming: caps.streaming ?? toolTypes.includes('streaming'),
          tool_calling: caps.toolCalling ?? toolTypes.includes('tool_call'),
          vision: caps.vision ?? toolTypes.includes('vision'),
          audio: caps.audio ?? toolTypes.includes('audio'),
          embeddings: caps.embeddings ?? toolTypes.includes('embedding'),
        },
        tools: toolTypes,
      };
    });

    res.json({ providers: result });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// Helper functions for category inference
function inferCategory(modelId: string): string {
  const lower = modelId.toLowerCase();
  if (lower.includes('guard') || lower.includes('safeguard')) return 'guard';
  if (lower.includes('whisper') || lower.includes('tts') || lower.includes('audio')) return 'audio';
  if (lower.includes('embed')) return 'embedding';
  if (lower.includes('vision')) return 'vision';
  if (lower.includes('mini') || lower.includes('flash') || lower.includes('haiku') || lower.includes('8b') || lower.includes('1b')) return 'fast';
  if (lower.includes('70b') || lower.includes('120b') || lower.includes('opus') || lower.includes('pro')) return 'powerful';
  return 'balanced';
}

function inferContextWindow(category: string, modelId: string): number {
  if (category === 'audio' || category === 'embedding') return 0;
  if (category === 'guard') return 512;
  if (modelId.toLowerCase().includes('gemini')) return 1048576;
  return 131072;
}

function inferMaxTokens(category: string, modelId: string): number {
  if (category === 'audio' || category === 'embedding') return 0;
  if (category === 'guard') return 512;
  return 8192;
}

// ─── AGENT HEALTH ────────────────────────────────────────
export async function handleAdminAgentHealth(req: Request, res: Response) {
  try {
    const service = getService();
    const db = getStateDb();
    const sessions = db ? getSessions(20) : [];
    const activeSessions = sessions.filter((s: any) => s.status === 'active');
    const models = service?.getModels() || [];
    const activeModels = models.filter((m: any) => m.status !== 'disabled');

    res.json({
      status: 'ok',
      agent: 'ZombieCoder',
      server_running: !!service,
      models_available: models.length,
      models_active: activeModels.length,
      sessions_active: activeSessions.length,
      sessions_total: sessions.length,
      uptime_ms: service ? Date.now() - service.startedAtMs : 0,
      last_activity: sessions.length > 0 ? sessions[0].updated_at : null,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}

// ─── PRICING TABLE ────────────────────────────────────────
export async function handleAdminPricing(req: Request, res: Response) {
  try {
    const { getAllPricing, getProviderPricing } = require('../providers/pricing');
    const providerId = req.query.provider_id as string;

    const pricing = providerId ? getProviderPricing(providerId) : getAllPricing();
    res.json({ pricing, count: pricing.length });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
}
