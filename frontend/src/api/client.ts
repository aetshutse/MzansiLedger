import axios from 'axios';
import type {
  ClientRequest,
  ClientResponse,
  InvoiceRequest,
  InvoiceResponse,
  InvoiceStatus,
} from '../types/api';

export const api = axios.create({
  baseURL: 'http://localhost:8080/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const clientApi = {
  getAll: async (): Promise<ClientResponse[]> => {
    const { data } = await api.get<ClientResponse[]>('/clients');
    return data;
  },
  create: async (payload: ClientRequest): Promise<ClientResponse> => {
    const { data } = await api.post<ClientResponse>('/clients', payload);
    return data;
  },
  update: async (id: string, payload: ClientRequest): Promise<ClientResponse> => {
    const { data } = await api.put<ClientResponse>(`/clients/${id}`, payload);
    return data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/clients/${id}`);
  },
};

export const invoiceApi = {
  getAll: async (): Promise<InvoiceResponse[]> => {
    const { data } = await api.get<InvoiceResponse[]>('/invoices');
    return data;
  },
  getById: async (id: string): Promise<InvoiceResponse> => {
    const { data } = await api.get<InvoiceResponse>(`/invoices/${id}`);
    return data;
  },
  create: async (payload: InvoiceRequest): Promise<InvoiceResponse> => {
    const { data } = await api.post<InvoiceResponse>('/invoices', payload);
    return data;
  },
  update: async (id: string, payload: InvoiceRequest): Promise<InvoiceResponse> => {
    const { data } = await api.put<InvoiceResponse>(`/invoices/${id}`, payload);
    return data;
  },
  updateStatus: async (id: string, status: InvoiceStatus): Promise<InvoiceResponse> => {
    const { data } = await api.patch<InvoiceResponse>(`/invoices/${id}/status`, { status });
    return data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/invoices/${id}`);
  },
};