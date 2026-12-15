'use client';

import { PortalDocumentBrowser } from '@/components/portal/portal-document-browser';

export default function PortalClientDocumentsPage() {
  return (
    <PortalDocumentBrowser
      documentsPath="/portal/client-documents"
      foldersPath="/portal/client-document-folders"
      downloadPath={(id) => `/portal/client-documents/${id}/download`}
      subtitle="Documentos generales compartidos por el equipo (contratos, reportes, etc.)."
      emptyTitle="Aún no hay documentos compartidos contigo"
      emptyText="Cuando el equipo te comparta un documento general, aparecerá acá."
    />
  );
}
