/**
 * Memory Monitor & Heap Profiling Helper
 * Memantau pemakaian RAM fisik (RSS) dan V8 Heap untuk deteksi dini memory leak
 */
function getMemoryStats() {
  const usage = process.memoryUsage();
  return {
    rssMB: (usage.rss / 1024 / 1024).toFixed(2),
    heapUsedMB: (usage.heapUsed / 1024 / 1024).toFixed(2),
    heapTotalMB: (usage.heapTotal / 1024 / 1024).toFixed(2),
    externalMB: (usage.external / 1024 / 1024).toFixed(2),
    arrayBuffersMB: (usage.arrayBuffers / 1024 / 1024).toFixed(2),
  };
}

function startMemoryMonitor(intervalMinutes = 15) {
  const intervalMs = Math.max(1, intervalMinutes) * 60 * 1000;
  
  const timer = setInterval(() => {
    const stats = getMemoryStats();
    console.log(
      `📊 [MEMORY METRIC] RSS: ${stats.rssMB} MB | Heap: ${stats.heapUsedMB} MB / ${stats.heapTotalMB} MB | External: ${stats.externalMB} MB`
    );
  }, intervalMs);

  // Jangan tahan proses node jika shutdown
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = {
  getMemoryStats,
  startMemoryMonitor,
};
