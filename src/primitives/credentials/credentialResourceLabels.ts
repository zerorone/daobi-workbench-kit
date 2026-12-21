import type { InjectionKey, MaybeRefOrGetter } from 'vue'

export interface CredentialFieldDef<K extends string = string> {
  key: K
  label: string
  placeholder?: string
}

export interface CredentialResourceApi<K extends string = string> {
  save: (patch: Partial<Record<K, string>>) => Promise<Record<K, { configured: boolean }>>
  remove: (field: K) => Promise<void>
}

export interface CredentialResourceNotification<K extends string = string> {
  kind: 'saved' | 'save-error' | 'remove-error'
  field: K
  message: string
  error?: unknown
}

export interface CredentialResourceLabels {
  configured: string
  unconfigured: string
  configure: string
  update: string
  remove: string
  confirmRemovePrompt: string
  confirmRemove: string
  inputPlaceholder: string
  save: string
  cancel: string
  savedToast: string
  removedToast: string
  saveFailed: string
  removeFailed: string
}

export const CREDENTIAL_RESOURCE_LABELS: InjectionKey<MaybeRefOrGetter<CredentialResourceLabels>> =
  Symbol('credentialResourceLabels')
