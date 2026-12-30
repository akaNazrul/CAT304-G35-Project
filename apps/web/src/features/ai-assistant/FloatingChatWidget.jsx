import { useEffect, useRef, useState } from 'react';
import { Bot, Maximize2, Send, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui.jsx';
import { useApp } from '../../contexts/AppContext.jsx';
import { useCareerChat } from './useCareerChat.js';
import './floating-chat-widget.css';

export function FloatingChatWidget() {
  const [open, setOpen] = useState(false);
  const transcriptRef = useRef(null);
  const inputRef = useRef(null);
  const { authLoading } = useApp();

  const {
    messages,
    message,
    setMessage,
    thinking,
    fallback,
    errorMessage,
    disclaimer,
    send,
    sendPrompt,
    retry,
    requiresSignIn,
    dailyUsageReady,
    dailyLimitReached,
    dailyUsageError,
    maxChars,
    quickPrompts,
  } = useCareerChat();

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  useEffect(() => {
    if (open && transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [messages, thinking, open]);

  const handleChipClick = (prompt) => {
    if (thinking) return;
    if (requiresSignIn) {
      setMessage(prompt);
      inputRef.current?.focus();
      return;
    }
    sendPrompt(prompt);
  };

  return (
    <div className="fcw-root">
      {open && (
        <section
          id="floating-career-chat"
          className="fcw-panel"
          role="dialog"
          aria-modal="false"
          aria-label="CS CareerPrep AI Career Assistant"
        >
          <header className="fcw-header">
            <div className="fcw-header__title">
              <Bot size={20} aria-hidden="true" />
              <h2>Career Assistant</h2>
            </div>
            <div className="fcw-header__actions">
              <Link
                to="/assistant"
                className="fcw-icon-btn"
                aria-label="Open full assistant page"
                onClick={() => setOpen(false)}
              >
                <Maximize2 size={16} aria-hidden="true" />
              </Link>
              <button
                type="button"
                className="fcw-icon-btn"
                aria-label="Close AI Career Assistant"
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="fcw-disclaimer">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>{disclaimer}</span>
          </div>

          <div className="fcw-transcript" ref={transcriptRef} aria-live="polite">
            {!requiresSignIn && messages.map((item, index) => (
              <article
                className={`fcw-bubble fcw-bubble--${item.role}`}
                key={`${item.role}-${index}`}
              >
                <span className="eyebrow">{item.role === 'assistant' ? 'Assistant' : 'You'}</span>
                <p>{item.text}</p>
              </article>
            ))}

            {thinking && (
              <div className="fcw-thinking" role="status">
                <span>Thinking</span>
                <i />
                <i />
                <i />
              </div>
            )}

            {fallback && (
              <div className="fcw-error" role="alert">
                <strong>Assistant unavailable</strong>
                <p>{errorMessage || 'Could not complete your request. Try again in a moment.'}</p>
                <Button variant="yellow" onClick={retry}>
                  Try again
                </Button>
              </div>
            )}

            {requiresSignIn && (
              <div className="fcw-signin-note" role="status">
                <strong>{authLoading ? 'Checking your sign-in' : 'Sign in to start chatting'}</strong>
                <p>
                  {authLoading
                    ? 'Please wait while we check your account.'
                    : 'Sign in to use the AI Career Assistant and ask questions grounded in published opportunities.'}
                </p>
                {!authLoading && (
                  <Button as={Link} to="/sign-in" variant="primary" onClick={() => setOpen(false)}>
                    Sign in
                  </Button>
                )}
              </div>
            )}
            {!requiresSignIn && dailyLimitReached && (
              <div className="fcw-signin-note fcw-limit-note" role="status">
                <strong>Daily question limit reached</strong>
                <p>You have used all 20 questions for today. Your limit resets tomorrow.</p>
              </div>
            )}
            {!requiresSignIn && dailyUsageError && (
              <div className="fcw-error" role="alert">{dailyUsageError}</div>
            )}
          </div>

          {!requiresSignIn && <div className="fcw-composer">
            <div className="fcw-chips" aria-label="Quick career prompts">
              {quickPrompts.map((prompt) => (
                <button
                  type="button"
                  key={prompt}
                  disabled={thinking || !dailyUsageReady || dailyLimitReached || Boolean(dailyUsageError)}
                  onClick={() => handleChipClick(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={send}>
              <label className="sr-only" htmlFor="fcw-message-input">
                Ask about internships, events, or career prep
              </label>
              <input
                ref={inputRef}
                id="fcw-message-input"
                type="text"
                maxLength={maxChars}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Ask about roles, events or CV tips"
                disabled={thinking || !dailyUsageReady || dailyLimitReached || Boolean(dailyUsageError)}
              />
              <Button
                type="submit"
                variant="lime"
                aria-label="Send message"
                disabled={!message.trim() || thinking || !dailyUsageReady || dailyLimitReached || Boolean(dailyUsageError)}
              >
                <Send size={16} aria-hidden="true" />
              </Button>
            </form>
            {message.length >= maxChars - 80 && (
              <span className="fcw-char-count" aria-live="polite">
                {message.length}/{maxChars}
              </span>
            )}
          </div>}
        </section>
      )}

      <button
        type="button"
        className="floating-assistant"
        aria-label={open ? 'Close AI Career Assistant' : 'Open AI Career Assistant'}
        aria-expanded={open}
        aria-controls="floating-career-chat"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={23} aria-hidden="true" /> : <Bot size={23} aria-hidden="true" />}
      </button>
    </div>
  );
}
