#!/usr/bin/env node

/**
 * SamaHub 一键配置向导
 * ====================
 * Zero-dependency Node.js HTTP server that:
 * 1. Opens a browser GUI for configuring SamaHub
 * 2. Generates secure random secrets (JWT, DB passwords, etc.)
 * 3. Writes deploy/.env.dev and creates .env symlink
 *
 * Usage: node scripts/setup.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { randomBytes, randomUUID } = require('crypto');

const PORT = 3456;
const ENV_DIR = path.join(__dirname, '..', 'deploy');
const ENV_FILE = path.join(ENV_DIR, '.env.dev');
const ENV_LINK = path.join(__dirname, '..', '.env');

// ─── Secret Generators ───

function randomHex(bytes) {
  return randomBytes(bytes).toString('hex');
}

function randomPassword(prefix, bytes = 4) {
  return `${prefix}_${randomHex(bytes)}`;
}

function generateSecrets() {
  return {
    JWT_SECRET: randomHex(32),
    JWT_REFRESH_SECRET: randomHex(32),
    POSTGRES_PASSWORD: randomPassword('pg', 4),
    REDIS_PASSWORD: randomPassword('redis', 4),
    ENCRYPTION_KEY: randomHex(16),
    // File Storage — Multi-Mode
    STORAGE_MODE: 'r2',
    CF_R2_ACCOUNT_ID: '',
    CF_R2_ACCESS_KEY_ID: '',
    CF_R2_SECRET_ACCESS_KEY: '',
    R2_BUCKET_PUBLIC: 'samahub-images',
    R2_BUCKET_PRIVATE: 'samahub-private',
    CF_R2_PUBLIC_DOMAIN: '',
    S3_REGION: 'ap-southeast-1',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_BUCKET_PUBLIC: 'samahub-images-prod',
    S3_BUCKET_PRIVATE: 'samahub-private-prod',
    S3_PUBLIC_DOMAIN: '',
    S3_ENDPOINT: '',
    FCM_PROJECT_ID: '',
    FCM_PRIVATE_KEY: '',
    FCM_CLIENT_EMAIL: '',
    SENTRY_DSN: '',
    SENTRY_ENVIRONMENT: 'production',
    LIVEKIT_URL: '',
    LIVEKIT_API_KEY: '',
    LIVEKIT_API_SECRET: '',
    OPENAI_API_KEY: '',
    OPENAI_MODEL: 'gpt-4o-mini',
    CLAUDE_API_KEY: '',
    CLAUDE_MODEL: 'claude-sonnet-4-20250514',
    GLM_API_KEY: '',
    GLM_MODEL: 'glm-4',
    NODE_ENV: 'production',
    PORT: '4000',
    AI_PORT: '5000',
  };
}

function generateEnvContent(data) {
  const env = generateSecrets();

  // Override with user-provided values
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && value !== null) {
      env[key] = value;
    }
  }

  // Build DATABASE_URL and REDIS_URL from passwords
  const pgPass = env.POSTGRES_PASSWORD;
  const redisPass = env.REDIS_PASSWORD;

  const lines = [
    '# ─── SamaHub 配置 ───',
    `# 生成时间: ${new Date().toISOString()}`,
    '',
    '# ─── Database ───',
    `DATABASE_URL=postgresql://samahub:${pgPass}@postgres:5432/samahub?schema=public`,
    '',
    '# ─── Redis ───',
    `REDIS_URL=redis://:${redisPass}@redis:6379`,
    '',
    '# ─── JWT ───',
    `JWT_SECRET=${env.JWT_SECRET}`,
    `JWT_REFRESH_SECRET=${env.JWT_REFRESH_SECRET}`,
    'JWT_ACCESS_EXPIRES_IN=15m',
    'JWT_REFRESH_EXPIRES_IN=30d',
    '',
    '# ─── File Storage (Multi-Mode) ───',
    `STORAGE_MODE=${env.STORAGE_MODE}`,
    '',
    '# Cloudflare R2',
    `CF_R2_ACCOUNT_ID=${env.CF_R2_ACCOUNT_ID}`,
    `CF_R2_ACCESS_KEY_ID=${env.CF_R2_ACCESS_KEY_ID}`,
    `CF_R2_SECRET_ACCESS_KEY=${env.CF_R2_SECRET_ACCESS_KEY}`,
    `R2_BUCKET_PUBLIC=${env.R2_BUCKET_PUBLIC}`,
    `R2_BUCKET_PRIVATE=${env.R2_BUCKET_PRIVATE}`,
    `CF_R2_PUBLIC_DOMAIN=${env.CF_R2_PUBLIC_DOMAIN}`,
    '',
    '# AWS S3',
    `S3_REGION=${env.S3_REGION}`,
    `S3_ACCESS_KEY_ID=${env.S3_ACCESS_KEY_ID}`,
    `S3_SECRET_ACCESS_KEY=${env.S3_SECRET_ACCESS_KEY}`,
    `S3_BUCKET_PUBLIC=${env.S3_BUCKET_PUBLIC}`,
    `S3_BUCKET_PRIVATE=${env.S3_BUCKET_PRIVATE}`,
    `S3_PUBLIC_DOMAIN=${env.S3_PUBLIC_DOMAIN}`,
    `S3_ENDPOINT=${env.S3_ENDPOINT}`,
    '',
    '# ─── AI Service ───',
    'AI_SERVICE_URL=http://sama-ai:5000',
    '',
    '# ─── OpenAI ───',
    `OPENAI_API_KEY=${env.OPENAI_API_KEY}`,
    `OPENAI_MODEL=${env.OPENAI_MODEL}`,
    '',
    '# ─── Claude (optional fallback) ───',
    `CLAUDE_API_KEY=${env.CLAUDE_API_KEY}`,
    `CLAUDE_MODEL=${env.CLAUDE_MODEL}`,
    '',
    '# ─── GLM (optional fallback for CN users) ───',
    `GLM_API_KEY=${env.GLM_API_KEY}`,
    `GLM_MODEL=${env.GLM_MODEL}`,
    '',
    '# ─── Push Notifications ───',
    `FCM_PROJECT_ID=${env.FCM_PROJECT_ID}`,
    `FCM_PRIVATE_KEY=${env.FCM_PRIVATE_KEY}`,
    `FCM_CLIENT_EMAIL=${env.FCM_CLIENT_EMAIL}`,
    '',
    '# ─── Sentry ───',
    `SENTRY_DSN=${env.SENTRY_DSN}`,
    `SENTRY_ENVIRONMENT=${env.SENTRY_ENVIRONMENT}`,
    '',
    '# ─── LiveKit (WebRTC SFU) ───',
    `LIVEKIT_URL=${env.LIVEKIT_URL}`,
    `LIVEKIT_API_KEY=${env.LIVEKIT_API_KEY}`,
    `LIVEKIT_API_SECRET=${env.LIVEKIT_API_SECRET}`,
    '',
    '# ─── Server ───',
    `PORT=${env.PORT}`,
    `AI_PORT=${env.AI_PORT}`,
    `NODE_ENV=${env.NODE_ENV}`,
    '',
    '# ─── Auto-generated secrets (for reference) ───',
    `# POSTGRES_PASSWORD=${pgPass}`,
    `# REDIS_PASSWORD=${redisPass}`,
    `# ENCRYPTION_KEY=${env.ENCRYPTION_KEY}`,
    '',
  ];

  return lines.join('\n');
}

// ─── HTML GUI ───

const HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SamaHub 一键配置</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }
  .container {
    background: #1e293b;
    border-radius: 16px;
    padding: 40px;
    max-width: 640px;
    width: 100%;
    box-shadow: 0 25px 50px rgba(0,0,0,0.5);
    border: 1px solid #334155;
  }
  h1 {
    color: #f8fafc;
    font-size: 24px;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .subtitle {
    color: #94a3b8;
    font-size: 14px;
    margin-bottom: 28px;
  }
  .section {
    margin-bottom: 24px;
  }
  .section-title {
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 12px;
    padding-bottom: 6px;
    border-bottom: 1px solid #334155;
  }
  .section-title.required {
    color: #f59e0b;
    border-bottom-color: #f59e0b44;
  }
  .field { margin-bottom: 14px; }
  label {
    display: block;
    color: #cbd5e1;
    font-size: 13px;
    font-weight: 500;
    margin-bottom: 4px;
  }
  label .badge {
    display: inline-block;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 4px;
    margin-left: 6px;
    font-weight: 600;
  }
  .badge-required { background: #f59e0b22; color: #f59e0b; }
  .badge-optional { background: #334155; color: #64748b; }
  input, select {
    width: 100%;
    padding: 10px 12px;
    background: #0f172a;
    border: 1px solid #334155;
    border-radius: 8px;
    color: #f8fafc;
    font-size: 14px;
    transition: border-color 0.2s;
    outline: none;
  }
  input:focus, select:focus { border-color: #3b82f6; }
  input::placeholder { color: #475569; }
  .hint {
    color: #64748b;
    font-size: 11px;
    margin-top: 3px;
  }
  .hint.warn { color: #f59e0b; }
  .btn {
    width: 100%;
    padding: 14px;
    border: none;
    border-radius: 10px;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }
  .btn-primary {
    background: linear-gradient(135deg, #3b82f6, #2563eb);
    color: white;
  }
  .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 8px 25px rgba(59,130,246,0.3); }
  .btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }
  .result {
    display: none;
    margin-top: 16px;
    padding: 16px;
    border-radius: 10px;
    background: #064e3b;
    border: 1px solid #05966944;
  }
  .result.success { display: block; }
  .result h3 { color: #34d399; font-size: 16px; margin-bottom: 8px; }
  .result p { color: #6ee7b7; font-size: 13px; line-height: 1.6; }
  .result code {
    display: block;
    background: #022c22;
    padding: 8px 12px;
    border-radius: 6px;
    color: #a7f3d0;
    font-size: 13px;
    margin: 6px 0;
  }
  .error {
    display: none;
    margin-top: 16px;
    padding: 14px;
    border-radius: 10px;
    background: #7f1d1d;
    border: 1px solid #dc262644;
    color: #fca5a5;
    font-size: 13px;
  }
  .error.show { display: block; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  @media (max-width: 480px) { .grid-2 { grid-template-columns: 1fr; } }
  .spinner {
    display: inline-block;
    width: 16px;
    height: 16px;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: white;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
    vertical-align: middle;
    margin-right: 6px;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
<div class="container">
  <h1>🔧 SamaHub 一键配置</h1>
  <p class="subtitle">只需填写 OpenAI API Key，其他配置自动生成</p>

  <form id="configForm" onsubmit="return false;">

    <!-- Required Section -->
    <div class="section">
      <div class="section-title required">⬡ 必填</div>
      <div class="field">
        <label>OpenAI API Key <span class="badge badge-required">必填</span></label>
        <input type="password" id="OPENAI_API_KEY" name="OPENAI_API_KEY"
               placeholder="sk-..." required
               oninput="document.getElementById('keyStatus').textContent = this.value.startsWith('sk-') ? '✓ 格式正确' : ''">
        <div class="hint warn" id="keyStatus">项目运行必需，不会上传到其他服务器</div>
      </div>
    </div>

    <!-- AI Models (Optional) -->
    <div class="section">
      <div class="section-title">⬡ AI 模型（可选）</div>
      <div class="grid-2">
        <div class="field">
          <label>OpenAI 模型 <span class="badge badge-optional">可选</span></label>
          <select id="OPENAI_MODEL" name="OPENAI_MODEL">
            <option value="gpt-4o-mini">GPT-4o Mini（推荐）</option>
            <option value="gpt-4o">GPT-4o</option>
            <option value="gpt-4-turbo">GPT-4 Turbo</option>
          </select>
        </div>
        <div class="field">
          <label>Claude 模型 <span class="badge badge-optional">可选</span></label>
          <select id="CLAUDE_MODEL" name="CLAUDE_MODEL">
            <option value="">-- 不使用 Claude --</option>
            <option value="claude-sonnet-4-20250514">Claude Sonnet 4</option>
            <option value="claude-3-5-sonnet-latest">Claude 3.5 Sonnet</option>
          </select>
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Claude API Key <span class="badge badge-optional">可选</span></label>
          <input type="password" id="CLAUDE_API_KEY" name="CLAUDE_API_KEY" placeholder="留空则只使用 OpenAI">
        </div>
        <div class="field">
          <label>GLM API Key <span class="badge badge-optional">可选</span></label>
          <input type="password" id="GLM_API_KEY" name="GLM_API_KEY" placeholder="中国用户可选">
        </div>
      </div>
    </div>

    <!-- File Storage (Multi-Mode) -->
    <div class="section">
      <div class="section-title">⬡ 文件存储（可选）</div>
      <div class="hint" style="margin-bottom:10px">留空则文件上传不可持久化。默认 r2 模式可用 Cloudflare 10GB 免费额度</div>

      <!-- Storage Mode -->
      <div class="field">
        <label>存储模式 <span class="badge badge-required">必选</span></label>
        <select id="STORAGE_MODE" name="STORAGE_MODE" onchange="toggleStorageMode()">
          <option value="r2">☁️ r2 — Cloudflare R2（默认，免费 10GB）</option>
          <option value="s3">📦 s3 — AWS S3 + CloudFront CDN（生产推荐）</option>
          <option value="dual">🛡️ dual — S3 主写 + R2 灾备同步（企业级）</option>
        </select>
      </div>

      <!-- Cloudflare R2 Fields -->
      <div id="r2Fields">
        <div class="section-title" style="margin-top:16px;color:#38bdf8;border-bottom-color:#38bdf844">☁️ Cloudflare R2 配置</div>
        <div class="grid-2">
          <div class="field">
            <label>Account ID</label>
            <input type="text" id="CF_R2_ACCOUNT_ID" name="CF_R2_ACCOUNT_ID" placeholder="从 R2 仪表盘获取">
          </div>
          <div class="field">
            <label>Access Key ID</label>
            <input type="text" id="CF_R2_ACCESS_KEY_ID" name="CF_R2_ACCESS_KEY_ID" placeholder="R2 API 令牌">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Secret Access Key</label>
            <input type="password" id="CF_R2_SECRET_ACCESS_KEY" name="CF_R2_SECRET_ACCESS_KEY" placeholder="R2 API 密钥">
          </div>
          <div class="field">
            <label>公开桶名称</label>
            <input type="text" id="R2_BUCKET_PUBLIC" name="R2_BUCKET_PUBLIC" value="samahub-images">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>私有桶名称</label>
            <input type="text" id="R2_BUCKET_PRIVATE" name="R2_BUCKET_PRIVATE" value="samahub-private">
          </div>
          <div class="field">
            <label>公开 CDN 域名</label>
            <input type="text" id="CF_R2_PUBLIC_DOMAIN" name="CF_R2_PUBLIC_DOMAIN" placeholder="https://img.samahub.com">
          </div>
        </div>
      </div>

      <!-- AWS S3 Fields -->
      <div id="s3Fields">
        <div class="section-title" style="margin-top:16px;color:#f97316;border-bottom-color:#f9731644">📦 AWS S3 配置</div>
        <div class="grid-2">
          <div class="field">
            <label>S3 Access Key</label>
            <input type="text" id="S3_ACCESS_KEY_ID" name="S3_ACCESS_KEY_ID" placeholder="AWS IAM Access Key">
          </div>
          <div class="field">
            <label>S3 Secret Key</label>
            <input type="password" id="S3_SECRET_ACCESS_KEY" name="S3_SECRET_ACCESS_KEY" placeholder="AWS IAM Secret Key">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>公开桶名称</label>
            <input type="text" id="S3_BUCKET_PUBLIC" name="S3_BUCKET_PUBLIC" value="samahub-images-prod">
          </div>
          <div class="field">
            <label>私有桶名称</label>
            <input type="text" id="S3_BUCKET_PRIVATE" name="S3_BUCKET_PRIVATE" value="samahub-private-prod">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>区域</label>
            <select id="S3_REGION" name="S3_REGION">
              <option value="ap-southeast-1">ap-southeast-1（新加坡）</option>
              <option value="us-east-1">us-east-1（美国东部）</option>
              <option value="eu-west-1">eu-west-1（欧洲西部）</option>
            </select>
          </div>
          <div class="field">
            <label>CloudFront CDN 域名</label>
            <input type="text" id="S3_PUBLIC_DOMAIN" name="S3_PUBLIC_DOMAIN" placeholder="https://cdn.samahub.com">
          </div>
        </div>
        <div class="field">
          <label>S3 Endpoint（可选，用于 MinIO / 自定义 S3）</label>
          <input type="text" id="S3_ENDPOINT" name="S3_ENDPOINT" placeholder="留空使用 AWS 默认 Endpoint">
        </div>
      </div>
    </div>

    <!-- Push Notifications (Optional) -->
    <div class="section">
      <div class="section-title">⬡ 推送通知 Firebase（可选）</div>
      <div class="hint" style="margin-bottom:10px">留空则推送通知不可用</div>
      <div class="field">
        <label>Firebase Project ID</label>
        <input type="text" id="FCM_PROJECT_ID" name="FCM_PROJECT_ID" placeholder="留空跳过">
      </div>
      <div class="field">
        <label>Firebase 私钥</label>
        <textarea id="FCM_PRIVATE_KEY" name="FCM_PRIVATE_KEY" rows="2" style="width:100%;padding:10px 12px;background:#0f172a;border:1px solid #334155;border-radius:8px;color:#f8fafc;font-size:13px;font-family:monospace;outline:none;resize:vertical" placeholder="-----BEGIN PRIVATE KEY-----\n..."></textarea>
      </div>
      <div class="field">
        <label>Firebase Client Email</label>
        <input type="text" id="FCM_CLIENT_EMAIL" name="FCM_CLIENT_EMAIL" placeholder="firebase-adminsdk@xxx.iam.gserviceaccount.com">
      </div>
    </div>

    <!-- Error Reporting (Optional) -->
    <div class="section">
      <div class="section-title">⬡ 错误监控 Sentry（可选）</div>
      <div class="field">
        <label>Sentry DSN</label>
        <input type="text" id="SENTRY_DSN" name="SENTRY_DSN" placeholder="https://xxx@xxx.ingest.sentry.io/xxx">
      </div>
    </div>

    <!-- LiveKit (Optional) -->
    <div class="section">
      <div class="section-title">⬡ 音视频通话 LiveKit（可选）</div>
      <div class="hint" style="margin-bottom:10px">留空则音视频通话不可用</div>
      <div class="grid-2">
        <div class="field">
          <label>LiveKit URL</label>
          <input type="text" id="LIVEKIT_URL" name="LIVEKIT_URL" placeholder="ws://localhost:7880">
        </div>
        <div class="field">
          <label>LiveKit API Key</label>
          <input type="text" id="LIVEKIT_API_KEY" name="LIVEKIT_API_KEY" placeholder="devkey">
        </div>
      </div>
      <div class="field">
        <label>LiveKit API Secret</label>
        <input type="password" id="LIVEKIT_API_SECRET" name="LIVEKIT_API_SECRET" placeholder="devsecret">
      </div>
    </div>

    <button type="button" class="btn btn-primary" id="submitBtn" onclick="handleSubmit()">
      生成 .env 配置文件
    </button>
  </form>

  <div class="error" id="errorBox"></div>

  <div class="result" id="resultBox">
    <h3>✅ 配置已生成！</h3>
    <p>文件已保存到：<code>deploy/.env.dev</code></p>
    <p>下一步：</p>
    <code>make up</code>
    <p style="margin-top:8px;font-size:12px;color:#6ee7b7">
      💡 常用命令：<br>
      <code>make up</code> — 启动所有服务<br>
      <code>make down</code> — 停止所有服务<br>
      <code>make logs</code> — 查看日志<br>
      <code>make show-secrets</code> — 查看所有凭据<br>
      <code>make db-backup</code> — 备份数据库
    </p>
    <button class="btn btn-primary" style="margin-top:12px;background:linear-gradient(135deg,#059669,#047857)" onclick="location.reload()">
      重新配置
    </button>
  </div>
</div>

<script>
function toggleStorageMode() {
  const mode = document.getElementById('STORAGE_MODE').value;
  const r2Fields = document.getElementById('r2Fields');
  const s3Fields = document.getElementById('s3Fields');
  r2Fields.style.display = (mode === 'r2' || mode === 'dual') ? 'block' : 'none';
  s3Fields.style.display = (mode === 's3' || mode === 'dual') ? 'block' : 'none';
}
document.addEventListener('DOMContentLoaded', toggleStorageMode);

async function handleSubmit() {
  const btn = document.getElementById('submitBtn');
  const errorBox = document.getElementById('errorBox');
  const resultBox = document.getElementById('resultBox');

  // Validate required fields
  const apiKey = document.getElementById('OPENAI_API_KEY').value.trim();
  if (!apiKey || !apiKey.startsWith('sk-')) {
    errorBox.textContent = '⚠ 请输入有效的 OpenAI API Key（以 sk- 开头）';
    errorBox.classList.add('show');
    return;
  }
  errorBox.classList.remove('show');

  // Collect form data
  const form = document.getElementById('configForm');
  const data = {};
  const inputs = form.querySelectorAll('input, select, textarea');
  inputs.forEach(el => {
    if (el.name) data[el.name] = el.value.trim();
  });

  // Show loading state
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> 正在生成...';

  try {
    const res = await fetch('/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || '保存失败');

    resultBox.classList.add('success');
    btn.style.display = 'none';
  } catch (err) {
    errorBox.textContent = '⚠ ' + err.message;
    errorBox.classList.add('show');
    btn.disabled = false;
    btn.innerHTML = '生成 .env 配置文件';
  }
}
</script>
</body>
</html>`;

// ─── HTTP Server ───

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'POST' && req.url === '/save') {
    try {
      // Read request body
      let body = '';
      for await (const chunk of req) body += chunk;

      const data = JSON.parse(body);
      const envContent = generateEnvContent(data);

      // Ensure deploy directory exists
      if (!fs.existsSync(ENV_DIR)) {
        fs.mkdirSync(ENV_DIR, { recursive: true });
      }

      // Write .env.dev
      fs.writeFileSync(ENV_FILE, envContent, 'utf-8');
      console.log(`\n✅ .env 已写入: ${ENV_FILE}`);

      // Create .env symlink (remove existing first)
      try {
        if (fs.existsSync(ENV_LINK)) {
          const stat = fs.lstatSync(ENV_LINK);
          if (stat.isSymbolicLink() || stat.isFile()) {
            fs.unlinkSync(ENV_LINK);
          }
        }
        fs.symlinkSync(ENV_FILE, ENV_LINK);
        console.log(`🔗 软链接已创建: .env → deploy/.env.dev`);
      } catch (linkErr) {
        console.warn(`⚠ 无法创建软链接: ${linkErr.message}`);
        console.warn(`  请手动执行: ln -sf deploy/.env.dev .env`);
      }

      // Print generated secrets
      console.log('\n━━━ SamaHub 配置完成 ━━━');
      console.log(`   文件: deploy/.env.dev`);
      console.log('');
      console.log(`   常用命令:`);
      console.log(`   make up          启动所有服务`);
      console.log(`   make down        停止所有服务`);
      console.log(`   make logs        查看日志`);
      console.log(`   make show-secrets 查看所有凭据`);
      console.log(`   make db-backup   备份数据库`);
      console.log(`   make psql        进入 PostgreSQL`);
      console.log(`   make redis-cli   进入 Redis`);
      console.log('');

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      console.error('❌ 保存失败:', err.message);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  // Serve HTML GUI
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(HTML);
});

server.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════╗');
  console.log('  ║   🔧 SamaHub 一键配置向导                ║');
  console.log('  ║                                          ║');
  console.log(`  ║   打开浏览器: http://localhost:${PORT}         ║`);
  console.log('  ║                                          ║');
  console.log('  ║   只需填 OpenAI API Key，其他自动生成      ║');
  console.log('  ╚══════════════════════════════════════════╝');
  console.log('');

  // Auto-open browser
  const { exec } = require('child_process');
  const platform = process.platform;
  const url = `http://localhost:${PORT}`;
  if (platform === 'darwin') {
    exec(`open ${url}`);
  } else if (platform === 'win32') {
    exec(`start ${url}`);
  } else {
    exec(`xdg-open ${url}`);
  }
});
