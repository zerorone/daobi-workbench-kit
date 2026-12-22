import { ref } from 'vue'
import type { GroupDropPosition } from './groupOrder'

/** 仅接受由本组件发起的分组拖拽，忽略外部文本或文件拖入。 */
export function useGroupDrag(
  canDrop: (source: string, target: string) => boolean,
  commit: (source: string, target: string, position: GroupDropPosition) => void,
) {
  const draggingId = ref<string | null>(null)
  const dropTarget = ref<{ id: string; position: GroupDropPosition } | null>(null)

  function clearDropTarget() {
    dropTarget.value = null
  }

  function resetDrag() {
    draggingId.value = null
    dropTarget.value = null
  }

  function startDrag(event: DragEvent, id: string) {
    resetDrag()
    if (!canDrop(id, id) || !event.dataTransfer) {
      event.preventDefault()
      return
    }
    draggingId.value = id
    event.dataTransfer.effectAllowed = 'move'
    // 固定分组 MIME，与知识库文件夹文档拖放分支隔离，避免误触发文件移动。
    event.dataTransfer.setData('application/x-knowledgehub-group', id)
  }

  function overGroup(event: DragEvent, id: string) {
    const source = draggingId.value
    if (source === null || source === id || !canDrop(source, id)) {
      dropTarget.value = null
      return
    }
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    dropTarget.value = { id, position: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after' }
  }

  function leaveGroup(event: DragEvent) {
    if (
      typeof Node !== 'undefined'
      && event.relatedTarget instanceof Node
      && (event.currentTarget as Node).contains(event.relatedTarget)
    ) return
    dropTarget.value = null
  }

  function dropGroup(event: DragEvent, id: string) {
    const source = draggingId.value
    const position = dropTarget.value?.id === id ? dropTarget.value.position : null
    resetDrag()
    if (source === null || position === null || !canDrop(source, id)) return
    event.preventDefault()
    event.stopPropagation()
    commit(source, id, position)
  }

  function dropClass(id: string) {
    return {
      'group-is-dragging': draggingId.value === id,
      'group-drop-before': dropTarget.value?.id === id && dropTarget.value.position === 'before',
      'group-drop-after': dropTarget.value?.id === id && dropTarget.value.position === 'after',
    }
  }

  return { startDrag, overGroup, leaveGroup, dropGroup, clearDropTarget, resetDrag, dropClass }
}
