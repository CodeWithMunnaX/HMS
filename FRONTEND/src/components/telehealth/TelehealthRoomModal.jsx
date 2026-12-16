import React, { useEffect, useRef, useState } from 'react';
import {
  Video, VideoOff, Mic, MicOff, PhoneOff, MonitorUp, MonitorX, Send, FileText,
  MessageSquare, ClipboardList, Loader2, AlertCircle, Lock, Save,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { useToast } from '../../context/ToastContext';
import { appointmentService } from '../../services/api';
import { useVideoCall } from '../../hooks/useVideoCall';

const initials = (name = '') =>
  name.replace(/^Dr\.?\s+/i, '').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';

const formatClock = (ms) => {
  const secs = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
};

function VideoTile({ stream, muted, mirrored, className }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null;
  }, [stream]);
  return <video ref={ref} className={className} autoPlay playsInline muted={muted} style={mirrored ? { transform: 'scaleX(-1)' } : undefined} />;
}

function CallTimer({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span>{formatClock(now - since)}</span>;
}

/**
 * Real 1:1 video consultation for one appointment.
 * `role` is the viewer's side ('Doctor' or 'Patient'); `appointment` is the populated appointment row.
 */
export const TelehealthRoomModal = ({ isOpen, onClose, appointment, role, onNotesSaved }) => {
  const toast = useToast();
  const call = useVideoCall(appointment?._id, isOpen && !!appointment);
  const isDoctor = role === 'Doctor';

  const otherName = isDoctor
    ? appointment?.patient?.name || 'the patient'
    : appointment?.doctor?.user?.name || 'your doctor';

  const [tab, setTab] = useState(isDoctor ? 'notes' : 'visit');
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [draft, setDraft] = useState('');
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTab(isDoctor ? 'notes' : 'visit');
      setNotes(appointment?.consultationNotes || '');
      setDraft('');
    }
  }, [isOpen, appointment?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: 'end' });
  }, [call.messages.length]);

  const unread = tab !== 'chat' ? call.messages.filter((m) => !m.mine).length : 0;

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      await appointmentService.update(appointment._id, { consultationNotes: notes });
      toast.success('Consultation notes saved to this appointment');
      onNotesSaved?.(notes);
    } catch (err) {
      toast.error(err.message || 'Could not save the notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const send = (e) => {
    e.preventDefault();
    call.sendMessage(draft);
    setDraft('');
  };

  if (!appointment) return null;

  const status = {
    starting: { text: 'Starting camera…', tone: 'muted' },
    waiting: { text: `Waiting for ${otherName} to join`, tone: 'muted' },
    connecting: { text: `Connecting to ${otherName}…`, tone: 'muted' },
    connected: { text: 'Connected', tone: 'live' },
    error: { text: 'Not connected', tone: 'error' },
  }[call.phase];

  const allergies = appointment.patient?.allergies?.length ? appointment.patient.allergies.join(', ') : 'None recorded';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Video consultation · ${appointment.appointmentNumber || ''}`} maxWidth="1120px">
      <div className="tele-room">
        <div className="tele-main">
          <div className="tele-stage">
            {call.remoteStream && call.phase === 'connected' ? (
              <VideoTile stream={call.remoteStream} className="tele-remote" />
            ) : (
              <div className="tele-placeholder">
                <div className="tele-avatar">{initials(otherName)}</div>
                <p className="tele-placeholder-title">{otherName}</p>
                <p className="tele-placeholder-text">
                  {call.phase === 'error' ? call.error : status.text}
                </p>
                {call.phase === 'waiting' && (
                  <p className="tele-placeholder-hint">
                    {isDoctor
                      ? 'The patient joins from My Appointments → Join video in their portal.'
                      : 'Your doctor will join from their appointment list. Keep this window open.'}
                  </p>
                )}
                {(call.phase === 'starting' || call.phase === 'connecting') && <Loader2 className="tele-spin" size={20} />}
              </div>
            )}

            <div className={`tele-status tele-status-${status.tone}`}>
              <span className="tele-dot" />
              {status.text}
              {call.phase === 'connected' && call.connectedAt && (
                <>
                  {' · '}
                  <CallTimer since={call.connectedAt} />
                </>
              )}
            </div>

            <div className="tele-self">
              {call.hasCamera && call.cameraOn ? (
                <VideoTile stream={call.localStream} muted mirrored={!call.sharing} className="tele-self-video" />
              ) : (
                <div className="tele-self-off">{call.hasCamera ? 'Camera off' : 'No camera'}</div>
              )}
              <span className="tele-self-label">You{!call.micOn ? ' · muted' : ''}</span>
            </div>
          </div>

          {call.mediaNote && (
            <div className="tele-note">
              <AlertCircle size={14} /> {call.mediaNote}
            </div>
          )}

          <div className="clinical-call-toolbar">
            <button
              type="button"
              className={`tele-btn ${call.micOn ? '' : 'is-off'}`}
              onClick={call.toggleMic}
              disabled={!call.hasMic}
              aria-label={call.micOn ? 'Mute microphone' : 'Unmute microphone'}
              title={call.micOn ? 'Mute' : 'Unmute'}
            >
              {call.micOn ? <Mic size={18} /> : <MicOff size={18} />}
            </button>
            <button
              type="button"
              className={`tele-btn ${call.cameraOn ? '' : 'is-off'}`}
              onClick={call.toggleCamera}
              disabled={!call.hasCamera}
              aria-label={call.cameraOn ? 'Turn camera off' : 'Turn camera on'}
              title={call.cameraOn ? 'Camera off' : 'Camera on'}
            >
              {call.cameraOn ? <Video size={18} /> : <VideoOff size={18} />}
            </button>
            {call.canShare && (
              <button
                type="button"
                className={`tele-btn ${call.sharing ? 'is-active' : ''}`}
                onClick={call.toggleShare}
                disabled={call.phase !== 'connected' || !call.hasCamera}
                aria-label={call.sharing ? 'Stop sharing screen' : 'Share screen'}
                title={call.sharing ? 'Stop sharing' : 'Share a report or scan on your screen'}
              >
                {call.sharing ? <MonitorX size={18} /> : <MonitorUp size={18} />}
              </button>
            )}
            <button type="button" className="btn btn-danger tele-end" onClick={onClose}>
              <PhoneOff size={16} /> Leave call
            </button>
          </div>

          <p className="tele-privacy">
            <Lock size={12} /> Video and audio go directly between the two browsers, encrypted by WebRTC. Nothing is recorded.
          </p>
        </div>

        <div className="clinical-side-panel tele-side">
          <div className="tele-tabs" role="tablist">
            {isDoctor ? (
              <button type="button" role="tab" aria-selected={tab === 'notes'} className={tab === 'notes' ? 'is-active' : ''} onClick={() => setTab('notes')}>
                <FileText size={14} /> Notes
              </button>
            ) : (
              <button type="button" role="tab" aria-selected={tab === 'visit'} className={tab === 'visit' ? 'is-active' : ''} onClick={() => setTab('visit')}>
                <ClipboardList size={14} /> Visit
              </button>
            )}
            <button type="button" role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'is-active' : ''} onClick={() => setTab('chat')}>
              <MessageSquare size={14} /> Chat {unread > 0 && <span className="tele-badge">{unread}</span>}
            </button>
          </div>

          {tab === 'notes' && isDoctor && (
            <div className="tele-panel">
              <div className="clinical-summary">
                <div><strong>Patient</strong><span>{appointment.patient?.name} ({appointment.patient?.patientId})</span></div>
                <div><strong>Age / gender</strong><span>{appointment.patient?.age ?? '–'} / {appointment.patient?.gender || '–'}</span></div>
                <div><strong>Blood group</strong><span>{appointment.patient?.bloodGroup || '–'}</span></div>
                <div><strong>Allergies</strong><span className={appointment.patient?.allergies?.length ? 'tele-allergy' : ''}>{allergies}</span></div>
                <div><strong>Reason</strong><span>{appointment.reasonForVisit}</span></div>
                {appointment.symptoms?.length > 0 && <div><strong>Symptoms</strong><span>{appointment.symptoms.join(', ')}</span></div>}
              </div>
              <label className="form-label" htmlFor="tele-notes">Consultation notes</label>
              <textarea
                id="tele-notes"
                className="form-textarea tele-notes"
                placeholder="Findings, advice and next steps. Saved to this appointment."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <button type="button" className="btn btn-primary btn-sm tele-save" onClick={saveNotes} disabled={savingNotes}>
                {savingNotes ? <Loader2 size={14} className="tele-spin" /> : <Save size={14} />} Save notes
              </button>
              <p className="tele-hint">To prescribe medicines, use Prescribe on this appointment after the call.</p>
            </div>
          )}

          {tab === 'visit' && !isDoctor && (
            <div className="tele-panel">
              <div className="clinical-summary">
                <div><strong>Doctor</strong><span>{appointment.doctor?.user?.name}</span></div>
                <div><strong>Department</strong><span>{appointment.department}</span></div>
                <div><strong>Date</strong><span>{new Date(appointment.appointmentDate).toLocaleDateString('en-IN')} · {appointment.timeSlot}</span></div>
                <div><strong>Reason</strong><span>{appointment.reasonForVisit}</span></div>
              </div>
              <p className="tele-hint">
                Tips: sit somewhere quiet with light on your face, keep your reports nearby, and use the chat to type
                medicine names or numbers.
              </p>
            </div>
          )}

          {tab === 'chat' && (
            <div className="tele-panel">
              <div className="tele-chat" aria-live="polite">
                {call.messages.length === 0 && <p className="tele-hint">Messages appear here. They are not saved after the call.</p>}
                {call.messages.map((m, i) => (
                  <div key={i} className={`tele-msg ${m.mine ? 'is-mine' : ''}`}>
                    <div className="tele-msg-meta">
                      {m.mine ? 'You' : m.from} · {new Date(m.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div>{m.text}</div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={send} className="tele-chat-form">
                <input
                  className="form-input"
                  placeholder={call.peer ? `Message ${otherName}` : 'Chat opens when the other person joins'}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={1000}
                  disabled={!call.peer || call.phase === 'waiting'}
                  aria-label="Chat message"
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!draft.trim() || !call.peer || call.phase === 'waiting'} aria-label="Send">
                  <Send size={14} />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
