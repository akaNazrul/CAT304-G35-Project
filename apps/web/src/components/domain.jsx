import { useEffect, useState } from 'react';
import { ArrowRight, BadgeCheck, Bookmark, Briefcase, Clock3, CodeXml, Flag, Gift, Mic } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCountdown } from '../lib/countdown.ts';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { saveOpportunityToTracker as saveOpportunityToTrackerLegacy } from '../lib/firebase/trackerService.ts';
import { placeholderSaveAction } from '../lib/placeholders/placeholderActions.js';
import {
  getTrackedItemStatus,
  removeOpportunityFromTracker,
  saveOpportunityToTracker,
} from '../features/opportunities/opportunityService.js';
import { Button, Pill } from './ui.jsx';
import { useApp } from '../contexts/AppContext.jsx';

const categoryTone = {
  Internship: 'cobalt',
  Hackathon: 'yellow',
  CTF: 'coral',
  Conference: 'teal',
  Certification: 'violet',
};

const categoryIcons = {
  Internship: Briefcase,
  Hackathon: CodeXml,
  CTF: Flag,
  Conference: Mic,
  Certification: BadgeCheck,
};

export function CategoryPill({ category }) {
  const Icon = categoryIcons[category] || Gift;
  return <Pill tone={categoryTone[category] || 'neutral'}><Icon size={13} aria-hidden="true" />{category}</Pill>;
}

export function CountdownBadge({ deadline }) {
  const countdown = getCountdown(deadline);
  if (countdown.expired) return <Pill tone="coral">Expired</Pill>;
  return <Pill tone={countdown.urgent ? 'coral' : 'neutral'}><Clock3 size={13} aria-hidden="true" />{countdown.label}</Pill>;
}

/** Saves an opportunity to the real tracker when signed in, and falls back to preview mode otherwise. */
export async function saveOpportunityWithFallback({ user, role, opportunity, notify }) {
  if (user && isFirebaseConfigured()) {
    try {
      await saveOpportunityToTrackerLegacy(user.uid, opportunity);
      notify('Saved to your tracker', 'success');
    } catch {
      notify('Could not save this opportunity. Try again.', 'error');
    }
    return;
  }

  await placeholderSaveAction('save-to-tracker', { opportunityId: opportunity.id });
  notify(role === 'Guest' ? 'Sign in to save this opportunity' : 'Saved to your sample tracker');
}

export function OpportunityCard({ opportunity, compact = false, isSaved, onSaved }) {
  const { notify, role } = useApp();
  const [saved, setSaved] = useState(Boolean(isSaved));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isSaved !== undefined) {
      setSaved(Boolean(isSaved));
      return undefined;
    }

    let active = true;
    if (role === 'Guest') {
      setSaved(false);
      return () => {
        active = false;
      };
    }

    getTrackedItemStatus({ opportunityId: opportunity.id })
      .then((status) => {
        if (active) {
          setSaved(Boolean(status && status !== 'Not interested'));
        }
      })
      .catch(() => {
        if (active) setSaved(false);
      });

    return () => {
      active = false;
    };
  }, [isSaved, opportunity.id, role]);

  const handleSave = async () => {
    if (role === 'Guest') {
      notify('Sign in to save this opportunity');
      return;
    }
    setSaving(true);
    try {
      if (saved) {
        await removeOpportunityFromTracker({ opportunityId: opportunity.id });
        setSaved(false);
        notify(`Removed "${opportunity.title}" from your tracker`);
        if (onSaved) onSaved(opportunity, false);
      } else {
        await saveOpportunityToTracker({
          opportunity,
          participationStatus: 'Saved',
        });
        setSaved(true);
        notify(`Saved "${opportunity.title}" to your tracker`, 'success');
        if (onSaved) onSaved(opportunity, true);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update tracker', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className={`opportunity-card ${compact ? 'opportunity-card--compact' : ''}`}>
      <div className="opportunity-card__badges">
        <CategoryPill category={opportunity.category} />
        <CountdownBadge deadline={opportunity.deadline} />
      </div>
      <h3><Link to={`/opportunities/${opportunity.id}`}>{opportunity.title}</Link></h3>
      <p className="opportunity-card__organizer">{opportunity.organizer}</p>
      <div className="opportunity-card__meta">
        <span>{opportunity.locationDetail} / {opportunity.locationType}</span>
        <span>{opportunity.costType} / {opportunity.difficulty}</span>
      </div>
      <div className="opportunity-card__actions">
        <Button as={Link} to={`/opportunities/${opportunity.id}`} variant="secondary">View details <ArrowRight size={16} aria-hidden="true" /></Button>
        <button
          className={`icon-button ${saved ? 'opportunity-card__bookmark--saved' : ''}`.trim()}
          type="button"
          aria-label={saved ? `Unsave ${opportunity.title}` : `Save ${opportunity.title}`}
          aria-pressed={saved}
          disabled={saving}
          onClick={handleSave}
        >
          <Bookmark size={18} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export function StatTile({ label, value, tone = 'neutral', detail }) {
  return (
    <div className={`stat-tile stat-tile--${tone}`}>
      <span className="eyebrow">{label}</span>
      <strong>{value}</strong>
      {detail && <span className="stat-tile__detail">{detail}</span>}
    </div>
  );
}
