import { useState } from 'react';

const LOCATION_ERROR =
  'Unable to access your location. Please enable location access in your browser settings or Select your Postal Code.';

export default function PrayerTimes() {
  const [locationMethod, setLocationMethod] = useState('postal');
  const [postalCode, setPostalCode] = useState('');
  const [message, setMessage] = useState(LOCATION_ERROR);
  const [monthly, setMonthly] = useState(false);

  const selectPostalCode = (event) => {
    event.preventDefault();
    const normalized = postalCode.trim().replace(/^〒/, '');
    if (!/^\d{3}-?\d{4}$/.test(normalized)) {
      setMessage('Please enter a valid Japanese postal code, such as 100-0001.');
      return;
    }

    setPostalCode(`〒${normalized.replace('-', '').replace(/^(\d{3})(\d{4})$/, '$1-$2')}`);
    setMessage(`Selected postal code ${normalized}. Prayer times are not available yet.`);
  };

  return (
    <section className="prayer-page">
      <div className="prayer-card">
        <div className="prayer-card-head">
          <h1><span aria-hidden="true">🕌</span> Prayer Times</h1>
          <button
            className="prayer-month-button"
            type="button"
            aria-pressed={monthly}
            onClick={() => {
              setMonthly((value) => !value);
              setMessage(monthly ? LOCATION_ERROR : 'Select a location to view monthly prayer times.');
            }}
          >
            <span aria-hidden="true">◎</span> {monthly ? 'Daily' : 'Monthly'}
          </button>
        </div>

        <div className="prayer-location-tabs" role="tablist" aria-label="Choose location method">
          <button
            type="button"
            role="tab"
            aria-selected={locationMethod === 'postal'}
            className={locationMethod === 'postal' ? 'active' : ''}
            onClick={() => {
              setLocationMethod('postal');
              setMessage(LOCATION_ERROR);
            }}
          >
            Postal Code Location
          </button>
          <span aria-hidden="true">|</span>
          <button
            type="button"
            role="tab"
            aria-selected={locationMethod === 'device'}
            className={locationMethod === 'device' ? 'active' : ''}
            onClick={() => {
              setLocationMethod('device');
              setMessage(LOCATION_ERROR);
            }}
          >
            Device Location
          </button>
        </div>

        {locationMethod === 'postal' && (
          <form className="prayer-postal-form" onSubmit={selectPostalCode}>
            <label htmlFor="prayer-postal-code">Search &amp; Select Your Postal Code</label>
            <div className="prayer-postal-controls">
              <input
                id="prayer-postal-code"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="〒100-0001"
                value={postalCode}
                onChange={(event) => setPostalCode(event.target.value)}
              />
              <button type="submit">Select</button>
            </div>
          </form>
        )}

        {locationMethod === 'device' && (
          <p className="prayer-device-hint">
            Enable location access in your browser, then choose Device Location.
          </p>
        )}

        <p className="prayer-message" role="status" aria-live="polite">{message}</p>
      </div>
    </section>
  );
}
