import axios from 'axios';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { invoiceApi } from '../api/client';
import type {
  ApiErrorResponse,
  ClientResponse,
  InvoiceResponse,
  InvoiceStatus,
  LineItemRequest,
} from '../types/api';

interface InvoiceBuilderProps {
  clients: ClientResponse[];
  onSwitchToClients: () => void;
}

interface DraftLineItem {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
  vatApplicable: boolean;
}

const STATUS_BADGE: Record<InvoiceStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-300',
  SENT: 'bg-sky-50 text-sky-700 border-sky-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
};

const ALL_STATUSES: InvoiceStatus[] = ['DRAFT', 'SENT', 'PAID', 'OVERDUE'];

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

const parseAmount = (raw: string): number => {
  if (!raw.trim()) {
    return 0;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const formatZAR = (amount: number): string =>
  `R ${Number(amount).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const toLocalISODate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const todayISO = (): string => toLocalISODate(new Date());

const plusDaysISO = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toLocalISODate(date);
};

function extractError(err: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(err) && err.response?.data) {
    const { message, errors } = err.response.data;
    const fieldMessages = errors ? Object.values(errors) : [];
    return fieldMessages.length > 0 ? `${message}: ${fieldMessages.join(', ')}` : message;
  }
  return 'Request failed. Verify the Spring Boot backend is running on port 8080.';
}

export function InvoiceBuilder({ clients, onSwitchToClients }: InvoiceBuilderProps) {
  const nextLineKey = useRef(2);

  const [invoices, setInvoices] = useState<InvoiceResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [clientId, setClientId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(plusDaysISO(30));
  const [status, setStatus] = useState<InvoiceStatus>('DRAFT');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([
    { key: 1, description: '', quantity: '1', unitPrice: '', vatApplicable: true },
  ]);

  const effectiveClientId = clientId || (clients[0]?.id ?? '');

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const data = await invoiceApi.getAll();
      setInvoices(data);
    } catch (err) {
      setError(extractError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    invoiceApi
      .getAll()
      .then((data) => {
        if (active) {
          setInvoices(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(extractError(err));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const updateLineItem = <K extends keyof Omit<DraftLineItem, 'key'>>(
    key: number,
    field: K,
    value: DraftLineItem[K]
  ) => {
    setLineItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, [field]: value } : item))
    );
  };

  const addLineItem = () => {
    const key = nextLineKey.current++;
    setLineItems((prev) => [
      ...prev,
      { key, description: '', quantity: '1', unitPrice: '', vatApplicable: true },
    ]);
  };

  const removeLineItem = (key: number) => {
    setLineItems((prev) => prev.filter((item) => item.key !== key));
  };

  const previewSubtotal = round2(
    lineItems.reduce(
      (sum, item) => sum + round2(parseAmount(item.quantity) * parseAmount(item.unitPrice)),
      0
    )
  );
  const previewTaxable = round2(
    lineItems
      .filter((item) => item.vatApplicable)
      .reduce(
        (sum, item) => sum + round2(parseAmount(item.quantity) * parseAmount(item.unitPrice)),
        0
      )
  );
  const previewVat = round2(previewTaxable * 0.15);
  const previewTotal = round2(previewSubtotal + previewVat);

  const handleCreateInvoice = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!effectiveClientId) {
      setError('Please create and select a client first.');
      return;
    }

    const payloadItems: LineItemRequest[] = lineItems.map((item) => ({
      description: item.description.trim(),
      quantity: parseAmount(item.quantity),
      unitPrice: parseAmount(item.unitPrice),
      vatApplicable: item.vatApplicable,
    }));

    setSubmitting(true);
    setError(null);
    try {
      await invoiceApi.create({
        clientId: effectiveClientId,
        invoiceNumber: invoiceNumber.trim() || null,
        issueDate,
        dueDate,
        status,
        notes: notes.trim() || null,
        lineItems: payloadItems,
      });

      setInvoiceNumber('');
      setNotes('');
      setStatus('DRAFT');
      const freshKey = nextLineKey.current++;
      setLineItems([
        { key: freshKey, description: '', quantity: '1', unitPrice: '', vatApplicable: true },
      ]);
      await loadInvoices();
    } catch (err) {
      setError(extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: InvoiceStatus) => {
    setError(null);
    try {
      await invoiceApi.updateStatus(id, nextStatus);
      await loadInvoices();
    } catch (err) {
      setError(extractError(err));
    }
  };

  const handleDelete = async (inv: InvoiceResponse) => {
    if (!window.confirm(`Delete invoice ${inv.invoiceNumber} (${inv.clientName})?`)) {
      return;
    }
    setError(null);
    try {
      await invoiceApi.remove(inv.id);
      await loadInvoices();
    } catch (err) {
      setError(extractError(err));
    }
  };

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Create ZAR Tax Invoice</h2>
            <p className="text-sm text-slate-500">
              Live preview below — final 15% VAT is verified server-side with Java BigDecimal.
            </p>
          </div>
          {clients.length === 0 && (
            <button
              type="button"
              onClick={onSwitchToClients}
              className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-200"
            >
              + Add a Client First
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleCreateInvoice} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label htmlFor="invoice-client" className="block text-sm font-medium text-slate-700">
                Client *
              </label>
              <select
                id="invoice-client"
                required
                value={effectiveClientId}
                onChange={(e) => setClientId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              >
                {clients.length === 0 ? (
                  <option value="">No clients available</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="invoice-number" className="block text-sm font-medium text-slate-700">
                Invoice No.
              </label>
              <input
                id="invoice-number"
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Auto (INV-0001)"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="invoice-issue" className="block text-sm font-medium text-slate-700">
                Issue Date *
              </label>
              <input
                id="invoice-issue"
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="invoice-due" className="block text-sm font-medium text-slate-700">
                Due Date *
              </label>
              <input
                id="invoice-due"
                type="date"
                required
                min={issueDate}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">Line Items</span>
              <button
                type="button"
                onClick={addLineItem}
                className="rounded-lg border border-emerald-600 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
              >
                + Add Line Item
              </button>
            </div>

            <div className="hidden grid-cols-12 gap-3 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid">
              <div className="col-span-4">Description</div>
              <div className="col-span-2">Quantity</div>
              <div className="col-span-2">Unit Price (ZAR)</div>
              <div className="col-span-4 flex justify-between">
                <span>Tax</span>
                <span>Line Total</span>
              </div>
            </div>

            {lineItems.map((item) => {
              const lineTotal = round2(parseAmount(item.quantity) * parseAmount(item.unitPrice));
              return (
                <div
                  key={item.key}
                  className="grid grid-cols-1 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-medium text-slate-600 sm:hidden">
                      Description
                    </label>
                    <input
                      type="text"
                      required
                      aria-label="Line item description"
                      placeholder="Service or product description"
                      value={item.description}
                      onChange={(e) => updateLineItem(item.key, 'description', e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 sm:hidden">
                      Quantity
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      aria-label="Quantity"
                      placeholder="1"
                      value={item.quantity}
                      onChange={(e) => updateLineItem(item.key, 'quantity', e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 sm:hidden">
                      Unit Price (ZAR)
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs font-semibold text-slate-400">
                        R
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        aria-label="Unit price in ZAR"
                        placeholder="0.00"
                        value={item.unitPrice}
                        onChange={(e) => updateLineItem(item.key, 'unitPrice', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-7 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:col-span-4">
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-medium whitespace-nowrap text-slate-700 select-none">
                      <input
                        type="checkbox"
                        checked={item.vatApplicable}
                        onChange={(e) =>
                          updateLineItem(item.key, 'vatApplicable', e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                      />
                      15% VAT
                    </label>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold whitespace-nowrap text-slate-800">
                        {formatZAR(lineTotal)}
                      </span>

                      {lineItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLineItem(item.key)}
                          className="rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-rose-600 transition hover:bg-rose-50"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-5 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="invoice-status"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Initial Status
                  </label>
                  <select
                    id="invoice-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                  >
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="invoice-notes" className="block text-sm font-medium text-slate-700">
                  Payment Notes
                </label>
                <textarea
                  id="invoice-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="EFT payable within 30 days."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono whitespace-nowrap">{formatZAR(previewSubtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>15% SARS VAT</span>
                  <span className="font-mono whitespace-nowrap">{formatZAR(previewVat)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
                  <span>Total (ZAR)</span>
                  <span className="font-mono whitespace-nowrap text-emerald-700">
                    {formatZAR(previewTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || clients.length === 0}
                className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Creating Invoice...' : 'Create Invoice'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Invoices ({invoices.length})</h2>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading invoices...</p>
        ) : invoices.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No invoices yet. Create your first invoice above!
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-3 pr-4 whitespace-nowrap">Invoice #</th>
                  <th className="pb-3 pr-4">Client</th>
                  <th className="pb-3 pr-4">Dates</th>
                  <th className="pb-3 pr-4 text-right whitespace-nowrap">Subtotal</th>
                  <th className="pb-3 pr-4 text-right whitespace-nowrap">15% VAT</th>
                  <th className="pb-3 pr-4 text-right whitespace-nowrap">Total</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="transition hover:bg-slate-50">
                    <td className="py-3.5 pr-4 font-mono font-semibold whitespace-nowrap text-slate-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3.5 pr-4 font-medium text-slate-800">{inv.clientName}</td>
                    <td className="py-3.5 pr-4 text-xs whitespace-nowrap text-slate-500">
                      <div>Issued: {inv.issueDate}</div>
                      <div>Due: {inv.dueDate}</div>
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono whitespace-nowrap text-slate-600">
                      {formatZAR(inv.subtotal)}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono whitespace-nowrap text-slate-600">
                      {formatZAR(inv.vatAmount)}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                      {formatZAR(inv.totalAmount)}
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[inv.status]}`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <select
                          aria-label={`Update status for ${inv.invoiceNumber}`}
                          value={inv.status}
                          onChange={(e) =>
                            handleStatusChange(inv.id, e.target.value as InvoiceStatus)
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-emerald-600 focus:outline-none"
                        >
                          {ALL_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleDelete(inv)}
                          className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
