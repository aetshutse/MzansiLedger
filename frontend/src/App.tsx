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

  const refreshClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const data = await clientApi.getAll();
      setClients(data);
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
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Mzansi<span className="text-emerald-600">Ledger</span>
            </h1>
            <p className="text-xs text-slate-500">
              South African SME Invoice, 15% SARS VAT & Cash-Flow Tracker (ZAR)
            </p>
          </div>

          <nav className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('invoices')}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                activeTab === 'invoices'
                  ? 'bg-emerald-600 text-white shadow-sm'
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
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Clients ({clients.length})
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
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