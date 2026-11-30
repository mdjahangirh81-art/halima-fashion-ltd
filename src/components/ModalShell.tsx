import { useEffect, type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Accessible, mobile-safe modal shell with:
 * - Prominent sticky top bar featuring both "← Back" and "Close (×)" tap targets
 * - Backdrop click + Escape key dismissal
 * - Constrained max-h-[88vh] flex column so sticky headers/footers never get clipped on phones
 */
export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalShellProps) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#060D1A]/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white dark:bg-[#0F1B33] text-[#0B162C] dark:text-slate-100 border border-slate-200 dark:border-[#243963] rounded-xl w-full ${maxWidthClass} max-h-[88vh] flex flex-col overflow-hidden shadow-2xl`}
      >
        {/* Prominent Sticky Top Bar with Large Mobile-Friendly Back & Close Buttons */}
        <div className="shrink-0 px-3.5 sm:px-5 py-3 bg-[#0B162C] text-white flex items-center justify-between gap-2.5 border-b border-[#C9A45C]/30">
          <button
            type="button"
            onClick={onClose}
            aria-label="Go back and close"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-[#EBDDC0] hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('backBtn')}</span>
          </button>

          <div className="min-w-0 flex-1 text-center px-1">
            {subtitle && (
              <p className="text-[10px] sm:text-[11px] text-[#C9A45C] font-medium truncate">
                {subtitle}
              </p>
            )}
            <h3 className="text-sm sm:text-base font-semibold text-white truncate">
              {title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <span className="hidden sm:inline">{t('closeBtn')}</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Flex container for scrollable body + sticky bottom bar */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </div>
  );
}
