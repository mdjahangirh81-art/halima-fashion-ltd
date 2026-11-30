import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import {
  DEFAULT_FACTORY_SETTINGS,
  type FactorySettings,
} from '../types/factory';
import { useLanguage } from '../lib/i18n';
import { BrandLogo } from './BrandLogo';

interface CorporateLetterheadProps {
  variant?: 'banner' | 'cv';
  settings?: FactorySettings;
}

function buildWhatsAppHref(num: string): string {
  const digits = num.replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits.startsWith('0') ? `88${digits}` : digits}`;
}

export function CorporateLetterhead({
  variant = 'banner',
  settings = DEFAULT_FACTORY_SETTINGS,
}: CorporateLetterheadProps) {
  const { t } = useLanguage();
  const waHref = buildWhatsAppHref(settings.whatsappNumber);

  if (variant === 'cv') {
    return (
      <div className="bg-[#0B162C] text-white px-5 sm:px-7 py-5 sm:py-6 border-b-2 border-[#C9A45C]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandLogo size="lg" framed />
            <div>
              <p className="text-[11px] font-medium tracking-[0.12em] text-[#C9A45C] uppercase">
                Official Worker Bio-Data &amp; Curriculum Vitae
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-0.5">
                {settings.companyName}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                {settings.address}, {settings.country}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-200 space-y-1 md:text-right">
            <p className="font-semibold text-white">
              {t('contactLabel')}: {settings.managerName} ({settings.managerTitle})
            </p>
            <p className="font-mono tabular-nums text-[#EBDDC0]">
              Phone / WhatsApp: {settings.phones.join(' · ')}
            </p>
            <p className="text-slate-300">Email: {settings.email}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Corporate Header Information"
      className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl px-4 sm:px-6 py-3.5 no-print"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="sm" framed={false} />
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#0B162C] dark:text-slate-100">
              {settings.companyName}
            </h2>
            <span className="text-xs text-[#9A7835] dark:text-[#E2C27A] font-medium">
              {t('managerLabel')}: {settings.managerName} ({settings.managerTitle})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
          {settings.phones.length > 0 && (
            <a
              href={`tel:${settings.phones[0].replace(/-/g, '')}`}
              className="inline-flex items-center gap-1.5 hover:text-[#0B162C] dark:hover:text-white transition-colors font-mono tabular-nums"
            >
              <Phone className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" aria-hidden="true" />
              <span>{settings.phones.join(' / ')}</span>
            </a>
          )}
          {waHref && (
            <>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                |
              </span>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('whatsappLabel')}: {settings.whatsappNumber}</span>
              </a>
            </>
          )}
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
            |
          </span>
          <a
            href={`mailto:${settings.email}`}
            className="inline-flex items-center gap-1.5 hover:text-[#0B162C] dark:hover:text-white transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" aria-hidden="true" />
            <span>{settings.email}</span>
          </a>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
            |
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" aria-hidden="true" />
            <span>{settings.address}</span>
          </span>
          <span className="hidden xl:inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" aria-hidden="true" />
            <span>{settings.operatingHours}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
