<template>
  <div v-if="!hiddenOnRoute" class="ai-chat-container">
    <button
      type="button"
      class="chat-toggle-btn"
      :class="{ 'is-open': isOpen }"
      :aria-label="isOpen ? 'Close the CaterFlow assistant' : 'Ask the CaterFlow assistant'"
      :aria-expanded="isOpen ? 'true' : 'false'"
      aria-controls="ai-chat-window"
      @click="toggleChat"
    >
      <svg v-if="!isOpen" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
      <svg v-else xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
    </button>

    <div id="ai-chat-window" class="chat-window" :class="{ 'show': isOpen }" role="dialog" aria-label="CaterFlow assistant" :aria-hidden="isOpen ? 'false' : 'true'">
      <div class="chat-header">
        <div class="header-info">
          <span class="ai-avatar" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z" /></svg>
          </span>
          <div>
            <h3>CaterFlow assistant</h3>
            <p>Package suggestions in seconds</p>
          </div>
        </div>
      </div>

      <div class="chat-messages" ref="messagesContainer" aria-live="polite">
        <div class="message ai-message">
          <div class="msg-bubble">
            Hi! Tell me your event size, budget or favourite food and I'll suggest packages that fit.
          </div>
        </div>

        <div
          v-for="(msg, index) in messages"
          :key="index"
          class="message"
          :class="msg.role === 'user' ? 'user-message' : 'ai-message'"
        >
          <div class="msg-bubble">
            <p v-for="(line, lineIndex) in toRichLines(msg.text)" :key="lineIndex" class="msg-line">
              <template v-for="(part, partIndex) in line" :key="partIndex">
                <strong v-if="part.bold">{{ part.text }}</strong>
                <template v-else>{{ part.text }}</template>
              </template>
            </p>
          </div>
        </div>

        <div v-if="isLoading" class="message ai-message">
          <div class="msg-bubble typing-indicator" aria-label="The assistant is typing">
            <span></span><span></span><span></span>
          </div>
        </div>
      </div>

      <div class="chat-input-area">
        <input
          v-model="inputText"
          @keyup.enter="sendMessage"
          type="text"
          aria-label="Message the assistant"
          placeholder="e.g. Buffet for 50 guests under RM 1,500"
          :disabled="isLoading"
        />
        <button type="button" @click="sendMessage" :disabled="isLoading || !inputText.trim()" class="send-btn" aria-label="Send">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script>
// Uses the shared api instance (base URL and auth interceptors already configured)
import api from '@/services/api';
import { toRichLines } from '@/utils/richText.js';

// Hidden on auth pages, and on /chat where it would cover the message box.
const HIDDEN_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/chat'];

export default {
  name: 'AIChatWidget',
  data() {
    return {
      isOpen: false,
      inputText: '',
      messages: [],
      isLoading: false
    }
  },
  computed: {
    hiddenOnRoute() {
      return HIDDEN_ROUTES.includes(this.$route?.path);
    }
  },
  methods: {
    toRichLines,
    toggleChat() {
      this.isOpen = !this.isOpen;
      if (this.isOpen) {
        this.scrollToBottom();
      }
    },
    async sendMessage() {
      if (!this.inputText.trim() || this.isLoading) return;

      const userMsg = this.inputText.trim();
      this.messages.push({ role: 'user', text: userMsg });
      this.inputText = '';
      this.isLoading = true;
      this.scrollToBottom();

      try {
        const response = await api.post('/ai/chat', { message: userMsg });
        const replyText = response.data?.reply;
        this.messages.push({
          role: 'ai',
          text: replyText || "Sorry, I didn't get an answer for that. Could you rephrase your question?"
        });
      } catch (error) {
        console.error('AI Chat Error:', error);
        this.messages.push({
          role: 'ai',
          text: "I can't reach the assistant right now. Please try again in a moment."
        });
      } finally {
        this.isLoading = false;
        this.scrollToBottom();
      }
    },
    scrollToBottom() {
      this.$nextTick(() => {
        const container = this.$refs.messagesContainer;
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      });
    }
  }
}
</script>

<style scoped>
.ai-chat-container {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 900;
  font-family: var(--cf-font);
}

.chat-toggle-btn {
  display: flex;
  width: 56px;
  height: 56px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: var(--cf-green-600);
  box-shadow: var(--cf-shadow-lg);
  color: var(--cf-white);
  cursor: pointer;
  transition: transform 0.2s var(--cf-ease), background 0.2s var(--cf-ease);
}

.chat-toggle-btn:hover {
  background: var(--cf-green-700);
  transform: scale(1.05);
}

.chat-toggle-btn:focus-visible,
.send-btn:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.chat-toggle-btn.is-open {
  background: var(--cf-ink);
}

.chat-window {
  position: absolute;
  right: 0;
  bottom: 72px;
  display: flex;
  width: 380px;
  height: 500px;
  max-height: calc(100vh - 120px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-lg);
  opacity: 0;
  pointer-events: none;
  transform: translateY(16px) scale(0.97);
  transition: opacity 0.2s var(--cf-ease), transform 0.2s var(--cf-ease);
  visibility: hidden;
}

.chat-window.show {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0) scale(1);
  visibility: visible;
}

.chat-header {
  padding: 16px 18px;
  background: var(--cf-green-700);
  color: var(--cf-white);
}

.header-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ai-avatar {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border-radius: var(--cf-radius);
  background: rgba(255, 255, 255, 0.16);
}

.header-info h3 { margin: 0; font-size: 15px; font-weight: 700; color: var(--cf-white); }
.header-info p { margin: 2px 0 0 0; font-size: 12px; color: #dcfce7; }

.chat-messages {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  overflow-y: auto;
  background: var(--cf-surface);
}

.message {
  display: flex;
  max-width: 85%;
}

.user-message {
  align-self: flex-end;
}

.ai-message {
  align-self: flex-start;
}

.msg-bubble {
  padding: 10px 14px;
  border-radius: 16px;
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.msg-line {
  margin: 0;
  min-height: 0.6em;
}

.user-message .msg-bubble {
  border-bottom-right-radius: 4px;
  background: var(--cf-green-700);
  color: var(--cf-white);
}

.ai-message .msg-bubble {
  border: 1px solid var(--cf-border);
  border-bottom-left-radius: 4px;
  background: var(--cf-white);
  color: var(--cf-ink);
}

.chat-input-area {
  display: flex;
  gap: 10px;
  padding: 14px;
  border-top: 1px solid var(--cf-border);
  background: var(--cf-white);
}

.chat-input-area input {
  flex: 1;
  min-width: 0;
  padding: 11px 16px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-pill);
  outline: none;
  font: inherit;
  font-size: 14px;
  color: var(--cf-ink);
}

.chat-input-area input:focus {
  border-color: var(--cf-green-600);
  box-shadow: var(--cf-focus);
}

.send-btn {
  display: flex;
  width: 44px;
  height: 44px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: var(--cf-green-600);
  color: var(--cf-white);
  cursor: pointer;
}

.send-btn:disabled {
  background: var(--cf-border);
  color: var(--cf-muted);
  cursor: not-allowed;
}

.typing-indicator span {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin: 0 2px;
  border-radius: 50%;
  background-color: var(--cf-muted);
  animation: bounce 1.4s infinite ease-in-out both;
}

.typing-indicator span:nth-child(1) { animation-delay: -0.32s; }
.typing-indicator span:nth-child(2) { animation-delay: -0.16s; }

@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}

/* Above the bottom tab bar on phones */
@media (max-width: 768px) {
  .ai-chat-container {
    right: 16px;
    bottom: calc(64px + 16px);
  }

  .chat-toggle-btn {
    width: 52px;
    height: 52px;
  }

  .chat-window {
    bottom: 64px;
    width: calc(100vw - 32px);
    max-width: 380px;
    height: min(480px, calc(100vh - 60px - 64px - 100px));
  }
}
</style>
