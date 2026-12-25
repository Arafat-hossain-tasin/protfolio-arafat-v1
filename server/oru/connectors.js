// Only these capabilities are available to future server-side integrations.
// OAuth clients and access tokens belong inside the adapter, never in status.
const catalog = [
  ['GitHub', 'source', 'Read selected repositories'],
  ['Web search', 'search', 'Public source lookup'],
  ...['Meta', 'Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'Google Ads', 'Email provider'].map(
    (service) => [service, 'metrics', 'Read authorized campaign metrics'],
  ),
  ['n8n', 'status', 'Read workflow status'],
];
export function connectors(adapters = new Map()) {
  return {
    status: () =>
      catalog.map(([service, operation, scope]) => ({
        service,
        scope,
        configured: typeof adapters.get(service)?.[operation] === 'function',
      })),
    async read(service, operation, query, signal) {
      const adapter = adapters.get(service);
      if (
        !catalog.some(([name, capability]) => name === service && operation === capability) ||
        typeof adapter?.[operation] !== 'function'
      )
        throw new Error('Integration unavailable');
      return adapter[operation](query, { signal });
    },
  };
}
export const registry = connectors();
