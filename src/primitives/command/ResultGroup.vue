<script lang="ts">
import { Comment, defineComponent, Fragment, h, isVNode, Text, type VNodeChild } from 'vue'

// 条件渲染和空列表可能只留下占位节点。
function hasContent(node: VNodeChild): boolean {
  if (Array.isArray(node)) return node.some(hasContent)
  if (!isVNode(node)) return typeof node === 'number' || (typeof node === 'string' && !!node.trim())
  if (node.type === Comment) return false
  if (node.type === Fragment || node.type === Text) return hasContent(node.children as VNodeChild)
  return true
}

export default defineComponent({
  props: {
    label: { type: String, required: true },
    count: Number,
    action: String,
  },
  emits: { action: () => true },
  setup(props, { emit, slots }) {
    return () => {
      const content = slots.default?.()
      if (!hasContent(content)) return null
      return h('div', { class: 'cmdk-group' }, [
        h('div', { class: 'cmdk-group__header' }, [
          h('span', { class: 'cmdk-group__label' }, props.label),
          props.count != null && h('span', { class: 'cmdk-group__count' }, '(' + props.count + ')'),
          props.action && h('span', { class: 'cmdk-group__spacer' }),
          props.action && h('button', {
            type: 'button', class: 'cmdk-group__action', onClick: () => emit('action'),
          }, props.action),
        ]),
        h('div', { class: 'cmdk-group__body' }, content),
      ])
    }
  },
})
</script>

<style scoped>
.cmdk-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 0;
}

.cmdk-group + .cmdk-group {
  border-top: 1px solid var(--wb-border-default);
  margin-top: var(--wb-space-1);
  padding-top: var(--wb-space-2);
}

.cmdk-group__header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px 2px;
  font-size: var(--wb-text-badge);
  font-weight: var(--wb-weight-card);
  letter-spacing: 0.3px;
  color: var(--wb-text-muted);
  text-transform: uppercase;
}

.cmdk-group__count {
  color: var(--wb-text-disabled);
  font-weight: var(--wb-weight-body);
}

.cmdk-group__spacer {
  flex: 1;
}

.cmdk-group__action {
  border: none;
  background: transparent;
  padding: 2px 6px;
  border-radius: var(--wb-radius-sm);
  font-size: var(--wb-text-badge);
  color: var(--wb-color-primary);
  cursor: pointer;
  text-transform: none;
  letter-spacing: normal;
  -webkit-tap-highlight-color: transparent;
}

@media (hover: hover) {
  .cmdk-group__action:hover {
    background: color-mix(in srgb, var(--wb-color-primary) 8%, transparent);
  }
}

.cmdk-group__body {
  display: flex;
  flex-direction: column;
}
</style>
