import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Select, Skeleton } from '../../components/ui.jsx';
import { CategoryPill, CountdownBadge } from '../../components/domain.jsx';
import { PARTICIPATION_STATUSES } from '../../types/schema.ts';
import { useApp } from '../../contexts/AppContext.jsx';
import {
  fetchOpportunityById,
  getTrackedItemStatus,
  saveOpportunityToTracker,
} from './opportunityService.js';
import './opportunities.css';

export function OpportunityDetail() {
  const { id } = useParams();
  const { notify, role } = useApp();
  const [opportunity, setOpportunity] = useState(null);
  const [status, setStatus] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [participationStatus, setParticipationStatus] = useState('Saved');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setStatus('loading');
      setErrorMessage('');
      try {
        const record = await fetchOpportunityById(id);
        if (!active) return;
        if (!record) {
          setOpportunity(null);
          setStatus('empty');
          return;
        }
        setOpportunity(record);
        const existingStatus = await getTrackedItemStatus({ opportunityId: record.id });
        if (active && existingStatus) {
          setParticipationStatus(existingStatus);
        }
        setStatus('loaded');
      } catch (error) {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : 'Unable to load opportunity details.');
        setStatus('error');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleSave = async () => {
    if (!opportunity) return;
    if (role === 'Guest') {
      notify('Sign in to save this opportunity');
      return;
    }
    setSaving(true);
    try {
      await saveOpportunityToTracker({
        opportunity,
        participationStatus,
      });
      notify(`Saved as "${participationStatus}" in your tracker`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update tracker', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') {
    return (
      <div className="page-section">
        <Card className="skeleton-card">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </Card>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="page-section">
        <ErrorState title="Could not load opportunity">{errorMessage}</ErrorState>
      </div>
    );
  }

  if (status === 'empty' || !opportunity) {
    return (
      <div className="page-section">
        <EmptyState
          title="Opportunity not found"
          action={<Button as={Link} to="/opportunities" variant="primary">Back to directory</Button>}
        >
          This listing may have been archived or removed.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="page-section">
      <div className="page-heading">
        <div className="page-heading__copy">
          <span className="eyebrow">Opportunity details</span>
          <h1>{opportunity.title}</h1>
          <p>{opportunity.organizer}</p>
        </div>
        <CategoryPill category={opportunity.category} />
      </div>

      <div className="detail-layout">
        <article className="detail-reading reading-surface">
          <span className="eyebrow">{opportunity.domainTag}</span>
          <h2>What to know</h2>
          <p>{opportunity.description}</p>
          <h2>Who this is for</h2>
          <p>{opportunity.difficulty} participants interested in {opportunity.domainTag}.</p>
          <h2>Organizer</h2>
          <p>{opportunity.organizer}</p>
        </article>

        <aside className="detail-action">
          <span className="eyebrow">Deadline</span>
          <div>
            <CountdownBadge deadline={opportunity.deadline} />
          </div>
          <p>{opportunity.locationDetail} / {opportunity.locationType}</p>
          <p>{opportunity.costType} / {opportunity.difficulty}</p>

          <div className="detail-tracker-box">
            <Select
              label="Participation status"
              id="detail-tracker-status"
              value={participationStatus}
              onChange={(event) => setParticipationStatus(event.target.value)}
            >
              {PARTICIPATION_STATUSES.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </Select>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              Save to tracker
            </Button>
          </div>

          <a
            className="official-link"
            href={opportunity.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Official event page <ExternalLink size={16} aria-hidden="true" /> <ArrowRight size={16} aria-hidden="true" />
          </a>
        </aside>
      </div>
    </div>
  );
}
