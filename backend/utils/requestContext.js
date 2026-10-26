import { AsyncLocalStorage } from 'node:async_hooks';

// Carries {operatorId, sellerId} through a request so AuditLog entries
// written by existing code can record which operator acted.
export const requestContext = new AsyncLocalStorage();
export const getRequestContext = () => requestContext.getStore() || null;
