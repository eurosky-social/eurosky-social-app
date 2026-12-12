import { createClient } from '@libsql/client/web'

import { env, timedFetch } from './config.ts'
import { type DecoDb, type Subscriber } from './types.ts'

/**
 * Current schema. Every statement is idempotent, so `migrate` can run it on an
 * empty database and on one created by an earlier release.
 */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS deco_subscribers (
    did                      TEXT PRIMARY KEY,
    mollie_customer_id       TEXT NOT NULL UNIQUE,
    mollie_subscription_id   TEXT,
    subscription_canceled_at TEXT,
    agreement_payment_id     TEXT,
    pending_subscription_payment_id TEXT,
    checkout_nonce           TEXT,
    checkout_payment_id      TEXT,
    checkout_url             TEXT,
    paid_until               TEXT,
    grant_rkey               TEXT,
    grant_uri                TEXT,
    status                   TEXT NOT NULL,
    created_at               TEXT NOT NULL,
    updated_at               TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS deco_subscribers_membership_expiry
    ON deco_subscribers(paid_until) WHERE grant_uri IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS deco_processed_payments (
    payment_id TEXT PRIMARY KEY,
    did        TEXT NOT NULL,
    paid_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS deco_payment_reversals (
    payment_id  TEXT PRIMARY KEY,
    did         TEXT NOT NULL,
    reversed_at TEXT NOT NULL,
    handled     INTEGER NOT NULL DEFAULT 1
  )`,
]

/**
 * Columns added after the first release. A reversal row from before
 * `handled` existed was written once fully handled, so it defaults to 1.
 */
const ADDED_COLUMNS: [table: string, name: string, type: string][] = [
  ['deco_subscribers', 'subscription_canceled_at', 'TEXT'],
  ['deco_subscribers', 'agreement_payment_id', 'TEXT'],
  ['deco_subscribers', 'pending_subscription_payment_id', 'TEXT'],
  ['deco_payment_reversals', 'handled', 'INTEGER NOT NULL DEFAULT 1'],
]

type Row = Record<string, unknown>

export type SqlClient = {
  execute(sql: string, args?: unknown[]): Promise<{ rows: Row[] }>
  batch(
    statements: { sql: string; args: unknown[] }[],
  ): Promise<{ rows: Row[] }[]>
}

/**
 * Brings an empty or older database to the current schema. Safe to run on
 * every start, including from several instances at once.
 */
export async function migrate(sql: SqlClient): Promise<void> {
  for (const statement of SCHEMA) await sql.execute(statement)

  const columnsOf = async (table: string) =>
    new Set(
      (await sql.execute(`PRAGMA table_info(${table})`)).rows.map((row) =>
        String(row.name)
      ),
    )
  const columns = await columnsOf('deco_subscribers')
  const existing = new Map([
    ['deco_subscribers', columns],
    ['deco_payment_reversals', await columnsOf('deco_payment_reversals')],
  ])
  for (const [table, name, type] of ADDED_COLUMNS) {
    if (existing.get(table)!.has(name)) continue
    try {
      await sql.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`)
    } catch (error) {
      // Another instance added it first.
      if (!String(error).includes('duplicate column')) throw error
    }
  }

  /*
   * The first release kept a `cancel_at_period_end` flag that the sweep reset
   * on lapse. Carry a set flag over once, then clear it so this never runs for
   * the row again. New databases do not have the column.
   */
  if (columns.has('cancel_at_period_end')) {
    await sql.execute(
      `UPDATE deco_subscribers SET
         subscription_canceled_at = COALESCE(subscription_canceled_at, updated_at),
         cancel_at_period_end = 0
       WHERE cancel_at_period_end = 1`,
    )
  }
}

function fromRow(row: Row | undefined): Subscriber | null {
  if (!row) return null
  const text = (value: unknown) => (value ? String(value) : undefined)
  return {
    did: String(row.did),
    customerId: String(row.mollie_customer_id),
    subscriptionId: text(row.mollie_subscription_id),
    subscriptionCanceledAt: text(row.subscription_canceled_at),
    agreementPaymentId: text(row.agreement_payment_id),
    pendingSubscriptionPaymentId: text(row.pending_subscription_payment_id),
    checkoutNonce: text(row.checkout_nonce),
    checkoutPaymentId: text(row.checkout_payment_id),
    checkoutUrl: text(row.checkout_url),
    paidUntil: text(row.paid_until),
    grantRkey: text(row.grant_rkey),
    grantUri: text(row.grant_uri),
    status: String(row.status) as Subscriber['status'],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

const SELECT = `SELECT did, mollie_customer_id, mollie_subscription_id,
  subscription_canceled_at, agreement_payment_id,
  pending_subscription_payment_id, checkout_nonce,
  checkout_payment_id, checkout_url,
  paid_until, grant_rkey, grant_uri, status, created_at, updated_at
  FROM deco_subscribers`

export function createSqliteDb(sql: SqlClient): DecoDb {
  return {
    async get(did) {
      const { rows } = await sql.execute(`${SELECT} WHERE did = ?`, [did])
      return fromRow(rows[0])
    },
    async getByCustomerId(customerId) {
      const { rows } = await sql.execute(
        `${SELECT} WHERE mollie_customer_id = ?`,
        [customerId],
      )
      return fromRow(rows[0])
    },
    async getMany(dids) {
      const result: Subscriber[] = []
      // Well below SQLite's bound-parameter limit.
      for (let index = 0; index < dids.length; index += 100) {
        const chunk = dids.slice(index, index + 100)
        const { rows } = await sql.execute(
          `${SELECT} WHERE did IN (${chunk.map(() => '?').join(', ')})`,
          chunk,
        )
        for (const row of rows) result.push(fromRow(row)!)
      }
      return result
    },
    async hasProcessedPayment(paymentId) {
      const { rows } = await sql.execute(
        'SELECT payment_id FROM deco_processed_payments WHERE payment_id = ?',
        [paymentId],
      )
      return rows.length > 0
    },
    async hasReversal(paymentId) {
      const { rows } = await sql.execute(
        `SELECT payment_id FROM deco_payment_reversals
         WHERE payment_id = ? AND handled = 1`,
        [paymentId],
      )
      return rows.length > 0
    },
    async recordReversal({ paymentId, did, now }) {
      await sql.execute(
        `INSERT OR IGNORE INTO deco_payment_reversals
           (payment_id, did, reversed_at, handled) VALUES (?, ?, ?, 0)`,
        [paymentId, did, now],
      )
    },
    async applyReversal({ paymentId, did, now, endMembership, cancelStored }) {
      await sql.batch([
        {
          sql: `INSERT INTO deco_payment_reversals
                  (payment_id, did, reversed_at, handled) VALUES (?, ?, ?, 1)
                ON CONFLICT(payment_id) DO UPDATE SET handled = 1`,
          args: [paymentId, did, now],
        },
        {
          sql: `UPDATE deco_subscribers SET
                  subscription_canceled_at = CASE WHEN ? = 1
                    THEN COALESCE(subscription_canceled_at, ?)
                    ELSE subscription_canceled_at END,
                  paid_until = CASE WHEN ? = 1 AND paid_until > ? THEN ?
                    ELSE paid_until END,
                  pending_subscription_payment_id = CASE
                    WHEN ? = 1 OR pending_subscription_payment_id = ? THEN NULL
                    ELSE pending_subscription_payment_id END,
                  grant_rkey = CASE WHEN ? = 1 THEN NULL ELSE grant_rkey END,
                  grant_uri = CASE WHEN ? = 1 THEN NULL ELSE grant_uri END,
                  status = CASE WHEN ? = 1 THEN 'lapsed' ELSE status END,
                  checkout_nonce = CASE WHEN checkout_payment_id = ? THEN NULL
                    ELSE checkout_nonce END,
                  checkout_url = CASE WHEN checkout_payment_id = ? THEN NULL
                    ELSE checkout_url END,
                  checkout_payment_id = CASE WHEN checkout_payment_id = ?
                    THEN NULL ELSE checkout_payment_id END,
                  updated_at = ?
                WHERE did = ?`,
          args: [
            cancelStored ? 1 : 0,
            now,
            endMembership ? 1 : 0,
            now,
            now,
            endMembership ? 1 : 0,
            paymentId,
            endMembership ? 1 : 0,
            endMembership ? 1 : 0,
            endMembership ? 1 : 0,
            paymentId,
            paymentId,
            paymentId,
            now,
            did,
          ],
        },
      ])
    },
    async putCustomer(did, customerId, now) {
      await sql.execute(
        `INSERT INTO deco_subscribers
           (did, mollie_customer_id, status, created_at, updated_at)
         VALUES (?, ?, 'lapsed', ?, ?)
         ON CONFLICT(did) DO UPDATE SET
           mollie_customer_id = excluded.mollie_customer_id,
           updated_at = excluded.updated_at`,
        [did, customerId, now, now],
      )
      return (await this.get(did))!
    },
    async beginCheckout({ did, customerId, nonce, now }) {
      await sql.execute(
        `UPDATE deco_subscribers SET
           mollie_customer_id = ?, checkout_nonce = ?,
           checkout_payment_id = NULL, checkout_url = NULL,
           status = 'pending', updated_at = ?
         WHERE did = ? AND checkout_nonce IS NULL
           AND (paid_until IS NULL OR paid_until <= ?)`,
        [customerId, nonce, now, did, now],
      )
    },
    async setPendingCheckout({ did, nonce, paymentId, checkoutUrl, now }) {
      await sql.execute(
        `UPDATE deco_subscribers SET checkout_payment_id = ?, checkout_url = ?,
           status = CASE WHEN paid_until > ? THEN status ELSE 'pending' END,
           updated_at = ?
         WHERE did = ? AND checkout_nonce = ?`,
        [paymentId, checkoutUrl, now, now, did, nonce],
      )
    },
    async clearCheckout(did, paymentId, now) {
      await sql.execute(
        `UPDATE deco_subscribers SET checkout_nonce = NULL,
           checkout_payment_id = NULL, checkout_url = NULL,
           status = CASE WHEN paid_until > ? THEN status ELSE 'lapsed' END,
           updated_at = ? WHERE did = ? AND checkout_payment_id = ?`,
        [now, now, did, paymentId],
      )
    },
    async applyPaidPayment(payment) {
      const first = payment.isFirst ? 1 : 0
      const notReversed = `NOT EXISTS (SELECT 1 FROM deco_payment_reversals
        WHERE payment_id = ?)`
      const results = await sql.batch([
        {
          sql: `INSERT OR IGNORE INTO deco_processed_payments
                  (payment_id, did, paid_at)
                SELECT ?, ?, ? WHERE ${notReversed}`,
          args: [
            payment.paymentId,
            payment.did,
            payment.paidAt,
            payment.paymentId,
          ],
        },
        {
          /*
           * A first payment starts a new agreement: its subscription replaces
           * the stored one and is not canceled. A recurring payment keeps the
           * stored subscription and its cancellation.
           */
          sql: `UPDATE deco_subscribers SET
                  mollie_customer_id = ?,
                  mollie_subscription_id = CASE WHEN ? = 1 THEN ?
                    ELSE COALESCE(mollie_subscription_id, ?) END,
                  subscription_canceled_at = CASE WHEN ? = 1 THEN ?
                    ELSE subscription_canceled_at END,
                  agreement_payment_id = CASE WHEN ? = 1 THEN ?
                    ELSE agreement_payment_id END,
                  pending_subscription_payment_id = CASE WHEN ? = 1 THEN ?
                    ELSE pending_subscription_payment_id END,
                  paid_until = CASE
                    WHEN paid_until IS NULL OR paid_until < ? THEN ?
                    ELSE paid_until END,
                  grant_rkey = ?, grant_uri = ?,
                  status = CASE
                    WHEN ? = 1 OR subscription_canceled_at IS NULL THEN 'active'
                    ELSE 'canceling' END,
                  checkout_nonce = NULL,
                  checkout_payment_id = NULL, checkout_url = NULL,
                  updated_at = ?
                WHERE did = ? AND ${notReversed}
                RETURNING did`,
          args: [
            payment.customerId,
            first,
            payment.subscriptionId ?? null,
            payment.subscriptionId ?? null,
            first,
            payment.subscriptionCanceledAt ?? null,
            first,
            payment.paymentId,
            first,
            payment.pendingSubscriptionPaymentId ?? null,
            payment.paidUntil,
            payment.paidUntil,
            payment.grantRkey,
            payment.grantUri,
            first,
            payment.paidAt,
            payment.did,
            payment.paymentId,
          ],
        },
      ])
      return results[1].rows.length > 0
    },
    async markCanceled({ did, subscriptionId, now }) {
      // Only the subscription that was canceled: a new one may have replaced it.
      await sql.execute(
        `UPDATE deco_subscribers SET subscription_canceled_at = ?,
           pending_subscription_payment_id = NULL,
           status = CASE WHEN paid_until > ? THEN 'canceling' ELSE status END,
           updated_at = ?
         WHERE did = ? AND mollie_subscription_id IS ?
           AND subscription_canceled_at IS NULL`,
        [now, now, now, did, subscriptionId],
      )
    },
    async markLapsed({ did, cutoff, now }) {
      // Lapse ends the membership only; cancellation is tracked separately.
      const { rows } = await sql.execute(
        `UPDATE deco_subscribers SET status = 'lapsed',
           grant_rkey = NULL, grant_uri = NULL,
           updated_at = ?
         WHERE did = ? AND paid_until IS NOT NULL AND paid_until <= ?
           AND grant_uri IS NOT NULL
         RETURNING did`,
        [now, did, cutoff],
      )
      return rows.length > 0
    },
    async listExpired(cutoff, limit) {
      // Checkout state must not hide an expired membership from the sweep.
      const { rows } = await sql.execute(
        `${SELECT} WHERE paid_until IS NOT NULL AND paid_until <= ?
          AND grant_uri IS NOT NULL ORDER BY paid_until ASC LIMIT ?`,
        [cutoff, limit],
      )
      return rows.map((row) => fromRow(row)!)
    },
    async listMembers(cutoff) {
      const { rows } = await sql.execute(
        `${SELECT} WHERE grant_uri IS NOT NULL AND paid_until > ?`,
        [cutoff],
      )
      return rows.map((row) => fromRow(row)!)
    },
    async listPendingSubscriptions(limit) {
      const { rows } = await sql.execute(
        `${SELECT} WHERE pending_subscription_payment_id IS NOT NULL
          ORDER BY updated_at ASC LIMIT ?`,
        [limit],
      )
      return rows.map((row) => fromRow(row)!)
    },
    async setPendingSubscription({ did, paymentId, subscriptionId, now }) {
      // Not for a payment whose reversal has been recorded.
      const { rows } = await sql.execute(
        `UPDATE deco_subscribers SET mollie_subscription_id = ?,
           subscription_canceled_at = NULL,
           pending_subscription_payment_id = NULL, updated_at = ?
         WHERE did = ? AND pending_subscription_payment_id = ?
           AND NOT EXISTS (SELECT 1 FROM deco_payment_reversals
             WHERE payment_id = ?)
         RETURNING did`,
        [subscriptionId, now, did, paymentId, paymentId],
      )
      if (rows.length > 0) return true
      // Stored by a concurrent sweep.
      const value = await this.get(did)
      return value?.subscriptionId === subscriptionId &&
        !value.subscriptionCanceledAt
    },
    async clearPendingSubscription(did, paymentId) {
      await sql.execute(
        `UPDATE deco_subscribers SET pending_subscription_payment_id = NULL
         WHERE did = ? AND pending_subscription_payment_id = ?`,
        [did, paymentId],
      )
    },
  }
}

export function createMemoryDb(): DecoDb {
  const subscribers = new Map<string, Subscriber>()
  const processedPayments = new Set<string>()
  /** Reversals by payment ID, true once handled. */
  const reversals = new Map<string, boolean>()

  const clone = (value: Subscriber): Subscriber => ({ ...value })
  const save = (value: Subscriber) => subscribers.set(value.did, clone(value))

  return {
    async get(did) {
      const value = subscribers.get(did)
      return value ? clone(value) : null
    },
    async getByCustomerId(customerId) {
      const value = [...subscribers.values()].find(
        (item) => item.customerId === customerId,
      )
      return value ? clone(value) : null
    },
    async getMany(dids) {
      return dids.flatMap((did) => {
        const value = subscribers.get(did)
        return value ? [clone(value)] : []
      })
    },
    async hasProcessedPayment(paymentId) {
      return processedPayments.has(paymentId)
    },
    async hasReversal(paymentId) {
      return reversals.get(paymentId) === true
    },
    async recordReversal({ paymentId }) {
      if (!reversals.has(paymentId)) reversals.set(paymentId, false)
    },
    async applyReversal({ paymentId, did, now, endMembership, cancelStored }) {
      reversals.set(paymentId, true)
      const value = subscribers.get(did)
      if (!value) return
      save({
        ...value,
        subscriptionCanceledAt: cancelStored
          ? value.subscriptionCanceledAt ?? now
          : value.subscriptionCanceledAt,
        pendingSubscriptionPaymentId:
          endMembership || value.pendingSubscriptionPaymentId === paymentId
            ? undefined
            : value.pendingSubscriptionPaymentId,
        ...(endMembership
          ? {
            paidUntil: value.paidUntil && value.paidUntil > now
              ? now
              : value.paidUntil,
            grantRkey: undefined,
            grantUri: undefined,
            status: 'lapsed' as const,
          }
          : {}),
        ...(value.checkoutPaymentId === paymentId
          ? {
            checkoutNonce: undefined,
            checkoutPaymentId: undefined,
            checkoutUrl: undefined,
          }
          : {}),
        updatedAt: now,
      })
    },
    async putCustomer(did, customerId, now) {
      const existing = subscribers.get(did)
      const value: Subscriber = existing
        ? { ...existing, customerId, updatedAt: now }
        : {
          did,
          customerId,
          status: 'lapsed',
          createdAt: now,
          updatedAt: now,
        }
      save(value)
      return clone(value)
    },
    async beginCheckout({ did, customerId, nonce, now }) {
      const value = subscribers.get(did)
      if (!value) throw new Error(`Subscriber ${did} does not exist`)
      if (value.checkoutNonce || (value.paidUntil && value.paidUntil > now)) {
        return
      }
      save({
        ...value,
        customerId,
        checkoutNonce: nonce,
        checkoutPaymentId: undefined,
        checkoutUrl: undefined,
        status: 'pending',
        updatedAt: now,
      })
    },
    async setPendingCheckout({ did, nonce, paymentId, checkoutUrl, now }) {
      const value = subscribers.get(did)
      if (!value || value.checkoutNonce !== nonce) return
      save({
        ...value,
        checkoutPaymentId: paymentId,
        checkoutUrl,
        status: value.paidUntil && value.paidUntil > now
          ? value.status
          : 'pending',
        updatedAt: now,
      })
    },
    async clearCheckout(did, paymentId, now) {
      const value = subscribers.get(did)
      if (!value || value.checkoutPaymentId !== paymentId) return
      save({
        ...value,
        checkoutNonce: undefined,
        checkoutPaymentId: undefined,
        checkoutUrl: undefined,
        status: value.paidUntil && value.paidUntil > now
          ? value.status
          : 'lapsed',
        updatedAt: now,
      })
    },
    async applyPaidPayment(payment) {
      if (reversals.has(payment.paymentId)) return false
      const value = subscribers.get(payment.did)
      if (!value) throw new Error(`Subscriber ${payment.did} does not exist`)
      const subscriptionCanceledAt = payment.isFirst
        ? payment.subscriptionCanceledAt
        : value.subscriptionCanceledAt
      save({
        ...value,
        customerId: payment.customerId,
        subscriptionId: payment.isFirst
          ? payment.subscriptionId
          : value.subscriptionId ?? payment.subscriptionId,
        subscriptionCanceledAt,
        agreementPaymentId: payment.isFirst
          ? payment.paymentId
          : value.agreementPaymentId,
        pendingSubscriptionPaymentId: payment.isFirst
          ? payment.pendingSubscriptionPaymentId
          : value.pendingSubscriptionPaymentId,
        paidUntil: !value.paidUntil || value.paidUntil < payment.paidUntil
          ? payment.paidUntil
          : value.paidUntil,
        grantRkey: payment.grantRkey,
        grantUri: payment.grantUri,
        status: subscriptionCanceledAt ? 'canceling' : 'active',
        checkoutNonce: undefined,
        checkoutPaymentId: undefined,
        checkoutUrl: undefined,
        updatedAt: payment.paidAt,
      })
      processedPayments.add(payment.paymentId)
      return true
    },
    async markCanceled({ did, subscriptionId, now }) {
      const value = subscribers.get(did)
      if (
        !value ||
        (value.subscriptionId ?? null) !== subscriptionId ||
        value.subscriptionCanceledAt
      ) {
        return
      }
      save({
        ...value,
        subscriptionCanceledAt: now,
        pendingSubscriptionPaymentId: undefined,
        status: value.paidUntil && value.paidUntil > now
          ? 'canceling'
          : value.status,
        updatedAt: now,
      })
    },
    async markLapsed({ did, cutoff, now }) {
      const value = subscribers.get(did)
      if (
        !value?.grantUri || !value.paidUntil || value.paidUntil > cutoff
      ) {
        return false
      }
      save({
        ...value,
        status: 'lapsed',
        grantRkey: undefined,
        grantUri: undefined,
        updatedAt: now,
      })
      return true
    },
    async listExpired(cutoff, limit) {
      return [...subscribers.values()]
        .filter(
          (value) =>
            !!value.paidUntil &&
            value.paidUntil <= cutoff &&
            !!value.grantUri,
        )
        .sort((a, b) => a.paidUntil!.localeCompare(b.paidUntil!))
        .slice(0, limit)
        .map(clone)
    },
    async listMembers(cutoff) {
      return [...subscribers.values()]
        .filter((value) =>
          !!value.grantUri && !!value.paidUntil && value.paidUntil > cutoff
        )
        .map(clone)
    },
    async listPendingSubscriptions(limit) {
      return [...subscribers.values()]
        .filter((value) => !!value.pendingSubscriptionPaymentId)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
        .slice(0, limit)
        .map(clone)
    },
    async setPendingSubscription({ did, paymentId, subscriptionId, now }) {
      const value = subscribers.get(did)
      if (!value || reversals.has(paymentId)) return false
      if (value.pendingSubscriptionPaymentId !== paymentId) {
        // Stored by a concurrent sweep.
        return value.subscriptionId === subscriptionId &&
          !value.subscriptionCanceledAt
      }
      save({
        ...value,
        subscriptionId,
        subscriptionCanceledAt: undefined,
        pendingSubscriptionPaymentId: undefined,
        updatedAt: now,
      })
      return true
    },
    async clearPendingSubscription(did, paymentId) {
      const value = subscribers.get(did)
      if (!value || value.pendingSubscriptionPaymentId !== paymentId) return
      save({ ...value, pendingSubscriptionPaymentId: undefined })
    },
  }
}

let singleton: Promise<DecoDb> | undefined

export function getDb(): Promise<DecoDb> {
  return (singleton ??= createConfiguredDb())
}

async function createConfiguredDb(): Promise<DecoDb> {
  const url = env('DB_URL')
  const authToken = env('DB_TOKEN')
  if (!url) {
    console.warn('[deco] DB_URL unset - using ephemeral in-memory storage')
    return createMemoryDb()
  }

  const client = createClient({ url, authToken, fetch: timedFetch() })
  const sql: SqlClient = {
    async execute(statement, args = []) {
      const result = await client.execute({
        sql: statement,
        args: args as never[],
      })
      return { rows: result.rows as unknown as Row[] }
    },
    async batch(statements) {
      const results = await client.batch(
        statements.map((statement) => ({
          sql: statement.sql,
          args: statement.args as never[],
        })),
        'write',
      )
      return results.map((result) => ({
        rows: result.rows as unknown as Row[],
      }))
    },
  }
  await migrate(sql)
  return createSqliteDb(sql)
}
