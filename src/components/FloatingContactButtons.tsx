import { MessageCircle, Phone } from 'lucide-react';
import type { StoreContact } from '../types';
import { toTelUrl, toWhatsappUrl } from '../utils/format';

interface FloatingContactButtonsProps {
  contacts: StoreContact[];
}

export function FloatingContactButtons({ contacts }: FloatingContactButtonsProps) {
  const floatingContacts = contacts.filter(
    (c) => c.showFloating && (c.enableWhatsapp || c.enableCall) && c.phone.trim()
  );

  if (floatingContacts.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 pointer-events-none"
      aria-label="أزرار التواصل السريعة"
    >
      {floatingContacts.map((contact) => {
        const waUrl = contact.enableWhatsapp ? toWhatsappUrl(contact.phone) : '';
        const telUrl = contact.enableCall ? toTelUrl(contact.phone) : '';

        return (
          <div key={contact.id} className="flex flex-col items-end gap-2">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`واتساب ${contact.label}: ${contact.phone}`}
                aria-label={`واتساب ${contact.label} ${contact.phone}`}
                className="group pointer-events-auto relative flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] rounded-full"
              >
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0F172A]/90 text-white text-[11px] font-semibold opacity-0 translate-x-1 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all whitespace-nowrap shadow-md">
                  <span>{contact.label}</span>
                  <span className="font-mono tabular-nums">{contact.phone}</span>
                </span>
                <span className="w-11 h-11 rounded-full bg-[#15803D] text-white shadow-lg ring-2 ring-white/85 dark:ring-[#081831] hover:bg-[#166534] active:scale-95 transition-[transform,background-color] duration-150 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5 shrink-0" strokeWidth={2} />
                </span>
              </a>
            )}

            {telUrl && (
              <a
                href={telUrl}
                title={`اتصال ${contact.label}: ${contact.phone}`}
                aria-label={`اتصال ${contact.label} ${contact.phone}`}
                className="group pointer-events-auto relative flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] rounded-full"
              >
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0F172A]/90 text-white text-[11px] font-semibold opacity-0 translate-x-1 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all whitespace-nowrap shadow-md">
                  <span>{contact.label}</span>
                  <span className="font-mono tabular-nums">{contact.phone}</span>
                </span>
                <span className="w-11 h-11 rounded-full bg-[#1E3A8A] text-white shadow-lg ring-2 ring-white/85 dark:ring-[#081831] hover:bg-[#DC2626] active:scale-95 transition-[transform,background-color] duration-150 flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5 shrink-0" strokeWidth={2} />
                </span>
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
