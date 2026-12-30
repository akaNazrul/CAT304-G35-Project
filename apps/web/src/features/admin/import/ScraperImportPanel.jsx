import { useState } from 'react';
import { ArrowRight, CodeXml, Flag, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, ErrorState, Pill } from '../../../components/ui.jsx';
import { useApp } from '../../../contexts/AppContext.jsx';
import { triggerScrapePublicEvents } from '../../opportunities/opportunityService.js';
import '../../opportunities/opportunities.css';

const SOURCES = [
  {
    id: 'uninet',
    label: 'UniNET MY',
    url: 'https://uninet.my/events',
    description: 'Malaysian student developer hackathons, talks, and campus events.',
    Icon: CodeXml,
    tone: 'yellow',
  },
  {
    id: 'ctftime',
    label: 'CTFtime',
    url: 'https://ctftime.org/event/list/upcoming',
    description: 'Upcoming global online and on-site Capture-the-Flag competitions.',
    Icon: Flag,
    tone: 'coral',
  },
];

export function ScraperImportPanel({ onImportComplete }) {
  const { notify } = useApp();
  const [runningSource, setRunningSource] = useState(null);
  const [resultsBySource, setResultsBySource] = useState({});
  const [errorsBySource, setErrorsBySource] = useState({});

  const handleScrape = async (sourceId) => {
    setRunningSource(sourceId);
    setErrorsBySource((prev) => ({ ...prev, [sourceId]: '' }));
    try {
      const outcome = await triggerScrapePublicEvents(sourceId);
      setResultsBySource((prev) => ({ ...prev, [sourceId]: outcome }));
      notify(
        `Scraped ${sourceId}: ${outcome.created} draft(s) created, ${outcome.skipped} skipped.`,
        'success',
      );
      if (onImportComplete) {
        onImportComplete(outcome);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : `Failed to scrape ${sourceId}.`;
      setErrorsBySource((prev) => ({ ...prev, [sourceId]: message }));
      notify(message, 'error');
    } finally {
      setRunningSource(null);
    }
  };

  return (
    <Card className="import-card">
      <div className="scraper-source-box__header">
        <h2>
          <CodeXml size={20} aria-hidden="true" />
          Scrape public events
        </h2>
        <Pill tone="neutral">draft</Pill>
      </div>
      <p>
        Import upcoming listings into the draft queue. All scraped records require admin review before publishing.
      </p>

      <div className="scraper-source-list">
        {SOURCES.map((source) => {
          const Icon = source.Icon;
          const result = resultsBySource[source.id];
          const errorMessage = errorsBySource[source.id];
          const isRunning = runningSource === source.id;

          return (
            <div className="scraper-source-box" key={source.id}>
              <div className="scraper-source-box__header">
                <div className="scraper-source-box__meta">
                  <Pill tone={source.tone}>
                    <Icon size={13} aria-hidden="true" />
                    {source.label}
                  </Pill>
                </div>
                <Button
                  variant="primary"
                  loading={isRunning}
                  disabled={Boolean(runningSource) && !isRunning}
                  onClick={() => handleScrape(source.id)}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Run {source.label} scraper
                </Button>
              </div>
              <p>{source.description}</p>

              {result && (
                <div className="scraper-result-row" role="status">
                  <Pill tone="lime">Created: {result.created}</Pill>
                  <Pill tone="neutral">Skipped: {result.skipped}</Pill>
                </div>
              )}

              {errorMessage && (
                <ErrorState title={`${source.label} scrape failed`}>
                  {errorMessage}
                </ErrorState>
              )}
            </div>
          );
        })}
      </div>

      <Button as={Link} to="/admin/content" variant="secondary">
        Review drafts in Content <ArrowRight size={16} aria-hidden="true" />
      </Button>
    </Card>
  );
}
