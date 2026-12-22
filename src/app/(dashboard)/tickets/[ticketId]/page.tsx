import { redirect } from 'next/navigation';

interface PageProps {
  params: Promise<{ ticketId: string }>;
}

/**
 * Backward compatibility: la página dedicada de detalle de ticket
 * fue reemplazada por el panel lateral en /tickets.
 * Cualquier link viejo se redirige preservando el ticketId.
 */
export default async function TicketDetailRedirect({ params }: PageProps) {
  const { ticketId } = await params;
  redirect(`/tickets?ticket=${ticketId}&panel=open`);
}
