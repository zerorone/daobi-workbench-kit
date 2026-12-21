import type { ComputedRef, InjectionKey } from 'vue'

export type MessageTimestampFormatter = (time: string) => string

export interface MessageTimestampLabels {
  formatToday: MessageTimestampFormatter
  formatYesterday: MessageTimestampFormatter
  formatThisYear: (month: number, day: number, time: string) => string
  formatOtherYear: (year: number, month: number, day: number, time: string) => string
}

export const MESSAGE_TIMESTAMP_LABELS: InjectionKey<
  MessageTimestampLabels | ComputedRef<MessageTimestampLabels> | (() => MessageTimestampLabels)
> = Symbol('messageTimestampLabels')
