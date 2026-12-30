import type { Activity } from './types.js'

export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'returned'

const SETTLED = new Set<unknown>(['approved', 'declined', 'returned'])

export function approvalDecision(approvalId: unknown, activities: Activity[]): Activity | undefined {
  return activities.find(
    (activity) => activity.kind === 'approval_decided' && activity.data.approvalId === approvalId,
  )
}

export function approvalStatus(requested: Activity, activities: Activity[]): ApprovalStatus {
  const decision = approvalDecision(requested.data.approvalId, activities)?.data.decision
  return SETTLED.has(decision) ? (decision as ApprovalStatus) : 'pending'
}
