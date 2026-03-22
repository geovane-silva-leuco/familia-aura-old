import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// Simple ZIP file creator for small text files
// Uses store method (no compression) which is simpler and sufficient for small files

function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function createZip(files: { name: string; content: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const entries: { name: Uint8Array; data: Uint8Array; crc: number; offset: number }[] = [];
  const parts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name + data)
    const header = new ArrayBuffer(30);
    const hv = new DataView(header);
    hv.setUint32(0, 0x04034b50, true); // signature
    hv.setUint16(4, 20, true); // version needed
    hv.setUint16(6, 0, true); // flags
    hv.setUint16(8, 0, true); // compression (store)
    hv.setUint16(10, 0, true); // mod time
    hv.setUint16(12, 0, true); // mod date
    hv.setUint32(14, crc, true);
    hv.setUint32(18, dataBytes.length, true); // compressed size
    hv.setUint32(22, dataBytes.length, true); // uncompressed size
    hv.setUint16(26, nameBytes.length, true);
    hv.setUint16(28, 0, true); // extra field length

    const headerBytes = new Uint8Array(header);
    parts.push(headerBytes, nameBytes, dataBytes);
    entries.push({ name: nameBytes, data: dataBytes, crc, offset });
    offset += 30 + nameBytes.length + dataBytes.length;
  }

  // Central directory
  const cdStart = offset;
  for (const entry of entries) {
    const cd = new ArrayBuffer(46);
    const cv = new DataView(cd);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true); // compression
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, entry.crc, true);
    cv.setUint32(20, entry.data.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, entry.name.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk
    cv.setUint16(36, 0, true); // internal attr
    cv.setUint32(38, 0, true); // external attr
    cv.setUint32(42, entry.offset, true);

    parts.push(new Uint8Array(cd), entry.name);
    offset += 46 + entry.name.length;
  }

  const cdSize = offset - cdStart;

  // End of central directory
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);
  ev.setUint16(20, 0, true);
  parts.push(new Uint8Array(eocd));

  // Combine
  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of parts) {
    result.set(p, pos);
    pos += p.length;
  }
  return result;
}

const MANIFEST = `{
  "manifest_version": 3,
  "name": "Aura - Assistente WhatsApp",
  "version": "1.1.0",
  "description": "Assistente IA para WhatsApp Web - FamilIA",
  "permissions": ["activeTab"],
  "content_scripts": [
    {
      "matches": ["https://web.whatsapp.com/*"],
      "js": ["content.js"],
      "css": ["styles.css"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_popup": "popup.html"
  }
}`;

const CONTENT_JS = `// Aura WhatsApp Extension - Content Script v1.2.0
(function () {
  'use strict';

  var SUPABASE_URL = 'https://owkfueonihguyxcmeugu.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im93a2Z1ZW9uaWhndXl4Y21ldWd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5NjUzMzMsImV4cCI6MjA4OTU0MTMzM30.t06xpnHdRH7R1ihhyV7tWspb3rYOKgkPliKSZZ8bveg';

  var panelOpen = false;
  var isProcessing = false;

  function readMessages(count) {
    count = count || 20;
    var messages = [];
    var selectors = [
      '[data-pre-plain-text]',
      '.message-in .copyable-text',
      '.message-out .copyable-text',
      '[class*="message-in"] [class*="selectable-text"]',
      '[class*="message-out"] [class*="selectable-text"]'
    ];
    for (var s = 0; s < selectors.length; s++) {
      if (messages.length > 0) break;
      var els = document.querySelectorAll(selectors[s]);
      els.forEach(function(el) {
        var bubble = el.closest('[class*="message-in"], [class*="message-out"]');
        var isIn = bubble ? /message-in/.test(bubble.className) : false;
        var textEl = el.querySelector('[class*="selectable-text"]') || el;
        var text = textEl && textEl.innerText ? textEl.innerText.trim() : '';
        if (text.length > 0) {
          var sender = isIn ? 'Contato' : 'Eu';
          var pp = el.getAttribute('data-pre-plain-text');
          if (!pp && el.closest('[data-pre-plain-text]')) pp = el.closest('[data-pre-plain-text]').getAttribute('data-pre-plain-text');
          if (pp) { var m = pp.match(/\\]\\\\s*(.+?):/); if (m) sender = m[1].trim(); }
          messages.push({ sender: sender, text: text, type: isIn ? 'in' : 'out' });
        }
      });
    }
    if (messages.length === 0) {
      var mainPanel = document.querySelector('#main');
      if (mainPanel) {
        var spans = mainPanel.querySelectorAll('span[dir="ltr"], span[dir="rtl"]');
        spans.forEach(function(span) {
          var text = span.innerText ? span.innerText.trim() : '';
          if (text.length > 1 && text.length < 5000) {
            var row = span.closest('[data-id]') || span.closest('[class*="message"]');
            var isIn = row ? /message-in|_in/.test(row.className || '') : false;
            messages.push({ sender: isIn ? 'Contato' : 'Eu', text: text, type: isIn ? 'in' : 'out' });
          }
        });
      }
    }
    var seen = {};
    var unique = messages.filter(function(m) { if (seen[m.text]) return false; seen[m.text] = true; return true; });
    return unique.slice(-count);
  }

  function insertTextIntoChat(text) {
    var box = document.querySelector('[contenteditable="true"][data-tab="10"]')
      || document.querySelector('footer [contenteditable="true"]')
      || document.querySelector('#main footer [contenteditable="true"]')
      || document.querySelector('[role="textbox"][contenteditable="true"]');
    if (!box) { showPanelError('Abra uma conversa primeiro.'); return false; }
    box.focus();
    box.innerHTML = '';
    document.execCommand('insertText', false, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  async function callAura(messages, mode) {
    var conversationText = messages.map(function(m) { return m.sender + ': ' + m.text; }).join('\\n');
    var prompts = {
      summarize: 'Resuma a seguinte conversa de WhatsApp de forma clara:\\n\\n' + conversationText,
      advise: 'Analise esta conversa e de conselhos praticos:\\n\\n' + conversationText,
      reply: 'Gere uma resposta natural para esta conversa. Escreva APENAS o texto da resposta:\\n\\n' + conversationText
    };
    var response = await fetch(SUPABASE_URL + '/functions/v1/whatsapp-assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompts[mode] }], mode: mode })
    });
    if (!response.ok) throw new Error('Erro na API');
    var reader = response.body.getReader();
    var decoder = new TextDecoder();
    var fullContent = '';
    var buffer = '';
    while (true) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      var idx;
      while ((idx = buffer.indexOf('\\n')) !== -1) {
        var line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.endsWith('\\r')) line = line.slice(0, -1);
        if (line.indexOf('data: ') !== 0) continue;
        var jsonStr = line.slice(6).trim();
        if (jsonStr === '[DONE]') break;
        try {
          var parsed = JSON.parse(jsonStr);
          var delta = parsed.choices && parsed.choices[0] && parsed.choices[0].delta && parsed.choices[0].delta.content;
          if (delta) { fullContent += delta; updatePanelResult(fullContent); }
        } catch(e) {}
      }
    }
    return fullContent;
  }

  function createFAB() {
    if (document.getElementById('aura-fab')) return;
    var fab = document.createElement('div');
    fab.id = 'aura-fab';
    fab.innerHTML = '✨';
    fab.title = 'Aura - Assistente IA';
    fab.addEventListener('click', togglePanel);
    document.body.appendChild(fab);
  }

  function createPanel() {
    if (document.getElementById('aura-panel')) return;
    var panel = document.createElement('div');
    panel.id = 'aura-panel';
    panel.className = 'aura-panel-closed';
    panel.innerHTML = '<div class="aura-panel-header"><div class="aura-panel-title"><span>✨</span><span>Aura Assistant</span></div><button id="aura-close-btn" class="aura-close-btn">✕</button></div><div class="aura-panel-body"><div class="aura-info"><p>Abra uma conversa e clique em uma ação.</p></div><div class="aura-actions"><button class="aura-action-btn" data-mode="summarize">📋 Resumir</button><button class="aura-action-btn" data-mode="advise">💡 Aconselhar</button><button class="aura-action-btn" data-mode="reply">💬 Responder</button></div><div id="aura-result" class="aura-result" style="display:none;"><div class="aura-result-header"><span id="aura-result-label"></span><div class="aura-result-actions"><button id="aura-copy-btn" class="aura-small-btn">📋</button><button id="aura-insert-btn" class="aura-small-btn" style="display:none;">📝</button></div></div><div id="aura-result-text" class="aura-result-text"></div></div><div id="aura-loading" class="aura-loading" style="display:none;"><div class="aura-spinner"></div><span>Aura pensando...</span></div></div>';
    document.body.appendChild(panel);
    document.getElementById('aura-close-btn').addEventListener('click', togglePanel);
    panel.querySelectorAll('.aura-action-btn').forEach(function(btn) {
      btn.addEventListener('click', function() { handleAction(btn.dataset.mode); });
    });
    document.getElementById('aura-copy-btn').addEventListener('click', function() {
      navigator.clipboard.writeText(document.getElementById('aura-result-text').innerText);
      this.textContent = '✅'; var self = this; setTimeout(function() { self.textContent = '📋'; }, 1500);
    });
    document.getElementById('aura-insert-btn').addEventListener('click', function() {
      if (insertTextIntoChat(document.getElementById('aura-result-text').innerText)) {
        this.textContent = '✅'; var self = this; setTimeout(function() { self.textContent = '📝'; }, 1500);
      }
    });
  }

  function togglePanel() {
    var panel = document.getElementById('aura-panel');
    if (!panel) return;
    panelOpen = !panelOpen;
    panel.className = panelOpen ? 'aura-panel-open' : 'aura-panel-closed';
  }

  function updatePanelResult(text) {
    var el = document.getElementById('aura-result-text');
    if (el) el.innerText = text.replace(/\\*\\*/g, '').replace(/\\*/g, '');
  }

  function showPanelError(msg) {
    var result = document.getElementById('aura-result');
    var label = document.getElementById('aura-result-label');
    var txt = document.getElementById('aura-result-text');
    if (result && label && txt) {
      label.textContent = '⚠️ Atenção';
      txt.innerText = msg;
      result.style.display = 'block';
    }
  }

  async function handleAction(mode) {
    if (isProcessing) return;
    var mainPanel = document.querySelector('#main, [data-tab="conversation"]');
    if (!mainPanel) { showPanelError('Abra uma conversa no WhatsApp primeiro para usar a Aura.'); return; }
    var messages = readMessages(20);
    if (messages.length === 0) { showPanelError('Não consegui ler as mensagens. Tente rolar a conversa e clique novamente.'); return; }
    isProcessing = true;
    var loading = document.getElementById('aura-loading');
    var result = document.getElementById('aura-result');
    var resultLabel = document.getElementById('aura-result-label');
    var insertBtn = document.getElementById('aura-insert-btn');
    loading.style.display = 'flex';
    result.style.display = 'none';
    var labels = { summarize: '📋 Resumo', advise: '💡 Conselho', reply: '💬 Resposta' };
    resultLabel.textContent = labels[mode];
    insertBtn.style.display = mode === 'reply' ? 'inline-flex' : 'none';
    document.querySelectorAll('.aura-action-btn').forEach(function(b) { b.disabled = true; });
    try {
      var aiResult = await callAura(messages, mode);
      result.style.display = 'block';
      loading.style.display = 'none';
      if (mode === 'reply' && aiResult) insertTextIntoChat(aiResult);
    } catch (err) {
      loading.style.display = 'none';
      result.style.display = 'block';
      document.getElementById('aura-result-text').innerText = '❌ Erro: ' + (err.message || 'Falha');
    }
    document.querySelectorAll('.aura-action-btn').forEach(function(b) { b.disabled = false; });
    isProcessing = false;
  }

  function init() {
    console.log('[Aura] Extension v1.2.0 loaded');
    createFAB();
    createPanel();
  }

  if (document.readyState === 'complete') setTimeout(init, 2000);
  else window.addEventListener('load', function() { setTimeout(init, 2000); });
})();`;

const STYLES_CSS = `#aura-fab{position:fixed;bottom:24px;right:24px;width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;cursor:pointer;z-index:99999;box-shadow:0 4px 20px rgba(99,102,241,.4);transition:transform .2s,box-shadow .2s;user-select:none}#aura-fab:hover{transform:scale(1.1);box-shadow:0 6px 28px rgba(99,102,241,.5)}#aura-panel{position:fixed;top:0;right:0;width:360px;height:100vh;background:#1a1a2e;color:#e0e0e0;z-index:100000;display:flex;flex-direction:column;box-shadow:-4px 0 30px rgba(0,0,0,.3);transition:transform .3s ease;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}.aura-panel-closed{transform:translateX(100%)}.aura-panel-open{transform:translateX(0)}.aura-panel-header{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff}.aura-panel-title{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700}.aura-close-btn{background:rgba(255,255,255,.2);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center}.aura-close-btn:hover{background:rgba(255,255,255,.3)}.aura-panel-body{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:16px}.aura-info p{font-size:13px;margin:0 0 4px;line-height:1.5}.aura-actions{display:flex;flex-direction:column;gap:8px}.aura-action-btn{padding:12px 16px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.05);color:#e0e0e0;font-size:14px;font-weight:600;cursor:pointer;transition:all .2s;text-align:left}.aura-action-btn:hover:not(:disabled){background:rgba(99,102,241,.2);border-color:rgba(99,102,241,.4)}.aura-action-btn:disabled{opacity:.5;cursor:not-allowed}.aura-result{background:rgba(255,255,255,.05);border-radius:12px;border:1px solid rgba(255,255,255,.1);overflow:hidden}.aura-result-header{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:rgba(99,102,241,.15);font-size:13px;font-weight:600}.aura-result-actions{display:flex;gap:4px}.aura-small-btn{background:none;border:1px solid rgba(255,255,255,.15);border-radius:6px;color:#e0e0e0;cursor:pointer;padding:4px 8px;font-size:12px}.aura-small-btn:hover{background:rgba(255,255,255,.1)}.aura-result-text{padding:14px;font-size:13px;line-height:1.6;max-height:400px;overflow-y:auto;white-space:pre-wrap}.aura-loading{display:flex;align-items:center;gap:10px;padding:16px;font-size:13px;color:#aaa}.aura-spinner{width:20px;height:20px;border:2px solid rgba(99,102,241,.3);border-top-color:#6366f1;border-radius:50%;animation:aura-spin .8s linear infinite}@keyframes aura-spin{to{transform:rotate(360deg)}}`;

const POPUP_HTML = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>body{width:280px;padding:20px;font-family:-apple-system,sans-serif;background:#1a1a2e;color:#e0e0e0;margin:0}.header{display:flex;align-items:center;gap:10px;margin-bottom:16px}.header span:first-child{font-size:28px}.header div{font-size:18px;font-weight:700}.header div small{display:block;font-size:11px;color:#888;font-weight:400}.instructions{font-size:12px;line-height:1.6;color:#aaa}.instructions ol{padding-left:18px;margin:8px 0}.instructions li{margin-bottom:6px}.btn{display:block;width:100%;padding:10px;margin-top:14px;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;text-align:center;text-decoration:none}.btn:hover{opacity:.9}</style></head><body><div class="header"><span>✨</span><div>Aura Assistant<small>FamilIA · WhatsApp</small></div></div><div class="instructions"><strong>Como usar:</strong><ol><li>Abra o <a href="https://web.whatsapp.com" target="_blank" style="color:#8b5cf6;">WhatsApp Web</a></li><li>Selecione uma conversa</li><li>Clique no botão ✨</li><li>Escolha: Resumir, Aconselhar ou Responder</li></ol></div><a class="btn" href="https://web.whatsapp.com" target="_blank">Abrir WhatsApp Web</a></body></html>`;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  const files = [
    { name: 'aura-whatsapp-extension/manifest.json', content: MANIFEST },
    { name: 'aura-whatsapp-extension/content.js', content: CONTENT_JS },
    { name: 'aura-whatsapp-extension/styles.css', content: STYLES_CSS },
    { name: 'aura-whatsapp-extension/popup.html', content: POPUP_HTML },
  ];

  const zip = createZip(files);

  return new Response(zip, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="aura-whatsapp-extension.zip"',
      'Access-Control-Allow-Origin': '*',
    },
  });
});
