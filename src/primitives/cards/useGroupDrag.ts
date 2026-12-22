import { ref, type Ref } from 'vue'
import type { GroupDropPosition } from './groupOrder'

type DropTarget = { id: string; position: GroupDropPosition }

type DragState = {
  draggingId: Ref<string | null>
  dropTarget: Ref<DropTarget | null>
  canDrop: (source: string, target: string) => boolean
  commit: (source: string, target: string, position: GroupDropPosition) => void
}

function resolveDropPosition(event: DragEvent): GroupDropPosition {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
}

function isRelatedInsideCurrentTarget(event: DragEvent): boolean {
  return (
    typeof Node !== 'undefined'
    && event.relatedTarget instanceof Node
    && (event.currentTarget as Node).contains(event.relatedTarget)
  )
}

function buildDropClass(dragging: string | null, target: DropTarget | null, id: string) {
  return {
    'group-is-dragging': dragging === id,
    'group-drop-before': target?.id === id && target.position === 'before',
    'group-drop-after': target?.id === id && target.position === 'after',
  }
}

function resetState(state: DragState) {
  state.draggingId.value = null
  state.dropTarget.value = null
}

function beginGroupDrag(state: DragState, event: DragEvent, id: string) {
  resetState(state)
  if (!state.canDrop(id, id) || !event.dataTransfer) {
    event.preventDefault()
    return
  }
  state.draggingId.value = id
  event.dataTransfer.effectAllowed = 'move'
  // 固定分组 MIME，与知识库文件夹文档拖放分支隔离，避免误触发文件移动。
  event.dataTransfer.setData('application/x-knowledgehub-group', id)
}

function updateGroupDragOver(state: DragState, event: DragEvent, id: string) {
  const source = state.draggingId.value
  if (source === null || source === id || !state.canDrop(source, id)) {
    state.dropTarget.value = null
    return
  }
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  state.dropTarget.value = { id, position: resolveDropPosition(event) }
}

function finishGroupDrop(state: DragState, event: DragEvent, id: string) {
  const source = state.draggingId.value
  const position = state.dropTarget.value?.id === id ? state.dropTarget.value.position : null
  resetState(state)
  if (source === null || position === null || !state.canDrop(source, id)) return
  event.preventDefault()
  event.stopPropagation()
  state.commit(source, id, position)
}

/** 仅接受由本组件发起的分组拖拽，忽略外部文本或文件拖入。 */
export function useGroupDrag(
  canDrop: (source: string, target: string) => boolean,
  commit: (source: string, target: string, position: GroupDropPosition) => void,
) {
  const state: DragState = {
    draggingId: ref<string | null>(null),
    dropTarget: ref<DropTarget | null>(null),
    canDrop,
    commit,
  }
  const clearDropTarget = () => { state.dropTarget.value = null }
  const resetDrag = () => resetState(state)
  const startDrag = (event: DragEvent, id: string) => beginGroupDrag(state, event, id)
  const overGroup = (event: DragEvent, id: string) => updateGroupDragOver(state, event, id)
  const leaveGroup = (event: DragEvent) => { if (!isRelatedInsideCurrentTarget(event)) clearDropTarget() }
  const dropGroup = (event: DragEvent, id: string) => finishGroupDrop(state, event, id)
  const dropClass = (id: string) => buildDropClass(state.draggingId.value, state.dropTarget.value, id)
  return { startDrag, overGroup, leaveGroup, dropGroup, clearDropTarget, resetDrag, dropClass }
}
