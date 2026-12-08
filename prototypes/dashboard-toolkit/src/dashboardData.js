// No activity, identity, or security metrics are invented for the preview.
// Callers can replace any field through Dashboard's data prop.
export function createDashboardData() {
  return {
    brand: 'PrintWithQR',
    user: { displayName: '' },
    summary: {},
    recentFiles: [],
    settings: { displayName: '', compact: false, notifications: true },
  };
}
