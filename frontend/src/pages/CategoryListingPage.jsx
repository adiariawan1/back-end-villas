import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CATEGORY_CONFIG,
  extractSubCategory,
} from '../data/catalogFallback';
import { BaseCard, ServiceCard } from '../components/cards';
import { api, formatIDR, resolveMediaUrl } from '../services/api';
import { stripWhatsAppFromSpecs } from '../utils/whatsapp';

function normalizeFilterText(str = '') {
  return str.toLowerCase().replace(/international/g, 'internasional');
}

export default function CategoryListingPage({ categoryKey }) {
  const config = CATEGORY_CONFIG[categoryKey];
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  useEffect(() => {
    setActiveFilter('All');
    setSearchQuery('');
  }, [categoryKey]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError('');

    api
      .getServices({ is_active: true }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        const allRows = res?.data || [];
        const matched = allRows.filter((item) => config.matchCategory(item.kategori));
        setServices(matched);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setServices([]);
        setLoadError(err.message || 'Gagal memuat daftar layanan dari database.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [categoryKey, config]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filterNorm = normalizeFilterText(activeFilter);

    return services.filter((item) => {
      const sub = extractSubCategory(item, categoryKey);
      const cleanSpecs = stripWhatsAppFromSpecs(item.spesialisasi_fasilitas || '');
      const haystack = [
        item.nama_service,
        item.deskripsi,
        cleanSpecs,
        item.lokasi,
        sub,
      ]
        .filter(Boolean)
        .join(' ');

      const matchesSearch = !q || haystack.toLowerCase().includes(q);
      const matchesFilter =
        activeFilter === 'All' ||
        normalizeFilterText(sub).includes(filterNorm) ||
        normalizeFilterText(cleanSpecs).includes(filterNorm);

      return matchesSearch && matchesFilter;
    });
  }, [services, searchQuery, activeFilter, categoryKey]);

  return (
    <>
      {/* Introduction */}
      <section className="section-band section-band--green">
        <div className="container page-intro">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span>{config.breadcrumbLabel}</span>
          </nav>

          <div className="page-intro__copy">
            <h1 className="heading-display">{config.title}</h1>
            <p className="body-text">{config.subtitle}</p>
          </div>
        </div>
      </section>

      {/* Directory */}
      <section className={`section-band ${config.bandClass}`}>
        <div className="container directory-section">
          <div className="directory-controls">
            <label className="search-box">
              <img
                src={config.searchIcon}
                alt=""
                width="20"
                height="20"
                style={{ flexShrink: 0 }}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={config.searchPlaceholder}
                aria-label={config.searchPlaceholder}
              />
            </label>

            <div className="filter-pills" role="group" aria-label="Category filters">
              {config.filters.map((pill) => {
                const isActive = activeFilter === pill.label;
                const cls = isActive
                  ? 'btn btn--primary'
                  : pill.variant === 'lime'
                    ? 'btn btn--lime'
                    : 'btn btn--outline';
                return (
                  <button
                    key={pill.label}
                    type="button"
                    className={cls}
                    aria-pressed={isActive}
                    onClick={() => setActiveFilter(pill.label)}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <p className="body-text">Memuat daftar layanan...</p>
          ) : loadError ? (
            <div className="status-banner status-banner--error" role="alert">
              {loadError}
            </div>
          ) : services.length === 0 ? (
            <BaseCard variant="aqua" padding="lg" className="summary-card">
              <h2 className="heading-card">
                Belum ada layanan {config.breadcrumbLabel} tersedia
              </h2>
              <p className="body-sm">
                Daftar partner {config.breadcrumbLabel.toLowerCase()} diambil langsung
                dari database dan akan tampil di sini setelah ditambahkan.
              </p>
            </BaseCard>
          ) : filteredItems.length === 0 ? (
            <BaseCard variant="aqua" padding="lg" className="summary-card">
              <h2 className="heading-card">No matching partners found</h2>
              <p className="body-sm">
                Coba ubah kata kunci pencarian atau pilih filter &ldquo;All&rdquo;.
              </p>
              <div>
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveFilter('All');
                  }}
                >
                  Reset Filters
                </button>
              </div>
            </BaseCard>
          ) : (
            <div className="cards-grid-3">
              {filteredItems.map((item, idx) => {
                const tone = idx % 2 === 0 ? 'sage' : 'aqua';
                const photoUrl =
                  resolveMediaUrl(item.fotos?.[0]?.url_foto) ||
                  config.defaultPhotos[idx % config.defaultPhotos.length];
                const subCat = extractSubCategory(item, categoryKey);
                const detailPath = `${config.route}/${item.id}`;
                const hasPrice =
                  item.harga_dasar != null &&
                  Number.isFinite(Number(item.harga_dasar));
                const maxGuests = Number(item.kapasitas_maks_tamu);

                return (
                  <ServiceCard
                    key={item.id}
                    title={item.nama_service}
                    image={photoUrl}
                    rating={item.rating}
                    category={subCat}
                    priceText={
                      hasPrice
                        ? `Mulai ${formatIDR(item.harga_dasar)}${
                            Number.isFinite(maxGuests) && maxGuests > 0
                              ? ` · Maks. ${maxGuests} tamu`
                              : ''
                          }`
                        : undefined
                    }
                    description={
                      item.deskripsi ||
                      'Curated partner experience available for MARSALANE guests.'
                    }
                    actionLabel="View Details"
                    actionTo={detailPath}
                    actionState={{ item }}
                    tone={tone}
                  />
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
