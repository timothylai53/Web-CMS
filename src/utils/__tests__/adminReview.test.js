import { describe, it, expect } from 'vitest'
import {
  PENDING_CHANGES,
  DOC_LABELS,
  pendingChangesOf,
  hasPendingChanges,
  applicationStatus,
  rejectionReasonError,
  providerDocuments
} from '../adminReview.js'

describe('pending changes', () => {
  it('lists the six reviewable fields', () => {
    expect(PENDING_CHANGES.map(change => change.field)).toEqual([
      'businessName', 'bankAccount', 'businessRegistration', 'foodLicense', 'bankStatement', 'halalCertificate'
    ])
  })

  it('maps flagged changes to current and requested values', () => {
    const provider = {
      businessName: 'Old Name',
      businessNamePending: true,
      pendingBusinessName: 'New Name',
      foodLicense: '/uploads/old.pdf',
      foodLicensePending: true,
      pendingFoodLicense: '/uploads/new.pdf'
    }
    const changes = pendingChangesOf(provider)
    expect(changes.map(change => [change.field, change.current, change.requested])).toEqual([
      ['businessName', 'Old Name', 'New Name'],
      ['foodLicense', '/uploads/old.pdf', '/uploads/new.pdf']
    ])
    expect(changes[1].isDocument).toBe(true)
    expect(hasPendingChanges(provider)).toBe(true)
  })

  it('has no changes when nothing is flagged', () => {
    expect(pendingChangesOf({ pendingBusinessName: 'Ignored' })).toEqual([])
    expect(hasPendingChanges({})).toBe(false)
  })
})

describe('applications', () => {
  it('treats a missing status as pending', () => {
    expect(applicationStatus({})).toBe('pending')
    expect(applicationStatus({ approvalStatus: 'approved' })).toBe('approved')
    expect(applicationStatus({ approvalStatus: 'rejected' })).toBe('rejected')
  })

  it('requires a rejection reason', () => {
    expect(rejectionReasonError('')).toBe('Give a reason so the caterer knows what to fix')
    expect(rejectionReasonError('   ')).toBe('Give a reason so the caterer knows what to fix')
    expect(rejectionReasonError(undefined)).toBe('Give a reason so the caterer knows what to fix')
    expect(rejectionReasonError('Missing SSM')).toBe('')
  })

  it('lists only the documents that were uploaded', () => {
    const docs = providerDocuments({ foodLicense: '/uploads/food.pdf', halalCertificate: '', bankStatement: null })
    expect(docs).toEqual([{ key: 'foodLicense', label: DOC_LABELS.foodLicense, src: '/uploads/food.pdf' }])
    expect(providerDocuments({})).toEqual([])
  })
})
