<template>
  <div
    class="agent-avatar"
    :style="avatarStyle"
    :class="{ 'agent-avatar-small': size === 'small', 'agent-avatar-large': size === 'large' }"
  >
    <svg class="agent-sparkles" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 5L24.4 6.6C24.45 6.85 24.65 7.05 24.9 7.1L26.5 7.5L24.9 7.9C24.65 7.95 24.45 8.15 24.4 8.4L24 10L23.6 8.4C23.55 8.15 23.35 7.95 23.1 7.9L21.5 7.5L23.1 7.1C23.35 7.05 23.55 6.85 23.6 6.6L24 5Z" fill="rgba(255,255,255,0.6)"/>
      <path d="M7 22L7.4 23.6C7.45 23.85 7.65 24.05 7.9 24.1L9.5 24.5L7.9 24.9C7.65 24.95 7.45 25.15 7.4 25.4L7 27L6.6 25.4C6.55 25.15 6.35 24.95 6.1 24.9L4.5 24.5L6.1 24.1C6.35 24.05 6.55 23.85 6.6 23.6L7 22Z" fill="rgba(255,255,255,0.5)"/>
    </svg>
    <span class="agent-avatar-letter" :style="letterStyle">{{ letter }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  name: string
  size?: 'small' | 'medium' | 'large'
}>(), { size: 'medium' })

const gradients = [
  { from: '#667eea', to: '#764ba2' },
  { from: '#4facfe', to: '#00f2fe' },
  { from: '#43e97b', to: '#38f9d7' },
  { from: '#11998e', to: '#38ef7d' },
  { from: '#5ee7df', to: '#b490ca' },
  { from: '#48c6ef', to: '#6f86d6' },
  { from: '#a8edea', to: '#fed6e3' },
  { from: '#667db6', to: '#0082c8' },
  { from: '#36d1dc', to: '#5b86e5' },
  { from: '#56ab2f', to: '#a8e063' },
  { from: '#614385', to: '#516395' },
  { from: '#02aab0', to: '#00cdac' },
  { from: '#6a82fb', to: '#fc5c7d' },
  { from: '#834d9b', to: '#d04ed6' },
  { from: '#4776e6', to: '#8e54e9' },
  { from: '#00b09b', to: '#96c93d' },
]

const letter = computed(() => {
  const first = props.name?.trim().charAt(0) || '?'
  return /[a-z]/.test(first) ? first.toUpperCase() : first
})

// 沿用完整名称的 32 位散列，保持已有头像配色稳定。
const gradient = computed(() => {
  const name = props.name || ''
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (31 * hash + name.charCodeAt(i)) | 0
  }
  return gradients[Math.abs(hash) % gradients.length]
})

const avatarStyle = computed(() => ({
  background: `linear-gradient(135deg, ${gradient.value.from} 0%, ${gradient.value.to} 100%)`,
}))

const letterStyle = computed(() => ({
  textShadow: `0 1px 2px ${gradient.value.to}80, 0 0 8px ${gradient.value.from}30`,
}))
</script>

<style scoped>
.agent-avatar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--wb-radius-md);
  flex-shrink: 0;
  box-shadow: var(--wb-shadow-avatar);
  overflow: hidden;
}

.agent-sparkles {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0.85;
}

.agent-avatar-letter {
  position: relative;
  z-index: 1;
  color: var(--wb-color-on-gradient);
  font-size: var(--wb-text-md);
  font-weight: var(--wb-weight-title);
  font-family: var(--wb-font-family);
}

.agent-avatar-small {
  width: 22px;
  height: 22px;
  border-radius: 5px;
  box-shadow: none;
}

.agent-avatar-small .agent-avatar-letter {
  font-size: var(--wb-text-badge);
}

.agent-avatar-small .agent-sparkles {
  display: none;
}

.agent-avatar-large {
  width: 48px;
  height: 48px;
  border-radius: var(--wb-radius-modal);
}

.agent-avatar-large .agent-avatar-letter {
  font-size: var(--wb-text-xl);
}

.agent-avatar-large .agent-sparkles {
  opacity: 0.9;
}
</style>
