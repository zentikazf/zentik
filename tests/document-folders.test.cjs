// Carpetas de documentos (front de la spec documentos-carpetas de zentik-backend).
// Las reglas las hace cumplir el backend; estas funciones arman lo que el front muestra y ofrece.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const {
  MAX_FOLDER_DEPTH,
  childFolders,
  folderPath,
  folderPathLabel,
  folderLevel,
  canCreateFolderIn,
  folderMoveTargets,
  isHiddenBranch,
  visibleToClientIn,
  documentsIn,
  countContents,
  sortByName,
} = loader()("src/lib/document-folders.ts");

// Raíz
// ├── Contratos (visible)
// │   └── 2026 (oculta)
// │       └── Anexos (visible)
// └── borradores (oculta)
const f = (id, name, parentId, clientVisible = true) => ({ id, name, parentId, clientVisible });
const TREE = [
  f("anexos", "Anexos", "c2026"),
  f("contratos", "Contratos", null),
  f("borr", "borradores", null, false),
  f("c2026", "2026", "contratos", false),
];

test("[DOC-R1] [DOC-R2] las subcarpetas de un lugar salen ordenadas por nombre, sin distinguir mayúsculas", () => {
  assert.deepEqual(childFolders(TREE, null).map((x) => x.id), ["borr", "contratos"]);
  assert.deepEqual(childFolders(TREE, "contratos").map((x) => x.id), ["c2026"]);
  assert.deepEqual(childFolders(TREE, "anexos"), []);
});

test("el camino de una carpeta va de la raíz hacia ella", () => {
  assert.deepEqual(folderPath(TREE, "anexos").map((x) => x.id), ["contratos", "c2026", "anexos"]);
  assert.deepEqual(folderPath(TREE, null), []);
  assert.equal(folderPathLabel(TREE, "anexos"), "Contratos / 2026 / Anexos");
});

test("una carpeta que ya no está en el árbol (otro la borró) no tiene camino", () => {
  assert.deepEqual(folderPath(TREE, "no-existe"), []);
});

test("[DOC-R10] el nivel cuenta desde 1 en la raíz y no se crean carpetas debajo del nivel 5", () => {
  assert.equal(MAX_FOLDER_DEPTH, 5);
  assert.equal(folderLevel(TREE, "contratos"), 1);
  assert.equal(folderLevel(TREE, "anexos"), 3);
  const deep = [f("l1", "1", null), f("l2", "2", "l1"), f("l3", "3", "l2"), f("l4", "4", "l3"), f("l5", "5", "l4")];
  assert.equal(canCreateFolderIn(deep, null), true);
  assert.equal(canCreateFolderIn(deep, "l4"), true);
  assert.equal(canCreateFolderIn(deep, "l5"), false);
});

test("[DOC-R13] una carpeta no se ofrece como destino de sí misma ni de sus subcarpetas", () => {
  const targets = folderMoveTargets(TREE, "contratos").map((x) => x.id);
  assert.deepEqual(targets, ["borr"]);
});

test("[DOC-R12] [DOC-R10] solo se ofrecen destinos donde la rama movida no pasa del nivel 5", () => {
  // rama de 3 niveles (a > b > c): entra en un destino de nivel 2, no en uno de nivel 3
  const tree = [
    f("a", "a", null), f("b", "b", "a"), f("c", "c", "b"),
    f("x1", "x1", null), f("x2", "x2", "x1"), f("x3", "x3", "x2"),
  ];
  assert.deepEqual(folderMoveTargets(tree, "a").map((x) => x.id), ["x1", "x2"]);
});

test("[DOC-R19] una carpeta queda oculta para el cliente si ella o alguna de arriba está oculta", () => {
  assert.equal(isHiddenBranch(TREE, "contratos"), false);
  assert.equal(isHiddenBranch(TREE, "c2026"), true);
  assert.equal(isHiddenBranch(TREE, "anexos"), true, "Anexos está marcada visible pero cuelga de 2026, oculta");
  assert.equal(isHiddenBranch(TREE, null), false, "la raíz no se oculta");
});

test("[DOC-R16] un documento sin carpeta está en la raíz", () => {
  const docs = [{ id: "d1", folderId: null }, { id: "d2", folderId: "contratos" }, { id: "d3" }];
  assert.deepEqual(documentsIn(docs, null).map((d) => d.id), ["d1", "d3"]);
  assert.deepEqual(documentsIn(docs, "contratos").map((d) => d.id), ["d2"]);
});

test("[DOC-R24] el contenido de una carpeta suma sus subcarpetas y documentos directos", () => {
  const docs = [{ id: "d1", folderId: "contratos" }, { id: "d2", folderId: "c2026" }];
  assert.equal(countContents(TREE, docs, "contratos"), 2);
  assert.equal(countContents(TREE, docs, "anexos"), 0);
});

test("ordenar por nombre usa el orden del español", () => {
  const sorted = sortByName([{ name: "Zeta" }, { name: "árbol" }, { name: "Beta" }]).map((x) => x.name);
  assert.deepEqual(sorted, ["árbol", "Beta", "Zeta"]);
});

test("[DOC-R19] dentro de una carpeta oculta el cliente no ve nada, aunque esté marcado visible", () => {
  const items = [{ id: "v", clientVisible: true }, { id: "o", clientVisible: false }, { id: "u" }];
  assert.deepEqual(visibleToClientIn(TREE, "contratos", items).map((x) => x.id), ["v"]);
  assert.deepEqual(visibleToClientIn(TREE, null, items).map((x) => x.id), ["v"], "la raíz no se oculta");
  assert.deepEqual(visibleToClientIn(TREE, "c2026", items), [], "2026 está oculta");
  assert.deepEqual(visibleToClientIn(TREE, "anexos", items), [], "Anexos cuelga de 2026, oculta");
});

test("[DOC-R10] [DOC-R13] con 5 niveles: dónde se puede crear y a dónde se puede mover", () => {
  const n = (id, parentId) => ({ id, name: id, parentId, clientVisible: true });
  const chain = [n("a", null), n("b", "a"), n("c", "b"), n("d", "c"), n("e", "d")];
  assert.equal(canCreateFolderIn(chain, "e"), false);
  assert.equal(canCreateFolderIn(chain, "d"), true);
  assert.deepEqual(folderMoveTargets(chain, "a").map((x) => x.id), [], "una rama de 5 niveles solo cabe en la raíz");
  const tree = [...chain, n("x", null), n("y", "x")];
  assert.deepEqual(folderMoveTargets(tree, "x").map((x) => x.id).sort(), ["a", "b", "c"]);
  assert.deepEqual(folderMoveTargets(tree, "e").map((x) => x.id).sort(), ["a", "b", "c", "d", "x", "y"]);
});
