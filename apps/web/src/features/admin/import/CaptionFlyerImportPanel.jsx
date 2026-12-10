import { useRef, useState } from 'react';
import { ArrowRight, FileImage, Paperclip, Sparkles, Upload, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, ErrorState, Pill } from '../../../components/ui.jsx';
import { useApp } from '../../../contexts/AppContext.jsx';
import { triggerParseEventFlyerOrCaption } from '../../opportunities/opportunityService.js';
import '../../opportunities/opportunities.css';

const MAX_FLYER_BYTES = 1_400_000;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read the selected flyer image.'));
    reader.readAsDataURL(file);
  });
}

export function CaptionFlyerImportPanel({ onImportComplete }) {
  const { notify } = useApp();
  const fileInputRef = useRef(null);
  const [caption, setCaption] = useState('');
  const [flyerName, setFlyerName] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [createdResult, setCreatedResult] = useState(null);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage('');
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Choose a PNG, JPEG, or WebP flyer image.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FLYER_BYTES) {
      setErrorMessage('Flyer image must be under 1.4 MB.');
      event.target.value = '';
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFlyerName(file.name);
      setImageBase64(dataUrl);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load flyer image.');
    }
  };

  const clearFlyer = () => {
    setFlyerName('');
    setImageBase64('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');

    if (!caption.trim() && !imageBase64) {
      const msg = 'Paste an Instagram caption or upload an event flyer image first.';
      setErrorMessage(msg);
      notify(msg, 'error');
      return;
    }

    setIsParsing(true);
    try {
      const outcome = await triggerParseEventFlyerOrCaption({
        caption: caption.trim() || undefined,
        imageBase64: imageBase64 || undefined,
        flyerName,
      });
      setCreatedResult(outcome);
      setCaption('');
      clearFlyer();
      notify(`AI draft created: "${outcome.fields.title}".`, 'success');
      if (onImportComplete) {
        onImportComplete(outcome);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to parse caption or flyer.';
      setErrorMessage(msg);
      notify(msg, 'error');
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <Card className="import-card">
      <div className="scraper-source-box__header">
        <h2>
          <Upload size={20} aria-hidden="true" />
          Parse caption or flyer
        </h2>
        <Pill tone="violet">ig_ai_import</Pill>
      </div>
      <p>
        Extract structured opportunity fields from an Instagram caption or poster flyer into a moderation draft. Never scrapes Instagram directly.
      </p>

      <form className="section-block" onSubmit={handleSubmit}>
        <label className="field" htmlFor="ig-caption-input">
          <span className="field__label">Pasted caption</span>
          <textarea
            id="ig-caption-input"
            className="field__control"
            rows="4"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            placeholder="Paste club event caption with dates, venue, and registration link"
          />
        </label>

        {flyerName && (
          <div className="scraper-result-row" role="status">
            <Pill tone="teal">
              <FileImage size={13} aria-hidden="true" />
              {flyerName}
            </Pill>
            <Button variant="secondary" onClick={clearFlyer}>
              <X size={15} aria-hidden="true" />
              Clear flyer
            </Button>
          </div>
        )}

        <div className="table-actions">
          <label className="upload-button" htmlFor="ig-flyer-upload">
            <Paperclip size={17} aria-hidden="true" />
            {flyerName ? 'Replace flyer' : 'Upload flyer'}
            <input
              ref={fileInputRef}
              id="ig-flyer-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
            />
          </label>
          <Button type="submit" variant="primary" loading={isParsing}>
            <Sparkles size={16} aria-hidden="true" />
            Create draft
          </Button>
        </div>
      </form>

      {errorMessage && (
        <ErrorState title="Caption or flyer parse failed">
          {errorMessage}
        </ErrorState>
      )}

      {createdResult && (
        <div className="scraper-source-box" role="status">
          <strong>Draft saved: {createdResult.fields.title}</strong>
          <div className="scraper-result-row">
            <Pill tone="yellow">{createdResult.fields.category}</Pill>
            <Pill tone="cobalt">{createdResult.fields.domainTag}</Pill>
            <Pill tone="lime">{createdResult.fields.costType}</Pill>
          </div>
          <Button as={Link} to="/admin/content" variant="secondary">
            Review draft in Content <ArrowRight size={15} aria-hidden="true" />
          </Button>
        </div>
      )}
    </Card>
  );
}
