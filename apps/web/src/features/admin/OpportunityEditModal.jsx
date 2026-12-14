import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button, ErrorState, Input, Select } from '../../components/ui.jsx';
import { OPPORTUNITY_CATEGORIES } from '../../types/schema.ts';

const DOMAIN_OPTIONS = ['Web', 'AI', 'Cybersecurity', 'Data', 'Cloud'];
const LOCATION_TYPES = ['On-Site', 'Hybrid', 'Remote'];
const COST_TYPES = ['Free', 'Paid'];
const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];

function formatDateInputValue(timestamp) {
  const seconds = timestamp?.seconds;
  if (typeof seconds !== 'number') {
    return new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  }
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

export function OpportunityEditModal({ item, onClose, onSave, onSaveAndPublish }) {
  const [form, setForm] = useState(() => ({
    title: item?.title || '',
    organizer: item?.organizer || '',
    category: item?.category || 'Hackathon',
    domainTag: item?.domainTag || 'Web',
    locationType: item?.locationType || 'On-Site',
    locationDetail: item?.locationDetail || '',
    costType: item?.costType || 'Free',
    difficulty: item?.difficulty || 'Beginner',
    deadline: formatDateInputValue(item?.deadline),
    externalUrl: item?.externalUrl || '',
    description: item?.description || '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!item) return null;

  const updateField = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleSubmit = async (publishAfterSave = false) => {
    setError('');
    setSaving(true);
    try {
      if (publishAfterSave && onSaveAndPublish) {
        await onSaveAndPublish(item.id, form);
      } else {
        await onSave(item.id, form);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" role="presentation">
      <div
        className="admin-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-opportunity-title"
      >
        <header className="admin-modal__header">
          <h2 id="edit-opportunity-title">Edit opportunity</h2>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            <X size={16} aria-hidden="true" />
            Close
          </Button>
        </header>

        <form
          className="admin-modal__body"
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit(false);
          }}
        >
          {error && <ErrorState title="Validation error">{error}</ErrorState>}

          <div className="form-grid">
            <Input
              label="Title"
              name="edit-title"
              value={form.title}
              onChange={updateField('title')}
              required
            />
            <Input
              label="Organizer"
              name="edit-organizer"
              value={form.organizer}
              onChange={updateField('organizer')}
              required
            />
            <Select
              label="Category"
              name="edit-category"
              value={form.category}
              onChange={updateField('category')}
            >
              {OPPORTUNITY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
            <Select
              label="Domain tag"
              name="edit-domain"
              value={form.domainTag}
              onChange={updateField('domainTag')}
            >
              {DOMAIN_OPTIONS.map((domain) => (
                <option key={domain} value={domain}>
                  {domain}
                </option>
              ))}
            </Select>
            <Select
              label="Location type"
              name="edit-location-type"
              value={form.locationType}
              onChange={updateField('locationType')}
            >
              {LOCATION_TYPES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </Select>
            <Input
              label="Location detail"
              name="edit-location-detail"
              value={form.locationDetail}
              onChange={updateField('locationDetail')}
              required
            />
            <Select
              label="Cost type"
              name="edit-cost"
              value={form.costType}
              onChange={updateField('costType')}
            >
              {COST_TYPES.map((cost) => (
                <option key={cost} value={cost}>
                  {cost}
                </option>
              ))}
            </Select>
            <Select
              label="Difficulty"
              name="edit-difficulty"
              value={form.difficulty}
              onChange={updateField('difficulty')}
            >
              {DIFFICULTIES.map((diff) => (
                <option key={diff} value={diff}>
                  {diff}
                </option>
              ))}
            </Select>
            <Input
              label="Deadline"
              name="edit-deadline"
              type="date"
              value={form.deadline}
              onChange={updateField('deadline')}
              required
            />
            <Input
              label="Official URL"
              name="edit-url"
              type="url"
              value={form.externalUrl}
              onChange={updateField('externalUrl')}
              required
            />
            <label className="field field--wide" htmlFor="edit-description">
              <span className="field__label">Description</span>
              <textarea
                id="edit-description"
                className="field__control"
                rows="4"
                value={form.description}
                onChange={updateField('description')}
                required
              />
            </label>
          </div>

          <footer className="admin-modal__footer">
            <Button type="submit" variant="primary" loading={saving}>
              Save changes
            </Button>
            {item.status !== 'published' && (
              <Button
                type="button"
                variant="lime"
                loading={saving}
                onClick={() => handleSubmit(true)}
              >
                <Check size={16} aria-hidden="true" />
                Save and publish
              </Button>
            )}
          </footer>
        </form>
      </div>
    </div>
  );
}
