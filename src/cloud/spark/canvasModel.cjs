// /src/cloud/spark/canvasModel.cjs
'use strict';

const { TYPES, SOURCE_TYPES } = require('../../domain/canvas.cjs');
const { validateWbs } = require('../../domain/governanceCore.cjs');
const { utf8Bytes } = require('../../store/importFiles.cjs');
const { id, canonicalText } = require('./model.cjs');

const governanceSourceKinds = {risk:'risk',wbs:'wbs',sprint:'sprint',document:'pm-doc'};
function canvasSourceKey(type, sourceId) {
  return id((governanceSourceKinds[type] ?? type)+'-'+id(sourceId));
}

const MAX_ROWS = 1000;
const MAX_BOARD_BYTES = 8 * 1024 * 1024;
const MAX_ROW_BYTES = 64 * 1024;
const MAX_PAYLOAD_BYTES = 48 * 1024;
const kinds = ['object', 'connector', 'thread', 'message'];

function requireValid(condition, field) {
  if (!condition) throw Object.assign(new Error('Invalid shared Canvas ' + field), { code: 'invalid-argument' });
}
function fields(value, names) {
  requireValid(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Object.keys(value).length === names.length &&
    names.every(name => Object.hasOwn(value, name)), 'fields');
}
function text(value, max, required = false) {
  requireValid(canonicalText(value, max, required) &&
    !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/.test(value), 'text');
}
function number(value, min, max, integer = false) {
  requireValid(Number.isFinite(value) && value >= min && value <= max &&
    (!integer || Number.isInteger(value)), 'number');
}
function point(value, limit) {
  number(value.x, -limit, limit);
  number(value.y, -limit, limit);
}
function color(value) {
  requireValid(value === '' || (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)), 'color');
}
function rowKey(kind, value) {
  requireValid(kinds.includes(kind), 'row kind');
  return id(kind + '-' + id(value));
}
function reference(value, optional = false) {
  if (!optional || value !== '') rowKey('object', value);
}
function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}
function diagramNodes(nodes) {
  requireValid(Array.isArray(nodes) && nodes.length <= 500, 'diagram nodes');
  for (const node of nodes) {
    fields(node, ['id', 'parent', 'name', 'hours']);
    text(node.id, 200, true);
    if (node.parent !== null) text(node.parent, 200, true);
    text(node.name, 300);
    number(node.hours, 0, 1e9);
  }
  requireValid(nodes.some(node => node.id === 'w0' && node.parent === null), 'diagram root');
  validateWbs(nodes);
}
function decodePayload(data) {
  const { type, payload } = data;
  requireValid(typeof payload === 'string' && utf8Bytes(payload) <= MAX_PAYLOAD_BYTES &&
    [...payload].length <= 12000, 'payload size');
  if (!['draw', 'diagram', 'linked'].includes(type)) {
    requireValid(payload === '', 'object payload');
    return {};
  }
  const value = JSON.parse(payload);
  if (type === 'draw') {
    fields(value, ['points', 'strokeWidth']);
    number(value.strokeWidth, 1, 48);
    requireValid(Array.isArray(value.points) && value.points.length <= 2000, 'drawing points');
    for (const item of value.points) {
      fields(item, ['x', 'y']);
      point(item, 20000);
    }
  } else if (type === 'diagram') {
    fields(value, ['diagramType', 'direction', 'nodes']);
    requireValid(['tree', 'fishbone', 'mind'].includes(value.diagramType) &&
      ['right', 'down'].includes(value.direction), 'diagram variant');
    diagramNodes(value.nodes);
  } else {
    if (data.sourceMode === 'live') fields(value, []);
    else validateSnapshot(value);
  }
  requireValid(stable(value) === payload, 'payload encoding');
  return value;
}
function validateSourceLayout(value) {
  fields(value, ['view','direction','scopeType','scopeId']);
  requireValid(['tree','fishbone','mind'].includes(value.view) &&
    ['right','down'].includes(value.direction) &&
    ['project','phase','sprint','milestones'].includes(value.scopeType), 'snapshot layout');
  if (value.scopeId !== '') id(value.scopeId);
}
function validateSnapshot(value) {
  const allowed = ['title','lines','kind','originProjectId','capturedAt'];
  if (value && Object.hasOwn(value,'layout')) allowed.push('layout');
  if (value?.kind === 'diagram') {
    allowed.push('nodes');
    if (Object.hasOwn(value,'view')) allowed.push('view');
    if (Object.hasOwn(value,'direction')) allowed.push('direction');
  }
  if (value?.kind === 'roadmap') {
    allowed.push('tasks');
    if (Object.hasOwn(value,'phases')) allowed.push('phases');
  }
  fields(value, allowed);
  requireValid(['card','diagram','roadmap'].includes(value.kind), 'snapshot kind');
  id(value.originProjectId);
  requireValid(typeof value.capturedAt === 'string' && Number.isFinite(Date.parse(value.capturedAt)) &&
    new Date(value.capturedAt).toISOString() === value.capturedAt, 'snapshot time');
  text(value.title, 300);
  requireValid(Array.isArray(value.lines) && value.lines.length <= 1000, 'snapshot lines');
  value.lines.forEach(line => text(line, 2000));
  if (value.layout !== undefined) validateSourceLayout(value.layout);
  if (value.kind === 'diagram') {
    diagramNodes(value.nodes);
    if (value.view !== undefined) requireValid(['tree','fishbone','mind'].includes(value.view), 'snapshot diagram view');
    if (value.direction !== undefined) requireValid(['right','down'].includes(value.direction), 'snapshot diagram direction');
  }
  if (value.kind === 'roadmap') {
    requireValid(Array.isArray(value.tasks) && value.tasks.length <= 1000, 'snapshot tasks');
    const { validDay } = require('../../domain/calendar.cjs');
    for (const task of value.tasks) {
      const optional = ['status','priority','owner','phaseId','sprintId','milestone'].filter(field=>task&&Object.hasOwn(task,field));
      fields(task, ['id','title','start','due',...optional]);
      id(task.id);
      text(task.title,300);
      requireValid((task.start === '' || validDay(task.start)) &&
        (task.due === '' || validDay(task.due)) &&
        (!task.start || !task.due || task.start <= task.due), 'snapshot dates');
      for (const field of ['status','priority','owner']) if (Object.hasOwn(task,field)) text(task[field],120);
      for (const field of ['phaseId','sprintId']) if (task[field] !== undefined && task[field] !== '') id(task[field]);
      if (Object.hasOwn(task,'milestone')) requireValid(typeof task.milestone === 'boolean', 'milestone');
    }
    if (value.phases !== undefined) {
      requireValid(Array.isArray(value.phases) && value.phases.length <= 1000, 'snapshot phases');
      for (const phase of value.phases) {
        fields(phase,['id','name']);
        id(phase.id);
        text(phase.name,300);
      }
    }
  }
}
function validateData(kind, data) {
  switch (kind) {
    case 'object': {
      fields(data, ['type', 'x', 'y', 'width', 'height', 'zIndex', 'locked', 'groupId', 'members',
        'text', 'color', 'payload', ...(data?.type === 'linked' ? ['sourceType', 'sourceMode', 'sourceId'] : [])]);
      requireValid(TYPES.includes(data.type) && typeof data.locked === 'boolean', 'object type or lock');
      point(data, 1e6);
      number(data.width, 40, 20000);
      number(data.height, 32, 20000);
      number(data.zIndex, -1e9, 1e9, true);
      reference(data.groupId, true);
      requireValid(Array.isArray(data.members) && data.members.length <= 3 &&
        new Set(data.members).size === data.members.length &&
        (data.type === 'frame' ? data.groupId === '' : data.members.length === 0), 'frame membership');
      data.members.forEach(member => reference(member));
      text(data.text, 12000);
      color(data.color);
      if (data.type === 'linked') {
        id(data.sourceId);
        requireValid(SOURCE_TYPES.includes(data.sourceType) &&
          (data.sourceMode === 'snapshot' ||
            (data.sourceMode === 'live' && (['task','project','risk','wbs','sprint','document'].includes(data.sourceType) &&
              !(data.sourceType === 'risk' && data.sourceId === 'register') &&
              !(data.sourceType === 'wbs' && data.sourceId === 'w0')))), 'source');
      }
      decodePayload(data);
      break;
    }
    case 'connector':
      fields(data, ['from', 'to', 'label', 'style', 'arrow', 'color']);
      reference(data.from);
      reference(data.to);
      requireValid(data.from !== data.to && ['curve', 'straight', 'elbow'].includes(data.style) &&
        typeof data.arrow === 'boolean', 'connector');
      text(data.label, 200);
      color(data.color);
      break;
    case 'thread':
      fields(data, ['objectId', 'x', 'y', 'resolved']);
      reference(data.objectId, true);
      point(data, 1e6);
      requireValid(typeof data.resolved === 'boolean', 'thread resolution');
      break;
    case 'message':
      fields(data, ['threadId', 'text', 'authorUid', ...(Object.hasOwn(data || {}, 'provenance') ? ['provenance'] : [])]);
      rowKey('thread', data.threadId);
      text(data.text, 4000, true);
      id(data.authorUid);
      if (Object.hasOwn(data, 'provenance')) text(data.provenance, 180, true);
      break;
    default:
      requireValid(false, 'row kind');
  }
  return data;
}
function validateWorkingSet(rows, projectId, boardId) {
  id(projectId);
  id(boardId);
  requireValid(Array.isArray(rows) && rows.length <= MAX_ROWS, 'working set row count');
  const byKey = new Map();
  let bytes = 0;
  for (const row of rows) {
    const key = rowKey(row.kind, row.id);
    requireValid(row.projectId === projectId && row.boardId === boardId &&
      row.canvasVersion === 1 && !byKey.has(key), 'row scope or duplicate identity');
    validateData(row.kind, row.data);
    const size = utf8Bytes(JSON.stringify(row));
    requireValid(size <= MAX_ROW_BYTES, 'row size');
    bytes += size;
    requireValid(bytes <= MAX_BOARD_BYTES, 'working set size');
    byKey.set(key, row);
  }
  return byKey;
}
module.exports = { MAX_ROWS, MAX_BOARD_BYTES, MAX_ROW_BYTES, MAX_PAYLOAD_BYTES,
  rowKey, canvasSourceKey, stable, validateData, decodePayload, validateWorkingSet };

const Canvas = require('../../domain/canvas.cjs');
const { incarnation } = require('./model.cjs');
const { epochFields } = require('./lifecycle.cjs');

const live = row => !!row && incarnation(row.lifecycle).state === 'active';
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function projectBoard(header, byKey, viewport) {
  const objects = [];
  const connectors = [];
  const threads = [];
  const unavailable = [];
  const replies = new Map();
  const object = key => byKey.get(rowKey('object', key));
  const visibleThread = row => live(row) && (!row.data.objectId || live(object(row.data.objectId)));
  for (const row of byKey.values()) {
    if (!live(row)) {
      unavailable.push(row);
      continue;
    }
    const data = row.data;
    if (row.kind === 'object') {
      const frame = data.groupId && object(data.groupId);
      if ((data.groupId && (!live(frame) || frame.data.type !== 'frame' ||
        !frame.data.members.includes(row.id))) || data.members.some(member => {
        const child = object(member);
        return !live(child) || child.data.type === 'frame' || child.data.groupId !== row.id;
      })) {
        unavailable.push(row);
        continue;
      }
      const { members, payload, sourceMode, sourceType, sourceId, ...geometry } = data;
      const specialized = decodePayload(data);
      if (data.type === 'linked') {
        geometry.sourceLink = { mode: sourceMode, sourceType, sourceId, projectId: header.projectId };
        if (sourceMode === 'snapshot') {
          const { originProjectId, capturedAt, layout, ...snapshot } = specialized;
          Object.assign(geometry.sourceLink, layout, { originProjectId, capturedAt, snapshot, revision: sha256(data.payload) });
        }
      } else Object.assign(geometry, specialized);
      objects.push({ ...geometry, id: row.id, boardId: header.id, createdAt: asDate(row.createdAt),
        updatedAt: asDate(row.updatedAt) });
    } else if (row.kind === 'connector') {
      if (live(object(data.from)) && live(object(data.to))) connectors.push({ ...data, id: row.id });
      else unavailable.push(row);
    } else if (row.kind === 'thread') {
      if (visibleThread(row)) threads.push({ ...data, id: row.id,
        resolvedAt: data.resolved ? asDate(row.resolvedAt) : null });
      else unavailable.push(row);
    } else if (visibleThread(byKey.get(rowKey('thread', data.threadId)))) {
      const messages = replies.get(data.threadId) || [];
      messages.push({ id: row.id, authorId: data.authorUid, text: data.text, at: asDate(row.createdAt) });
      replies.set(data.threadId, messages);
    } else unavailable.push(row);
  }
  const ordered = objects.sort((a, b) => a.zIndex - b.zIndex || byId(a, b));
  const visibleObjects = new Set(ordered.map(object => object.id));
  return {
    board: { id: header.id, projectId: header.projectId, schemaVersion: Canvas.VERSION,
      ownerId: Canvas.LOCAL_OWNER, grants: [], title: header.title, revision: header.revision,
      createdAt: asDate(header.createdAt), updatedAt: asDate(header.updatedAt),
      archivedAt: live(header) ? null : asDate(header.updatedAt), viewport,
      objects: ordered.map((object, zIndex) => ({ ...object, zIndex })),
      connectors: connectors.filter(edge => visibleObjects.has(edge.from) && visibleObjects.has(edge.to)),
      threads: threads.filter(thread => !thread.objectId || visibleObjects.has(thread.objectId)).map(thread => ({
        ...thread, messages: (replies.get(thread.id) || []).sort((a, b) => a.at.localeCompare(b.at) || byId(a, b)),
      })) },
    unavailable,
  };
}
function asDate(value) {
  const date = typeof value === 'string' ? new Date(value) : typeof value?.toDate === 'function' ? value.toDate() :
    new Date(backupTimestamp(value).seconds * 1000 + Math.floor(value.nanoseconds / 1e6));
  requireValid(date && Number.isFinite(date.getTime()), 'timestamp');
  return date.toISOString();
}

function referenceKeys(kind, data, records) {
  const object = key => rowKey('object', key);
  if (kind === 'connector') return [object(data.from), object(data.to)];
  if (kind === 'object') return data.groupId ? [object(data.groupId)] : [];
  if (kind === 'thread') return data.objectId ? [object(data.objectId)] : [];
  if (kind === 'message') {
    const key = rowKey('thread', data.threadId);
    const thread = records.get(key);
    return thread?.data.objectId ? [key, object(thread.data.objectId)] : [key];
  }
  return [];
}

function normalizeIntent(input) {
  if (input?.kind === 'canvas-header') {
    fields(input, ['kind', 'projectId', 'boardId', 'actor', 'mutationId', 'projectEpoch', 'boardEpoch',
      'revision', 'action', 'title']);
    const { projectId, boardId, actor, mutationId, action, revision, title } = input;
    [projectId, boardId, actor, mutationId].forEach(id);
    const scope = epochFields(input, ['projectEpoch', 'boardEpoch']);
    requireValid(Number.isSafeInteger(input.projectEpoch) && Number.isSafeInteger(input.boardEpoch), 'header epochs');
    number(revision, 0, Number.MAX_SAFE_INTEGER - 1, true);
    requireValid(['create', 'patch', 'archive', 'restore'].includes(action), 'header action');
    requireValid(action === 'create' ? revision === 0 && scope.boardEpoch === 0 :
      revision > 0 && (action === 'restore') === (scope.boardEpoch % 2 === 1), 'header basis');
    requireValid(['create', 'patch'].includes(action) ? canonicalText(title, 180, true) : title === null, 'header title');
    return { kind: 'canvas-header', projectId, boardId, actor, mutationId, ...scope, action, revision, title };
  }
  fields(input, ['kind', 'projectId', 'boardId', 'actor', 'mutationId', 'projectEpoch', 'boardEpoch', 'rows']);
  requireValid(input.kind === 'canvas' && Number.isSafeInteger(input.projectEpoch) &&
    Number.isSafeInteger(input.boardEpoch), 'intent scope');
  const scope = epochFields(input, ['projectEpoch', 'boardEpoch']);
  const { projectId, boardId, actor, mutationId } = input;
  [projectId, boardId, actor, mutationId].forEach(id);
  requireValid(Array.isArray(input.rows) && input.rows.length > 0 && input.rows.length <= 4, 'command size');
  const keys = new Set();
  const rows = input.rows.map(row => {
    fields(row, ['id', 'kind', 'revision', 'epoch', 'action', 'base', 'desired', 'references']);
    const key = rowKey(row.kind, row.id);
    requireValid(!keys.has(key), 'duplicate command target');
    keys.add(key);
    number(row.revision, 0, Number.MAX_SAFE_INTEGER - 1, true);
    number(row.epoch, 0, Number.MAX_SAFE_INTEGER - 1, true);
    requireValid(['create', 'patch', 'archive', 'restore'].includes(row.action), 'command action');
    requireValid(row.action === 'create' ? row.revision === 0 && row.epoch === 0 && row.base === null :
      row.revision > 0 && (row.action === 'restore') === (row.epoch % 2 === 1), 'command basis');
    if (row.base !== null) validateData(row.kind, row.base);
    validateData(row.kind, row.desired);
    requireValid(!!row.references && typeof row.references === 'object' &&
      !Array.isArray(row.references) && Object.keys(row.references).length <= 3, 'reference epochs');
    for (const [reference, epoch] of Object.entries(row.references)) {
      id(reference);
      number(epoch, 0, Number.MAX_SAFE_INTEGER - 1, true);
      requireValid(epoch % 2 === 0, 'reference lifecycle');
    }
    requireValid(utf8Bytes(stable(row.desired)) <= MAX_ROW_BYTES, 'command row size');
    return JSON.parse(stable(row));
  });
  return { kind: 'canvas', projectId, boardId, actor, mutationId, ...scope, rows };
}

function captureEditBasis({ project, header, records, complete }, board, targets, actor, sourceEpochs) {
  const selected = new Map(), sources = {};
  function capture(key) {
    const row = records.get(key);
    if (!row || selected.has(key)) return;
    selected.set(key, row);
    for (const reference of referenceKeys(row.kind, row.data, records)) capture(reference);
    if (row.kind === 'object') {
      for (const member of row.data.members) capture(rowKey('object', member));
      if (row.data.sourceMode === 'live' && row.data.sourceType !== 'project') {
        const source = canvasSourceKey(row.data.sourceType,row.data.sourceId);
        if (Object.hasOwn(sourceEpochs, source)) sources[source] = sourceEpochs[source];
      }
    }
  }
  targets.forEach(capture);
  return { project, header, records: selected, complete, actor, sourceEpochs: sources,
    board: { ...board, objects: board.objects.filter(row=>selected.has(rowKey('object',row.id))),
      connectors: board.connectors.filter(row=>selected.has(rowKey('connector',row.id))),
      threads: board.threads.filter(row=>selected.has(rowKey('thread',row.id))).map(thread=>({...thread,messages:[]})) } };
}
module.exports.captureEditBasis = captureEditBasis;

function planCommand({ project, header, records, actor, mutationId, changes, sourceEpochs = {} }) {
  const projectState = incarnation(project.lifecycle);
  const boardState = incarnation(header.lifecycle);
  requireValid(projectState.state === 'active' && boardState.state === 'active' &&
    header.state === 'published' && header.projectId === project.id, 'parent state');
  const after = new Map(records);
  for (const change of changes) {
    const key = rowKey(change.kind, change.id);
    const old = records.get(key);
    after.set(key, { ...(old ?? { canvasVersion: 1, projectId: project.id, boardId: header.id }), id: change.id, kind: change.kind, data: change.desired, lifecycle: change.action === 'archive'
      ? { state: 'tombstoned', epoch: incarnation(old?.lifecycle).epoch + 1 }
      : old?.lifecycle });
  }
  validateWorkingSet([...after.values()], project.id, header.id);
  const rows = [];
  for (const change of changes) {
    const { kind, id: targetId, action, desired } = change;
    const old = records.get(rowKey(kind, targetId));
    requireValid((action === 'create') === !old, 'target existence');
    if (action === 'patch' && stable(old.data) === stable(desired)) continue;
    if (kind === 'object' && old?.data.locked) {
      requireValid(action === 'patch' && stable({ ...old.data, locked: false }) === stable(desired), 'locked object');
    }
    const references = {};
    if (action !== 'archive' || ['connector','thread','message'].includes(kind)) {
      for (const key of referenceKeys(kind, desired, after)) {
        const target = records.get(key) || after.get(key);
        if (action === 'archive' && (!live(target) || !live(after.get(key)))) continue;
        requireValid(live(target) && live(after.get(key)), 'reference unavailable');
        if (kind === 'message' && key.startsWith('thread-')) {
          requireValid(!after.get(key).data.resolved, 'thread resolved');
        }
        if (kind === 'object') requireValid(!target.data.locked, 'locked frame');
        references[key] = incarnation(target.lifecycle).epoch;
      }
      if (kind === 'object' && desired.type === 'linked' && desired.sourceMode === 'live') {
        if (desired.sourceType === 'project') {
          requireValid(desired.sourceId === project.id, 'cross-project source');
        } else {
          const key = canvasSourceKey(desired.sourceType,desired.sourceId);
          requireValid(Object.hasOwn(sourceEpochs, key), 'unverified source');
          references[key] = sourceEpochs[key];
        }
      }
    }
    if (kind === 'object' && old?.data.groupId && old.data.groupId !== desired.groupId) {
      const key = rowKey('object', old.data.groupId);
      const frame = records.get(key);
      requireValid(live(frame) && !frame.data.locked, 'prior frame unavailable');
      references[key] = incarnation(frame.lifecycle).epoch;
    }
    if (kind === 'thread' && action === 'create') {
      const first = changes.filter(item => item.kind === 'message' && item.action === 'create' &&
        item.desired.threadId === targetId);
      requireValid(first.length === 1, 'initial thread message');
      references[rowKey('message', first[0].id)] = 0;
    }
    rows.push({ kind, id: targetId, action, desired, base: old?.data ?? null, references,
      revision: old?.revision ?? 0, epoch: incarnation(old?.lifecycle).epoch });
  }
  return rows.length ? normalizeIntent({ kind: 'canvas', projectId: project.id,
    boardId: header.id, actor, mutationId, projectEpoch: projectState.epoch,
    boardEpoch: boardState.epoch, rows }) : null;
}

Object.assign(module.exports, { projectBoard, normalizeIntent, planCommand });

function receiptFor(intent, row) {
  return { id: intent.mutationId, actor: intent.actor, baseRevision: row.revision,
    projectEpoch: intent.projectEpoch, boardEpoch: intent.boardEpoch, rowEpoch: row.epoch,
    action: row.action, references: row.references };
}

function planWrites(intent, currentRows) {
  const conflict = message => { throw Object.assign(Error(message), { code: 'conflict' }); };
  const writes = [];
  const revisions = {};
  for (const [index, row] of intent.rows.entries()) {
    const current = currentRows[index];
    const key = rowKey(row.kind, row.id);
    const revision = row.revision + 1;
    revisions[key] = revision;
    const receipt = receiptFor(intent, row);
    const transition = row.action === 'archive' || row.action === 'restore';
    const epoch = row.epoch + Number(transition);
    const currentEpoch = incarnation(current?.lifecycle).epoch;
    if (current && (current.id !== row.id || current.projectId !== intent.projectId ||
      current.boardId !== intent.boardId || current.kind !== row.kind || current.canvasVersion !== 1)) {
      conflict('Canvas row identity changed');
    }
    if (current?.lastMutation?.id === intent.mutationId) {
      if (current.revision !== revision || currentEpoch !== epoch ||
        current.projectEpoch !== intent.projectEpoch || current.boardEpoch !== intent.boardEpoch ||
        stable(current.lastMutation) !== stable(receipt) || stable(current.data) !== stable(row.desired)) {
        conflict('Canvas operation receipt does not match');
      }
      continue;
    }
    if (row.action === 'create' ? !!current :
      !current || current.revision !== row.revision || currentEpoch !== row.epoch ||
      stable(current.data) !== stable(row.base)) {
      conflict('Canvas row changed; review the original edit');
    }
    const fields = { revision, projectEpoch: intent.projectEpoch, boardEpoch: intent.boardEpoch,
      lastMutation: receipt, data: row.desired };
    if (transition) fields.lifecycle = { epoch, state: row.action === 'archive' ? 'tombstoned' : 'active',
      actorUid: intent.actor, operationId: intent.mutationId, revision };
    if (row.action === 'create') Object.assign(fields, { canvasVersion: 1,
      projectId: intent.projectId, boardId: intent.boardId, id: row.id, kind: row.kind, creatorUid: intent.actor });
    writes.push({ index, action: row.action, fields });
  }
  if (writes.length && writes.length !== intent.rows.length) conflict('Canvas command matched only part of the receipt');
  return { outcome: writes.length ? 'write' : 'duplicate', writes, revisions };
}

module.exports.planWrites = planWrites;

const { sha256 } = require('js-sha256');
const BACKUP_FORMAT = 'milvayo.canvas.shared.v1';

function backupTimestamp(value) {
  requireValid(value && Number.isSafeInteger(value.seconds) &&
    value.seconds >= -62135596800 && value.seconds <= 253402300799 &&
    Number.isInteger(value.nanoseconds) && value.nanoseconds >= 0 && value.nanoseconds < 1e9, 'timestamp');
  return { seconds: value.seconds, nanoseconds: value.nanoseconds };
}
function validateCloudRow(row) {
  fields(row, ['canvasVersion','projectId','boardId','id','kind','revision','creatorUid','createdAt','updatedAt',
    'projectEpoch','boardEpoch','lastMutation','data',
    ...(Object.hasOwn(row, 'lifecycle') ? ['lifecycle'] : []),
    ...(Object.hasOwn(row, 'importOrdinal') ? ['importOrdinal'] : []),
    ...(row.kind === 'thread' ? ['resolvedAt'] : [])]);
  [row.projectId,row.boardId,row.creatorUid].forEach(id);
  rowKey(row.kind,row.id);
  requireValid(row.canvasVersion === 1, 'row schema');
  number(row.revision, 1, Number.MAX_SAFE_INTEGER, true);
  number(row.projectEpoch, 0, Number.MAX_SAFE_INTEGER, true);
  number(row.boardEpoch, 0, Number.MAX_SAFE_INTEGER, true);
  if (row.importOrdinal !== undefined) number(row.importOrdinal, 0, MAX_ROWS - 1, true);
  backupTimestamp(row.createdAt);
  backupTimestamp(row.updatedAt);
  if (row.kind === 'thread') {
    if (row.data.resolved) backupTimestamp(row.resolvedAt);
    else requireValid(row.resolvedAt === null, 'thread timestamp');
  }
  if (row.kind === 'message') requireValid(row.creatorUid === row.data.authorUid, 'message attribution');
  if (row.lifecycle) {
    incarnation(row.lifecycle);
    backupTimestamp(row.lifecycle.changedAt);
  }
  const receipt = row.lastMutation;
  fields(receipt, ['id','actor','baseRevision','projectEpoch','boardEpoch','rowEpoch','action','references']);
  id(receipt.id);
  id(receipt.actor);
  requireValid(receipt.baseRevision === row.revision - 1 && receipt.projectEpoch === row.projectEpoch &&
    receipt.boardEpoch === row.boardEpoch && ['create','patch','archive','restore','append'].includes(receipt.action),
  'row receipt');
  validateData(row.kind, row.data);
  return row;
}
function backupRecord(record) {
  const clean = { ...record, createdAt: backupTimestamp(record.createdAt),
    updatedAt: backupTimestamp(record.updatedAt) };
  if (Object.hasOwn(clean, 'resolvedAt') && clean.resolvedAt !== null) {
    clean.resolvedAt = backupTimestamp(clean.resolvedAt);
  }
  if (clean.lifecycle) {
    incarnation(clean.lifecycle);
    clean.lifecycle = { ...clean.lifecycle, changedAt: backupTimestamp(clean.lifecycle.changedAt) };
  }
  return clean;
}
function backupPayload(header, rows) {
  requireValid(header.canvasVersion === 1 && header.state === 'published', 'backup board state');
  text(header.title, 180, true);
  const map = validateWorkingSet(rows, header.projectId, header.id);
  const lookup = (kind, key) => {
    const value = map.get(rowKey(kind, key));
    requireValid(value, 'backup reference');
    return value;
  };
  for (const row of map.values()) {
    validateCloudRow(row);
    const data = row.data;
    if (row.kind === 'connector') {
      lookup('object', data.from);
      lookup('object', data.to);
    } else if (row.kind === 'thread' && data.objectId) lookup('object', data.objectId);
    else if (row.kind === 'message') lookup('thread', data.threadId);
    else if (row.kind === 'object') {
      if (data.groupId) {
        const frame = lookup('object', data.groupId);
        requireValid(frame.data.type === 'frame' && frame.data.members.includes(row.id), 'backup group');
      }
      for (const member of data.members) {
        const child = lookup('object', member);
        requireValid(child.data.type !== 'frame' && child.data.groupId === row.id, 'backup group');
      }
    }
  }
  return { header: backupRecord(header), rows: [...map.keys()].sort().map(key => backupRecord(map.get(key))) };
}
function encodeBackup(header, rows) {
  const payload = backupPayload(header, rows);
  return stable({ format: BACKUP_FORMAT, checksum: sha256(stable(payload)), payload });
}
function verifyBackup(text) {
  requireValid(typeof text === 'string' && utf8Bytes(text) <= MAX_BOARD_BYTES + MAX_ROW_BYTES, 'backup size');
  const envelope = JSON.parse(text);
  fields(envelope, ['format', 'checksum', 'payload']);
  requireValid(envelope.format === BACKUP_FORMAT && envelope.checksum === sha256(stable(envelope.payload)), 'backup checksum');
  fields(envelope.payload, ['header', 'rows']);
  const payload = backupPayload(envelope.payload.header, envelope.payload.rows);
  requireValid(stable(payload) === stable(envelope.payload), 'backup canonical payload');
  return payload;
}

Object.assign(module.exports, { encodeBackup, verifyBackup, backupRecord, validateCloudRow });

function objectData(object, members, existing) {
  const data = {
    type: object.type, x: object.x, y: object.y, width: object.width, height: object.height,
    zIndex: existing?.zIndex ?? object.zIndex, locked: object.locked, groupId: object.groupId,
    members, text: object.text, color: object.color, payload: '',
  };
  if (object.type === 'draw') data.payload = stable({ points: object.points, strokeWidth: object.strokeWidth });
  if (object.type === 'diagram') data.payload = stable({
    diagramType: object.diagramType, direction: object.direction, nodes: object.nodes,
  });
  if (object.type === 'linked') {
    const source = object.sourceLink;
    Object.assign(data, { sourceType: source.sourceType, sourceMode: source.mode, sourceId: source.sourceId });
    if (source.mode === 'live') data.payload = '{}';
    else data.payload = stable({ ...source.snapshot, originProjectId: source.originProjectId || source.projectId,
      capturedAt: source.capturedAt, layout: { view: source.view || source.snapshot.view || 'tree',
        direction: source.direction || source.snapshot.direction || 'down', scopeType: source.scopeType || 'project',
        scopeId: source.scopeId || '' } });
  }
  return data;
}

function adaptObjectCommand(context, command, { board, complete, now }) {
  const { records } = context;
  requireValid(['add', 'move', 'patch', 'lock', 'layer', 'group', 'ungroup', 'align', 'remove'].includes(command.type),
    'unsupported object command');
  // Running local geometry commands against incomplete groups can silently drop
  // required companion edits. The shared adapter needs a complete working set.
  requireValid(complete, 'incomplete working set');
  const changes = [];
  if (command.type === 'layer') {
    const current = records.get(rowKey('object', command.id));
    requireValid(live(current) && !current.data.locked, 'layer target');
    const others = [...records.values()].filter(row => row.kind === 'object' && row.id !== current.id && live(row));
    if (!others.length) return null;
    const values = others.map(row => row.data.zIndex);
    const zIndex = command.front ? Math.max(...values) + 1 : Math.min(...values) - 1;
    if (command.front ? current.data.zIndex >= zIndex : current.data.zIndex <= zIndex) return null;
    changes.push({ kind: 'object', id: current.id, action: 'patch', desired: { ...current.data, zIndex } });
  } else {
    const next = Canvas.applyBoardCommand(board, command, now);
    const nextById = new Map(next.objects.map(object => [object.id, object]));
    const children = new Map();
    next.objects.forEach(object => {
      if (!object.groupId) return;
      const members = children.get(object.groupId) || [];
      members.push(object.id);
      children.set(object.groupId, members);
    });
    const oldById = new Map(board.objects.map(object => [object.id, object]));
    for (const object of next.objects) {
      const existing = records.get(rowKey('object', object.id));
      const members = children.get(object.id) || [];
      const desired = objectData(object, [...members].sort(), existing?.data);
      const old = oldById.get(object.id);
      if (old && stable(objectData(old, [...existing.data.members].sort(), existing.data)) === stable(desired)) continue;
      changes.push({ kind: 'object', id: object.id, action: existing ? 'patch' : 'create', desired });
    }
    for (const object of board.objects) {
      if (nextById.has(object.id)) continue;
      const current = records.get(rowKey('object', object.id));
      changes.push({ kind: 'object', id: object.id, action: 'archive',
        desired: { ...current.data, groupId: '', members: [] } });
    }
  }
  if (!changes.length) return null;
  requireValid(changes.length <= 4, 'command touches more than four rows');
  return planCommand({ ...context, changes });
}

module.exports.adaptObjectCommand = adaptObjectCommand;

function planLocalImport(source, { projectId, boardId, actor }) {
  id(projectId);
  id(boardId);
  id(actor);
  requireValid(typeof source === 'string' && utf8Bytes(source) <= Canvas.MAX_BYTES + 10000, 'local archive size');
  const archive = JSON.parse(source.replace(/^\uFEFF/, ''));
  requireValid(archive.format === 'milvayo.canvas.v1', 'local archive format');
  fields(archive, ['format','board']);
  const original = Canvas.normalizeBoard(archive.board, archive.board.projectId);
  requireValid(stable(original) === stable(archive.board), 'archive is not a lossless local Canvas backup');
  requireValid(!original.archivedAt, 'archived board must be restored locally before import');
  requireValid(original.objects.every(item => item.sourceLink?.mode !== 'live'), 'live links must be converted to snapshots');
  const rows = [];
  const chunks = [];
  const title = original.title;
  text(title, 180, true);
  const checksum = sha256(source);
  const ids = kind => value => sha256(stable([projectId, boardId, kind, value])).slice(0, 32);
  const objectId = ids('object');
  const connectorId = ids('connector');
  const threadId = ids('thread');
  function add(kind, value, data, batch) {
    validateData(kind, data);
    const row = { canvasVersion: 1, kind, id: value, projectId, boardId, data, importOrdinal: rows.length };
    rows.push(row);
    batch.push(row);
  }
  function pack(commands) {
    for (let offset = 0; offset < commands.length; offset += 3) {
      const chunk = [];
      commands.slice(offset, offset + 3).forEach(([kind, key, data]) => add(kind, key, data, chunk));
      chunks.push(chunk);
    }
  }
  const children = new Map();
  for (const object of original.objects) {
    if (!object.groupId) continue;
    const group = children.get(object.groupId) || [];
    group.push(object);
    children.set(object.groupId, group);
  }
  const objects = [];
  for (const item of original.objects) {
    if (item.groupId) continue;
    const members = children.get(item.id) || [];
    requireValid(members.length <= 3 && members.every(child => child.type !== 'frame'), 'local group exceeds shared limits');
    const data = objectData(item, members.map(member => objectId(member.id)), null);
    if (!members.length) objects.push(['object', objectId(item.id), data]);
    else {
      const chunk = [];
      add('object', objectId(item.id), data, chunk);
      for (const member of members) add('object', objectId(member.id),
        objectData({ ...member, groupId: objectId(item.id) }, [], null), chunk);
      chunks.push(chunk);
    }
  }
  pack(objects);
  pack(original.connectors.map(edge => ['connector', connectorId(edge.id),
    { from: objectId(edge.from), to: objectId(edge.to), label: edge.label,
      style: edge.style, arrow: edge.arrow, color: edge.color || '' }]));
  pack(original.threads.map(thread => ['thread', threadId(thread.id), {
    objectId: thread.objectId ? objectId(thread.objectId) : '', x: thread.x, y: thread.y, resolved: !!thread.resolvedAt,
  }]));
  pack(original.threads.flatMap(thread => thread.messages.map(message => ['message',
    ids('message')([thread.id, message.id]), { threadId: threadId(thread.id), text: message.text,
      authorUid: actor, provenance: Canvas.LOCAL_OWNER }])));
  validateWorkingSet(rows, projectId, boardId);
  return { canvasVersion: 1, projectId, boardId, actor, checksum, title, chunks, rows };
}
module.exports.planLocalImport = planLocalImport;

function adaptEditorCommand(context, command, view) {
  const { records, actor } = context;
  const patches = [];
  function existing(kind, key, action, patch = {}) {
    const old = records.get(rowKey(kind, key));
    requireValid(old, 'command target');
    return { kind, id: key, action, desired: { ...old.data, ...patch } };
  }
  const edge = value => ({ from: value.from, to: value.to, label: value.label,
    style: value.style, arrow: value.arrow, color: value.color || '' });
  const message = (item, threadId) => ({ id: item.id, kind: 'message', action: 'create',
    desired: { threadId, text: item.text, authorUid: actor } });
  switch (command.type) {
    case 'connect':
      patches.push({ kind: 'connector', id: command.edge.id, action: 'create', desired: edge(command.edge) });
      break;
    case 'editConnector':
      patches.push(existing('connector', command.id, 'patch', command.patch));
      break;
    case 'disconnect':
      patches.push(existing('connector', command.id, 'archive'));
      break;
    case 'thread': {
      const { id, objectId, x, y, messages } = command.thread;
      requireValid(messages.length === 1, 'initial thread message');
      patches.push({ kind: 'thread', id, action: 'create', desired: { objectId, x, y, resolved: false } },
        message(messages[0], id));
      break;
    }
    case 'reply':
      patches.push(message(command.message, command.id));
      break;
    case 'resolve':
      patches.push(existing('thread', command.id, 'patch', { resolved: command.resolved }));
      break;
    case 'archiveThread':
      patches.push(existing('thread', command.id, 'archive'));
      break;
    case 'restoreRow':
      patches.push(existing(command.kind, command.id, 'restore'));
      break;
    case 'restore': {
      requireValid(view.complete, 'incomplete working set');
      const board = view.board;
      const incoming = {};
      for (const key of ['objects','connectors','threads']) {
        const prior = board[key];
        requireValid(Array.isArray(command.content[key]) && command.content[key].length >= prior.length &&
          stable(command.content[key].slice(0,prior.length)) === stable(prior), 'paste would overwrite verified data');
        incoming[key] = command.content[key].slice(prior.length);
      }
      const members = new Map();
      for (const item of incoming.objects) {
        if(!item.groupId)continue;
        const siblings=members.get(item.groupId)||[];
        siblings.push(item.id);
        members.set(item.groupId,siblings);
      }
      for (const item of incoming.objects) patches.push({id:item.id,kind:'object',action:'create',
        desired:objectData(item,members.get(item.id)||[],null)});
      for (const item of incoming.connectors) patches.push({id:item.id,kind:'connector',action:'create',desired:edge(item)});
      for (const thread of incoming.threads) {
        requireValid(!thread.resolvedAt&&thread.messages.length===1, 'paste comment history through a checked board import');
        patches.push({id:thread.id,kind:'thread',action:'create',
          desired:{objectId:thread.objectId,x:thread.x,y:thread.y,resolved:false}},message(thread.messages[0],thread.id));
      }
      requireValid(patches.length<=4,'paste touches more than four rows; import a new board');
      if(!patches.length)return null;
      break;
    }
    default:
      return adaptObjectCommand(context, command, view);
  }
  return planCommand({ ...context, changes: patches });
}
module.exports.adaptEditorCommand = adaptEditorCommand;

function inverseCommand(context, original) {
  requireValid(!original.rows.some(row=>row.kind==='object'&&row.action==='archive'&&
    (row.base.groupId||row.base.members.length)), 'restore archived group records first, then regroup explicitly');
  const newThreads = new Set(original.rows.filter(row=>row.kind==='thread'&&row.action==='create').map(row=>row.id));
  const changes = original.rows.filter(row=>row.kind!=='message'||!newThreads.has(row.desired.threadId)).map(row => {
    const key = rowKey(row.kind, row.id);
    const current = context.records.get(key);
    requireValid(current && current.revision === row.revision + 1 &&
      current.lastMutation?.id === original.mutationId &&
      stable(current.data) === stable(row.desired), 'undo basis changed');
    const action = row.action === 'create' || row.action === 'restore' ? 'archive' :
      row.action === 'archive' ? 'restore' : 'patch';
    const desired = row.action !== 'create' ? row.base : row.kind === 'object' ?
      { ...current.data, members: [], groupId: '' } : current.data;
    return { kind: row.kind, id: row.id, action, desired };
  });
  return planCommand({ ...context, changes });
}
module.exports.inverseCommand = inverseCommand;

function planVerifiedImport(source, { projectId, boardId, actor }) {
  [projectId, boardId, actor].forEach(id);
  const original = verifyBackup(source.replace(/^\uFEFF/, ''));
  const rows = [];
  const chunks = [];
  const archive = new Map(original.rows.map(row=>[rowKey(row.kind,row.id),row]));
  const present = value => live(archive.get(rowKey('object',value)));
  const threadPresent = id => {
    const thread=archive.get(rowKey('thread',id));
    return live(thread)&&(!thread.data.objectId||present(thread.data.objectId));
  };
  const active=original.rows.filter(row=>live(row)&&(
    row.kind==='object' ||
    row.kind==='connector'&&present(row.data.from)&&present(row.data.to) ||
    row.kind==='thread'&&threadPresent(row.id) ||
    row.kind==='message'&&threadPresent(row.data.threadId)
  ));
  const ids = new Map(active.map(row => [rowKey(row.kind,row.id),
    sha256(stable([projectId,boardId,row.kind,row.id])).slice(0,32)]));
  function mapped(kind, old) {
    if (old === '') return '';
    const value = ids.get(rowKey(kind,old));
    requireValid(value, 'active record refers to unavailable history');
    return value;
  }
  function convert(old) {
    const data = { ...old.data };
    if (old.kind === 'object') {
      data.groupId = mapped('object', data.groupId);
      data.members = data.members.map(value => mapped('object', value));
      requireValid(data.type !== 'linked' || data.sourceMode !== 'live', 'live links must be converted to snapshots');
    }
    if (old.kind === 'connector') {
      data.from = mapped('object', data.from);
      data.to = mapped('object', data.to);
    }
    if (old.kind === 'thread') data.objectId = mapped('object', data.objectId);
    if (old.kind === 'message') {
      data.threadId = mapped('thread', data.threadId);
      data.provenance = data.authorUid;
      data.authorUid = actor;
    }
    validateData(old.kind,data);
    return { kind:old.kind,id:mapped(old.kind,old.id),projectId,boardId,canvasVersion:1,data };
  }
  function add(values) {
    const chunk = values.map(old => {
      const row = { ...convert(old), importOrdinal: rows.length };
      rows.push(row);
      return row;
    });
    chunks.push(chunk);
  }
  const objects = new Map(active.filter(row => row.kind === 'object').map(row => [row.id,row]));
  for (const frame of objects.values()) {
    if (frame.data.members.length) add([frame,...frame.data.members.map(member => objects.get(member))]);
  }
  for (const kind of kinds) {
    const independent = active.filter(row => row.kind === kind &&
      (kind !== 'object' || !row.data.groupId && !row.data.members.length));
    for (let i = 0; i < independent.length; i += 3) add(independent.slice(i,i+3));
  }
  validateWorkingSet(rows,projectId,boardId);
  return { canvasVersion:1,projectId,boardId,actor,checksum:sha256(source),title:original.header.title,
    chunks,rows, omittedArchivedRows:original.rows.length-active.length };
}
function planImport(source, scope) {
  requireValid(typeof source === 'string' && utf8Bytes(source) <= MAX_BOARD_BYTES + MAX_ROW_BYTES, 'import file size');
  return JSON.parse(source.replace(/^\uFEFF/, '')).format === BACKUP_FORMAT ?
    planVerifiedImport(source, scope) : planLocalImport(source, scope);
}
module.exports.planImport = planImport;
