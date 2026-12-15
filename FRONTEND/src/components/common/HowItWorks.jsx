import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Lightbulb } from 'lucide-react';

// A plain-language, numbered "what to do" guide shown on each role's home page.
// People can fold it away; the choice is remembered on this device.
export const HowItWorks = ({ title = 'How to use this page', steps, storageKey }) => {
  const key = `carepulse_guide_${storageKey}`;
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== 'closed');

  const toggle = () => {
    const next = !open;
    setOpen(next);
    localStorage.setItem(key, next ? 'open' : 'closed');
  };

  return (
    <section className="how-guide" aria-label={title}>
      <button type="button" className="how-guide-head" onClick={toggle} aria-expanded={open}>
        <span className="how-guide-title">
          <Lightbulb size={18} aria-hidden="true" />
          {title}
        </span>
        <span className="how-guide-toggle">
          {open ? 'Hide' : 'Show'} {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>
      {open && (
        <ol className="how-guide-steps">
          {steps.map((step, i) => (
            <li key={step.title} className="how-guide-step">
              <span className="how-guide-num" aria-hidden="true">{i + 1}</span>
              <div className="how-guide-body">
                <strong>{step.title}</strong>
                <p>{step.text}</p>
                {step.action && (
                  <button type="button" className="btn btn-secondary btn-sm how-guide-btn" onClick={step.action.onClick}>
                    {step.action.label}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
