import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button, Card, Input, Pill, Select } from '../../components/ui.jsx';
import { OPPORTUNITY_CATEGORIES } from '../../types/schema.ts';
import { opportunitySubmissionSchema } from '../../lib/schemas.ts';
import { useApp } from '../../contexts/AppContext.jsx';
import { submitOpportunity } from './opportunityService.js';
import './opportunities.css';

function zodFormResolver(schema) {
  return async (values) => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      return { values: parsed.data, errors: {} };
    }
    const errors = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] || 'root');
      if (!errors[key]) {
        errors[key] = { type: issue.code, message: issue.message };
      }
    }
    return { values: {}, errors };
  };
}

export function SubmitOpportunityForm() {
  const { notify } = useApp();
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [submitError, setSubmitError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodFormResolver(opportunitySubmissionSchema),
    defaultValues: {
      title: '',
      organizer: '',
      category: '',
      domainTag: '',
      locationType: 'Remote',
      locationDetail: '',
      costType: 'Free',
      difficulty: 'Beginner',
      deadline: '',
      externalUrl: '',
      description: '',
    },
  });

  const onValidSubmit = async (values) => {
    setSubmitError('');
    try {
      const result = await submitOpportunity({ values });
      setSubmittedRecord(result);
      notify(`Submitted for review (${result.status})`, 'success');
      reset();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to submit opportunity.';
      setSubmitError(message);
      notify(message, 'error');
    }
  };

  return (
    <div className="page-section">
      <div className="page-heading">
        <div className="page-heading__copy">
          <span className="eyebrow">Organizer submission</span>
          <h1>Submit an opportunity</h1>
          <p>A reviewer checks every submission before students can discover it.</p>
        </div>
      </div>

      <Card className="submission-card">
        {submitError && (
          <div className="submission-error-summary" role="alert">
            {submitError}
          </div>
        )}
        <form className="form-grid" onSubmit={handleSubmit(onValidSubmit)} noValidate>
          <Input
            label="Opportunity title"
            error={errors.title?.message}
            required
            {...register('title')}
          />
          <Input
            label="Organizer"
            placeholder="USM Computer Science Society"
            error={errors.organizer?.message}
            required
            {...register('organizer')}
          />
          <label className="field" htmlFor="category">
            <span className="field__label">Category</span>
            <span className="field__select-wrap">
              <select
                id="category"
                className={errors.category ? 'field__control field__control--error' : 'field__control'}
                aria-invalid={Boolean(errors.category)}
                {...register('category')}
              >
                <option value="" disabled>Select category</option>
                {OPPORTUNITY_CATEGORIES.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </span>
            {errors.category && <span className="field__error">{errors.category.message}</span>}
          </label>
          <Input
            label="Domain"
            placeholder="Web, AI, Cybersecurity, Data, Cloud"
            error={errors.domainTag?.message}
            required
            {...register('domainTag')}
          />
          <Select label="Location type" id="locationType" {...register('locationType')}>
            <option value="On-Site">On-Site</option>
            <option value="Hybrid">Hybrid</option>
            <option value="Remote">Remote</option>
          </Select>
          <Input
            label="Location detail"
            placeholder="Penang or Online"
            error={errors.locationDetail?.message}
            required
            {...register('locationDetail')}
          />
          <Select label="Cost" id="costType" {...register('costType')}>
            <option value="Free">Free</option>
            <option value="Paid">Paid</option>
          </Select>
          <Select label="Difficulty" id="difficulty" {...register('difficulty')}>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </Select>
          <Input
            label="Deadline"
            type="date"
            error={errors.deadline?.message}
            required
            {...register('deadline')}
          />
          <Input
            label="Official URL"
            type="url"
            placeholder="https://example.com/event"
            error={errors.externalUrl?.message}
            required
            {...register('externalUrl')}
          />
          <label className="field field--wide" htmlFor="description">
            <span className="field__label">Description</span>
            <textarea
              id="description"
              className={errors.description ? 'field__control field__control--error' : 'field__control'}
              rows="5"
              required
              aria-invalid={Boolean(errors.description)}
              {...register('description')}
            />
            {errors.description && <span className="field__error">{errors.description.message}</span>}
          </label>

          <div className="submission-status">
            <Pill tone={submittedRecord ? 'lime' : 'yellow'}>
              {submittedRecord ? submittedRecord.status : 'Status on submit: pending_review'}
            </Pill>
            <p>
              {submittedRecord
                ? 'Submission received and queued for admin moderation.'
                : 'New submissions enter pending_review until an admin approves them.'}
            </p>
          </div>

          <Button type="submit" variant="primary" loading={isSubmitting}>
            Submit for review <ArrowRight size={17} aria-hidden="true" />
          </Button>
        </form>
      </Card>
    </div>
  );
}
