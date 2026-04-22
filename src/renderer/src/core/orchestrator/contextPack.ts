import type { ContextPackSummary, ModelCapability, SessionRecord } from '@shared/contracts'

export function buildContextPackSummary(input: {
  session: SessionRecord
  capability: ModelCapability
  request: string
}): ContextPackSummary {
  const limited = input.capability.status === 'limited'
  const latestMessageCount = limited ? Math.min(4, input.session.history.length) : Math.min(8, input.session.history.length)
  const includedTodos = limited ? input.session.todos.slice(0, 4) : input.session.todos.slice(0, 8)
  const includedAttachments = limited ? input.session.attachments.slice(0, 4) : input.session.attachments.slice(0, 8)
  const includedFolders = limited ? input.session.folderImports.slice(0, 2) : input.session.folderImports.slice(0, 4)

  return {
    mode: limited ? 'small_model' : 'standard',
    latestMessageCount,
    sharedMemoryKeys: ['summary', 'facts', 'decisions', 'entities'],
    includedTodoIds: includedTodos.map((todo) => todo.id),
    includedAttachmentIds: includedAttachments.map((attachment) => attachment.attachmentId),
    includedFolderImportIds: includedFolders.map((folder) => folder.importId),
    notes: [
      limited
        ? 'Constrained packing enabled. Keep only the latest messages, active plan items, and targeted imports.'
        : 'Standard packing enabled. Keep the active plan and current artifacts compact but broader than constrained mode.',
      input.request.length > 400
        ? 'Request is long enough to benefit from decomposition and compact summaries.'
        : 'Request is small enough for direct structured decomposition.'
    ]
  }
}
