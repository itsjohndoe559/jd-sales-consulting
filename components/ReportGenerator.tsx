'use client';

import { useEffect, useRef, useState } from 'react';
import { todayInBusinessTz, longDate, money } from '@/lib/format';
import { downloadElementAsPdf } from '@/lib/pdf';
import ReportView from './ReportView';
import { Button, EmptyState, Field, Notice, Panel, PanelHeader, SectionTitle, inputCls } from './admin/ui';
import type { DailyReport, DailyReportData } from '@/lib/types';

const EARLIEST_REPORT_DATE = '2026-09-08';

export default function ReportGenerator() {
  const [date, setDate] = useState(todayInBusinessTz());
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState<DailyReportData | null>(null);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const previewRef = useRef<HTMLDivElement>(null);
  const hiddenRef = useRef<HTMLDivElement>(null);
  const [hiddenData, setHiddenData] = useState<DailyReportData | null>(null);

  async function loadReports() {
    setLoadingList(true);
    try {
      const res = await fetch('/api/reports/list');
      const data = await res.json();
      if (res.ok) setReports(data.reports ?? []);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, []);

  async function generate() {
    setError('');
    if (date < EARLIEST_REPORT_DATE) {
      setError(`Report date must be on or after ${longDate(EARLIEST_REPORT_DATE)}.`);
      return;
    }
    setGenerating(true);
    const res = await fetch('/api/reports/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportDate: date }),
    });
    const data = await res.json();
    setGenerating(false);

    if (!res.ok) {
      setError(data.error ?? 'Could not generate that report.');
      return;
    }

    setCurrent(data.metrics);
    await loadReports();

    // Auto-download the PDF right after generating.
    setTimeout(() => {
      if (previewRef.current) {
        downloadElementAsPdf(previewRef.current, `jd-report-${date}.pdf`);
      }
    }, 50);
  }

  async function downloadSaved(report: DailyReport) {
    setDownloadingId(report.id);
    setHiddenData(report.json_data);
    // Let the hidden report render before capturing it.
    await new Promise((r) => setTimeout(r, 50));
    if (hiddenRef.current) {
      await downloadElementAsPdf(
        hiddenRef.current,
        `jd-report-${report.report_date}.pdf`
      );
    }
    setDownloadingId(null);
    setHiddenData(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel>
        <PanelHeader title="Daily snapshot" sub="Pick a day, generate, and the PDF downloads automatically" icon="calendar" />
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <Field label="Report date" className="sm:w-56">
            <input
              type="date"
              value={date}
              min={EARLIEST_REPORT_DATE}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputCls} h-10 py-0 [color-scheme:dark]`}
            />
          </Field>
          <Button
            variant="primary"
            icon={generating ? 'refresh' : 'file'}
            onClick={generate}
            disabled={generating}
            className="w-full sm:w-auto"
          >
            {generating ? 'Generating...' : 'Generate Report'}
          </Button>
        </div>
        {error && (
          <Notice tone="red" icon="xCircle" className="mt-4">
            {error}
          </Notice>
        )}
      </Panel>

      {current && (
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div ref={previewRef}>
            <ReportView data={current} />
          </div>
        </div>
      )}

      <section>
        <SectionTitle title="Saved reports" count={loadingList ? undefined : reports.length} />
        {loadingList ? (
          <div className="panel px-5 py-4 text-sm text-white/45">Loading...</div>
        ) : reports.length === 0 ? (
          <div className="panel">
            <EmptyState icon="receipt" title="No reports generated yet." />
          </div>
        ) : (
          <div className="panel overflow-hidden" style={{ padding: 0 }}>
            <div className="hidden md:grid grid-cols-[1fr_9rem_8rem_9rem] gap-4 px-5 py-3 text-xs font-medium text-white/40 border-b border-white/[0.06]">
              <span>Report date</span>
              <span className="text-right">Revenue</span>
              <span className="text-right">Transactions</span>
              <span />
            </div>
            {reports.map((r) => (
              <div
                key={r.id}
                className="px-5 py-3.5 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors grid grid-cols-[1fr_auto] md:grid-cols-[1fr_9rem_8rem_9rem] gap-x-4 gap-y-1 items-center"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{longDate(r.report_date)}</div>
                  <div className="md:hidden text-xs text-white/45 tabular mt-0.5">
                    {money(r.json_data.dailyRevenue)} revenue ·{' '}
                    {r.json_data.transactionCount} transactions
                  </div>
                </div>
                <span className="hidden md:block text-right font-semibold tabular">
                  {money(r.json_data.dailyRevenue)}
                </span>
                <span className="hidden md:block text-right text-sm text-white/60 tabular">
                  {r.json_data.transactionCount}
                </span>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="download"
                    onClick={() => downloadSaved(r)}
                    disabled={downloadingId === r.id}
                    className="h-9"
                  >
                    {downloadingId === r.id ? 'Preparing...' : 'Download PDF'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Off-screen render target used to build PDFs for saved reports */}
      {hiddenData && (
        <div className="fixed -left-[9999px] top-0" ref={hiddenRef}>
          <ReportView data={hiddenData} />
        </div>
      )}
    </div>
  );
}
