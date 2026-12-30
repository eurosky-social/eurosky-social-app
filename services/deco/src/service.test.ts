import { DatabaseSync } from 'node:sqlite'

import { type DecoConfig } from './config.ts'
import {
  createMemoryDb,
  createSqliteDb,
  migrate,
  type SqlClient,
} from './db.ts'
import { grantRkey } from './grants.ts'
import {
  CANCEL,
  CREATE_CHECKOUT,
  createDecoService,
  GET_STATUS,
  mollieStartDate,
  paidUntilFor,
} from './service.ts'
import {
  type DecoDb,
  type GrantClient,
  type MollieClient,
  type MolliePayment,
  type MollieSubscription,
} from './types.ts'

function assert(
  condition: unknown,
  message = 'assertion failed',
): asserts condition {
  if (!condition) throw new Error(message)
}

function assertEquals(actual: unknown, expected: unknown) {
  const left = JSON.stringify(actual)
  const right = JSON.stringify(expected)
  if (left !== right) throw new Error(`expected ${right}, got ${left}`)
}

const baseConfig: DecoConfig = {
  serviceDid: 'did:web:deco.example.com',
  publicUrl: 'https://deco.example.com',
  allowedOrigin: '*',
  plcDirectoryUrl: 'https://plc.directory',
  devTrustDidHeader: true,
  mollieApiKey: 'test_xxx',
  mollieAmount: '3.00',
  mollieCurrency: 'EUR',
  mollieDescription: 'Mu supporter subscription',
  billingMonths: 1,
  checkoutRedirectUrl: 'https://example.com/settings/supporter?checkout=return',
  issuerPdsUrl: 'https://pds.example.com',
  issuerIdentifier: 'issuer.example.com',
  issuerAppPassword: 'xxxx-xxxx-xxxx-xxxx',
  issuerDid: 'did:plc:issuer',
  subscriberListUri: 'at://did:plc:issuer/app.bsky.graph.list/subscribers',
  sweepSecret: 'sweep-secret',
  graceDays: 5,
}

const did = 'did:plc:subscriber'

function fixture(db: DecoDb) {
  const config = { ...baseConfig }
  let currentTime = new Date('2026-01-31T12:00:00.000Z')
  let paymentCreates = 0
  let subscriptionCreates = 0
  let cancellationCalls = 0
  let grantFailures = 0
  const payments = new Map<string, MolliePayment>()
  const subscriptions = new Map<string, MollieSubscription>()
  // Mollie only remembers an idempotency key for one hour.
  const idempotentSubscriptions = new Map<string, { id: string; at: number }>()
  const idempotentPayments = new Map<string, string>()
  const startDates: string[] = []
  const canceledSubscriptions: string[] = []
  const mandates = new Map<string, 'valid' | 'pending' | 'invalid'>()
  let onGetMandate: (() => Promise<void>) | undefined
  /** One-shot hooks run when a fake Mollie or PDS method is entered. */
  const hooks = new Map<string, (() => Promise<unknown>)[]>()
  const enter = async (name: string) => {
    const hook = hooks.get(name)?.shift()
    if (hook) await hook()
  }
  const memberships = new Set<string>()
  /** The issuer's list-item records by rkey, in every list. */
  const listRecords = new Map<
    string,
    { subject: string; list: string; createdAt?: string }
  >()
  let applyFailures = 0
  let listIncomplete = false
  const dbCalls: string[] = []
  let mollieDown = false
  const grantsPut: string[] = []
  const grantsRemoved: string[] = []

  const mollie: MollieClient = {
    async createCustomer() {
      await enter('mollie.createCustomer')
      return { id: 'cst_1' }
    },
    async createFirstPayment({ did: paymentDid, customerId, idempotencyKey }) {
      await enter('mollie.createFirstPayment')
      const cached = idempotentPayments.get(idempotencyKey)
      if (cached) return payments.get(cached)!
      const amount = {
        currency: config.mollieCurrency,
        value: config.mollieAmount,
      }
      const id = `tr_${++paymentCreates}`
      const payment: MolliePayment = {
        id,
        status: 'open',
        sequenceType: 'first',
        customerId,
        createdAt: currentTime.toISOString(),
        amount,
        metadata: { did: paymentDid },
        _links: { checkout: { href: `https://checkout.mollie.test/${id}` } },
      }
      payments.set(id, payment)
      idempotentPayments.set(idempotencyKey, id)
      return payment
    },
    async getPayment(id) {
      await enter('mollie.getPayment')
      if (mollieDown) throw new Error('Mollie is unreachable')
      const payment = payments.get(id)
      if (!payment) throw new Error(`unknown payment ${id}`)
      return payment
    },
    async getMandate(_customerId, mandateId) {
      await enter('mollie.getMandate')
      await onGetMandate?.()
      return { id: mandateId, status: mandates.get(mandateId) ?? 'valid' }
    },
    async listSubscriptions() {
      await enter('mollie.listSubscriptions')
      return [...subscriptions.values()].map((value) => ({ ...value }))
    },
    async getSubscription(_customerId, subscriptionId) {
      await enter('mollie.getSubscription')
      const subscription = subscriptions.get(subscriptionId)
      return subscription ? { ...subscription } : null
    },
    async createSubscription({
      idempotencyKey,
      firstPaymentId,
      amount,
      startDate,
    }) {
      await enter('mollie.createSubscription')
      startDates.push(startDate)
      const cached = idempotentSubscriptions.get(idempotencyKey)
      if (cached && currentTime.valueOf() - cached.at < 60 * 60 * 1000) {
        return { id: cached.id }
      }
      const subscription: MollieSubscription = {
        id: `sub_${++subscriptionCreates}`,
        status: 'active',
        amount,
        interval: config.billingMonths === 1
          ? '1 month'
          : `${config.billingMonths} months`,
        metadata: { did, product: 'deco', firstPaymentId },
      }
      subscriptions.set(subscription.id, subscription)
      idempotentSubscriptions.set(idempotencyKey, {
        id: subscription.id,
        at: currentTime.valueOf(),
      })
      return { id: subscription.id }
    },
    async listSubscriptionPayments(_customerId, subscriptionId) {
      await enter('mollie.listSubscriptionPayments')
      return [...payments.values()].filter((payment) =>
        payment.subscriptionId === subscriptionId
      )
    },
    async cancelSubscription(_customerId, subscriptionId) {
      await enter('mollie.cancelSubscription')
      cancellationCalls++
      canceledSubscriptions.push(subscriptionId)
      const subscription = subscriptions.get(subscriptionId)
      if (subscription) subscription.status = 'canceled'
    },
  }
  const grants: GrantClient = {
    async put(subjectDid) {
      await enter('grants.put')
      if (grantFailures > 0) {
        grantFailures--
        throw new Error('Temporary PDS failure')
      }
      const rkey = await grantRkey(config.subscriberListUri, subjectDid)
      listRecords.set(rkey, {
        subject: subjectDid,
        list: config.subscriberListUri,
        createdAt: currentTime.toISOString(),
      })
      memberships.add(subjectDid)
      grantsPut.push(subjectDid)
      return {
        rkey,
        uri: `at://did:plc:issuer/app.bsky.graph.listitem/${rkey}`,
      }
    },
    async remove(subjectDid, rkey) {
      await enter('grants.remove')
      listRecords.delete(
        rkey ?? await grantRkey(config.subscriberListUri, subjectDid),
      )
      memberships.delete(subjectDid)
      grantsRemoved.push(subjectDid)
    },
    async listItems() {
      await enter('grants.listItems')
      return {
        items: [...listRecords].map(([rkey, value]) => ({ rkey, ...value })),
        complete: !listIncomplete,
      }
    },
  }
  // The database write after a list write can fail (database outage).
  const hookedDb = Object.fromEntries(
    Object.entries(db).map(([name, method]) => [
      name,
      async (...args: unknown[]) => {
        dbCalls.push(name)
        await enter(`db.${name}`)
        return (method as (...args: unknown[]) => unknown).apply(db, args)
      },
    ]),
  ) as unknown as DecoDb
  const serviceDb: DecoDb = {
    ...hookedDb,
    async applyPaidPayment(payment) {
      if (applyFailures > 0) {
        applyFailures--
        throw new Error('Temporary database failure')
      }
      return hookedDb.applyPaidPayment(payment)
    },
  }
  const app = createDecoService({
    config,
    db: serviceDb,
    mollie,
    grants,
    verifier: {
      async verify() {
        return did
      },
    },
    now: () => currentTime,
  })

  const webhook = (id: string) =>
    app(
      new Request('https://deco.example.com/mollie/webhook', {
        method: 'POST',
        body: `id=${id}`,
      }),
    )

  return {
    app,
    db,
    config,
    payments,
    subscriptions,
    memberships,
    grantsPut,
    grantsRemoved,
    listRecords,
    dbCalls,
    startDates,
    setListIncomplete() {
      listIncomplete = true
    },
    failNextApply() {
      applyFailures++
    },
    setMollieDown(value: boolean) {
      mollieDown = value
    },
    canceledSubscriptions,
    mandates,
    onGetMandate(hook: (() => Promise<void>) | undefined) {
      onGetMandate = hook
    },
    counts: () => ({ paymentCreates, subscriptionCreates, cancellationCalls }),
    /** Runs `hook` once, the next time the named fake method is entered. */
    on(name: string, hook: () => Promise<unknown>) {
      hooks.set(name, [...hooks.get(name) ?? [], hook])
    },
    setTime(value: string) {
      currentTime = new Date(value)
    },
    failNextGrant() {
      grantFailures++
    },
    checkout: () =>
      app(
        new Request(`https://deco.example.com/xrpc/${CREATE_CHECKOUT}`, {
          method: 'POST',
        }),
      ),
    cancel: () =>
      app(
        new Request(`https://deco.example.com/xrpc/${CANCEL}`, {
          method: 'POST',
        }),
      ),
    status: () =>
      app(new Request(`https://deco.example.com/xrpc/${GET_STATUS}`)),
    sweep: () =>
      app(
        new Request('https://deco.example.com/sweep', {
          headers: { authorization: 'Bearer sweep-secret' },
        }),
      ),
    webhook,
    /** Marks a payment charged back or refunded, then notifies the service. */
    reverse(id: string, kind: 'chargeback' | 'refund', value?: string) {
      const payment = payments.get(id)
      assert(payment)
      const amount = { ...payment.amount, value: value ?? payment.amount.value }
      if (kind === 'chargeback') payment.amountChargedBack = amount
      else payment.amountRefunded = amount
      return webhook(id)
    },
    pay(id: string) {
      const payment = payments.get(id)
      assert(payment)
      Object.assign(payment, {
        status: 'paid',
        paidAt: currentTime.toISOString(),
        mandateId: 'mdt_1',
      })
      return webhook(id)
    },
  }
}

Deno.test('service list-item rkeys are isolated by list', async () => {
  const production = await grantRkey(
    'at://did:plc:issuer/app.bsky.graph.list/prod',
    did,
  )
  const test = await grantRkey(
    'at://did:plc:issuer/app.bsky.graph.list/test',
    did,
  )
  assert(production !== test)
})

Deno.test('service list-item rkeys are deterministic, valid TIDs in the past', async () => {
  const list = 'at://did:plc:issuer/app.bsky.graph.list/prod'
  const seen = new Set<string>()
  for (let index = 0; index < 200; index++) {
    const rkey = await grantRkey(list, `did:plc:subject${index}`)
    // The atproto TID syntax: 13 base32-sortable characters, top bit zero.
    assert(
      /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/.test(rkey),
      rkey,
    )
    assertEquals(await grantRkey(list, `did:plc:subject${index}`), rkey)
    let value = 0n
    for (const char of rkey) {
      value = value * 32n +
        BigInt('234567abcdefghijklmnopqrstuvwxyz'.indexOf(char))
    }
    const micros = Number(value >> 10n)
    assert(micros >= Date.UTC(2023, 0, 1) * 1000, rkey)
    assert(micros < Date.UTC(2024, 2, 1) * 1000, rkey)
    seen.add(rkey)
  }
  assertEquals(seen.size, 200)
})

Deno.test('subscriptions start on the Amsterdam date, never in its past', () => {
  // 00:30 on July 1 in Amsterdam, still June 30 in UTC.
  assertEquals(
    mollieStartDate(
      '2026-06-30T23:30:00.000Z',
      new Date('2026-06-30T22:30:00.000Z'),
    ),
    '2026-07-01',
  )
  assertEquals(
    mollieStartDate(
      '2026-02-28T12:00:00.000Z',
      new Date('2026-01-31T12:00:00.000Z'),
    ),
    '2026-02-28',
  )
  // Winter: 23:30 UTC is already the next day in Amsterdam.
  assertEquals(
    mollieStartDate(
      '2026-01-31T23:30:00.000Z',
      new Date('2026-01-01T12:00:00.000Z'),
    ),
    '2026-02-01',
  )
})

Deno.test('paidUntilFor handles month ends', () => {
  assertEquals(
    paidUntilFor('2026-01-31T12:00:00.000Z', 1),
    '2026-02-28T12:00:00.000Z',
  )
  assertEquals(
    paidUntilFor('2024-02-29T12:00:00.000Z', 12),
    '2025-02-28T12:00:00.000Z',
  )
})

/** A node:sqlite database behind the libSQL-shaped client the service uses. */
function sqliteClient(sqlite: DatabaseSync): SqlClient {
  const execute = async (sql: string, args: unknown[] = []) => ({
    rows: sqlite.prepare(sql).all(
      ...args as (string | number | null)[],
    ) as Record<string, unknown>[],
  })
  return {
    execute,
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        const results = []
        for (const statement of statements) {
          results.push(await execute(statement.sql, statement.args))
        }
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
}

/** Run regressions against both implementations, including real SQLite SQL. */
const stores = {
  memory: async () => ({ db: createMemoryDb(), close() {} }),
  sqlite: async () => {
    const sqlite = new DatabaseSync(':memory:')
    const sql = sqliteClient(sqlite)
    await migrate(sql)
    return { db: createSqliteDb(sql), close: () => sqlite.close() }
  },
}

for (const [name, createStore] of Object.entries(stores)) {
  const test = (
    label: string,
    run: (f: ReturnType<typeof fixture>) => Promise<void>,
  ) => {
    Deno.test(`${name}: ${label}`, async () => {
      const store = await createStore()
      try {
        await run(fixture(store.db))
      } finally {
        store.close()
      }
    })
  }

  test('checkout, activation, cancellation and expiry', async (f) => {
    assertEquals((await f.checkout()).status, 200)
    assertEquals(await (await f.checkout()).json(), {
      checkoutUrl: 'https://checkout.mollie.test/tr_1',
    })
    assertEquals(f.counts().paymentCreates, 1)
    assertEquals((await f.pay('tr_1')).status, 200)
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals(f.grantsPut, [did])
    assertEquals(await (await f.status()).json(), {
      active: true,
      paidUntil: '2026-02-28T12:00:00.000Z',
      renewing: true,
      plan: { amount: '3.00', currency: 'EUR', billingMonths: 1 },
    })
    assertEquals((await f.cancel()).status, 200)
    assertEquals((await f.cancel()).status, 200)
    assertEquals(f.counts().cancellationCalls, 1)
    await f.webhook('tr_1')
    assertEquals((await f.db.get(did))?.status, 'canceling')
    assertEquals((await (await f.status()).json()).renewing, false)
    f.setTime('2026-03-06T12:00:00.000Z')
    assertEquals(await (await f.sweep()).json(), {
      swept: 1,
      subscriptionsCreated: 0,
      orphansRemoved: 0,
      membershipsRestored: 0,
      listComplete: true,
      failed: 0,
      hasMore: false,
    })
    assertEquals(f.grantsRemoved, [did])
    assertEquals((await f.db.get(did))?.status, 'lapsed')
  })

  test('resubscription replaces a canceled subscription ID', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    await f.cancel()
    f.setTime('2026-03-06T12:00:00.000Z')
    await f.sweep()
    await f.checkout()
    assertEquals((await f.pay('tr_2')).status, 200)
    assertEquals(f.counts().subscriptionCreates, 2)
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_2')
    assertEquals((await f.db.get(did))?.subscriptionCanceledAt, undefined)
    const before = await f.db.get(did)
    await f.webhook('tr_1')
    assertEquals(await f.db.get(did), before)
  })

  test('processed webhook cannot restore a swept membership', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-03-06T12:00:00.000Z')
    await f.sweep()
    assertEquals(f.memberships.has(did), false)
    const before = await f.db.get(did)
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.memberships.has(did), false)
    assertEquals(await f.db.get(did), before)
    assertEquals(f.grantsPut, [did])
  })

  test('abandoned checkout does not hide expired membership from sweep', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // The Feb 28 renewal was never created.
    f.setTime('2026-03-03T12:00:00.000Z')
    await f.checkout()
    assertEquals((await f.db.get(did))?.status, 'pending')
    // Keep paid membership throughout the grace period.
    assertEquals((await (await f.sweep()).json()).swept, 0)
    assertEquals(f.memberships.has(did), true)
    f.setTime('2026-03-06T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).swept, 1)
    assertEquals(f.memberships.has(did), false)
    assertEquals((await (await f.sweep()).json()).swept, 0)
    // Sweeping must not discard the in-flight checkout.
    assertEquals(await (await f.checkout()).json(), {
      checkoutUrl: 'https://checkout.mollie.test/tr_2',
    })
    assertEquals((await f.pay('tr_2')).status, 200)
    assertEquals(f.memberships.has(did), true)
  })

  test('recurring payment extends entitlement only once', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-02-28T12:00:00.000Z')
    f.payments.set('tr_recurring', {
      ...f.payments.get('tr_1')!,
      id: 'tr_recurring',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    await f.pay('tr_recurring')
    assertEquals((await f.db.get(did))?.paidUntil, '2026-03-28T12:00:00.000Z')
    await f.webhook('tr_recurring')
    assertEquals(f.grantsPut, [did, did])
    assertEquals(f.counts().subscriptionCreates, 1)
  })

  test('first-payment retry reuses the recurring subscription after a PDS failure', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    assertEquals(await f.db.hasProcessedPayment('tr_1'), false)
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals(await f.db.hasProcessedPayment('tr_1'), true)
    assertEquals(f.memberships.has(did), true)
  })

  test('membership write failures leave the payment retryable', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.payments.set('tr_recurring', {
      ...f.payments.get('tr_1')!,
      id: 'tr_recurring',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    f.failNextGrant()
    assertEquals((await f.pay('tr_recurring')).status, 500)
    assertEquals(await f.db.hasProcessedPayment('tr_recurring'), false)
    assertEquals((await f.webhook('tr_recurring')).status, 200)
    assertEquals(await f.db.hasProcessedPayment('tr_recurring'), true)
  })

  test('webhook retries after the idempotency window reuse the subscription', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    // Mollie retries for 26 hours; its idempotency key lasts one hour.
    f.setTime('2026-01-31T15:00:00.000Z')
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_1')
  })

  test('a late payment from a canceled subscription keeps the new one cancelable', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-02-28T09:00:00.000Z')
    // Mollie starts a recurring charge, then the user cancels while it settles.
    f.payments.set('tr_old', {
      ...f.payments.get('tr_1')!,
      id: 'tr_old',
      status: 'pending',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    await f.cancel()
    f.setTime('2026-03-01T12:00:00.000Z')
    await f.checkout()
    await f.pay('tr_2')
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_2')
    await f.pay('tr_old')
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_2')
    assertEquals((await f.cancel()).status, 200)
    assertEquals(f.canceledSubscriptions, ['sub_1', 'sub_2'])
  })

  test('paying again after a failed renewal replaces the old subscription', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // The renewal on Feb 28 fails; Mollie keeps sub_1 active.
    f.setTime('2026-03-10T12:00:00.000Z')
    await f.sweep()
    await f.checkout()
    await f.pay('tr_2')
    assertEquals(f.counts().subscriptionCreates, 2)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_2')
    // A retry of the same webhook changes nothing.
    await f.webhook('tr_2')
    assertEquals(f.canceledSubscriptions, ['sub_1'])
  })

  test('a SEPA renewal settling in the grace period is not a failure', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // Mollie submits the Feb 28 direct debit; it settles days later.
    f.payments.set('tr_renewal', {
      ...f.payments.get('tr_1')!,
      id: 'tr_renewal',
      status: 'pending',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
      createdAt: '2026-02-28T05:00:00.000Z',
      paidAt: undefined,
    })
    f.setTime('2026-03-02T12:00:00.000Z')
    let status = await (await f.status()).json()
    assertEquals(
      [status.active, status.renewing, status.renewal],
      [false, true, { status: 'pending' }],
    )
    // No second first payment while it settles.
    const response = await f.checkout()
    assertEquals(response.status, 409)
    assertEquals((await response.json()).error, 'RenewalPending')
    assertEquals(f.counts().paymentCreates, 1)
    // The debit fails: now paying again replaces the subscription.
    f.payments.get('tr_renewal')!.status = 'failed'
    status = await (await f.status()).json()
    assertEquals(status.renewal, { status: 'failed' })
    assertEquals((await f.checkout()).status, 200)
  })

  test('a failed renewal can still be canceled after the paid period', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // The Feb 28 renewal fails; the sweep lapses the membership.
    f.setTime('2026-03-10T12:00:00.000Z')
    await f.sweep()
    let status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [false, true])
    assertEquals((await f.cancel()).status, 200)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
    status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [false, false])
    assertEquals((await f.cancel()).status, 200)
    assertEquals(f.counts().cancellationCalls, 1)
  })

  test('lapse does not undo a cancellation', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    await f.cancel()
    f.setTime('2026-03-10T12:00:00.000Z')
    await f.sweep()
    assertEquals((await f.db.get(did))?.status, 'lapsed')
    assertEquals((await (await f.status()).json()).renewing, false)
    assertEquals((await f.cancel()).status, 200)
    assertEquals(f.counts().cancellationCalls, 1)
  })

  test('cancel skips Mollie when the subscription is already gone there', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.subscriptions.get('sub_1')!.status = 'canceled'
    assertEquals((await f.cancel()).status, 200)
    assertEquals(f.counts().cancellationCalls, 0)
    assertEquals((await (await f.status()).json()).renewing, false)
  })

  test('a price change does not cut off renewals at the old price', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.config.mollieAmount = '4.00'
    f.setTime('2026-02-28T12:00:00.000Z')
    f.payments.set('tr_renewal', {
      ...f.payments.get('tr_1')!,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    assertEquals((await f.pay('tr_renewal')).status, 200)
    assertEquals((await f.db.get(did))?.paidUntil, '2026-03-28T12:00:00.000Z')
  })

  test('a renewal pays for its own interval after BILLING_MONTHS changes', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.config.billingMonths = 12
    f.setTime('2026-02-28T12:00:00.000Z')
    f.payments.set('tr_renewal', {
      ...f.payments.get('tr_1')!,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    await f.pay('tr_renewal')
    assertEquals((await f.db.get(did))?.paidUntil, '2026-03-28T12:00:00.000Z')
  })

  test('a renewal must match its own subscription amount', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.payments.set('tr_odd', {
      ...f.payments.get('tr_1')!,
      id: 'tr_odd',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
      amount: { currency: 'EUR', value: '0.01' },
    })
    assertEquals((await f.pay('tr_odd')).status, 400)
    f.payments.set('tr_orphan', {
      ...f.payments.get('tr_1')!,
      id: 'tr_orphan',
      sequenceType: 'recurring',
      subscriptionId: undefined,
    })
    assertEquals((await f.pay('tr_orphan')).status, 400)
    assertEquals(await f.db.hasProcessedPayment('tr_odd'), false)
  })

  test('a first payment must be at the current price', async (f) => {
    await f.checkout()
    // Not the checkout the service opened for this supporter.
    f.payments.set('tr_stray', {
      ...f.payments.get('tr_1')!,
      id: 'tr_stray',
      amount: { currency: 'EUR', value: '0.50' },
    })
    assertEquals((await f.pay('tr_stray')).status, 400)
    assertEquals(f.memberships.has(did), false)
  })

  test('the open checkout paid after a price change keeps its price', async (f) => {
    await f.checkout()
    f.config.mollieAmount = '4.00'
    assertEquals((await f.pay('tr_1')).status, 200)
    assertEquals(f.memberships.has(did), true)
    assertEquals(f.subscriptions.get('sub_1')?.amount.value, '3.00')
  })

  test('a checkout refunded after a price change does not lock checkout', async (f) => {
    await f.checkout()
    f.config.mollieAmount = '4.00'
    // Paid at the old price, then refunded before the webhook succeeded.
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    await f.reverse('tr_1', 'refund')
    assertEquals((await (await f.status()).json()).checkout, undefined)
    assertEquals(await (await f.checkout()).json(), {
      checkoutUrl: 'https://checkout.mollie.test/tr_2',
    })
  })

  test('a checkout charged back before it was applied does not lock checkout', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    // Mollie still reports a reversed payment as paid.
    f.payments.get('tr_1')!.amountChargedBack = {
      currency: 'EUR',
      value: '3.00',
    }
    assertEquals((await f.checkout()).status, 200)
    assertEquals(f.counts().paymentCreates, 2)
  })

  test('a paid checkout whose webhook gave up is applied on the next checkout', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    // Mollie stopped retrying; the supporter tries again.
    const response = await f.checkout()
    assertEquals(response.status, 409)
    assertEquals(f.counts().paymentCreates, 1)
    assertEquals(f.memberships.has(did), true)
    assertEquals((await (await f.status()).json()).active, true)
  })

  test('an authorized checkout is in flight, not replaced', async (f) => {
    await f.checkout()
    f.payments.get('tr_1')!.status = 'authorized'
    assertEquals((await f.checkout()).status, 409)
    f.payments.get('tr_1')!.status = 'pending'
    assertEquals((await f.checkout()).status, 409)
    assertEquals(f.counts().paymentCreates, 1)
  })

  test('a checkout opened before a price change is not offered again', async (f) => {
    await f.checkout()
    f.config.mollieAmount = '4.00'
    assertEquals(await (await f.checkout()).json(), {
      checkoutUrl: 'https://checkout.mollie.test/tr_2',
    })
    assertEquals(f.payments.get('tr_2')?.amount.value, '4.00')
  })

  test('a chargeback after activation ends the membership at once', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-02-10T12:00:00.000Z')
    assertEquals((await f.reverse('tr_1', 'chargeback')).status, 200)
    assertEquals(f.memberships.has(did), false)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
    const status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [false, false])
    assertEquals(status.paidUntil, '2026-02-10T12:00:00.000Z')
    // Replays and retries do nothing more.
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.counts().cancellationCalls, 1)
    assertEquals(f.grantsRemoved, [did])
    assertEquals((await (await f.sweep()).json()).swept, 0)
  })

  test('a full refund of the current renewal ends it; a partial one does not', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-02-28T12:00:00.000Z')
    f.payments.set('tr_renewal', {
      ...f.payments.get('tr_1')!,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    await f.pay('tr_renewal')
    await f.reverse('tr_renewal', 'refund', '1.00')
    assertEquals(f.memberships.has(did), true)
    assertEquals((await (await f.status()).json()).renewing, true)
    assertEquals(await f.db.hasReversal('tr_renewal'), false)
    await f.reverse('tr_renewal', 'refund', '3.00')
    assertEquals(f.memberships.has(did), false)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
  })

  test('reversing a payment of a replaced agreement leaves the current one', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    await f.cancel()
    f.setTime('2026-03-10T12:00:00.000Z')
    await f.sweep()
    await f.checkout()
    await f.pay('tr_2')
    await f.reverse('tr_1', 'chargeback')
    assertEquals(f.memberships.has(did), true)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
    const status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [true, true])
    assertEquals(await f.db.hasReversal('tr_1'), true)
  })

  test('a payment charged back before it was processed grants nothing', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    await f.reverse('tr_1', 'chargeback')
    assertEquals(f.memberships.has(did), false)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.memberships.has(did), false)
    assertEquals(await f.db.hasProcessedPayment('tr_1'), false)
  })

  test('a paid webhook racing a chargeback grants nothing', async (f) => {
    await f.checkout()
    // The chargeback webhook runs while the paid one is writing the list item.
    f.on('grants.put', () => f.reverse('tr_1', 'chargeback'))
    assertEquals((await f.pay('tr_1')).status, 200)
    assertEquals(f.memberships.has(did), false)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
    const status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [false, false])
    assertEquals(await f.db.hasProcessedPayment('tr_1'), false)
    // Replays change nothing.
    await f.webhook('tr_1')
    assertEquals(f.memberships.has(did), false)
  })

  test('a chargeback racing a renewal of an active member', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-02-28T12:00:00.000Z')
    f.payments.set('tr_renewal', {
      ...f.payments.get('tr_1')!,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    f.on('grants.put', () => f.reverse('tr_renewal', 'chargeback'))
    await f.pay('tr_renewal')
    assertEquals(f.memberships.has(did), false)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
    assertEquals((await (await f.status()).json()).active, false)
  })

  test('a zero-amount payment is not a reversal', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.payments.set('tr_zero', {
      ...f.payments.get('tr_1')!,
      id: 'tr_zero',
      amount: { currency: 'EUR', value: '0.00' },
    })
    await f.webhook('tr_zero')
    assertEquals(f.memberships.has(did), true)
    assertEquals(await f.db.hasReversal('tr_zero'), false)
  })

  test('without a recorded agreement, an unrelated old payment ends nothing', async (f) => {
    // A row from before agreements were tracked: sub_1 but no agreement.
    await f.db.putCustomer(did, 'cst_1', '2026-01-01T00:00:00.000Z')
    await f.db.applyPaidPayment({
      paymentId: 'tr_legacy',
      isFirst: false,
      did,
      customerId: 'cst_1',
      subscriptionId: 'sub_1',
      paidUntil: '2026-02-28T12:00:00.000Z',
      grantRkey: 'rkey',
      grantUri: 'at://did:plc:issuer/app.bsky.graph.listitem/rkey',
      paidAt: '2026-01-28T12:00:00.000Z',
    })
    f.memberships.add(did)
    f.subscriptions.set('sub_1', {
      id: 'sub_1',
      status: 'active',
      amount: { currency: 'EUR', value: '3.00' },
      metadata: { did, product: 'deco', firstPaymentId: 'tr_first' },
    })
    // An old one-off payment of the same customer is charged back.
    f.payments.set('tr_old', {
      id: 'tr_old',
      status: 'paid',
      sequenceType: 'oneoff',
      customerId: 'cst_1',
      createdAt: '2025-06-01T00:00:00.000Z',
      paidAt: '2025-06-01T00:00:00.000Z',
      amount: { currency: 'EUR', value: '3.00' },
      metadata: { did },
    })
    await f.reverse('tr_old', 'chargeback')
    assertEquals(f.memberships.has(did), true)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'active')
    assertEquals((await (await f.status()).json()).active, true)
  })

  test('a payment for another product is ignored', async (f) => {
    await f.checkout()
    f.payments.get('tr_1')!.metadata = { did, product: 'other' }
    assertEquals((await f.pay('tr_1')).status, 200)
    assertEquals(f.memberships.has(did), false)
  })

  test('a pending mandate grants now and subscribes once it is valid', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    assertEquals((await f.pay('tr_1')).status, 200)
    assertEquals(f.memberships.has(did), true)
    assertEquals(f.counts().subscriptionCreates, 0)
    assertEquals((await (await f.status()).json()).renewing, true)
    assertEquals((await (await f.sweep()).json()).subscriptionsCreated, 0)
    f.mandates.set('mdt_1', 'valid')
    assertEquals((await (await f.sweep()).json()).subscriptionsCreated, 1)
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_1')
    assertEquals((await f.db.get(did))?.pendingSubscriptionPaymentId, undefined)
    // Later sweeps and webhook replays create nothing more.
    assertEquals((await (await f.sweep()).json()).subscriptionsCreated, 0)
    await f.webhook('tr_1')
    assertEquals(f.counts().subscriptionCreates, 1)
  })

  test('an invalid mandate leaves one paid period without renewal', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.mandates.set('mdt_1', 'invalid')
    await f.sweep()
    assertEquals(f.counts().subscriptionCreates, 0)
    const status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [true, false])
  })

  test('the pending subscription is dropped when the period ends first', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-03-01T12:00:00.000Z')
    f.mandates.set('mdt_1', 'valid')
    await f.sweep()
    assertEquals(f.counts().subscriptionCreates, 0)
    assertEquals((await (await f.status()).json()).renewing, false)
  })

  test('canceling while the mandate is pending stops the subscription', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    assertEquals((await f.cancel()).status, 200)
    assertEquals((await (await f.status()).json()).renewing, false)
    f.mandates.set('mdt_1', 'valid')
    await f.sweep()
    assertEquals(f.counts().subscriptionCreates, 0)
  })

  test('a cancel during subscription creation cancels the new subscription', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.mandates.set('mdt_1', 'valid')
    // The supporter cancels while the sweep is talking to Mollie.
    f.onGetMandate(async () => {
      f.onGetMandate(undefined)
      await f.cancel()
    })
    assertEquals((await (await f.sweep()).json()).subscriptionsCreated, 0)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals(f.canceledSubscriptions, ['sub_1'])
    assertEquals((await f.db.get(did))?.subscriptionId, undefined)
  })

  test('a pending-mandate subscription keeps the price that was paid', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.config.mollieAmount = '5.00'
    f.mandates.set('mdt_1', 'valid')
    await f.sweep()
    assertEquals(f.subscriptions.get('sub_1')?.amount.value, '3.00')
  })

  test('a chargeback racing the pending-mandate sweep leaves nothing charging', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.mandates.set('mdt_1', 'valid')
    /*
     * The reversal finds no subscription for the payment yet; the sweep then
     * creates and stores one before the reversal is written.
     */
    f.on('mollie.listSubscriptions', async () => {
      // The sweep read the payment before the chargeback.
      const payment = f.payments.get('tr_1')!
      const chargedBack = payment.amountChargedBack
      payment.amountChargedBack = undefined
      await f.sweep()
      payment.amountChargedBack = chargedBack
    })
    await f.reverse('tr_1', 'chargeback')
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
    assertEquals(f.memberships.has(did), false)
    assertEquals((await (await f.status()).json()).renewing, false)
  })

  test('the sweep skips a reversed payment whose webhook was missed', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.payments.get('tr_1')!.amountChargedBack = {
      currency: 'EUR',
      value: '3.00',
    }
    f.mandates.set('mdt_1', 'valid')
    await f.sweep()
    assertEquals(f.counts().subscriptionCreates, 0)
    assertEquals(f.memberships.has(did), false)
  })

  test('a subscription created by a sweep that died before storing it', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.mandates.set('mdt_1', 'valid')
    f.on('db.setPendingSubscription', () => {
      throw new Error('Sweep timed out')
    })
    await f.sweep()
    assertEquals((await f.db.get(did))?.subscriptionId, undefined)
    // The next sweep stores it, even after the period ended.
    f.setTime('2026-03-01T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).subscriptionsCreated, 1)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_1')
  })

  test('cancel stops a subscription a crashed sweep never stored', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.mandates.set('mdt_1', 'valid')
    f.on('db.setPendingSubscription', () => {
      throw new Error('Sweep timed out')
    })
    await f.sweep()
    const response = await f.cancel()
    assertEquals(response.status, 200)
    assertEquals((await response.json()).renewing, false)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
  })

  test('cancel racing the sweep storing a subscription stops it', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    f.mandates.set('mdt_1', 'valid')
    // The sweep creates and stores sub_1 just after cancel read the row.
    f.on('mollie.listSubscriptions', () => f.sweep())
    const response = await f.cancel()
    assertEquals(response.status, 200)
    assertEquals((await response.json()).renewing, false)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
  })

  test('a late mandate near midnight starts the subscription on a valid day', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    f.setTime('2026-05-31T23:30:00.000Z')
    await f.checkout()
    await f.pay('tr_1')
    // 00:30 on July 1 in Amsterdam, before the period ends at 01:30 there.
    f.setTime('2026-06-30T22:30:00.000Z')
    f.mandates.set('mdt_1', 'valid')
    await f.sweep()
    assertEquals(f.startDates, ['2026-07-01'])
  })

  test('a chargeback while the mandate is pending stops the subscription', async (f) => {
    f.mandates.set('mdt_1', 'pending')
    await f.checkout()
    await f.pay('tr_1')
    await f.reverse('tr_1', 'chargeback')
    assertEquals(f.memberships.has(did), false)
    f.mandates.set('mdt_1', 'valid')
    await f.sweep()
    assertEquals(f.counts().subscriptionCreates, 0)
  })

  test('the sweep applies a paid payment whose webhook gave up', async (f) => {
    await f.checkout()
    // The list write succeeds, the database write fails until Mollie gives up.
    f.failNextApply()
    assertEquals((await f.pay('tr_1')).status, 500)
    assertEquals(f.memberships.has(did), true)
    assertEquals((await f.db.get(did))?.grantUri, undefined)
    f.setTime('2026-02-03T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).orphansRemoved, 0)
    assertEquals(f.memberships.has(did), true)
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_1')
    assertEquals((await (await f.status()).json()).active, true)
  })

  test('the sweep keeps an orphaned item while Mollie still bills', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    await f.db.markLapsed({ did, cutoff: '2026-12-31', now: '2026-02-01' })
    /*
     * A first payment whose database write never landed, and which is not
     * the stored checkout, still has its subscription renewing.
     */
    f.subscriptions.set('sub_lost', {
      id: 'sub_lost',
      status: 'active',
      amount: { currency: 'EUR', value: '3.00' },
      metadata: { did, product: 'deco', firstPaymentId: 'tr_lost' },
    })
    f.payments.set('tr_lost', {
      ...f.payments.get('tr_1')!,
      id: 'tr_lost',
      paidAt: '2026-02-01T12:00:00.000Z',
    })
    f.setTime('2026-03-10T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).orphansRemoved, 0)
    assertEquals(f.memberships.has(did), true)
  })

  test('a failed list removal after a failed renewal does not keep a free mark', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // The Feb 28 renewal is declined; Mollie keeps sub_1 active.
    f.setTime('2026-03-10T12:00:00.000Z')
    // The sweep lapses the row, then the list removal fails.
    f.on('grants.remove', () => {
      throw new Error('Temporary PDS failure')
    })
    const result = await (await f.sweep()).json()
    assertEquals([result.swept, result.failed], [0, 1])
    assertEquals((await f.db.get(did))?.grantUri, undefined)
    // The orphan pass removes it, though sub_1 is still active in Mollie.
    assertEquals(result.orphansRemoved, 1)
    assertEquals(f.memberships.has(did), false)
    f.setTime('2026-06-10T12:00:00.000Z')
    await f.sweep()
    assertEquals(f.memberships.has(did), false)
    assertEquals(f.subscriptions.get('sub_1')?.status, 'active')
    // Replays change nothing.
    await f.webhook('tr_1')
    await f.sweep()
    assertEquals(f.memberships.has(did), false)
  })

  test('the sweep removes a list item no payment accounts for', async (f) => {
    await f.checkout()
    f.failNextApply()
    await f.pay('tr_1')
    // Refunded, and the refund webhook's list removal never happened.
    f.payments.get('tr_1')!.amountRefunded = { currency: 'EUR', value: '3.00' }
    f.subscriptions.get('sub_1')!.status = 'canceled'
    // Still within Mollie's retries: kept.
    f.setTime('2026-02-01T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).orphansRemoved, 0)
    assertEquals(f.memberships.has(did), true)
    f.setTime('2026-02-03T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).orphansRemoved, 1)
    assertEquals(f.memberships.has(did), false)
  })

  test('the sweep reports a list it could not read in full', async (f) => {
    f.setListIncomplete()
    assertEquals((await (await f.sweep()).json()).listComplete, false)
  })

  test('the sweep looks orphan rows up in batches', async (f) => {
    const listUri = f.config.subscriberListUri
    for (let index = 0; index < 250; index++) {
      const subject = `did:plc:orphan${index}`
      f.listRecords.set(await grantRkey(listUri, subject), {
        subject,
        list: listUri,
        createdAt: '2026-01-01T00:00:00.000Z',
      })
    }
    f.dbCalls.length = 0
    assertEquals((await (await f.sweep()).json()).orphansRemoved, 250)
    assertEquals(f.dbCalls.filter((name) => name === 'get').length, 0)
  })

  test('concurrent checkouts collapse to one payment', async (f) => {
    // A double click: both requests read the row before either stores a nonce.
    let second: Promise<Response> | undefined
    f.on('db.beginCheckout', async () => {
      second = f.checkout()
      await second
    })
    const first = await (await f.checkout()).json()
    assertEquals(await second!.then((response) => response.json()), first)
    assertEquals(f.counts().paymentCreates, 1)
    assertEquals((await f.db.get(did))?.checkoutPaymentId, 'tr_1')
  })

  test('two first payments applied at once leave one subscription', async (f) => {
    // Two checkouts opened before and after a price change, both paid.
    await f.checkout()
    f.config.mollieAmount = '4.00'
    await f.checkout()
    f.config.mollieAmount = '3.00'
    for (const id of ['tr_1', 'tr_2']) {
      Object.assign(f.payments.get(id)!, {
        status: 'paid',
        paidAt: '2026-01-31T12:00:00.000Z',
        mandateId: 'mdt_1',
      })
    }
    // Both webhooks have created their subscriptions before either stores it.
    let other: Promise<Response> | undefined
    f.on('grants.put', async () => {
      other = f.webhook('tr_2')
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await f.webhook('tr_1')
    await other
    const renewing = [...f.subscriptions.values()].filter((subscription) =>
      subscription.status === 'active'
    )
    assertEquals(renewing.map((subscription) => subscription.id), [
      (await f.db.get(did))?.subscriptionId,
    ])
    // Canceling stops the one that is left.
    await f.cancel()
    assertEquals(
      [...f.subscriptions.values()].filter((subscription) =>
        subscription.status === 'active'
      ).length,
      0,
    )
  })

  test('two interleaved cleanups never cancel the subscription now stored', async (f) => {
    // Two checkouts are open; tr_2 is the stored one.
    await f.checkout()
    f.config.mollieAmount = '4.00'
    await f.checkout()
    f.config.mollieAmount = '3.00'
    f.payments.get('tr_2')!.amount = { currency: 'EUR', value: '3.00' }
    await f.pay('tr_1')
    // tr_2 creates sub_2, then its list write fails; Mollie will retry.
    f.failNextGrant()
    assertEquals((await f.pay('tr_2')).status, 500)
    /*
     * A retry of tr_1 cleans up; while it checks tr_2, the tr_2 retry is
     * applied in full (another instance) and stores sub_2.
     */
    f.on('db.hasProcessedPayment', async () => {})
    f.on('db.hasProcessedPayment', () => f.webhook('tr_2'))
    await f.webhook('tr_1')
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_2')
    assertEquals(f.subscriptions.get('sub_2')?.status, 'active')
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
    assertEquals((await (await f.status()).json()).renewing, true)
  })

  test('cancel stops a subscription that was created but never stored', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // Created by a webhook or sweep that died before storing it.
    f.subscriptions.set('sub_lost', {
      id: 'sub_lost',
      status: 'active',
      amount: { currency: 'EUR', value: '3.00' },
      metadata: { did, product: 'deco', firstPaymentId: 'tr_1' },
    })
    await f.cancel()
    assertEquals(f.subscriptions.get('sub_lost')?.status, 'canceled')
    assertEquals(f.subscriptions.get('sub_1')?.status, 'canceled')
  })

  test('a renewal from a forgotten subscription stops it', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // A first payment whose webhook never succeeded left sub_lost charging.
    f.payments.set('tr_lost', {
      ...f.payments.get('tr_1')!,
      id: 'tr_lost',
      status: 'paid',
    })
    f.subscriptions.set('sub_lost', {
      id: 'sub_lost',
      status: 'active',
      amount: { currency: 'EUR', value: '3.00' },
      metadata: { did, product: 'deco', firstPaymentId: 'tr_lost' },
    })
    f.setTime('2026-02-28T12:00:00.000Z')
    f.payments.set('tr_extra', {
      ...f.payments.get('tr_1')!,
      id: 'tr_extra',
      sequenceType: 'recurring',
      subscriptionId: 'sub_lost',
    })
    await f.pay('tr_extra')
    assertEquals(f.subscriptions.get('sub_lost')?.status, 'canceled')
    assertEquals(f.subscriptions.get('sub_1')?.status, 'active')
  })

  test('a webhook retry after the subscription was canceled creates none', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    // Canceled in the dashboard; Mollie retries after its key has expired.
    f.subscriptions.get('sub_1')!.status = 'canceled'
    f.setTime('2026-01-31T15:00:00.000Z')
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals(f.memberships.has(did), true)
    const status = await (await f.status()).json()
    assertEquals([status.active, status.renewing], [true, false])
  })

  test('a webhook retry reuses a suspended subscription', async (f) => {
    await f.checkout()
    f.failNextGrant()
    assertEquals((await f.pay('tr_1')).status, 500)
    f.subscriptions.get('sub_1')!.status = 'suspended'
    f.setTime('2026-01-31T15:00:00.000Z')
    assertEquals((await f.webhook('tr_1')).status, 200)
    assertEquals(f.counts().subscriptionCreates, 1)
    assertEquals((await f.db.get(did))?.subscriptionId, 'sub_1')
  })

  test('the sweep never touches manual items, other lists or paid members', async (f) => {
    const listUri = f.config.subscriberListUri
    const otherList = 'at://did:plc:issuer/app.bsky.graph.list/other'
    const old = '2026-01-01T00:00:00.000Z'
    // Added by hand in a Bluesky client: a TID rkey.
    f.listRecords.set('3lmanualtid22', {
      subject: 'did:plc:manual',
      list: listUri,
      createdAt: old,
    })
    // The service's rkey scheme, but for another list.
    f.listRecords.set(await grantRkey(otherList, 'did:plc:other'), {
      subject: 'did:plc:other',
      list: otherList,
      createdAt: old,
    })
    // A paying supporter.
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-02-10T12:00:00.000Z')
    assertEquals((await (await f.sweep()).json()).orphansRemoved, 0)
    assertEquals(f.listRecords.size, 3)
    assertEquals(f.memberships.has(did), true)
  })

  test('a renewal applied while the sweep runs keeps its list item', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // The Feb 28 renewal settles late, just as the sweep reaches this row.
    f.setTime('2026-03-06T12:00:00.000Z')
    f.payments.set('tr_renewal', {
      ...f.payments.get('tr_1')!,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_1',
    })
    f.on('db.markLapsed', () => f.pay('tr_renewal'))
    assertEquals((await (await f.sweep()).json()).swept, 0)
    assertEquals(f.memberships.has(did), true)
    const row = await f.db.get(did)
    assertEquals([row?.status, row?.paidUntil], [
      'active',
      '2026-04-06T12:00:00.000Z',
    ])
    assert(row?.grantUri)
  })

  test('a payment applied between lapse and list removal gets its item back', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    f.setTime('2026-03-06T12:00:00.000Z')
    await f.checkout()
    // The new first payment lands after the row lapsed, before the removal.
    f.on('grants.remove', () => f.pay('tr_2'))
    await f.sweep()
    assertEquals(f.memberships.has(did), true)
    assertEquals((await f.db.get(did))?.status, 'active')
  })

  test('the sweep restores a paid member missing from the list', async (f) => {
    await f.checkout()
    await f.pay('tr_1')
    // Lost while a payment was between its list and database writes.
    f.listRecords.clear()
    f.memberships.delete(did)
    const result = await (await f.sweep()).json()
    assertEquals(result.membershipsRestored, 1)
    assertEquals(f.memberships.has(did), true)
    assertEquals((await (await f.sweep()).json()).membershipsRestored, 0)
  })

  test('getStatus reports the state of a pending checkout', async (f) => {
    await f.checkout()
    assertEquals((await (await f.status()).json()).checkout, { status: 'open' })
    f.payments.get('tr_1')!.status = 'canceled'
    assertEquals((await (await f.status()).json()).checkout, {
      status: 'canceled',
    })
    // Without Mollie the rest of the status still comes back.
    f.setMollieDown(true)
    const response = await f.status()
    assertEquals(response.status, 200)
    assertEquals((await response.json()).checkout, undefined)
    f.setMollieDown(false)
    // Once applied, there is no pending checkout to report.
    await f.pay('tr_1')
    assertEquals((await (await f.status()).json()).checkout, undefined)
  })
}

/** Runs `run` with the given environment, restoring the previous values. */
function withEnv(values: Record<string, string | undefined>, run: () => void) {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, Deno.env.get(key)]),
  )
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) Deno.env.delete(key)
      else Deno.env.set(key, value)
    }
    run()
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) Deno.env.delete(key)
      else Deno.env.set(key, value)
    }
  }
}

const requiredEnv = {
  MOLLIE_API_KEY: 'test_xxx',
  DECO_ISSUER_DID: 'did:plc:issuer',
  DECO_SUBSCRIBER_LIST_URI: 'at://did:plc:issuer/app.bsky.graph.list/x',
  DECO_ISSUER_PDS_URL: 'https://pds.example.com',
  DECO_ISSUER_IDENTIFIER: 'issuer.example.com',
  DECO_ISSUER_APP_PASSWORD: 'xxxx-xxxx-xxxx-xxxx',
  SWEEP_SECRET: 'secret',
}

Deno.test('the grace period defaults to 10 days for slow SEPA renewals', async () => {
  const { loadConfig } = await import('./config.ts')
  withEnv({ ...requiredEnv, GRACE_DAYS: undefined }, () => {
    assertEquals(loadConfig().graceDays, 10)
  })
})

Deno.test('the x-did bypass cannot run with a live Mollie key', async () => {
  const { loadConfig } = await import('./config.ts')
  withEnv(
    { ...requiredEnv, MOLLIE_API_KEY: 'live_xxx', DEV_TRUST_DID_HEADER: '1' },
    () => {
      let message = ''
      try {
        loadConfig()
      } catch (error) {
        message = (error as Error).message
      }
      assert(message.includes('DEV_TRUST_DID_HEADER'), message)
    },
  )
  withEnv({ ...requiredEnv, DEV_TRUST_DID_HEADER: '1' }, () => {
    assert(loadConfig().devTrustDidHeader)
  })
})

Deno.test('a live Mollie key needs a persistent database', async () => {
  const { loadConfig } = await import('./config.ts')
  withEnv(
    { ...requiredEnv, MOLLIE_API_KEY: 'live_xxx', DB_URL: undefined },
    () => {
      let message = ''
      try {
        loadConfig()
      } catch (error) {
        message = (error as Error).message
      }
      assert(message.includes('DB_URL'), message)
    },
  )
  withEnv(
    { ...requiredEnv, MOLLIE_API_KEY: 'live_xxx', DB_URL: 'libsql://db' },
    () => {
      assertEquals(loadConfig().mollieApiKey, 'live_xxx')
    },
  )
  withEnv({ ...requiredEnv, DB_URL: undefined }, () => {
    assertEquals(loadConfig().mollieApiKey, 'test_xxx')
  })
})

const LEGACY_SCHEMA = `
CREATE TABLE deco_subscribers (
  did                    TEXT PRIMARY KEY,
  mollie_customer_id     TEXT NOT NULL UNIQUE,
  mollie_subscription_id TEXT,
  checkout_nonce         TEXT,
  checkout_payment_id    TEXT,
  checkout_url           TEXT,
  paid_until             TEXT,
  grant_rkey             TEXT,
  grant_uri              TEXT,
  status                 TEXT NOT NULL,
  cancel_at_period_end   INTEGER NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);
CREATE TABLE deco_processed_payments (
  payment_id TEXT PRIMARY KEY,
  did        TEXT NOT NULL,
  paid_at    TEXT NOT NULL
);`

Deno.test('migrate keeps reversals recorded before they had a handled flag', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(LEGACY_SCHEMA)
    sqlite.exec(`CREATE TABLE deco_payment_reversals (
      payment_id  TEXT PRIMARY KEY,
      did         TEXT NOT NULL,
      reversed_at TEXT NOT NULL
    );
    INSERT INTO deco_payment_reversals VALUES ('tr_old', 'did:plc:a', 'x');`)
    const sql = sqliteClient(sqlite)
    await migrate(sql)
    await migrate(sql)
    const db = createSqliteDb(sql)
    assertEquals(await db.hasReversal('tr_old'), true)
  } finally {
    sqlite.close()
  }
})

Deno.test('migrate brings an empty database to the current schema', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    const sql = sqliteClient(sqlite)
    await migrate(sql)
    await migrate(sql)
    const db = createSqliteDb(sql)
    await db.putCustomer(did, 'cst_1', '2026-01-01T00:00:00.000Z')
    assertEquals((await db.get(did))?.subscriptionCanceledAt, undefined)
  } finally {
    sqlite.close()
  }
})

Deno.test('migrate carries a legacy cancellation over exactly once', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(LEGACY_SCHEMA)
    sqlite.exec(`INSERT INTO deco_subscribers
      (did, mollie_customer_id, mollie_subscription_id, status,
       cancel_at_period_end, created_at, updated_at)
      VALUES ('did:plc:canceled', 'cst_a', 'sub_a', 'canceling', 1,
              '2026-01-01T00:00:00.000Z', '2026-01-05T00:00:00.000Z'),
             ('did:plc:renewing', 'cst_b', 'sub_b', 'active', 0,
              '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')`)
    const sql = sqliteClient(sqlite)
    await migrate(sql)
    const db = createSqliteDb(sql)
    assertEquals(
      (await db.get('did:plc:canceled'))?.subscriptionCanceledAt,
      '2026-01-05T00:00:00.000Z',
    )
    assertEquals(
      (await db.get('did:plc:renewing'))?.subscriptionCanceledAt,
      undefined,
    )
    assertEquals(
      (await db.get('did:plc:renewing'))?.agreementPaymentId,
      undefined,
    )
    assertEquals(
      (await db.get('did:plc:renewing'))?.pendingSubscriptionPaymentId,
      undefined,
    )
    assertEquals(await db.hasReversal('tr_x'), false)
    await db.recordReversal({ paymentId: 'tr_x', did, now: '2026-01-06' })
    assertEquals(await db.hasReversal('tr_x'), false)
    // A later resubscription clears it; starting again must not restore it.
    sqlite.exec(`UPDATE deco_subscribers SET subscription_canceled_at = NULL
      WHERE did = 'did:plc:canceled'`)
    await migrate(sql)
    assertEquals(
      (await db.get('did:plc:canceled'))?.subscriptionCanceledAt,
      undefined,
    )
  } finally {
    sqlite.close()
  }
})

Deno.test('listItems reads every page of the issuer repo', async () => {
  const { createGrantClient } = await import('./grants.ts')
  const originalFetch = globalThis.fetch
  const requested: string[] = []
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    requested.push(url.searchParams.get('cursor') ?? '')
    const first = !url.searchParams.get('cursor')
    return new Response(
      JSON.stringify({
        records: [{
          uri: `at://did:plc:issuer/app.bsky.graph.listitem/${
            first ? 'sub-a' : '3ltid'
          }`,
          value: {
            subject: first ? 'did:plc:a' : 'did:plc:b',
            list: 'at://did:plc:issuer/app.bsky.graph.list/x',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        }],
        ...(first ? { cursor: 'next' } : {}),
      }),
      { headers: { 'content-type': 'application/json' } },
    )
  }) as typeof fetch
  try {
    const { items, complete } = await createGrantClient(baseConfig)
      .listItems()
    assert(complete)
    assertEquals(requested, ['', 'next'])
    assertEquals(items.map((item) => [item.rkey, item.subject]), [
      ['sub-a', 'did:plc:a'],
      ['3ltid', 'did:plc:b'],
    ])
  } finally {
    globalThis.fetch = originalFetch
  }
})

/** A `fetch` that never answers, only failing when its request is aborted. */
const hangingFetch: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
  })

/** Whether a request settles within half a second. */
async function settles(request: Promise<unknown>): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve('hung'), 500)
  })
  try {
    return await Promise.race([
      request.then(() => 'resolved', () => 'rejected'),
      hung,
    ])
  } finally {
    clearTimeout(timer)
  }
}

Deno.test('Mollie requests time out instead of hanging', async () => {
  const { createMollieClient } = await import('./mollie.ts')
  const mollie = createMollieClient(baseConfig, {
    fetch: hangingFetch,
    timeoutMs: 20,
  })
  assertEquals(await settles(mollie.getPayment('tr_1')), 'rejected')
})

Deno.test('canceling an already canceled Mollie subscription succeeds', async () => {
  const { createMollieClient } = await import('./mollie.ts')
  let status = 'canceled'
  const fetch: typeof globalThis.fetch = async (_input, init) => {
    if (init?.method === 'DELETE') {
      return new Response(
        JSON.stringify({
          status: 422,
          title: 'Unprocessable Entity',
          detail: 'The subscription has been cancelled',
        }),
        { status: 422 },
      )
    }
    return new Response(
      JSON.stringify({
        id: 'sub_1',
        status,
        amount: { currency: 'EUR', value: '3.00' },
      }),
    )
  }
  const mollie = createMollieClient(baseConfig, { fetch })
  await mollie.cancelSubscription('cst_1', 'sub_1')
  // A 422 for a subscription that still renews is a real error.
  status = 'active'
  let failed = false
  try {
    await mollie.cancelSubscription('cst_1', 'sub_1')
  } catch {
    failed = true
  }
  assert(failed)
})

Deno.test('PDS requests time out instead of hanging', async () => {
  const { createGrantClient } = await import('./grants.ts')
  const grants = createGrantClient(baseConfig, {
    fetch: hangingFetch,
    timeoutMs: 20,
  })
  assertEquals(await settles(grants.put(did)), 'rejected')
  assertEquals(await settles(grants.listItems()), 'rejected')
})

Deno.test('a revoked upstream key is a logged 500, a bad caller token a 401', async () => {
  const { MollieApiError } = await import('./mollie.ts')
  const { CallerAuthError } = await import('./types.ts')
  const f = fixture(createMemoryDb())
  f.payments.set('tr_x', {
    id: 'tr_x',
    status: 'paid',
    createdAt: '2026-01-01T00:00:00.000Z',
    amount: { currency: 'EUR', value: '3.00' },
  })
  f.on('mollie.getPayment', () => {
    throw new MollieApiError('Mollie GET failed (401)', 401)
  })
  const logged: unknown[] = []
  const original = console.error
  console.error = (...args: unknown[]) => logged.push(args)
  try {
    assertEquals((await f.webhook('tr_x')).status, 500)
    assertEquals(logged.length, 1)
  } finally {
    console.error = original
  }
  const app = createDecoService({
    config: baseConfig,
    db: createMemoryDb(),
    mollie: {} as MollieClient,
    grants: {} as GrantClient,
    verifier: {
      async verify() {
        throw new CallerAuthError('jwt is expired')
      },
    },
  })
  const response = await app(
    new Request(`https://deco.example.com/xrpc/${GET_STATUS}`),
  )
  assertEquals(response.status, 401)
  assertEquals((await response.json()).error, 'AuthRequired')
})

Deno.test('the sweep needs the secret as a Bearer token', async () => {
  const f = fixture(createMemoryDb())
  const sweep = (authorization: string) =>
    f.app(
      new Request('https://deco.example.com/sweep', {
        headers: { authorization },
      }),
    )
  assertEquals((await sweep('sweep-secret')).status, 401)
  assertEquals((await sweep('Bearer sweep-secre')).status, 401)
  assertEquals((await sweep('Bearer sweep-secret')).status, 200)
})

Deno.test('a timed request still honours the caller abort signal', async () => {
  const { timedFetch } = await import('./config.ts')
  const fetch = timedFetch({ fetch: hangingFetch, timeoutMs: 10_000 })
  const controller = new AbortController()
  const request = fetch('https://example.com', { signal: controller.signal })
  controller.abort()
  assertEquals(await settles(request), 'rejected')
})

Deno.test('a malformed JSON webhook body is a 400, not a 500', async () => {
  const f = fixture(createMemoryDb())
  for (const body of ['{', 'null']) {
    const response = await f.app(
      new Request('https://deco.example.com/mollie/webhook', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      }),
    )
    assertEquals(response.status, 400)
  }
})

/**
 * A fake issuer PDS. Access tokens it has expired are answered the way the
 * reference PDS does: HTTP 400 `ExpiredToken`.
 */
function fakePds() {
  const calls: string[] = []
  const expired = new Set<string>()
  let sessions = 0
  let refreshes = 0
  let refreshFails = false
  let loginFails = false
  const records = new Map<string, Record<string, unknown>>()
  const used = new Set<string>()
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(String(input))
    const method = url.pathname.replace('/xrpc/', '')
    calls.push(method)
    const auth = new Headers(init?.headers).get('authorization')
    const token = auth?.replace(/^Bearer /, '')
    const reply = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    const issue = () => {
      sessions++
      return {
        did: 'did:plc:issuer',
        accessJwt: `access-${sessions}`,
        refreshJwt: `refresh-${sessions}`,
      }
    }
    if (method === 'com.atproto.server.createSession') {
      if (loginFails) return reply({ error: 'AuthFactorTokenRequired' }, 401)
      return reply(issue())
    }
    if (method === 'com.atproto.server.refreshSession') {
      refreshes++
      // Refresh tokens are single-use.
      if (refreshFails || !token || used.has(token)) {
        return reply({ error: 'ExpiredToken', message: 'Token expired' }, 400)
      }
      used.add(token)
      await new Promise((resolve) => setTimeout(resolve, 5))
      return reply(issue())
    }
    if (method === 'com.atproto.repo.listRecords') {
      return reply({ records: [] })
    }
    if (!token || expired.has(token)) {
      return reply({ error: 'ExpiredToken', message: 'Token has expired' }, 400)
    }
    const body = JSON.parse(String(init?.body ?? '{}'))
    if (method === 'com.atproto.repo.putRecord') {
      records.set(body.rkey, body.record)
      return reply({
        uri: `at://did:plc:issuer/${body.collection}/${body.rkey}`,
      })
    }
    if (method === 'com.atproto.repo.createRecord') {
      const rkey = body.rkey ?? `auto${records.size}`
      if (records.has(rkey)) {
        return reply({ error: 'InvalidRequest', message: 'exists' }, 400)
      }
      records.set(rkey, body.record)
      return reply({ uri: `at://did:plc:issuer/${body.collection}/${rkey}` })
    }
    if (method === 'com.atproto.repo.deleteRecord') {
      records.delete(body.rkey)
      return reply({})
    }
    return reply({ error: 'MethodNotImplemented' }, 501)
  }
  return {
    fetch,
    calls,
    records,
    expireAll() {
      for (let index = 1; index <= sessions; index++) {
        expired.add(`access-${index}`)
      }
    },
    setRefreshFails(value: boolean) {
      refreshFails = value
    },
    setLoginFails(value: boolean) {
      loginFails = value
    },
    counts: () => ({ sessions, refreshes }),
  }
}

Deno.test('an expired PDS access token (HTTP 400) is refreshed once for parallel writes', async () => {
  const { createGrantClient } = await import('./grants.ts')
  const pds = fakePds()
  const grants = createGrantClient(baseConfig, { fetch: pds.fetch })
  await grants.put('did:plc:a')
  assertEquals(pds.counts(), { sessions: 1, refreshes: 0 })
  // Two hours later the access token has expired.
  pds.expireAll()
  await Promise.all([grants.put('did:plc:b'), grants.remove('did:plc:a')])
  assertEquals(pds.counts(), { sessions: 2, refreshes: 1 })
  await grants.put('did:plc:c')
  assertEquals(pds.counts(), { sessions: 2, refreshes: 1 })
})

Deno.test('a dead PDS session is dropped so the next write logs in again', async () => {
  const { createGrantClient } = await import('./grants.ts')
  const pds = fakePds()
  const grants = createGrantClient(baseConfig, { fetch: pds.fetch })
  await grants.put('did:plc:a')
  pds.expireAll()
  pds.setRefreshFails(true)
  pds.setLoginFails(true)
  let failed = false
  try {
    await grants.put('did:plc:b')
  } catch {
    failed = true
  }
  assert(failed)
  pds.setLoginFails(false)
  await grants.put('did:plc:b')
  assertEquals(pds.counts().sessions, 2)
})
