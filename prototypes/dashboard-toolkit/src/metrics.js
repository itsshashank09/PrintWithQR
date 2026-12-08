const istDay = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const nonnegative = value => Number.isFinite(value) && value >= 0 ? value : null;

export function dashboardMetrics({ files, tools, summary = {}, now = Date.now(), localFiles = [] }) {
  const today = istDay(now);
  const recent = files.filter(file => {
    const timestamp = file.processedAt == null ? NaN : new Date(file.processedAt).getTime();
    return Number.isFinite(timestamp) && timestamp <= now && timestamp >= now - 86400000;
  });
  const todaysFiles = recent.filter(file => istDay(new Date(file.processedAt)) === today);
  const counts = new Map();
  for (const file of todaysFiles) counts.set(file.toolLabel, (counts.get(file.toolLabel) || 0) + 1);
  const mostUsed = [...counts].sort((a, b) => b[1] - a[1])[0];
  const security = nonnegative(summary.securityPercent);
  return {
    totalTools: tools.length,
    popularToday: nonnegative(summary.popularToday) ?? (files.length ? todaysFiles.length : null),
    popularTool: summary.popularTool || mostUsed?.[0] || 'No activity data yet',
    recentFileCount: nonnegative(summary.recentFileCount) == null ? recent.length : summary.recentFileCount + recent.filter(file => localFiles.includes(file)).length,
    securityPercent: security != null && security <= 100 ? security : null,
  };
}
