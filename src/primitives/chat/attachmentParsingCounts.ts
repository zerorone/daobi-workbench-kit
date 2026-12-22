export type AttachmentParsingCountsEvent = {
  output?: string
  tool_data?: Record<string, unknown> | null
}

export type AttachmentParsingCounts = {
  parsed: number
  skipped: number
}

function matchCount(output: string, zhPattern: RegExp, enPattern: RegExp): number {
  const matched = output.match(zhPattern)?.[1] ?? output.match(enPattern)?.[1]
  return Number(matched ?? 0) || 0
}

function parseAttachmentOutput(output?: string): AttachmentParsingCounts {
  if (!output) return { parsed: 0, skipped: 0 }
  return {
    parsed: matchCount(output, /已解析\s*(\d+)\s*个附件/, /Parsed\s*(\d+)\s*attachment/i),
    skipped: matchCount(output, /(\d+)\s*个未完成已跳过/, /(\d+)\s*skipped/i),
  }
}

export function resolveAttachmentParsingCounts(
  event: AttachmentParsingCountsEvent,
): AttachmentParsingCounts {
  const toolData = event.tool_data
  if (toolData && toolData.parsed_count !== undefined) {
    return {
      parsed: Number(toolData.parsed_count) || 0,
      skipped: Number(toolData.skipped_count) || 0,
    }
  }
  return parseAttachmentOutput(event.output)
}
