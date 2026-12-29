import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ASSETS } from '../data/catalogFallback';
import SelectField from '../components/SelectField';
import { BookingSummaryCard, VillaPreviewCard } from '../components/cards';
import { useAuth } from '../context/AuthContext';
import { useBooking } from '../context/BookingContext';
import { api, calculateNights, formatIDR, resolveMediaUrl } from '../services/api';

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysISO(dateStr, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!match) return '';
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days),
  );
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function BookingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { draft, updateDraft } = useBooking();

  const [services, setServices] = useState([]);
  const [formError, setFormError] = useState('');

  const queryServiceId = searchParams.get('serviceId');

  // Pre-fill guest info from logged-in user when draft fields are empty
  useEffect(() => {
    if (!user) return;
    updateDraft((prev) => ({
      ...prev,
      guestName: prev.guestName || user.full_name || '',
      guestEmail: prev.guestEmail || user.email || '',
      guestPhone: prev.guestPhone || user.phone_number || '',
    }));
  }, [user, updateDraft]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    api
      .getServices({ is_active: true }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        const rows = res?.data || [];
        setServices(rows);

        if (rows.length === 0) {
          updateDraft((prev) => ({
            ...prev,
            serviceId: '',
            serviceName: 'MARSALANE BY BUKIT VISTA',
            serviceImage: '',
            serviceDescription: '',
            hargaDasar: 0,
            kapasitasMaks: 6,
          }));
          return;
        }

        updateDraft((prev) => {
          const picked =
            rows.find((s) => String(s.id) === String(queryServiceId)) ||
            rows.find((s) => String(s.id) === String(prev.serviceId)) ||
            rows.find((s) => /villa/i.test(s.kategori || '')) ||
            rows[0];

          if (!picked) return prev;
          const nextCap = Math.max(1, Number(picked.kapasitas_maks_tamu) || 6);
          const nextPrice = Number.isFinite(Number(picked.harga_dasar))
            ? Number(picked.harga_dasar)
            : 0;
          return {
            ...prev,
            serviceId: picked.id,
            serviceName: picked.nama_service,
            serviceImage: picked.fotos?.[0]?.url_foto || '',
            serviceDescription: picked.deskripsi || '',
            hargaDasar: nextPrice,
            kapasitasMaks: nextCap,
            jumlahTamu:
              prev.jumlahTamu && Number(prev.jumlahTamu) > nextCap
                ? String(nextCap)
                : prev.jumlahTamu,
          };
        });
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setServices([]);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [queryServiceId, updateDraft]);

  const selectedService = useMemo(() => {
    return (
      services.find((s) => String(s.id) === String(draft.serviceId)) ||
      services[0] ||
      null
    );
  }, [services, draft.serviceId]);

  const todayISO = getTodayISO();
  const minCheckOutISO = addDaysISO(draft.checkInDate || todayISO, 1);
  const maxGuests = Math.max(1, Number(selectedService?.kapasitas_maks_tamu) || 6);
  const unitPrice = Number.isFinite(Number(selectedService?.harga_dasar))
    ? Number(selectedService.harga_dasar)
    : 0;
  const nights = calculateNights(draft.checkInDate, draft.checkOutDate);
  const subtotal = nights * unitPrice;
  const taxAndFees = Math.round(subtotal * 0.1);
  const totalEstimate = subtotal + taxAndFees;

  const previewPhoto =
    resolveMediaUrl(selectedService?.fotos?.[0]?.url_foto) || ASSETS.bookingVilla;

  function handleServiceChange(nextId) {
    const found = services.find((s) => String(s.id) === String(nextId));
    if (!found) return;
    const nextCap = Math.max(1, Number(found.kapasitas_maks_tamu) || 6);
    const nextPrice = Number.isFinite(Number(found.harga_dasar))
      ? Number(found.harga_dasar)
      : 0;
    updateDraft((prev) => ({
      ...prev,
      serviceId: found.id,
      serviceName: found.nama_service,
      serviceImage: found.fotos?.[0]?.url_foto || '',
      serviceDescription: found.deskripsi || '',
      hargaDasar: nextPrice,
      kapasitasMaks: nextCap,
      jumlahTamu:
        prev.jumlahTamu && Number(prev.jumlahTamu) > nextCap
          ? String(nextCap)
          : prev.jumlahTamu,
    }));
  }

  function handleCheckInChange(nextCheckIn) {
    updateDraft((prev) => ({
      ...prev,
      checkInDate: nextCheckIn,
      checkOutDate:
        prev.checkOutDate && nextCheckIn && prev.checkOutDate <= nextCheckIn
          ? ''
          : prev.checkOutDate,
    }));
  }

  function handleContinue(e) {
    e.preventDefault();
    setFormError('');

    if (!selectedService) {
      setFormError(
        'Belum ada layanan villa atau partner aktif yang tersedia untuk dipesan saat ini.',
      );
      return;
    }

    const currentToday = getTodayISO();
    if (!draft.checkInDate || !draft.checkOutDate) {
      setFormError('Silakan pilih tanggal check-in dan check-out.');
      return;
    }
    if (draft.checkInDate < currentToday) {
      setFormError('Tanggal check-in tidak boleh sebelum hari ini.');
      return;
    }
    if (nights < 1) {
      setFormError('Tanggal check-out harus setelah tanggal check-in (minimal 1 malam).');
      return;
    }
    const guestsNum = Number(draft.jumlahTamu);
    if (!draft.jumlahTamu || !Number.isInteger(guestsNum) || guestsNum < 1) {
      setFormError('Silakan pilih jumlah tamu.');
      return;
    }
    if (guestsNum > maxGuests) {
      setFormError(`Jumlah tamu melebihi kapasitas maksimal (${maxGuests} tamu).`);
      return;
    }
    const cleanName = draft.guestName.trim();
    const cleanEmail = draft.guestEmail.trim();
    const cleanPhone = draft.guestPhone.trim();
    if (!cleanName) {
      setFormError('Nama lengkap tamu wajib diisi.');
      return;
    }
    if (cleanName.length > 255) {
      setFormError('Nama lengkap maksimal 255 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      setFormError('Format email tidak valid.');
      return;
    }
    if (!cleanPhone) {
      setFormError('Nomor WhatsApp tamu wajib diisi.');
      return;
    }
    if (cleanPhone.length > 50 || cleanPhone.replace(/[^\d]/g, '').length < 8) {
      setFormError('Nomor WhatsApp harus berisi minimal 8 digit angka yang valid.');
      return;
    }

    updateDraft({
      serviceId: selectedService.id,
      serviceName: selectedService.nama_service,
      serviceImage: selectedService?.fotos?.[0]?.url_foto || '',
      serviceDescription: selectedService?.deskripsi || '',
      hargaDasar: unitPrice,
      kapasitasMaks: maxGuests,
    });

    navigate('/book/review');
  }

  return (
    <>
      <section className="section-band section-band--green">
        <div className="container page-intro page-intro--compact">
          <h1 className="heading-display">BOOK YOUR STAY</h1>
          <p className="body-text">
            Plan your stay at MARSALANE with your dates and guest details.
          </p>
        </div>
      </section>

      <section className="section-band section-band--green">
        <div className="container booking-layout">
          <form className="booking-column" onSubmit={handleContinue} noValidate>
            {formError && (
              <div className="status-banner status-banner--error" role="alert">
                {formError}
              </div>
            )}

            {/* Your stay */}
            <div className="booking-group">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 className="heading-sub">Your stay</h2>
                <p className="body-text">
                  Choose your dates and the number of guests.
                </p>
              </div>

              <div className="booking-group__fields">
              {services.length > 1 && selectedService && (
                <SelectField
                  label="Villa / Service"
                  value={String(selectedService.id)}
                  onChange={handleServiceChange}
                  options={services.map((svc) => ({
                    value: svc.id,
                    label: `${svc.nama_service} (${svc.kategori}) — ${formatIDR(svc.harga_dasar)}/night`,
                  }))}
                />
              )}

                <div className="form-row-2">
                  <label className="form-field">
                    <span className="label-text">Check-in Date</span>
                    <span className="input-control">
                      <input
                        type="date"
                        min={todayISO}
                        value={draft.checkInDate}
                        onChange={(e) => handleCheckInChange(e.target.value)}
                        required
                      />
                      <img
                        src={ASSETS.iconCalendar}
                        alt=""
                        width="18"
                        height="18"
                        style={{ pointerEvents: 'none', flexShrink: 0 }}
                      />
                    </span>
                  </label>

                  <label className="form-field">
                    <span className="label-text">Check-out Date</span>
                    <span className="input-control">
                      <input
                        type="date"
                        min={minCheckOutISO}
                        value={draft.checkOutDate}
                        onChange={(e) =>
                          updateDraft({ checkOutDate: e.target.value })
                        }
                        required
                      />
                      <img
                        src={ASSETS.iconCalendar}
                        alt=""
                        width="18"
                        height="18"
                        style={{ pointerEvents: 'none', flexShrink: 0 }}
                      />
                    </span>
                  </label>
                </div>

                <SelectField
                  label="Number of Guests"
                  value={draft.jumlahTamu}
                  placeholder="Select number of guests"
                  onChange={(val) => updateDraft({ jumlahTamu: val })}
                  options={Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => ({
                    value: String(n),
                    label: `${n} ${n === 1 ? 'Guest' : 'Guests'}`,
                  }))}
                />
              </div>
            </div>

            <hr className="section-divider" />

            {/* Guest information */}
            <div className="booking-group">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 className="heading-sub">Guest information</h2>
                <p className="body-text">
                  Enter the details of the main guest for your stay.
                </p>
              </div>

              <div className="booking-group__fields">
                <label className="form-field">
                  <span className="label-text">Full Name</span>
                  <span className="input-control">
                    <input
                      type="text"
                      placeholder="Enter full name"
                      value={draft.guestName}
                      onChange={(e) => updateDraft({ guestName: e.target.value })}
                      required
                    />
                  </span>
                </label>

                <label className="form-field">
                  <span className="label-text">Email Address</span>
                  <span className="input-control">
                    <input
                      type="email"
                      placeholder="Enter email address"
                      value={draft.guestEmail}
                      onChange={(e) => updateDraft({ guestEmail: e.target.value })}
                      required
                    />
                  </span>
                </label>

                <label className="form-field">
                  <span className="label-text">WhatsApp Number</span>
                  <span className="input-control">
                    <input
                      type="tel"
                      placeholder="Enter WhatsApp number"
                      value={draft.guestPhone}
                      onChange={(e) => updateDraft({ guestPhone: e.target.value })}
                      required
                    />
                  </span>
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button type="submit" className="btn btn--primary btn--full">
                CONTINUE BOOKING
              </button>
              <p className="caption-text">
                You will review all stay details and pricing before submitting your
                booking request.
              </p>
            </div>
          </form>

          {/* Sidebar */}
          <aside className="booking-sidebar">
            <VillaPreviewCard
              image={previewPhoto}
              title={selectedService?.nama_service || 'MARSALANE BY BUKIT VISTA'}
              description={
                selectedService?.deskripsi ||
                'A private villa made for unhurried days. Find space to relax, reconnect and enjoy a stay shaped around you.'
              }
              rateText={
                selectedService ? (
                  <>
                    <strong>{formatIDR(unitPrice)}</strong> / night · Up to {maxGuests}{' '}
                    guests
                  </>
                ) : (
                  'Belum ada layanan aktif tersedia di database'
                )
              }
            />

            <BookingSummaryCard
              dividerTone="green"
              items={[
                {
                  label: 'Check-in Date',
                  value: draft.checkInDate || 'Select check-in date',
                },
                {
                  label: 'Check-out Date',
                  value: draft.checkOutDate || 'Select check-out date',
                },
                {
                  label: 'Number of Guests',
                  value: draft.jumlahTamu
                    ? `${draft.jumlahTamu} Guest${Number(draft.jumlahTamu) > 1 ? 's' : ''}`
                    : 'Select number of guests',
                },
                {
                  label: 'Full Name',
                  value: draft.guestName || 'Enter full name',
                },
                {
                  label: 'Email Address',
                  value: draft.guestEmail || 'Enter email address',
                },
                {
                  label: 'WhatsApp Number',
                  value: draft.guestPhone || 'Enter WhatsApp number',
                },
              ]}
              pricing={
                selectedService && nights > 0
                  ? {
                      rows: [
                        {
                          label: `${nights} night${nights > 1 ? 's' : ''} × ${formatIDR(
                            unitPrice,
                          )}`,
                          amount: subtotal,
                        },
                        { label: 'Tax & service fee (10%)', amount: taxAndFees },
                      ],
                      totalLabel: 'Estimated Total',
                      totalAmount: totalEstimate,
                    }
                  : null
              }
            />
          </aside>
        </div>
      </section>

      <hr className="section-divider" />
    </>
  );
}
