import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ConfirmDeleteDialog } from '@/components/common/dialogue/confirm-delete-dialog'
import { InlineStatus } from '@/components/common/feedback/inline-status'
import { PermissionNotice } from '@/components/common/feedback/permission-notice'
import { quoteStatusStyle, statusLabel } from '@/components/common/shared/list-table'
import { PageShell } from '@/components/common/shared/page-shell'
import { QuotesStepper } from '@/components/common/shared/quotes-stepper'
import { Button } from '@/components/ui/button'
import { useAsyncResource } from '@/hooks/use-async-resource'
import { formatApiError, isPermissionError } from '@/lib/errors'
import { formatQuantity } from '@/lib/format'
import type { PurchaseRequest, QuoteLine, QuoteRequest } from '@/lib/types'
import { cn } from '@/lib/utils'
import {
  createQuoteRequestPurchaseOrder,
  exportQuoteRequest,
  getPurchaseRequest,
  getQuoteRequestForPurchase,
  listPurchaseOrders,
  requestQuoteRequestRevision,
} from '@/services/purchases'
import { listVendors } from '@/services/vendors'

const outlineButton = 'h-8 w-fit shrink-0 px-3.5 text-sm font-normal'

function qty(value: string | number | null | undefined) {
  const numeric = Number(value)
  return Number.isNaN(numeric) ? 0 : numeric
}

function money(amount: number) {
  return `$${amount.toFixed(2)}`
}

function savedQty(line: QuoteLine, vendor: string) {
  const awarded = (line.awards ?? []).filter((item) => item.vendor === vendor)
  if (awarded.length) return awarded.reduce((sum, item) => sum + qty(item.quantity), 0)
  if (line.awarded_vendor === vendor) return qty(line.quantity)
  return 0
}

function totalSaved(line: QuoteLine) {
  const awarded = line.awards ?? []
  if (awarded.length) return awarded.reduce((sum, item) => sum + qty(item.quantity), 0)
  if (line.awarded_vendor) return qty(line.quantity)
  return 0
}

function withPurchaseAwards(line: QuoteLine, purchase?: PurchaseRequest): QuoteLine {
  const fromPurchase = purchase?.lines?.find((item) => item.slug === line.slug)
  if (!fromPurchase) return line
  return {
    ...line,
    awards: fromPurchase.awards ?? line.awards,
    quantity_remaining: fromPurchase.quantity_remaining ?? line.quantity_remaining,
    awarded_vendor: fromPurchase.awarded_vendor ?? line.awarded_vendor,
  }
}

function quoteFor(line: QuoteLine, vendor: string) {
  return line.quotes.find((item) => item.vendor === vendor)
}

const afterOrderCards = [
  { title: 'Quality check', description: 'Pass or fail the delivery' },
  { title: 'Invoice', description: 'Notes and document links' },
  { title: 'Warehouse receipt', description: 'Warehouse adds the stock' },
] as const

const PurchaseOrderPage = () => {
  const { slug } = useParams()
  const navigate = useNavigate()
  const {
    data: purchase,
    setData: setPurchase,
    error: purchaseError,
    loading: purchaseLoading,
  } = useAsyncResource(() => getPurchaseRequest(slug as string), [slug], { enabled: Boolean(slug) })
  const {
    data: rfq,
    setData: setRfq,
    error: rfqError,
    loading: rfqLoading,
  } = useAsyncResource(() => getQuoteRequestForPurchase(slug as string), [slug], { enabled: Boolean(slug) })
  const { data: catalog = [] } = useAsyncResource(listVendors, [])
  const { data: orders = [], setData: setOrders } = useAsyncResource(listPurchaseOrders, [])
  const [createVendor, setCreateVendor] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [actionError, setActionError] = useState('')

  const awardPath = `/purchase-requests/${slug}/quotes/award`
  const vendorName = (vendorSlug: string) => catalog.find((item) => item.slug === vendorSlug)?.name ?? vendorSlug
  const loadError = slug ? purchaseError : 'Purchase request not found'
  const permissionDenied = Boolean(
    (loadError && isPermissionError(loadError)) || (rfqError && isPermissionError(rfqError)),
  )
  const lines = useMemo(
    () => (rfq?.lines ?? []).map((line) => withPurchaseAwards(line, purchase)),
    [rfq, purchase],
  )
  const relatedOrders = useMemo(
    () => orders.filter((order) => order.purchase_request === slug),
    [orders, slug],
  )

  const unawardedLines = useMemo(
    () =>
      lines
        .map((line) => {
          const remaining = Math.max(0, qty(line.quantity) - totalSaved(line))
          if (remaining <= 0) return null
          return { ...line, remaining }
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [lines],
  )

  const vendorOrders = useMemo(() => {
    const vendors = new Set<string>()
    for (const line of lines) {
      for (const award of line.awards ?? []) {
        if (qty(award.quantity) > 0) vendors.add(award.vendor)
      }
      if (line.awarded_vendor && !(line.awards ?? []).length) vendors.add(line.awarded_vendor)
    }
    return [...vendors]
      .map((vendor) => {
        const items = lines
          .map((line) => {
            const amount = savedQty(line, vendor)
            if (amount <= 0) return null
            const unitPrice = qty(quoteFor(line, vendor)?.unit_price)
            return {
              description: line.description,
              unit: line.unit,
              amount,
              total: amount * unitPrice,
            }
          })
          .filter((item): item is NonNullable<typeof item> => Boolean(item))
        const order = relatedOrders.find((item) => item.vendor === vendor)
        return {
          vendor,
          items,
          total: items.reduce((sum, item) => sum + item.total, 0),
          order,
        }
      })
      .filter((card) => card.items.length > 0)
  }, [lines, relatedOrders])

  const unawardedSummary = unawardedLines
    .map((line) => `${line.description} (${formatQuantity(line.remaining)} ${line.unit})`)
    .join(', ')

  const canCreate = Boolean(rfq) && !createVendor && !resetOpen
  const createCard = vendorOrders.find((card) => card.vendor === createVendor)

  const refresh = async (nextRfq?: QuoteRequest) => {
    if (nextRfq) setRfq(nextRfq)
    if (slug) setPurchase(await getPurchaseRequest(slug))
    setOrders(await listPurchaseOrders())
  }

  const onExport = async () => {
    if (!rfq || exporting) return
    setExporting(true)
    setActionError('')
    try {
      await exportQuoteRequest(rfq.slug, 'pdf', purchase?.title)
    } catch (err) {
      setActionError(formatApiError(err))
    } finally {
      setExporting(false)
    }
  }

  const createPo = async () => {
    if (!rfq || !createVendor) return
    const created = await createQuoteRequestPurchaseOrder(rfq.slug, createVendor)
    setOrders((current) => [created, ...(current ?? [])])
    if (slug) setPurchase(await getPurchaseRequest(slug))
  }

  return (
    <PageShell className="flex min-h-full max-w-full flex-col bg-white">
      <InlineStatus loading={purchaseLoading || rfqLoading} loadingLabel="Loading purchase orders…" />
      {permissionDenied && <PermissionNotice action="cannot open purchase orders for this quote request" />}
      {!permissionDenied && <InlineStatus error={loadError} />}
      {!permissionDenied && rfqError ? <InlineStatus error={rfqError} /> : null}
      {actionError && isPermissionError(actionError) && <PermissionNotice action="cannot update purchase orders" />}
      {actionError && !isPermissionError(actionError) && <InlineStatus error={actionError} />}

      {purchase && (
        <div className="flex flex-1 flex-col gap-8">
          <header>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold tracking-tight wrap-break-word text-neutral-900 sm:text-[28px]">
                  {purchase.title}
                </h1>
                {rfq ? (
                  <span
                    className={cn(
                      'mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
                      quoteStatusStyle[rfq.status] ?? quoteStatusStyle.preparing,
                    )}
                  >
                    {statusLabel(rfq.status)}
                  </span>
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                className={outlineButton}
                disabled={!rfq || exporting}
                onClick={() => void onExport()}
              >
                {exporting ? 'Exporting…' : 'Export comparison PDF'}
              </Button>
            </div>
            <QuotesStepper current={3} />
          </header>

          {!rfq && !rfqLoading && !rfqError && (
            <p className="text-sm text-gray-500">Start a quote request from this purchase first.</p>
          )}

          {rfq ? (
            <div className="flex flex-col gap-10">
              {unawardedLines.length > 0 ? (
                <div className="flex flex-col gap-3 rounded-xl bg-[#fff4c8] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <p className="text-sm text-neutral-800">
                    {unawardedSummary} {unawardedLines.length === 1 ? 'is' : 'are'} still to award. You can order what
                    is already awarded now.
                  </p>
                  <button
                    type="button"
                    className="shrink-0 text-sm font-medium text-neutral-900 underline"
                    onClick={() => navigate(awardPath)}
                  >
                    Back to Award
                  </button>
                </div>
              ) : null}

              <section className="flex flex-col gap-5">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-neutral-900">Ready to order</h2>
                  <p className="mt-1 max-w-3xl text-sm text-gray-500">
                    One order per winning vendor. A line split between vendors appears on each vendor&apos;s order with
                    its own quantity.
                  </p>
                </div>

                {vendorOrders.length === 0 ? (
                  <p className="text-sm text-gray-500">No awarded quantities yet. Award lines first.</p>
                ) : (
                  <div className="divide-y divide-gray-200 border-y border-gray-200">
                    {vendorOrders.map((card) => {
                      const created = Boolean(card.order)
                      return (
                        <div
                          key={card.vendor}
                          className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-neutral-900">{vendorName(card.vendor)}</p>
                            <div className="mt-2 space-y-1 text-sm text-gray-500">
                              {card.items.map((item) => (
                                <p key={`${card.vendor}-${item.description}`}>
                                  {item.description} - {formatQuantity(item.amount)} {item.unit} - {money(item.total)}
                                </p>
                              ))}
                            </div>
                            <p className="mt-3 text-sm font-semibold text-neutral-900">Total {money(card.total)}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3 self-start sm:pt-0.5">
                            <span className="text-sm text-gray-400">{created ? 'Created' : 'Not created'}</span>
                            {created ? (
                              <Button type="button" variant="outline" className={outlineButton} disabled>
                                PO ready
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="dark"
                                className="h-8 px-3.5 text-sm font-normal"
                                disabled={!canCreate}
                                onClick={() => setCreateVendor(card.vendor)}
                              >
                                Create PO
                              </Button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>

              {unawardedLines.length > 0 ? (
                <section className="flex flex-col gap-4">
                  <h2 className="text-base font-semibold text-neutral-900">Not awarded yet</h2>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                    <p className="text-sm text-gray-500">
                      {unawardedLines
                        .map((line) => `${line.description} - ${formatQuantity(line.remaining)} ${line.unit}`)
                        .join(', ')}
                      .
                    </p>
                    <button
                      type="button"
                      className="shrink-0 text-sm font-medium text-neutral-900 underline"
                      onClick={() => navigate(awardPath)}
                    >
                      Award
                    </button>
                  </div>
                </section>
              ) : null}

              <section className="flex flex-col gap-5">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-neutral-900">After an order is created</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Each purchase order continues on its own page, using forms like these.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {afterOrderCards.map((card) => (
                    <article
                      key={card.title}
                      className="rounded-xl border border-gray-200 bg-[#f3f4f6] px-5 py-6"
                    >
                      <p className="text-sm font-semibold text-neutral-900">{card.title}</p>
                      <p className="mt-1.5 text-sm text-gray-500">{card.description}</p>
                    </article>
                  ))}
                </div>
              </section>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 w-full rounded-lg px-4 text-sm font-normal sm:w-auto"
                  onClick={() => navigate(awardPath)}
                >
                  Back to Award
                </Button>
                <Button
                  type="button"
                  className="h-9 w-full rounded-lg border-0 bg-[#fde8e8] px-4 text-sm font-normal text-[#e11d48] hover:bg-[#f8d0d0] hover:text-[#e11d48] sm:w-auto"
                  disabled={Boolean(createVendor)}
                  onClick={() => setResetOpen(true)}
                >
                  Reset RFQ
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {rfq ? (
        <>
          <ConfirmDeleteDialog
            open={Boolean(createVendor)}
            onOpenChange={(open) => {
              if (!open) setCreateVendor('')
            }}
            title="Create purchase order?"
            description={`Create a purchase order for ${vendorName(createVendor)} with the awarded lines below. Each vendor with awarded items gets its own purchase order.`}
            permissionAction="cannot create this purchase order"
            confirmLabel="Create PO"
            pendingLabel="Creating…"
            confirmVariant="dark"
            contentClassName="max-w-lg gap-5"
            onConfirm={createPo}
            onDeleted={() => {
              setCreateVendor('')
              setActionError('')
            }}
          >
            <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
              {(createCard?.items ?? []).map((item) => (
                <div
                  key={`${createVendor}-${item.description}`}
                  className="flex flex-col gap-1 rounded-lg border border-gray-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <p className="min-w-0 text-sm text-neutral-800">
                    <span className="wrap-break-word">{item.description}</span>
                    <span className="text-gray-400"> · </span>
                    <span className="whitespace-nowrap">
                      {formatQuantity(item.amount)} {item.unit}
                    </span>
                  </p>
                  <p className="min-w-0 text-sm font-semibold text-neutral-900 sm:text-right">
                    <span className="wrap-break-word">{vendorName(createVendor)}</span>
                    <span className="text-neutral-900"> · </span>
                    <span className="whitespace-nowrap">{money(item.total)}</span>
                  </p>
                </div>
              ))}
              {createCard ? (
                <p className="px-1 text-sm font-semibold text-neutral-900">Total {money(createCard.total)}</p>
              ) : null}
            </div>
          </ConfirmDeleteDialog>
          <ConfirmDeleteDialog
            open={resetOpen}
            onOpenChange={setResetOpen}
            title="Reset quote request"
            description="Are you sure you want to reset this RFQ? Saved awards on this request will need to be recorded again."
            permissionAction="cannot reset this quote request"
            confirmLabel="Reset"
            pendingLabel="Resetting…"
            onConfirm={async () => {
              const saved = await requestQuoteRequestRevision(rfq.slug)
              await refresh(saved)
            }}
            onDeleted={() => setActionError('')}
          />
        </>
      ) : null}
    </PageShell>
  )
}

export default PurchaseOrderPage
