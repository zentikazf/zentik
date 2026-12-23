'use client';

import { useRef, useEffect, Fragment } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send, Paperclip, X, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { cn, getInitials } from '@/lib/utils';
import { ChatImage } from '@/components/tickets/chat-image';
import { CHAT_ACCEPT, dayKey, dayLabel, isAttachmentOnly, useTicketChat } from './use-ticket-chat';

interface TicketChatProps {
  channelId: string | null | undefined;
  className?: string;
}

/**
 * Componente de chat reusable para tickets.
 * Reproduce la UI/UX del chat actual de tickets/[id]/page.tsx
 * para mantener la experiencia que les gusto a los gerentes,
 * pero ahora encapsulado para que pueda vivir dentro del panel lateral.
 *
 * La lógica (socket, subidas, pegar imagen, reintentos) vive en `useTicketChat` (#80 E).
 */
export function TicketChat({ channelId, className }: TicketChatProps) {
  const { user } = useAuth();
  const {
    messages,
    accessDenied,
    newMessage,
    setNewMessage,
    sending,
    pending,
    removePending,
    handleSend,
    handleFileSelect,
    handlePaste,
    handleKeyDown,
    fileInputRef,
  } = useTicketChat(channelId);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      const el = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (el) (el as HTMLElement).scrollTop = (el as HTMLElement).scrollHeight;
    }
  }, [messages]);

  if (!channelId) {
    return (
      <div className={cn('flex flex-col rounded-xl border border-border bg-card', className)}>
        <p className="text-center text-xs text-muted-foreground py-8">
          Canal de chat no disponible
        </p>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col rounded-xl border border-border bg-card min-h-0', className)}>
      <ScrollArea className="flex-1 min-h-0" ref={scrollRef}>
        <div className="p-3 space-y-3">
          {messages.map((msg, i) => {
            const isTeam = msg.senderType !== 'client';
            const isMyMessage = msg.user.id === user?.id;
            const operatorLabel = isMyMessage ? 'Tu' : msg.user.name;
            // Separador solo cuando CAMBIA el dia respecto del mensaje anterior
            // (y siempre en el primero). La hora se queda en cada mensaje: el
            // separador se suma, no reemplaza.
            const createdAt = new Date(msg.createdAt);
            const prev = messages[i - 1];
            const showDaySeparator =
              !prev || dayKey(new Date(prev.createdAt)) !== dayKey(createdAt);
            return (
              <Fragment key={msg.id}>
              {showDaySeparator && (
                <div className="flex items-center gap-2 pt-1">
                  <div className="h-px flex-1 bg-border" />
                  <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                    {dayLabel(createdAt)}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}
              <div
                className={cn('flex gap-2 max-w-[85%]', isTeam ? 'ml-auto flex-row-reverse' : '')}
              >
                <div
                  className={cn(
                    'h-7 w-7 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold',
                    isTeam ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
                  )}
                >
                  {getInitials(msg.user.name)}
                </div>
                <div className={cn('flex flex-col gap-1', isTeam ? 'items-end' : 'items-start')}>
                  {!isAttachmentOnly(msg) && (
                    <div
                      className={cn(
                        'rounded-2xl px-3 py-1.5 text-sm leading-relaxed',
                        isTeam
                          ? 'bg-primary text-primary-foreground rounded-tr-sm'
                          : 'bg-secondary text-secondary-foreground rounded-tl-sm',
                      )}
                    >
                      {msg.content}
                    </div>
                  )}
                  {msg.files && msg.files.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      {msg.files.map((f) =>
                        f.mimeType?.startsWith('image/') ? (
                          <ChatImage
                            key={f.id}
                            src={f.url}
                            alt={f.originalName}
                            className="max-h-60 max-w-[240px]"
                          />
                        ) : (
                          <a
                            key={f.id}
                            href={f.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={f.originalName}
                            className="flex items-center gap-2 rounded-lg border border-border bg-background/80 px-3 py-2 text-xs hover:bg-muted/50 transition-colors"
                          >
                            <Paperclip className="h-4 w-4 text-primary shrink-0" />
                            <span className="truncate font-medium text-foreground">{f.originalName}</span>
                          </a>
                        ),
                      )}
                    </div>
                  )}
                  <span
                    className="text-[10px] text-muted-foreground px-1"
                    title={createdAt.toLocaleString('es-PY', { dateStyle: 'long', timeStyle: 'short' })}
                  >
                    {isTeam && <span className="font-medium mr-1">{operatorLabel}</span>}
                    {createdAt.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
              </Fragment>
            );
          })}
          {messages.length === 0 && (
            <div className="text-center py-8 text-xs text-muted-foreground">
              {accessDenied ? (
                <>
                  No tenés acceso a este chat.
                  <span className="mt-1 block">
                    Los mensajes existen; pedí que te agreguen al canal del ticket para verlos.
                  </span>
                </>
              ) : (
                'No hay mensajes aun.'
              )}
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="p-2 border-t border-border">
        {/* Preview de adjuntos pendientes (imagenes con thumbnail, resto como chip) */}
        {pending.length > 0 && (
          <div className={cn('flex flex-wrap gap-2 mb-2', sending && 'opacity-60 pointer-events-none')}>
            {pending.map((p) => (
              <div key={p.id} className="relative">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.preview}
                    alt={p.file.name}
                    className="h-16 w-16 rounded-lg border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-muted px-1">
                    <Paperclip className="h-4 w-4 text-muted-foreground" />
                    <span className="w-full truncate text-center text-[9px] text-muted-foreground">
                      {p.file.name}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removePending(p.id)}
                  aria-label="Quitar adjunto"
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm hover:opacity-90"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onPaste={handlePaste}
            placeholder={accessDenied ? 'No tenés acceso a este chat' : 'Escribe un mensaje o pega una imagen...'}
            disabled={accessDenied}
            className="min-h-[40px] max-h-32 resize-none text-sm"
            rows={1}
            onKeyDown={handleKeyDown}
          />
          <div className="flex flex-col gap-1">
            <Button
              size="sm"
              onClick={handleSend}
              disabled={(!newMessage.trim() && pending.length === 0) || sending || accessDenied}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-muted-foreground"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending || accessDenied}
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={handleFileSelect}
              accept={CHAT_ACCEPT}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
