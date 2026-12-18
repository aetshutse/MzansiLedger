import { useCallback, useEffect, useState } from 'react';
import { clientApi } from './api/client';
import { ClientManager } from './components/ClientManager';
import { InvoiceBuilder } from './components/InvoiceBuilder';
import type { ClientResponse } from './types/api';

type ActiveTab = 'invoices' | 'clients';

function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('invoices');
  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [loadingClients, setLoadingClients] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const refreshClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const data = await clientApi.getAll();
      setClients(data);
      setConnectionError(null);
    } catch {
      setConnectionError(
        'Cannot connect to the backend at http://localhost:8080. Ensure Spring Boot is running.'
      );
    } finally {
      setLoadingClients(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    clientApi
      .getAll()
      .then((data) => {
        if (active) {
          setClients(data);
          setConnectionError(null);
        }
      })
      .catch(() => {
        if (active) {
          setConnectionError(
            'Cannot connect to the backend at http://localhost:8080. Ensure Spring Boot is running.'
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoadingClients(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 antialiased">
      <header className="border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Mzansi<span className="text-emerald-600">Ledger</span>
            </h1>
            <p className="text-xs text-slate-500">
              South African SME Invoice, 15% SARS VAT & Cash-Flow Tracker (ZAR)
            </p>
          </div>

          <nav
            aria-label="Main navigation"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab('invoices')}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                activeTab === 'invoices'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Invoices & 15% VAT
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('clients')}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                activeTab === 'clients'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Clients ({clients.length})
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {connectionError && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{connectionError}</span>
            <button
              type="button"
              onClick={refreshClients}
              className="shrink-0 rounded-lg border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'invoices' ? (
          <InvoiceBuilder
            clients={clients}
            onSwitchToClients={() => setActiveTab('clients')}
          />
        ) : (
          <ClientManager
            clients={clients}
            loading={loadingClients}
            onClientsChanged={refreshClients}
          />
        )}
      </main>
    </div>
  );
}

export default App;
