import { ArrowRight, Bookmark, Clock3, CodeXml, Flag, Gift, BriefcaseBusiness, Mic, BadgeCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCountdown } from '../lib/countdown.ts';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { saveOpportunityToTracker } from '../lib/firebase/trackerService.ts';
import { placeholderSaveAction } from '../lib/placeholders/placeholderActions.js';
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
  Internship: BriefcaseBusiness,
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

export async function saveOpportunityWithFallback({ user, role, opportunity, notify }) {
  if (user && isFirebaseConfigured()) {
    try {
      await saveOpportunityToTracker(user.uid, opportunity);
      notify('Saved to your tracker', 'success');
    } catch {
      notify('Could not save this opportunity. Try again.', 'error');
    }
    return;
  }

  await placeholderSaveAction('save-to-tracker', { opportunityId: opportunity.id });
  notify(role === 'Guest' ? 'Sign in to save this opportunity' : 'Saved to your sample tracker');
}

export function OpportunityCard({ opportunity, compact = false }) {
  const { notify, role, user } = useApp();
  const handleSave = () => saveOpportunityWithFallback({ user, role, opportunity, notify });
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
        <button className="icon-button" type="button" aria-label={`Save ${opportunity.title}`} onClick={handleSave}><Bookmark size={18} aria-hidden="true" /></button>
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
