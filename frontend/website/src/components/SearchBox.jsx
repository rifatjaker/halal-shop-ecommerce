import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import ProductImg from './ProductImg';

export default function SearchBox() {
  const navigate = useNavigate();
  const { products, catalogLoading, catalogError, retryCatalog } = useStore();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const cursorRef = useRef(-1);
  const recognitionRef = useRef(null);
  const setCursorSafe = (v) => {
    cursorRef.current = v;
    setCursor(v);
  };
  const boxRef = useRef(null);

  const query = q.trim().toLowerCase();
  const matches =
    query.length >= 1
      ? products
          .filter(
            (p) =>
              p.name.toLowerCase().includes(query) ||
              p.jp.includes(query) ||
              p.brand.toLowerCase().includes(query) ||
              p.sub.toLowerCase().includes(query)
          )
          .slice(0, 6)
      : [];

  // close on outside click
  useEffect(() => {
    const onDoc = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(
    () => () => {
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.stop();
        recognitionRef.current = null;
      }
    },
    []
  );

  useEffect(() => setCursorSafe(-1), [q]);

  const toggleVoiceSearch = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    if (!window.isSecureContext) {
      setVoiceError('Voice search requires a secure connection (HTTPS).');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Voice search is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || 'ja-JP';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      if (!transcript) {
        setVoiceError('No speech was detected. Please try again.');
        return;
      }
      setQ(transcript);
      setOpen(false);
      setVoiceError('');
      navigate(`/shop?q=${encodeURIComponent(transcript)}`);
    };
    recognition.onerror = (event) => {
      const messages = {
        'not-allowed': 'Microphone access was denied. Allow microphone access to use voice search.',
        'service-not-allowed': 'Voice recognition is blocked by the browser.',
        'no-speech': 'No speech was detected. Please try again.',
        'audio-capture': 'No microphone was found. Connect a microphone and try again.',
        network: 'Voice search could not connect. Please try again.',
      };
      setVoiceError(messages[event.error] || 'Voice search failed. Please try again.');
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };

    recognitionRef.current = recognition;
    setVoiceError('');
    setOpen(false);
    try {
      recognition.start();
      setListening(true);
    } catch (error) {
      recognitionRef.current = null;
      setListening(false);
      setVoiceError(error.message || 'Could not start voice search. Please try again.');
    }
  };

  const go = (id) => {
    setOpen(false);
    setQ('');
    navigate(`/product/${id}`);
  };

  const onKeyDown = (e) => {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursorSafe(Math.min(cursorRef.current + 1, matches.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursorSafe(Math.max(cursorRef.current - 1, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const c = cursorRef.current;
      if (c >= 0 && matches[c]) go(matches[c].id);
      else {
        setOpen(false);
        navigate(query ? `/shop?q=${encodeURIComponent(query)}` : '/shop');
      }
    }
  };

  return (
    <div className="search-wrap" ref={boxRef}>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          setVoiceError('');
          navigate(query ? `/shop?q=${encodeURIComponent(query)}` : '/shop');
        }}
      >
        <input
          type="text"
          placeholder="Search for products..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setVoiceError('');
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoComplete="off"
        />
        <button
          className={`search-voice ${listening ? 'is-listening' : ''}`}
          type="button"
          aria-label={listening ? 'Stop voice search' : 'Start voice search'}
          aria-pressed={listening}
          title={listening ? 'Stop voice search' : 'Search by voice'}
          onClick={toggleVoiceSearch}
        >
          {listening ? '⏹️' : '🎙️'}
        </button>
        <button type="submit" aria-label="Search">🔍</button>
      </form>

      {(listening || voiceError) && (
        <div className="search-voice-status" role="status" aria-live="polite">
          {listening ? 'Listening… Speak now' : voiceError}
        </div>
      )}

      {open && query && (
        <div className="suggest">
          {matches.length === 0 ? (
            <div className="suggest-empty">
              {catalogError ? (
                <>
                  ⚠️ Product search unavailable.{' '}
                  <button type="button" onClick={retryCatalog}>Retry</button>
                </>
              ) : catalogLoading ? (
                'Loading product catalog…'
              ) : (
                <>🔍 No match for “{q.trim()}” — press Enter to search all products</>
              )}
            </div>
          ) : (
            <>
              <div className="suggest-head">Products</div>
              {matches.map((p, i) => (
                <button
                  key={p.id}
                  className={`suggest-item ${i === cursor ? 'hovered' : ''}`}
                  onMouseEnter={() => setCursorSafe(i)}
                  onClick={() => go(p.id)}
                >
                  <span className="s-thumb">
                    <ProductImg product={p} className="s-img" />
                  </span>
                  <span className="s-text">
                    <span className="s-name">{p.name}</span>
                    <span className="s-meta">{p.brand} · {p.weight || p.sub} · {p.jp}</span>
                  </span>
                  <span className="s-price">¥{p.price.toLocaleString()}</span>
                </button>
              ))}
              <button
                className="suggest-all"
                onMouseEnter={() => setCursor(-1)}
                onClick={() => {
                  setOpen(false);
                  navigate(`/shop?q=${encodeURIComponent(query)}`);
                }}
              >
                See all results for “{q.trim()}” →
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
