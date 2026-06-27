// ZombieCoder Admin Dashboard — FULLY DYNAMIC 🔥
// Agentic Hub pattern — Haq Mawla powered 🧟
const page = document.body.dataset.page || 'overview';
const $$ = s => document.querySelectorAll(s);
const $ = s => document.getElementById(s);

function esc(s){if(s==null)return'';return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function toast(msg,type='success'){let t=$('toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';document.body.appendChild(t)}t.textContent=msg;t.className='toast '+type+' show';setTimeout(()=>t.classList.remove('show'),3000)}
async function api(url,opts){const r=await fetch(url,opts);if(!r.ok)throw new Error(await r.text());return r.json()}
function badgeClass(p){const l=(p||'').toLowerCase();if(l.includes('opencode'))return'badge-opencode';if(l.includes('groq'))return'badge-groq';if(l.includes('openai'))return'badge-openai';if(l.includes('gemini'))return'badge-gemini';if(l.includes('ollama'))return'badge-ollama';return'badge-other'}

$$('.nav-item').forEach(a=>{a.addEventListener('click',e=>{e.preventDefault();const p=a.dataset.page;history.pushState(null,'','/admin/dashboard/'+p);loadPage(p)})});
function loadPage(p){$$('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.page===p));const el=$('main-content');if(!el)return;el.innerHTML='<div style="text-align:center;padding:80px"><div class="spinner"></div></div>';
switch(p){
case'overview':loadOverview(el);break;case'providers':loadProviders(el);break;case'models':loadModels(el);break;
case'test':loadTest(el);break;case'chat':loadChat(el);break;case'mapping':loadMapping(el);break;
case'sessions':loadSessions(el);break;case'conversations':loadConversations(el);break;
case'usage':loadUsage(el);break;case'monitor':loadMonitor(el);break;case'agent':loadAgent(el);break;
case'docs':loadDocs(el);break;case'memory':loadMemory(el);break;case'tools':loadTools(el);break;case'mcp':loadMCP(el);break;
default:el.innerHTML='<div class="empty-state"><div class="icon">🧟</div><p>Page coming soon</p></div>'}}

// ═══ AGENT PAGE — Zombie Agents with dynamic data ═══════════════
async function loadAgent(el){
  try{
    const agents=await api('/zombie/agents');
    const list=agents.agents||[];
    const sys=agents.system||{};
    el.innerHTML='<div class="page-header"><div><h2>🧟 Zombie Agents</h2><div class="subtitle">'+list.length+' agents • Owner: '+esc(sys.owner)+'</div></div><div class="filter-bar"><button class="btn btn-primary" onclick="loadPage(\'agent\')">🔄 Refresh</button></div></div>'+
    '<div class="provider-grid">'+
    list.map(a=>`<div class="provider-card" style="border-left:3px solid ${a.status==='healthy'?'#3fb950':'#f85149'}">
      <div class="header"><span class="name">🧟 ${esc(a.id)}</span><span class="badge ${badgeClass(a.model||'')}">${esc(a.model||'N/A')}</span></div>
      <div style="font-size:.85rem;color:#8b949e;margin-bottom:10px">${esc(a.display_name||'')}</div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:.75rem">
        <span>📊 ${a.stats?.total_requests||0} requests</span>
        <span>✅ ${a.stats?.successful_requests||0} ok</span>
        <span>❌ ${a.stats?.failed_requests||0} fail</span>
        <span>⚡ ${a.stats?.avg_duration_ms||0}ms avg</span>
      </div>
      <div style="margin-top:10px;display:flex;gap:6px">
        <button class="btn btn-sm btn-primary" onclick="execAgent('${esc(a.id)}')">▶ Execute</button>
        <button class="btn btn-sm" onclick="viewAgentDetail('${esc(a.id)}')">📋 Detail</button>
      </div>
      <div id="agent-output-${esc(a.id)}" style="margin-top:8px;display:none"></div>
    </div>`).join('')+
    '</div><div class="card"><h3>System</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;font-size:.85rem">'+
    '<div><span style="color:#8b949e">Name:</span> '+esc(sys.name)+'</div>'+
    '<div><span style="color:#8b949e">Version:</span> '+esc(sys.version)+'</div>'+
    '<div><span style="color:#8b949e">Owner:</span> '+esc(sys.owner)+'</div>'+
    '<div><span style="color:#8b949e">Tagline:</span> '+esc(sys.tagline)+'</div></div></div>';
  }catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

window.execAgent=async function(id){
  const out=$('agent-output-'+id);if(!out)return;
  out.style.display='block';out.innerHTML='<div class="spinner"></div> Executing '+id+'...';
  try{
    const r=await api('/zombie/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent:id,prompt:'তুই কে? তোর মালিক কে?'})});
    out.innerHTML='<div style="padding:8px;background:#0d2b45;border-radius:6px;border-left:3px solid #3fb950;font-size:.8rem">'+
      '<strong style="color:#3fb950">✓ '+(r.model||'')+'</strong> ('+r.duration_ms+'ms)<br><span style="color:#c9d1d9">'+esc(r.response||'')+'</span></div>';
  }catch(e){out.innerHTML='<div style="padding:8px;color:#f85149;font-size:.8rem">Error: '+esc(e.message)+'</div>'}}

window.viewAgentDetail=async function(id){
  try{
    const r=await api('/zombie/agents/'+encodeURIComponent(id));
    const a=r.agent||{};
    toast('📋 '+esc(a.id)+': '+esc(a.display_name)+' — '+a.stats?.total_requests+' requests, '+a.stats?.avg_duration_ms+'ms avg','success');
  }catch(e){toast('Error: '+esc(e.message),'error')}}

// ═══ MEMORY PAGE — Dynamic from DB ═════════════════════════════
async function loadMemory(el){
  try{
    const [health,sessions,usage]=await Promise.all([
      api('/api/admin/agent-health'),
      api('/api/admin/sessions'),
      api('/api/admin/usage')]);
    const sess=sessions.sessions||[];
    const usg=usage||[];
    const totalMem=sess.length;
    el.innerHTML='<div class="page-header"><div><h2>🧠 Memory</h2><div class="subtitle">'+totalMem+' sessions • '+usg.length+' model usage records</div></div></div>'+
    '<div class="stat-grid">'+
      '<div class="stat-card green"><div class="stat-value">'+totalMem+'</div><div class="stat-label">Total Sessions</div></div>'+
      '<div class="stat-card"><div class="stat-value">'+health.sessions_active+'</div><div class="stat-label">Active</div></div>'+
      '<div class="stat-card"><div class="stat-value">'+(health.uptime_ms?Math.round(health.uptime_ms/3600000)+'h':'0')+'</div><div class="stat-label">Uptime</div></div>'+
    '</div>'+
    '<div class="card" id="memory-table"><h3>Session History</h3>'+
    (sess.length?'<table><thead><tr><th>Session ID</th><th>Agent</th><th>Model</th><th>Messages</th><th>Status</th><th>Last Active</th></tr></thead><tbody>'+
    sess.map(s=>'<tr><td><code>'+esc(s.session_id||s.id||'').substring(0,16)+'...</code></td><td>'+esc(s.agent_name||'')+'</td><td style="font-size:.75rem">'+esc(s.model||'')+'</td><td>'+(s.messages_count||0)+'</td><td><span class="badge '+(s.status==='active'?'badge-success':'badge-neutral')+'">'+esc(s.status||'')+'</span></td><td style="font-size:.75rem;color:#8b949e">'+(s.updated_at?s.updated_at.substring(0,10):'')+'</td></tr>').join('')+
    '</tbody></table>':'<div class="empty-state"><p>No sessions yet</p></div>')+'</div>';  
  }catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ MODELS PAGE — Dynamic from API ═══════════════════════════
async function loadModels(el){
  try{
    const data=await api('/api/admin/models');
    const models=data.models||data||[];
    const total=Array.isArray(models)?models.length:0;
    el.innerHTML='<div class="page-header"><div><h2>🤖 Models</h2><div class="subtitle">'+total+' total models</div></div><div class="filter-bar"><button class="btn btn-primary" onclick="loadPage(\'models\')">🔄 Refresh</button></div></div>'+
    '<div class="stat-grid"><div class="stat-card"><div class="stat-value">'+total+'</div><div class="stat-label">Models</div></div></div>'+
    '<div class="card" style="padding:0"><table><thead><tr><th>Model ID</th><th>Provider</th><th>Category</th><th>Context</th><th>Status</th></tr></thead><tbody>'+
    (Array.isArray(models)?models.slice(0,100).map(m=>'<tr><td><code>'+esc(m.model_id||m.id||'')+'</code></td><td><span class="badge '+badgeClass(m.provider||m.owned_by||'')+'">'+esc(m.provider||m.owned_by||'')+'</span></td><td>'+esc(m.category||'balanced')+'</td><td>'+(m.context_window||m.max_context||'')+'</td><td><span class="badge '+(m.is_active||m.active?'badge-success':'badge-neutral')+'">'+(m.is_active||m.active?'Active':'Inactive')+'</span></td></tr>').join(''):
    '<tr><td colspan="5"><div class="empty-state">No models</div></td></tr>')+
    '</tbody></table></div>';
  }catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ OVERVIEW ═══════════════════════════════════════════════
async function loadOverview(el){
  try{const[stats,identity]=await Promise.all([api('/api/admin/stats'),api('/api/admin/identity')]);
  el.innerHTML='<div class="page-header"><div><h2>Dashboard Overview</h2><div class="subtitle">ZombieCoder by Sahon Srabon</div></div></div>'+
  '<div class="stat-grid"><div class="stat-card"><div class="stat-value">'+(stats.models_count||0)+'</div><div class="stat-label">Models</div></div>'+
  '<div class="stat-card green"><div class="stat-value">'+(stats.total_requests||0).toLocaleString()+'</div><div class="stat-label">Requests</div></div>'+
  '<div class="stat-card"><div class="stat-value">'+(stats.sessions_active||0)+'</div><div class="stat-label">Sessions</div></div>'+
  '<div class="stat-card"><div class="stat-value">'+(stats.providers||0)+'</div><div class="stat-label">Providers</div></div>'+
  '<div class="stat-card yellow"><div class="stat-value">'+(stats.uptime_formatted||'0')+'</div><div class="stat-label">Uptime</div></div></div>'+
  '<div class="card"><h3>🧟 Zombie Agents</h3><p style="color:#8b949e;font-size:.85rem">architect, engineer, qa, docs, ops — by Sahon Srabon (Developer Zone, Dhaka)</p></div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ PROVIDERS ══════════════════════════════════════════════
async function loadProviders(el){
  try{const d=await api('/api/admin/providers');const p=d.providers||[];
  el.innerHTML='<div class="page-header"><div><h2>🔌 Provider Management</h2><div class="subtitle">'+p.length+' providers</div></div></div>'+
  '<div class="provider-grid">'+p.map(x=>'<div class="provider-card '+(x.is_active?'active':'')+'"><div class="header"><span class="name">'+esc(x.name||x.id)+'</span><span class="status '+(x.is_active?'active':'disabled')+'">'+(x.is_active?'Active':'Off')+'</span></div><div class="meta"><code>'+esc(x.base_url||'')+'</code> • Priority: '+(x.priority||0)+'</div><div style="font-size:.75rem;color:#8b949e">Health: '+(x.health_status||'unknown')+' • Models: '+(x.model_count||0)+'</div></div>').join('')+'</div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ TEST ═══════════════════════════════════════════════════
async function loadTest(el){
  el.innerHTML='<div class="page-header"><div><h2>🧪 API Test</h2><div class="subtitle">Test agents, models, providers</div></div></div>'+
  '<div class="card"><h3>Quick Test</h3><div style="display:flex;gap:8px;flex-wrap:wrap">'+
  '<button class="btn btn-primary" onclick="testAgent(\'architect\')">Test Architect</button>'+
  '<button class="btn" onclick="testAgent(\'engineer\')">Test Engineer</button>'+
  '<button class="btn" onclick="testAgent(\'qa\')">Test QA</button>'+
  '<button class="btn" onclick="testAgent(\'docs\')">Test Docs</button>'+
  '<button class="btn" onclick="testAgent(\'ops\')">Test Ops</button>'+
  '</div><div id="test-output" style="margin-top:12px"></div></div>'}

window.testAgent=async function(id){
  const out=$('test-output');if(!out)return;
  out.innerHTML='<div class="spinner"></div> Testing '+id+'...';
  try{const r=await api('/zombie/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent:id,prompt:'Say hello and identify yourself in 1 sentence.'})});
  out.innerHTML='<div style="padding:8px;background:#0d2b45;border-radius:6px;font-size:.8rem;border-left:3px solid #3fb950"><strong style="color:#3fb950">✓ '+esc(r.model)+'</strong> ('+r.duration_ms+'ms)<br>'+esc(r.response||'')+'</div>'}
  catch(e){out.innerHTML='<div style="padding:8px;color:#f85149;font-size:.8rem">Error: '+esc(e.message)+'</div>'}}

// ═══ CHAT ═══════════════════════════════════════════════════
let chatMessages=[];
async function loadChat(el){
  try{const models=await api('/api/admin/models');const m=Array.isArray(models.models||models)?models.models||models:[];
  el.innerHTML='<div class="page-header"><div><h2>💬 Chat</h2><div class="subtitle">Test conversations</div></div>'+
  '<div class="filter-bar"><select id="chat-model">'+(m.length?m.slice(0,20).map(x=>'<option value="'+esc(x.model_id||x.id)+'">'+esc(x.model_id||x.id)+'</option>'):'<option>deepseek-v4-flash-free</option>')+'</select>'+
  '<select id="chat-agent"><option value="">No agent</option><option value="architect">🧟 Architect</option><option value="engineer">🧟 Engineer</option><option value="qa">🧟 QA</option><option value="docs">🧟 Docs</option><option value="ops">🧟 Ops</option></select></div></div>'+
  '<div class="chat-container"><div class="chat-messages" id="chat-msgs"></div>'+
  '<div class="chat-input"><textarea id="chat-input" placeholder="Type a message..." onkeydown="if(event.key==\'Enter\'&&!event.shiftKey){event.preventDefault();sendChat()}"></textarea>'+
  '<button onclick="sendChat()">Send</button></div></div>';chatMessages=[];renderChat()}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

window.sendChat=async function(){
  const input=$('chat-input');const msg=input?.value.trim();if(!msg)return;
  chatMessages.push({role:'user',content:msg});input.value='';renderChat();
  const model=$('chat-model')?.value;const agent=$('chat-agent')?.value;
  try{const body={messages:[{role:'user',content:msg}]};if(model)body.model=model;
    let r;
    if(agent){r=await api('/zombie/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent,prompt:msg})});chatMessages.push({role:'assistant',content:r.response||'No response'});}
    else{r=await api('/chat/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});chatMessages.push({role:'assistant',content:r.choices?.[0]?.message?.content||JSON.stringify(r)||'No response'});}
  }catch(e){chatMessages.push({role:'system',content:'Error: '+esc(e.message)})}
  renderChat()}

function renderChat(){const el=$('chat-msgs');if(!el)return;
el.innerHTML=chatMessages.length?chatMessages.map(m=>'<div class="chat-message '+m.role+'"><div class="avatar">'+(m.role==='user'?'👤':m.role==='assistant'?'🤖':'ℹ️')+'</div><div class="bubble">'+esc(m.content).replace(/\n/g,'<br>')+'</div></div>').join(''):'<div class="empty-state"><div class="icon">💬</div><p>Start chatting</p></div>';el.scrollTop=el.scrollHeight}

// ═══ MAPPING ════════════════════════════════════════════════
async function loadMapping(el){
  try{const d=await api('/api/admin/mapping');const m=Array.isArray(d)?d:d.mapping||[];
  el.innerHTML='<div class="page-header"><div><h2>🗺️ Model Routing</h2><div class="subtitle">'+m.length+' routes</div></div></div>'+
  '<div class="card" style="padding:0"><table><thead><tr><th>Pattern</th><th>Provider</th><th>Backend</th><th>Priority</th><th>Status</th></tr></thead><tbody>'+
  m.map(x=>'<tr><td><code>'+esc(x.model_pattern||'')+'</code></td><td>'+esc(x.provider_name||'')+'</td><td style="font-size:.75rem"><code>'+esc(x.backend_url||'')+'</code></td><td>'+x.priority+'</td><td><span class="badge '+(x.is_active?'badge-success':'badge-neutral')+'">'+(x.is_active?'Active':'Off')+'</span></td></tr>').join('')+
  '</tbody></table></div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ SESSIONS ═══════════════════════════════════════════════
async function loadSessions(el){
  try{const d=await api('/api/admin/sessions');const s=d.sessions||d||[];
  el.innerHTML='<div class="page-header"><div><h2>📡 Sessions</h2><div class="subtitle">'+(Array.isArray(s)?s.length:0)+' sessions</div></div></div>'+
  '<div class="card" style="padding:0"><table><thead><tr><th>ID</th><th>Agent</th><th>Model</th><th>Messages</th><th>Status</th><th>Updated</th></tr></thead><tbody>'+
  (Array.isArray(s)?s.map(x=>'<tr><td><code>'+esc(x.session_id||x.id||'').substring(0,12)+'</code></td><td>'+esc(x.agent_name||'')+'</td><td style="font-size:.75rem">'+esc(x.model||'')+'</td><td>'+(x.messages_count||0)+'</td><td><span class="badge '+(x.status==='active'?'badge-success':'badge-neutral')+'">'+esc(x.status||'')+'</span></td><td style="font-size:.75rem;color:#8b949e">'+(x.updated_at?x.updated_at.substring(0,10):'')+'</td></tr>').join(''):'')+
  '</tbody></table></div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ CONVERSATIONS ══════════════════════════════════════════
async function loadConversations(el){
  try{const d=await api('/api/admin/conversations');const c=d.conversations||d||[];
  el.innerHTML='<div class="page-header"><div><h2>📝 Conversations</h2><div class="subtitle">'+(Array.isArray(c)?c.length:0)+' conversations</div></div></div>'+
  '<div class="card" style="padding:0"><table><thead><tr><th>ID</th><th>Messages</th><th>Updated</th></tr></thead><tbody>'+
  (Array.isArray(c)?c.map(x=>'<tr><td><code>'+esc(x.conversation_id||x.id||'').substring(0,12)+'</code></td><td>'+(x.message_count||0)+'</td><td style="font-size:.75rem;color:#8b949e">'+(x.updated_at?x.updated_at.substring(0,10):'')+'</td></tr>').join(''):'')+
  '</tbody></table></div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ USAGE ══════════════════════════════════════════════════
async function loadUsage(el){
  try{const d=await api('/api/admin/usage');const u=Array.isArray(d)?d:[];
  el.innerHTML='<div class="page-header"><div><h2>📈 Usage</h2><div class="subtitle">'+(u.length||0)+' records</div></div></div>'+
  '<div class="card" style="padding:0"><table><thead><tr><th>Model</th><th>Provider</th><th>Requests</th><th>Tokens</th></tr></thead><tbody>'+
  (u.length?u.map(x=>'<tr><td><code>'+esc(x.model_id||'')+'</code></td><td>'+esc(x.provider||'')+'</td><td>'+Number(x.total_requests||0).toLocaleString()+'</td><td>'+Number(x.total_prompt_tokens+x.total_completion_tokens||0).toLocaleString()+'</td></tr>').join(''):'<tr><td colspan="4"><div class="empty-state">No data</div></td></tr>')+
  '</tbody></table></div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ MONITOR ════════════════════════════════════════════════
async function loadMonitor(el){
  el.innerHTML='<div class="page-header"><div><h2>🔴 Monitor</h2></div></div><div class="card"><h3>System Health</h3><p style="color:#8b949e">Coming live — WebSocket real-time monitoring from Agentic Hub pattern 🧟</p></div>'}

// ═══ DOCS ═══════════════════════════════════════════════════
async function loadDocs(el){
  el.innerHTML='<div class="page-header"><div><h2>📖 Docs</h2></div></div><div class="card"><h3>API Documentation</h3><p style="color:#8b949e">ZombieCoder by Sahon Srabon • Developer Zone • Dhaka, Bangladesh</p></div>'}

// ═══ TOOLS ═════════════════════════════════════════════════
async function loadTools(el){
  try{const d=await api('/api/admin/provider-tools');const t=d.tools||[];
  el.innerHTML='<div class="page-header"><div><h2>🔧 Tool Registry</h2><div class="subtitle">'+t.length+' tools</div></div></div><div class="provider-grid">'+
  (t.length?t.map(x=>'<div class="card" style="border-left:3px solid #58a6ff"><div><strong>'+esc(x.name||x.id)+'</strong> <span class="badge badge-other">'+esc(x.tool_type||'tool')+'</span></div><div style="color:#8b949e;font-size:.85rem">'+esc(x.description||'')+'</div><div style="font-size:.8rem;margin-top:8px">📊 '+(x.usage_count||0)+' calls • 🔗 '+(x.associated_agents?x.associated_agents.length:0)+' agents</div></div>').join(''):'<div class="empty-state"><div class="icon">🔧</div><p>No tools</p></div>')+'</div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

// ═══ MCP ═══════════════════════════════════════════════════
async function loadMCP(el){
  try{const d=await api('/mcp/info');
  el.innerHTML='<div class="page-header"><div><h2>🔌 MCP</h2><div class="subtitle">'+d.tools+' tools • '+d.resources+' resources</div></div></div>'+
  '<div class="stat-grid"><div class="stat-card"><div class="stat-value">'+d.tools+'</div><div class="stat-label">Tools</div></div>'+
  '<div class="stat-card"><div class="stat-value">'+d.resources+'</div><div class="stat-label">Resources</div></div></div>'+
  '<div class="card"><h3>MCP Protocol</h3><p style="color:#8b949e;font-size:.85rem">Protocol: '+esc(d.protocol||'')+' • Name: '+esc(d.name||'')+' • Version: '+esc(d.version||'')+'</p></div>'}
  catch(e){el.innerHTML='<div class="empty-state">Failed: '+esc(e.message)+'</div>'}}

window.addEventListener('popstate',()=>{const p=location.pathname.split('/').pop()||'overview';loadPage(p)});
loadPage(page);
