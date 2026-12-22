import type { ResourceSortOption } from '../utils/resourceSorting'

export interface ResourceSortGroupLabels {
  label: string
  description: string
}

export interface ResourceSortControlLabels {
  title: string
  updatedTime: ResourceSortGroupLabels
  createdTime: ResourceSortGroupLabels
  name: ResourceSortGroupLabels
  options: Record<ResourceSortOption['labelKey'], string>
}
