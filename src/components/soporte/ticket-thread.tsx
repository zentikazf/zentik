'use client';

import { Fragment, useEffect, useRef } from 'react';
import { Loader2, Paperclip, Send, X, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn, getInitials } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { rowTime } from '@/lib/tickets-inbox';
import { toBusinessDateTimeInput } from '@/lib/business-time';
import { ChatImage } from '@/components/tickets/chat-image';
import { CHAT_ACCEPT, isAttachmentOnly, type useTicketChat } from '@/components/tickets/use-ticket-chat';

type Chat = ReturnType<typeof useTicketChat>;

/** Día del separador en hora de Paraguay: "Hoy", "Ayer" o "29 nov". */
function dayLabel(iso: string, now: Date): string {
  const label = rowTime(iso, now);
  if (/^\d\d:\d\d$/.test(label)) return 'Hoy';
  return label === 'ayer' ? 'Ayer' : label;
}

const fileSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Conversación con el cliente (R3.7): hilo con separador de día, mensajes del cliente y del equipo, adjuntos, y
 * el campo "Escribí un mensaje o pegá una imagen" (Enter envía). La lógica es `useTicketChat`, la misma del
 * chat de hoy y de la tarea del kanban.
 */
export function TicketThread({ chat, channelId, className }: { chat: Chat; channelId: string | null | undefined; className?: string }) {
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const now = new Date();

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  if (!channelId) {
    return (
      <div className={cn('flex items-center justify-center p-8 text-sm text-muted-foreground', className)}>
        Canal de chat no disponible
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div ref={scrollRef} role="log" aria-label="Conversación con el cliente" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 lg:px-6">
        {chat.messages.map((msg, i) => {
          const isTeam = msg.senderType !== 'client';
          const mine = msg.user.id === user?.id;
          const prev = chat.messages[i - 1];
          const day = toBusinessDateTimeInput(msg.createdAt).slice(0, 10);
          const showDay = !prev || toBusinessDateTimeInput(prev.createdAt).slice(0, 10) !== day;
          return (
            <Fragment key={msg.id}>
              {showDay && (
                <div className="flex items-center gap-3 py-1" role="separator">
                  <span className="h-px flex-1 bg-border" />
                  <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                    {dayLabel(msg.createdAt, now)}
                  </span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              )}
              <div className={cn('flex gap-2.5', isTeam && 'flex-row-reverse')} data-from={isTeam ? 'team' : 'client'}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-foreground">
                  {getInitials(msg.user.name)}
                </span>
                <div className={cn('flex min-w-0 max-w-[85%] flex-col gap-1', isTeam ? 'items-end' : 'items-start')}>
                  <div className="flex items-baseline gap-2 text-xs">
                    <span className="font-semibold text-foreground">{mine ? 'Vos' : msg.user.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {toBusinessDateTimeInput(msg.createdAt).slice(11, 16)}
                    </span>
                  </div>
                  {!isAttachmentOnly(msg) && (
                    <div
                      className={cn(
                        'whitespace-pre-wrap wrap-break-word rounded-2xl px-3.5 py-2 text-sm leading-relaxed',
                        isTeam
                          ? 'rounded-tr-sm bg-primary text-primary-foreground'
                          : 'rounded-tl-sm bg-secondary text-secondary-foreground',
                      )}
                    >
                      {msg.content}
                    </div>
                  )}
                  {msg.files?.map((f) =>
                    f.mimeType?.startsWith('image/') ? (
                      <ChatImage key={f.id} src={f.url} alt={f.originalName} className="max-h-60 max-w-[240px]" />
                    ) : (
                      <a
                        key={f.id}
                        href={f.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={f.originalName}
                        className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs hover:bg-muted"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate font-medium text-foreground">{f.originalName}</span>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{fileSize(f.size)}</span>
                      </a>
                    ),
                  )}
                </div>
              </div>
            </Fragment>
          );
        })}
        {chat.messages.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {chat.accessDenied ? (
              <>
                No tenés acceso a este chat.
                <span className="mt-1 block">
                  Los mensajes existen; pedí que te agreguen al canal del ticket para verlos.
                </span>
              </>
            ) : (
              'No hay mensajes aún.'
            )}
          </p>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-4 py-3 lg:px-6">
        {chat.pending.length > 0 && (
          <div className={cn('mb-2 flex flex-wrap gap-2', chat.sending && 'pointer-events-none opacity-60')}>
            {chat.pending.map((p) => (
              <div key={p.id} className="relative">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.preview} alt={p.file.name} className="h-16 w-16 rounded-lg border border-border object-cover" />
                ) : (
                  <div className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-muted px-1">
                    <Paperclip className="h-4 w-4 text-muted-foreground" />
                    <span className="w-full truncate text-center text-[9px] text-muted-foreground">{p.file.name}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => chat.removePending(p.id)}
                  aria-label="Quitar adjunto"
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm hover:opacity-90"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2">
          <Textarea
            value={chat.newMessage}
            onChange={(e) => chat.setNewMessage(e.target.value)}
            onPaste={chat.handlePaste}
            onKeyDown={chat.handleKeyDown}
            placeholder={chat.accessDenied ? 'No tenés acceso a este chat' : 'Escribí un mensaje o pegá una imagen'}
            aria-label="Mensaje para el cliente"
            disabled={chat.accessDenied}
            rows={3}
            className="min-h-[76px] max-h-40 flex-1 resize-none text-sm"
          />
          {/* Arriba a la derecha: abajo queda el botón flotante del asistente. */}
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-muted-foreground"
              onClick={() => chat.fileInputRef.current?.click()}
              disabled={chat.sending || chat.accessDenied}
              aria-label="Adjuntar archivo"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <Button size="sm" className="h-9 gap-1.5" onClick={chat.handleSend} disabled={!chat.canSend}>
              {chat.sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar
            </Button>
            <input ref={chat.fileInputRef} type="file" multiple className="hidden" onChange={chat.handleFileSelect} accept={CHAT_ACCEPT} />
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          <kbd className="rounded border border-border bg-muted px-1 font-mono text-[10px]">Enter</kbd> envía. Imágenes,
          PDF, CSV, TXT y Office hasta 10 MB. El cliente ve este chat; lo interno va en Notas internas.
        </p>
      </div>
    </div>
  );
}
