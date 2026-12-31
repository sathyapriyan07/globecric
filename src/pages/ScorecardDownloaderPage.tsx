import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Box, Container, Paper, Tab, Tabs, Typography } from '@mui/material';
import {
  Clock,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Settings,
} from '../components/ui/muiIcons';
import { DownloaderDashboardSection } from '../components/downloader/DownloaderDashboardSection';
import { DownloaderHistorySection } from '../components/downloader/DownloaderHistorySection';
import { DownloaderQueueSection } from '../components/downloader/DownloaderQueueSection';
import { DownloaderResultsSection } from '../components/downloader/DownloaderResultsSection';
import { DownloaderSettingsSection } from '../components/downloader/DownloaderSettingsSection';
import {
  detectUrls,
  downloadCsv,
  downloadCsvZip,
  downloadPerMatchXlsxZip,
  downloadXlsx,
  extractScorecardFromFile,
  extractScorecardFromUrl,
  fetchSources,
  loadHistory,
  loadSettings,
  loadStats,
  saveHistory,
  saveSettings,
  saveStats,
} from '../lib/downloaderApi';
import type {
  CsvDatasetKey,
  DownloaderSettings,
  DownloaderStats,
  ExtractedScorecard,
  HistoryEntry,
  QueueItem,
  SourceAdapterInfo,
} from '../types/downloader';

type SectionId = 'dashboard' | 'downloader' | 'results' | 'history' | 'settings';

export function ScorecardDownloaderPage() {
  const [section, setSection] = useState<SectionId>('dashboard');
  const [sources, setSources] = useState<SourceAdapterInfo[]>([]);
  const [settings, setSettings] = useState<DownloaderSettings>(() => loadSettings());
  const [stats, setStats] = useState<DownloaderStats>(() => loadStats());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const queueRef = useRef<QueueItem[]>(queue);
  queueRef.current = queue;

  useEffect(() => {
    fetchSources()
      .then(setSources)
      .catch(() => setSources([]));
  }, []);

  const updateSettings = useCallback((next: DownloaderSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const incrementStats = useCallback((delta: Partial<DownloaderStats>) => {
    setStats((prev) => {
      const next: DownloaderStats = {
        totalProcessed: prev.totalProcessed + (delta.totalProcessed ?? 0),
        successful: prev.successful + (delta.successful ?? 0),
        failed: prev.failed + (delta.failed ?? 0),
        totalDownloaded: prev.totalDownloaded + (delta.totalDownloaded ?? 0),
      };
      saveStats(next);
      return next;
    });
  }, []);

  const recordHistory = useCallback((scorecard: ExtractedScorecard) => {
    const entry: HistoryEntry = {
      id: `${scorecard.match.match_id}_${Date.now()}`,
      matchId: scorecard.match.match_id,
      title: scorecard.match.match_title || scorecard.match.match_id,
      source: scorecard.match.source_name,
      sourceUrl: scorecard.match.source_url,
      format: scorecard.match.match_format,
      matchDate: scorecard.match.match_date,
      validationStatus: scorecard.validation.status,
      inningsCount: scorecard.innings.length,
      processedAt: new Date().toISOString(),
      scorecard,
    };
    setHistory((prev) => {
      const deduped = prev.filter((item) => item.matchId !== scorecard.match.match_id);
      const next = [entry, ...deduped];
      saveHistory(next);
      return next;
    });
  }, []);

  const extractedScorecards = useMemo(() => {
    const byId = new Map<string, ExtractedScorecard>();
    for (const item of queue) {
      if (item.scorecard) {
        byId.set(item.scorecard.match.match_id, item.scorecard);
      }
    }
    return [...byId.values()];
  }, [queue]);

  const overallProgress = useMemo(() => {
    if (queue.length === 0) return 0;
    const sum = queue.reduce((acc, q) => acc + q.progress, 0);
    return Math.round(sum / queue.length);
  }, [queue]);

  const handleAddUrls = useCallback(async (rawUrls: string[]) => {
    setErrorBanner(null);
    const existingSet = new Set(
      queueRef.current.map((q) => q.url.trim().replace(/\/+$/, '').toLowerCase())
    );

    try {
      const detected = await detectUrls(rawUrls);
      const newItems: QueueItem[] = detected.map((d, idx) => {
        const key = (d.url || d.rawUrl).trim().replace(/\/+$/, '').toLowerCase();
        const isDup = d.duplicate || existingSet.has(key);
        existingSet.add(key);

        return {
          id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          url: d.url || d.rawUrl,
          source: d.source,
          sourceLabel: d.sourceLabel || 'Unknown',
          detectedMatch: null,
          status: d.valid && !isDup ? 'pending' : 'failed',
          progress: d.valid && !isDup ? 0 : 100,
          error: !d.valid
            ? d.error || 'Invalid URL'
            : isDup
            ? 'Skipped duplicate URL already in queue.'
            : null,
          isDuplicate: isDup,
        };
      });

      setQueue((prev) => [...prev, ...newItems]);
      setSection('downloader');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to detect URL sources');
    }
  }, []);

  const handleUploadScorecardFiles = useCallback(
    async (files: FileList) => {
      setErrorBanner(null);
      const list = Array.from(files);

      for (const file of list) {
        const tempId = `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const sourceLabel = file.name.toLowerCase().endsWith('.json')
          ? 'Cricsheet'
          : 'Generic HTML';

        setQueue((prev) => [
          ...prev,
          {
            id: tempId,
            url: `upload://${file.name}`,
            source: file.name.toLowerCase().endsWith('.json') ? 'cricsheet' : 'generic_html',
            sourceLabel,
            detectedMatch: file.name,
            status: 'processing',
            progress: 40,
            error: null,
            isDuplicate: false,
          },
        ]);

        try {
          const content = await file.text();
          const scorecard = await extractScorecardFromFile({
            filename: file.name,
            content,
          });
          const labelMap: Record<string, string> = {
            cricsheet: 'Cricsheet',
            espncricinfo: 'ESPNcricinfo',
            cricbuzz: 'Cricbuzz',
            generic_html: 'Generic HTML',
          };
          setQueue((prev) =>
            prev.map((q) =>
              q.id === tempId
                ? {
                    ...q,
                    source: scorecard.match.source_name,
                    sourceLabel: labelMap[scorecard.match.source_name] || q.sourceLabel,
                    detectedMatch: scorecard.match.match_title || file.name,
                    status: scorecard.validation.status === 'failed' ? 'failed' : 'completed',
                    progress: 100,
                    error:
                      scorecard.validation.status === 'failed'
                        ? scorecard.validation.warnings.join(' ') || 'Incomplete scorecard.'
                        : null,
                    scorecard,
                  }
                : q
            )
          );
          if (scorecard.validation.status !== 'failed') {
            recordHistory(scorecard);
            incrementStats({ totalProcessed: 1, successful: 1 });
            setSelectedMatchId((prev) => prev ?? scorecard.match.match_id);
          } else {
            incrementStats({ totalProcessed: 1, failed: 1 });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to parse uploaded file';
          setQueue((prev) =>
            prev.map((q) =>
              q.id === tempId
                ? { ...q, status: 'failed', progress: 100, error: msg }
                : q
            )
          );
          incrementStats({ totalProcessed: 1, failed: 1 });
        }
      }
      setSection('downloader');
    },
    [incrementStats, recordHistory]
  );

  const handleStartProcessing = useCallback(async () => {
    const pendingItems = queueRef.current.filter((q) => q.status === 'pending' && !q.isDuplicate);
    if (pendingItems.length === 0) return;

    setErrorBanner(null);
    setIsRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;

    let cursor = 0;
    const workerCount = Math.max(1, Math.min(settings.concurrency, pendingItems.length));

    const processNext = async () => {
      while (!controller.signal.aborted) {
        const myIndex = cursor++;
        if (myIndex >= pendingItems.length) return;
        const item = pendingItems[myIndex];

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'extracting', progress: 30, error: null } : q
          )
        );

        try {
          const scorecard = await extractScorecardFromUrl(item.url, controller.signal);
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: 'processing', progress: 80 } : q
            )
          );

          const isFailed = scorecard.validation.status === 'failed';
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    detectedMatch: scorecard.match.match_title || item.url,
                    status: isFailed ? 'failed' : 'completed',
                    progress: 100,
                    error: isFailed
                      ? scorecard.validation.warnings.join(' ') || 'No scorecard rows extracted.'
                      : null,
                    scorecard,
                  }
                : q
            )
          );

          if (!isFailed) {
            recordHistory(scorecard);
            incrementStats({ totalProcessed: 1, successful: 1 });
            setSelectedMatchId((prev) => prev ?? scorecard.match.match_id);
          } else {
            incrementStats({ totalProcessed: 1, failed: 1 });
          }
        } catch (err) {
          if (controller.signal.aborted) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? { ...q, status: 'pending', progress: 0, error: 'Cancelled by user.' }
                  : q
              )
            );
            return;
          }
          const msg = err instanceof Error ? err.message : 'Extraction failed';
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'failed', progress: 100, error: msg }
                : q
            )
          );
          incrementStats({ totalProcessed: 1, failed: 1 });
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => processNext()));
    abortRef.current = null;
    setIsRunning(false);
  }, [settings.concurrency, incrementStats, recordHistory]);

  const handleCancelProcessing = useCallback(() => {
    abortRef.current?.abort();
    setIsRunning(false);
  }, []);

  const handleRetryFailed = useCallback(() => {
    setQueue((prev) =>
      prev.map((q) =>
        q.status === 'failed' && !q.isDuplicate && !q.url.startsWith('upload://')
          ? { ...q, status: 'pending', progress: 0, error: null }
          : q
      )
    );
  }, []);

  const handleOpenHistoryItem = useCallback((entry: HistoryEntry) => {
    if (!entry.scorecard) return;
    const sc = entry.scorecard;
    setQueue((prev) => {
      const exists = prev.some((q) => q.scorecard?.match.match_id === sc.match.match_id);
      if (exists) return prev;
      return [
        ...prev,
        {
          id: `hist_${sc.match.match_id}`,
          url: sc.match.source_url,
          source: sc.match.source_name,
          sourceLabel: sc.match.source_name,
          detectedMatch: sc.match.match_title || sc.match.match_id,
          status: 'completed',
          progress: 100,
          error: null,
          isDuplicate: false,
          scorecard: sc,
        },
      ];
    });
    setSelectedMatchId(sc.match.match_id);
    setSection('results');
  }, []);

  const handleDownloadSingleXlsx = useCallback(
    async (sc: ExtractedScorecard) => {
      await downloadXlsx({
        scorecards: [sc],
        mode: 'single',
        filename: sc.match.match_title || sc.match.match_id,
      });
      incrementStats({ totalDownloaded: 1 });
    },
    [incrementStats]
  );

  const handleDownloadBulkXlsx = useCallback(
    async (mode: 'combined' | 'separate_sheets') => {
      await downloadXlsx({
        scorecards: extractedScorecards,
        mode,
        filename: `cricket_scorecards_${extractedScorecards.length}_matches`,
      });
      incrementStats({ totalDownloaded: extractedScorecards.length });
    },
    [extractedScorecards, incrementStats]
  );

  const handleDownloadPerMatchXlsxZip = useCallback(async () => {
    await downloadPerMatchXlsxZip(extractedScorecards);
    incrementStats({ totalDownloaded: extractedScorecards.length });
  }, [extractedScorecards, incrementStats]);

  const handleDownloadCsv = useCallback(
    async (dataset: CsvDatasetKey, single?: ExtractedScorecard) => {
      const target = single ? [single] : extractedScorecards;
      await downloadCsv(target, dataset, single ? `${single.match.match_id}_${dataset}` : dataset);
      incrementStats({ totalDownloaded: 1 });
    },
    [extractedScorecards, incrementStats]
  );

  const handleDownloadCsvZip = useCallback(
    async (single?: ExtractedScorecard) => {
      const target = single ? [single] : extractedScorecards;
      await downloadCsvZip(
        target,
        settings.csvDatasets,
        single ? `${single.match.match_id}_csv` : `cricket_scorecards_csv_${target.length}_matches`
      );
      incrementStats({ totalDownloaded: target.length });
    },
    [extractedScorecards, settings.csvDatasets, incrementStats]
  );

  const navItems: Array<{ id: SectionId; label: string; icon: typeof LayoutDashboard; count?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'downloader', label: 'Downloader', icon: Download, count: queue.length || undefined },
    {
      id: 'results',
      label: 'Results',
      icon: FileSpreadsheet,
      count: extractedScorecards.length || undefined,
    },
    { id: 'history', label: 'History', icon: Clock, count: history.length || undefined },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <Container component="main" maxWidth="xl" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box component="header">
        <Typography variant="overline" color="text.secondary">Scorecard tools</Typography>
        <Typography component="h1" variant="h4">Scorecard downloader</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.75 }}>Process scorecards and export match data</Typography>
      </Box>
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Tabs
          value={section}
          onChange={(_, value: SectionId) => setSection(value)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Downloader sections"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const label = item.count === undefined ? item.label : `${item.label} (${item.count})`;
            return <Tab key={item.id} value={item.id} label={label} icon={<Icon size={16} />} iconPosition="start" />;
          })}
        </Tabs>
      </Paper>
      <Box component="section" aria-label={`${section} workspace`} sx={{ minWidth: 0 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={section}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {section === 'dashboard' && (
                  <DownloaderDashboardSection
                    stats={stats}
                    history={history}
                    onGoToDownloader={() => setSection('downloader')}
                    onOpenHistoryItem={handleOpenHistoryItem}
                    onResetStats={() => {
                      const reset = {
                        totalProcessed: 0,
                        successful: 0,
                        failed: 0,
                        totalDownloaded: 0,
                      };
                      setStats(reset);
                      saveStats(reset);
                    }}
                  />
                )}

                {section === 'downloader' && (
                  <DownloaderQueueSection
                    queue={queue}
                    isRunning={isRunning}
                    concurrency={settings.concurrency}
                    overallProgress={overallProgress}
                    errorBanner={errorBanner}
                    onDismissError={() => setErrorBanner(null)}
                    onAddUrls={handleAddUrls}
                    onUploadScorecardFiles={handleUploadScorecardFiles}
                    onRemoveItem={(id) =>
                      setQueue((prev) => prev.filter((q) => q.id !== id))
                    }
                    onClearQueue={() => setQueue([])}
                    onStartProcessing={handleStartProcessing}
                    onCancelProcessing={handleCancelProcessing}
                    onRetryFailed={handleRetryFailed}
                    onOpenScorecard={(matchId) => {
                      setSelectedMatchId(matchId);
                      setSection('results');
                    }}
                  />
                )}

                {section === 'results' && (
                  <DownloaderResultsSection
                    scorecards={extractedScorecards}
                    selectedMatchId={selectedMatchId}
                    settings={settings}
                    onSelectMatch={setSelectedMatchId}
                    onDownloadSingleXlsx={handleDownloadSingleXlsx}
                    onDownloadBulkXlsx={handleDownloadBulkXlsx}
                    onDownloadPerMatchXlsxZip={handleDownloadPerMatchXlsxZip}
                    onDownloadCsv={handleDownloadCsv}
                    onDownloadCsvZip={handleDownloadCsvZip}
                    onGoToDownloader={() => setSection('downloader')}
                  />
                )}

                {section === 'history' && (
                  <DownloaderHistorySection
                    history={history}
                    onOpenItem={handleOpenHistoryItem}
                    onDownloadItemXlsx={async (entry) => {
                      if (entry.scorecard) await handleDownloadSingleXlsx(entry.scorecard);
                    }}
                    onDeleteItem={(id) => {
                      setHistory((prev) => {
                        const next = prev.filter((item) => item.id !== id);
                        saveHistory(next);
                        return next;
                      });
                    }}
                    onClearHistory={() => {
                      setHistory([]);
                      saveHistory([]);
                    }}
                  />
                )}

                {section === 'settings' && (
                  <DownloaderSettingsSection
                    settings={settings}
                    sources={sources}
                    onChange={updateSettings}
                  />
                )}
              </motion.div>
            </AnimatePresence>
      </Box>
    </Container>
  );
}
