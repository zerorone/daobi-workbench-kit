export type GroupDropPosition = 'before' | 'after'

/** 稳定的分组 ID 重排；目标未知或未变化时返回原数组引用，不修改原数组。 */
export function reorderGroupIds(
  ids: string[],
  source: string,
  target: string,
  position: GroupDropPosition,
): string[] {
  if (source === target || !ids.includes(source) || !ids.includes(target)) return ids
  const result = ids.filter(id => id !== source)
  result.splice(result.indexOf(target) + (position === 'after' ? 1 : 0), 0, source)
  return result.every((id, index) => id === ids[index]) ? ids : result
}

export function adjacentGroupOrder(ids: string[], id: string, direction: -1 | 1): string[] {
  const index = ids.indexOf(id)
  const target = index + direction
  return index < 0 || target < 0 || target >= ids.length
    ? ids
    : reorderGroupIds(ids, id, ids[target], direction < 0 ? 'before' : 'after')
}
