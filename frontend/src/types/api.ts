export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE';

export interface ClientRequest {
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  vatNumber?: string | null;
}

export interface ClientResponse {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  vatNumber: string | null;
  createdAt: string;
}

export interface LineItemRequest {
  description: string;
  quantity: number;
  unitPrice: number;
  vatApplicable: boolean;
}

export interface LineItemResponse {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  vatApplicable: boolean;
  lineTotal: number;
}

export interface InvoiceRequest {
  clientId: string;
  invoiceNumber?: string | null;
  issueDate: string;
  dueDate: string;
  status?: InvoiceStatus;
  notes?: string | null;
  lineItems: LineItemRequest[];
}

export interface InvoiceResponse {
  id: string;
  clientId: string;
  clientName: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  notes: string | null;
  lineItems: LineItemResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface StatusUpdateRequest {
  status: InvoiceStatus;
}

export interface ApiErrorResponse {
  status: number;
  message: string;
  timestamp: string;
  errors: Record<string, string>;
}