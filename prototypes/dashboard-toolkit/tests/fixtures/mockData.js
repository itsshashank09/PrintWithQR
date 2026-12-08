// Replace this fixture at the app boundary with your API response.
// Illustrative display values, not live usage or security measurements.
export function createMockDashboard(now = Date.now()) {
  return {
    brand: 'Print With Qr', user: { displayName: 'Shashank' },
    summary: { totalTools: 28, popularToday: 1240, recentFileCount: 12, securityPercent: 100, popularTool: 'PDF to Word (DOCX)' },
    recentFiles: [
      { id: 'demo-invoice', name: 'invoice.pdf', toolId: 'compress', toolLabel: 'Compress PDF', bytes: 2400000, processedAt: now - 120000, status: 'Completed', icon: 'pdf', tone: 'red' },
      { id: 'demo-report', name: 'report.docx', toolId: 'pdf-word', toolLabel: 'PDF to Word', bytes: 1100000, processedAt: now - 1080000, status: 'Completed', icon: 'document', tone: 'blue' },
      { id: 'demo-photos', name: 'photos.pdf', toolId: 'image-pdf', toolLabel: 'Image to PDF', bytes: 3800000, processedAt: now - 3600000, status: 'Completed', icon: 'image', tone: 'green' },
    ],
    settings: { displayName: 'Shashank', compact: false, notifications: true },
  };
}
