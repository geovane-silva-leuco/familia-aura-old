// Aura WhatsApp Extension - Content Script
// Connects to FamilIA backend for AI-powered responses

(function () {
  'use strict';

  // ===== CONFIG =====
  const SUPABASE_URL = 'https://owkfueonihguyxcmeugu.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im93a2Z1ZW9uaWhndXl4Y21ldWd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5NjUzMzMsImV4cCI6MjA4OTU0MTMzM30.t06xpnHdRH7R1ihhyV7tWspb3rYOKgkPliKSZZ8bveg';

  let panelOpen = false;
  let isProcessing = false;

  // ===== WAIT FOR WHATSAPP TO LOAD =====
  function waitForChat(callback) {
    const check = setInterval(() => {
      // Check for the main chat area - WhatsApp uses #main or role="main"
      const mainPanel = document.querySelector('#main, [data-tab="conversation"]');
      if (mainPanel) {
        clearInterval(check);
        callback();
      }
    }, 2000);
  }

  // ===== READ MESSAGES =====
  function readMessages(count = 20) {
    const messages = [];
    
    // WhatsApp Web message selectors (2024+ structure)
    const msgElements = document.querySelectorAll('[data-pre-plain-text], .message-in .copyable-text, .message-out .copyable-text');
    
    if (msgElements.length === 0) {
      // Fallback: try to read from the visible message bubbles
      const bubbles = document.querySelectorAll('.message-in, .message-out');
      bubbles.forEach(bubble => {
        const isIncoming = bubble.classList.contains('message-in');
        const textEl = bubble.querySelector('.selectable-text');
        if (textEl) {
          messages.push({
            sender: isIncoming ? 'Contato' : 'Eu',
            text: textEl.innerText.trim(),
            type: isIncoming ? 'in' : 'out'
          });
        }
      });
    } else {
      msgElements.forEach(el => {
        const prePlain = el.getAttribute('data-pre-plain-text');
        const msgBubble = el.closest('.message-in, .message-out');
        const isIncoming = msgBubble?.classList.contains('message-in');
        const textEl = el.querySelector('.selectable-text') || el;
        const text = textEl?.innerText?.trim();
        
        if (text) {
          let sender = isIncoming ? 'Contato' : 'Eu';
          if (prePlain) {
            const match = prePlain.match(/\]\s*(.+?):/);
            if (match) sender = match[1].trim();
          }
          messages.push({ sender, text, type: isIncoming ? 'in' : 'out' });
        }
      });
    }

    return messages.slice(-count);
  }

  // ===== INSERT TEXT INTO WHATSAPP INPUT =====
  function insertTextIntoChat(text) {
    // Find the main compose box
    const composeBox = document.querySelector(
      '[contenteditable="true"][data-tab="10"], ' +
      'footer [contenteditable="true"], ' +
      '#main footer [contenteditable="true"], ' +
      '[role="textbox"][contenteditable="true"]'
    );

    if (!composeBox) {
      alert('Aura: Não foi possível encontrar a caixa de digitação. Abra uma conversa primeiro.');
      return false;
    }

    // Focus the input
    composeBox.focus();
    
    // Clear existing content
    composeBox.innerHTML = '';
    
    // Use execCommand for compatibility with WhatsApp's React handlers
    document.execCommand('insertText', false, text);
    
    // Dispatch input event to trigger WhatsApp's state update
    composeBox.dispatchEvent(new Event('input', { bubbles: true }));
    
    return true;
  }

  // ===== CALL AI =====
  async function callAura(messages, mode) {
    const conversationText = messages.map(m => `${m.sender}: ${m.text}`).join('\n');

    const modePrompts = {
      summarize: `Resuma a seguinte conversa de WhatsApp de forma clara, destacando os pontos principais:\n\n${conversationText}`,
      advise: `Analise esta conversa e dê conselhos práticos sobre como lidar com a situação:\n\n${conversationText}`,
      reply: `Gere uma resposta natural e adequada para esta conversa. Escreva APENAS o texto da resposta, sem explicações:\n\n${conversationText}`,
    };

    const response = await fetch(`${SUPABASE_URL}/functions/v1/whatsapp-assist`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: modePrompts[mode] }],
        mode,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Erro na API');
    }

    // Parse SSE stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex;
      while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
        let line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        if (!line.startsWith('data: ')) continue;
        const jsonStr = line.slice(6).trim();
        if (jsonStr === '[DONE]') break;
        try {
          const parsed = JSON.parse(jsonStr);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            updatePanelResult(fullContent);
          }
        } catch {
          // partial JSON, keep in buffer
        }
      }
    }

    return fullContent;
  }

  // ===== UI: FAB BUTTON =====
  function createFAB() {
    if (document.getElementById('aura-fab')) return;

    const fab = document.createElement('div');
    fab.id = 'aura-fab';
    fab.innerHTML = '✨';
    fab.title = 'Aura - Assistente IA';
    fab.addEventListener('click', togglePanel);
    document.body.appendChild(fab);
  }

  // ===== UI: SIDE PANEL =====
  function createPanel() {
    if (document.getElementById('aura-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'aura-panel';
    panel.className = 'aura-panel-closed';
    panel.innerHTML = `
      <div class="aura-panel-header">
        <div class="aura-panel-title">
          <span>✨</span>
          <span>Aura Assistant</span>
        </div>
        <button id="aura-close-btn" class="aura-close-btn">✕</button>
      </div>
      <div class="aura-panel-body">
        <div class="aura-info">
          <p>Abra uma conversa no WhatsApp e clique em uma ação abaixo.</p>
          <p class="aura-hint">A Aura lerá as últimas mensagens e processará com IA.</p>
        </div>
        <div class="aura-actions">
          <button class="aura-action-btn aura-btn-summarize" data-mode="summarize">📋 Resumir</button>
          <button class="aura-action-btn aura-btn-advise" data-mode="advise">💡 Aconselhar</button>
          <button class="aura-action-btn aura-btn-reply" data-mode="reply">💬 Responder</button>
        </div>
        <div id="aura-result" class="aura-result" style="display:none;">
          <div class="aura-result-header">
            <span id="aura-result-label"></span>
            <div class="aura-result-actions">
              <button id="aura-copy-btn" class="aura-small-btn" title="Copiar">📋</button>
              <button id="aura-insert-btn" class="aura-small-btn" title="Inserir no chat" style="display:none;">📝</button>
            </div>
          </div>
          <div id="aura-result-text" class="aura-result-text"></div>
        </div>
        <div id="aura-loading" class="aura-loading" style="display:none;">
          <div class="aura-spinner"></div>
          <span>Aura está pensando...</span>
        </div>
      </div>
    `;
    document.body.appendChild(panel);

    // Event listeners
    document.getElementById('aura-close-btn').addEventListener('click', togglePanel);
    
    panel.querySelectorAll('.aura-action-btn').forEach(btn => {
      btn.addEventListener('click', () => handleAction(btn.dataset.mode));
    });

    document.getElementById('aura-copy-btn').addEventListener('click', () => {
      const text = document.getElementById('aura-result-text').innerText;
      navigator.clipboard.writeText(text);
      document.getElementById('aura-copy-btn').textContent = '✅';
      setTimeout(() => { document.getElementById('aura-copy-btn').textContent = '📋'; }, 1500);
    });

    document.getElementById('aura-insert-btn').addEventListener('click', () => {
      const text = document.getElementById('aura-result-text').innerText;
      if (insertTextIntoChat(text)) {
        document.getElementById('aura-insert-btn').textContent = '✅';
        setTimeout(() => { document.getElementById('aura-insert-btn').textContent = '📝'; }, 1500);
      }
    });
  }

  function togglePanel() {
    const panel = document.getElementById('aura-panel');
    if (!panel) return;
    panelOpen = !panelOpen;
    panel.className = panelOpen ? 'aura-panel-open' : 'aura-panel-closed';
  }

  function updatePanelResult(text) {
    const resultText = document.getElementById('aura-result-text');
    if (resultText) {
      // Clean markdown bold markers for display
      resultText.innerText = text.replace(/\*\*/g, '').replace(/\*/g, '');
    }
  }

  async function handleAction(mode) {
    if (isProcessing) return;

    const messages = readMessages(20);
    if (messages.length === 0) {
      alert('Aura: Não encontrei mensagens. Abra uma conversa primeiro.');
      return;
    }

    isProcessing = true;
    const loading = document.getElementById('aura-loading');
    const result = document.getElementById('aura-result');
    const resultLabel = document.getElementById('aura-result-label');
    const insertBtn = document.getElementById('aura-insert-btn');

    loading.style.display = 'flex';
    result.style.display = 'none';

    const labels = { summarize: '📋 Resumo', advise: '💡 Conselho', reply: '💬 Resposta' };
    resultLabel.textContent = labels[mode];
    insertBtn.style.display = mode === 'reply' ? 'inline-flex' : 'none';

    // Disable action buttons
    document.querySelectorAll('.aura-action-btn').forEach(b => b.disabled = true);

    try {
      const aiResult = await callAura(messages, mode);

      result.style.display = 'block';
      loading.style.display = 'none';

      // If reply mode, also auto-insert into chat
      if (mode === 'reply' && aiResult) {
        insertTextIntoChat(aiResult);
      }
    } catch (err) {
      loading.style.display = 'none';
      result.style.display = 'block';
      document.getElementById('aura-result-text').innerText = '❌ Erro: ' + (err.message || 'Falha na conexão');
    }

    // Re-enable buttons
    document.querySelectorAll('.aura-action-btn').forEach(b => b.disabled = false);
    isProcessing = false;
  }

  // ===== INIT =====
  function init() {
    console.log('[Aura] Extension loaded on WhatsApp Web');
    createFAB();
    createPanel();
  }

  // Wait for WhatsApp to be ready
  if (document.readyState === 'complete') {
    setTimeout(init, 2000);
  } else {
    window.addEventListener('load', () => setTimeout(init, 2000));
  }
})();
