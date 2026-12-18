import axios from 'axios';
import { useState, type SyntheticEvent } from 'react';
import { clientApi } from '../api/client';
import type { ApiErrorResponse, ClientRequest, ClientResponse } from '../types/api';

interface ClientManagerProps {
  clients: ClientResponse[];
  loading: boolean;
  onClientsChanged: () => Promise<void>;
}

const emptyForm: ClientRequest = {
  name: '',
  email: '',
  phone: '',
  address: '',
  vatNumber: '',
};

function extractError(err: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(err) && err.response?.data) {
    const { message, errors } = err.response.data;
    const fieldMessages = errors ? Object.values(errors) : [];
    return fieldMessages.length > 0 ? `${message}: ${fieldMessages.join(', ')}` : message;
  }
  return 'Could not reach backend at http://localhost:8080. Make sure Spring Boot is running.';
}

export function ClientManager({ clients, loading, onClientsChanged }: ClientManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ClientRequest>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startEdit = (client: ClientResponse) => {
    setEditingId(client.id);
    setForm({
      name: client.name,
      email: client.email ?? '',
      phone: client.phone ?? '',
      address: client.address ?? '',
      vatNumber: client.vatNumber ?? '',
    });
    setError(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
  };

  const handleSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingId) {
        await clientApi.update(editingId, form);
      } else {
        await clientApi.create(form);
      }
      resetForm();
      await onClientsChanged();
    } catch (err) {
      setError(extractError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (client: ClientResponse) => {
    if (!window.confirm(`Delete client "${client.name}"?`)) {
      return;
    }
    setError(null);
    setDeletingId(client.id);
    try {
      await clientApi.remove(client.id);
      if (editingId === client.id) {
        resetForm();
      }
      await onClientsChanged();
    } catch (err) {
      setError(extractError(err));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          {editingId ? 'Edit Client' : 'Add New Client'}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Store South African SME client & VAT registration details.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="client-name" className="block text-sm font-medium text-slate-700">
              Business / Client Name *
            </label>
            <input
              id="client-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ubuntu Coffee Roasters (Pty) Ltd"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="client-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="client-email"
              type="email"
              value={form.email ?? ''}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="accounts@ubuntucoffee.co.za"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="client-phone" className="block text-sm font-medium text-slate-700">
                Phone
              </label>
              <input
                id="client-phone"
                type="tel"
                value={form.phone ?? ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+27 21 555 0199"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="client-vat" className="block text-sm font-medium text-slate-700">
                SARS VAT Number
              </label>
              <input
                id="client-vat"
                type="text"
                value={form.vatNumber ?? ''}
                onChange={(e) => setForm({ ...form, vatNumber: e.target.value })}
                placeholder="4123456789"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="client-address" className="block text-sm font-medium text-slate-700">
              Billing Address
            </label>
            <textarea
              id="client-address"
              rows={2}
              value={form.address ?? ''}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="14 Kloof Street, Gardens, Cape Town, 8001"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingId ? 'Update Client' : 'Save Client'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Clients ({clients.length})</h2>
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-slate-500">Loading clients...</p>
        ) : clients.length === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No clients yet. Add your first client on the left to start creating ZAR tax invoices.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-3 pr-4">Client</th>
                  <th className="pb-3 pr-4">Contact</th>
                  <th className="pb-3 pr-4 whitespace-nowrap">VAT No.</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => {
                  const isEditing = editingId === client.id;
                  return (
                    <tr
                      key={client.id}
                      className={`transition ${
                        isEditing ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-slate-900">{client.name}</div>
                        {client.address && (
                          <div className="mt-0.5 text-xs text-slate-500">{client.address}</div>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-600">
                        <div>{client.email || '—'}</div>
                        {client.phone && (
                          <div className="mt-0.5 text-xs text-slate-500">{client.phone}</div>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs whitespace-nowrap text-slate-600">
                        {client.vatNumber || '—'}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(client)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === client.id}
                            onClick={() => handleDelete(client)}
                            className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                          >
                            {deletingId === client.id ? '...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
