import { useState } from 'react'
import { approvalStatus } from '../../../src/domain/approval-status.js'
import type { Activity, Attachment } from '../api.js'
import { Attachments } from '../components/attachments.js'
import { Icon } from '../components/icons.js'
import { RichText } from '../components/rich-text.js'
import { useI18n } from '../i18n.js'
import { feel } from '../phone/touch.js'
import { activityText } from './request-feed.js'

export type Decision = 'approved' | 'declined'

export function pendingApprovalsOf(activities: Activity[], personId: string): Activity[] {
  return activities.filter(
    (activity) =>
      activity.kind === 'approval_requested' &&
      activityText(activity, 'approverId') === personId &&
      (activity.data.pictures === undefined || activity.data.sentAt !== undefined) &&
      approvalStatus(activity, activities) === 'pending',
  )
}

export function ApprovalPanel({
  approval,
  base,
  onDecide,
}: {
  approval: Activity
  base: string
  onDecide: (decision: Decision) => Promise<void>
}) {
  const { t } = useI18n()
  const [deciding, setDeciding] = useState<Decision>()
  const [failed, setFailed] = useState(false)
  const linkUrl = activityText(approval, 'linkUrl')
  const attachments = Array.isArray(approval.data.attachments)
    ? (approval.data.attachments as Attachment[])
    : []

  const decide = async (decision: Decision) => {
    setDeciding(decision)
    setFailed(false)
    try {
      await onDecide(decision)
      if (decision === 'approved') feel('done')
    } catch {
      setFailed(true)
      feel('wrong')
    } finally {
      setDeciding(undefined)
    }
  }

  return (
    <section className="handoff approval" aria-label={t('approval.label')}>
      <div className="label">{t('approval.label')}</div>
      <div className="handoff-title">{activityText(approval, 'title')}</div>
      <div className="approval-text">
        <RichText value={activityText(approval, 'text') ?? ''} dialect="markdown" />
      </div>
      <div className="event-pictures">
        <Attachments files={attachments} base={`${base}/messages/${approval.id}/attachments`} captions />
      </div>
      <div className="handoff-actions">
        <button
          type="button"
          className="button primary small"
          disabled={deciding !== undefined}
          onClick={() => decide('approved')}
        >
          <Icon name="check" size={15} />
          {activityText(approval, 'approveLabel') ?? t('approval.approve')}
        </button>
        <button
          type="button"
          className="button small"
          disabled={deciding !== undefined}
          data-touch="tap"
          onClick={() => decide('declined')}
        >
          {t('approval.decline')}
        </button>
        {linkUrl ? (
          <a className="link-button" href={linkUrl} target="_blank" rel="noreferrer">
            {activityText(approval, 'linkLabel') ?? linkUrl}
          </a>
        ) : null}
      </div>
      {failed ? (
        <p className="error" role="alert">
          {t('approval.failed')}
        </p>
      ) : null}
    </section>
  )
}
