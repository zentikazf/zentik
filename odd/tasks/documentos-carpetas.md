# documentos-carpetas (front)

Objective: the team's document screens (project files page and the client documents section) show the folder tree built by the backend spec `documentos-carpetas` (zentik-backend, `docs/specs/documentos-carpetas/`, approved 2026-12-14) and let the team create, rename, move, show/hide and delete folders, move documents and upload into a folder; the two portal document pages show the client only the visible branch, read-only.
Branch: `feat/documentos-carpetas` (from develop f01e63e). Route: ODD (the SDD spec lives in zentik-backend; this is its T6). Runner: `node --test` (node:test over `tests/*.test.cjs`); typecheck `pnpm exec tsc --noEmit`; build `pnpm build`.

## Specs

Approved IDs, quoted verbatim from `zentik-backend/docs/specs/documentos-carpetas/requirements.md`. This ledger implements their front side only; the backend enforces them. DOC-R4, R5, R6, R21, R22 and R25 to R28 need no front code: the backend rejects or filters, and the front shows the backend's message.

- **DOC-R1**: "WHEN a manager of a project creates a folder in that project with a name and, optionally, a parent folder, the system SHALL save the folder in that project's tree under that parent, or at the root when no parent is given."
- **DOC-R2**: "WHEN a manager of a client creates a folder for that client with a name and, optionally, a parent folder, the system SHALL save the folder in that client's tree under that parent, or at the root when no parent is given."
- **DOC-R3**: "WHEN a folder is created, the system SHALL save it as not visible to the client."
- **DOC-R7**: "IF a request places a folder or a document inside a folder of a different tree, THEN the system SHALL reject it with HTTP 400, the code `FOLDER_OTHER_TREE` and the message "La carpeta no pertenece a este proyecto o cliente"."
- **DOC-R8**: "IF a folder name, trimmed and compared without case, already exists among the non-deleted folders that share its parent in the same tree, THEN the system SHALL reject the create or rename with HTTP 409, the code `FOLDER_NAME_TAKEN` and the message "Ya existe una carpeta con ese nombre en este lugar"."
- **DOC-R9**: "IF a folder name is empty after trimming or longer than 120 characters, THEN the system SHALL reject the create or rename with HTTP 400."
- **DOC-R10**: "IF creating or moving a folder would leave any folder deeper than level 5, THEN the system SHALL reject it with HTTP 400, the code `FOLDER_TOO_DEEP` and the message "Se permiten hasta 5 niveles de carpetas"."
- **DOC-R11**: "WHEN a manager renames a folder, the system SHALL save the new name and keep the folder's parent, visibility mark and contents."
- **DOC-R12**: "WHEN a manager moves a folder to another folder of the same tree or to the root, the system SHALL save the new parent and keep every subfolder and document inside the moved folder."
- **DOC-R13**: "IF a manager moves a folder into itself or into one of its descendants, THEN the system SHALL reject it with HTTP 400, the code `FOLDER_CYCLE` and the message "No es posible mover una carpeta dentro de sí misma"."
- **DOC-R14**: "WHEN a manager uploads a document to a project or a client and names a folder of that same tree, the system SHALL save the document inside that folder."
- **DOC-R15**: "WHEN a manager moves a document to a folder of the same tree or to the root, the system SHALL save that folder as the document's folder."
- **DOC-R16**: "The system SHALL place every document that has no folder, including every document that existed before this change, at the root of its tree."
- **DOC-R17**: "WHEN a manager marks a folder visible or hidden, the system SHALL change the mark of that folder only and leave the marks of its subfolders and documents as they were."
- **DOC-R18**: "WHEN a team member lists the tree of a project or a client, the system SHALL return every non-deleted folder of that tree with its id, name, parent and visibility mark, and every non-deleted document of that tree with its folder, without task, chat or comment attachments and without a row limit."
- **DOC-R19**: "WHILE a folder or any of its ancestor folders is hidden, the system SHALL omit that folder, its subfolders and the documents inside them from every portal document listing, including documents marked visible."
- **DOC-R20**: "WHEN a client user lists through the portal the documents of one of their projects or their own client documents, the system SHALL return the folders of the visible branch with their parent and each listed document with its folder."
- **DOC-R23**: "WHEN a manager deletes a folder that has no non-deleted subfolder and no non-deleted document, the system SHALL mark the folder deleted and stop returning it in every listing."
- **DOC-R24**: "IF a manager deletes a folder that still has a non-deleted subfolder or document, THEN the system SHALL reject it with HTTP 409, the code `FOLDER_NOT_EMPTY` and the message "La carpeta tiene contenido. Mové o borrá lo que tiene adentro antes de borrarla.", and leave the folder and its contents unchanged."
- **S1** (owner, backend ledger, verbatim): "la carpeta de momento solo lo crean los equipos, el cliente tien que ver la carpeta según cada carpeta se marca como visible o no para el cliente;"
- **S2** (owner, backend ledger, verbatim): "prefiero arbol, me parece mejora, la carpeta oculta esconda todo lo que tiene adentro."
- Routes (backend design.md, verbatim): "`GET|POST /projects/:projectId/document-folders`, `GET|POST /clients/:clientId/document-folders`."; "`PATCH /document-folders/:folderId` (nombre, padre con `null` = raíz, visibilidad) y `DELETE /document-folders/:folderId`."; "`PATCH /documents/:fileId/folder` con `{ folderId: string | null }` (DOC-R15)."; "`GET /projects/:projectId/document-tree` y `GET /clients/:clientId/document-tree` (DOC-R18)."; "`POST /projects/:projectId/documents` y `POST /clients/:clientId/documents` aceptan `folderId` opcional por query"; "Rutas nuevas `GET /portal/projects/:projectId/document-folders` y `GET /portal/client-document-folders` devuelven las carpetas de la rama visible con su padre (DOC-R20)."

## Tasks

| ID | Specs | Route | Status | Evidence |
|---|---|---|---|---|
| F1 | DOC-R1, R2, R10, R12, R13, R16, R19, R24 | inline (no writer reason: one behavior, small) | done | `src/lib/document-folders.ts` + `tests/document-folders.test.cjs`: RED (module missing), GREEN 10/10 (L2) |
| F2 | DOC-R1, R3, R7-R18, R23, R24, S1, S2 | inline | pending | team project files page on `document-tree`, shared folder components |
| F3 | DOC-R2, R3, R7-R18, R23, R24, S1, S2 | inline | pending | client documents section on `document-tree`, same components |
| F4 | DOC-R16, R19, R20, S1, S2 | inline | pending | both portal document pages: visible branch, read-only |
| F5 | all | inline | pending | typecheck, build, `node --test`, rendered check of each screen |

## Log

- **L1** (2026-12-15, owner, verbatim): "Listo, pasemos a hacer todo por favor, es decir panel admin tanto como portal!"
- **L2** (2026-12-15): F1. Pure helpers for the screens: child folders by name (es), path for the breadcrumb, level and the 5-level limit, valid move targets (not itself or a descendant, branch stays within level 5), hidden branch (a folder or an ancestor hidden), documents of a folder (no folder = root), direct contents count. RED: `node --test tests/document-folders.test.cjs` failed loading the missing module. GREEN: 10 pass.
- **L3** (2026-12-15): discovery, not fixed here. Today the project files page reads `GET /projects/:id/files` and the client section `GET /clients/:id/documents`, both paginated with a default of 20 rows, and neither sends `page`/`limit`: a project or client with more than 20 documents shows only the newest 20. F2 and F3 switch to `document-tree`, which has no row limit (DOC-R18), so the team screens stop truncating.
