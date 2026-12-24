'use client';

let pendingRequests = 0;
const listeners = new Set();

export function beginDataLoad() {
  pendingRequests += 1;
  listeners.forEach((listener) => listener());
}

export function endDataLoad() {
  pendingRequests = Math.max(0, pendingRequests - 1);
  listeners.forEach((listener) => listener());
}

export function subscribeToDataLoads(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasPendingDataLoads() {
  return pendingRequests > 0;
}
