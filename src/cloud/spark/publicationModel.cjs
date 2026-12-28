// /src/cloud/spark/publicationModel.cjs
'use strict';

const { sha256 } = require('js-sha256');
const S = require('../schema.cjs');
const { verifyBackup } = require('../recovery.cjs');
const { makeProject } = require('../../domain/model.cjs');
const { id, canonicalText } = require('./model.cjs');
const { tooBig } = require('../../store/importFiles.cjs');

const profile = 2;
const maximumRecords = 100;
const compactMaximum = 1000;
const compactProfile = 3;
const terminalCommitment = 'end';
const projectFields = ['name', 'code', 'description', 'version', 'color', 'importedAt'];
const taskFields = ['id', 'title', 'description', 'parentId', 'boardId', 'status', 'priority', 'owner',
  'position', 'start', 'due', 'progress', 'estimateHours', 'createdAt', 'updatedAt'];
const pick = (data, fields) => Object.fromEntries(fields.map(field => [field, data[field]]));
const digest = records => sha256(S.stable(records));

function decodeProject(projectId, rows) {
  const metadata = rows.find(row => row.key === 'settings')?.data;
  if (!metadata) throw Error('Shared project metadata is missing');
  const ofKind = kind => rows.filter(row => row.kind === kind).sort((a, b) => a.order - b.order).map(row => row.data);
  return makeProject({ id: projectId, ...metadata, boards: ofKind('board'), tasks: ofKind('task') });
}

function check(condition, field) {
  if (!condition) throw Error('Cannot publish: invalid ' + field);
}

function address(value, field) {
  try { return id(value); }
  catch { throw Error('Cannot publish: invalid ' + field); }
}

function text(value, max, field, required = false) {
  check(canonicalText(value, max, required), field);
}

function number(value, max, field) {
  check(Number.isFinite(value) && value >= 0 && value <= max, field);
}

function calendar(value, field, timestamp = false) {
  const match = typeof value === 'string' && /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(value);
  check(match && (timestamp || value === match[1]), field);
  const day = new Date(match[1] + 'T00:00:00Z');
  check(Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === match[1] &&
    (!timestamp || Number.isFinite(Date.parse(value))), field);
}

function validatePublication(projectId, name, rows, maximum) {
  address(projectId, 'project.id');
  const seen = new Map();
  const positions = new Set();
  for (const { key, kind, order, data } of rows) {
    const field = kind + ' ' + key;
    check(!seen.has(key) && !positions.has(kind + ':' + order), field + '.order');
    number(order, maximum - 1, field + '.order');
    check(Number.isInteger(order), field + '.order');
    if (kind === 'settings') {
      check(key === 'settings' && order === 0 && name === data.name, field);
      text(data.name, 180, 'project.name', true);
      for (const [key, max] of Object.entries({ code: 30, description: 2000, color: 24, version: 50, importedAt: 60 })) {
        text(data[key], max, 'project.' + key);
      }
      calendar(data.importedAt, 'project.importedAt', true);
      check(typeof data.budget.currency === 'string' && /^[A-Z]{3}$/.test(data.budget.currency), 'project.budget.currency');
      number(data.budget.amount, 10000000000, 'project.budget.amount');
    } else if (kind === 'board') {
      check(key === 'board-' + address(data.id, field + '.id'), field + '.id');
      text(data.name, 80, field + '.name', true);
      if (order === 0) check(data.id === 'board-default' && data.name === 'Main board', field);
    } else {
      check(key === 'task-' + address(data.id, field + '.id'), field + '.id');
      for (const [key, max] of Object.entries({ title: 240, description: 12000, owner: 120, createdAt: 50, updatedAt: 50 })) {
        text(data[key], max, field + '.' + key, key === 'title');
      }
      check(['Backlog', 'In progress', 'Validation', 'Done'].includes(data.status), field + '.status');
      check(['Low', 'Medium', 'High', 'Critical'].includes(data.priority), field + '.priority');
      for (const [key, max] of Object.entries({ position: Number.MAX_SAFE_INTEGER, progress: 100, estimateHours: 100000 })) {
        number(data[key], max, field + '.' + key);
      }
      for (const key of ['createdAt', 'updatedAt']) calendar(data[key], field + '.' + key, true);
      for (const key of ['start', 'due']) if (data[key] !== '') calendar(data[key], field + '.' + key);
      check(seen.get('board-' + address(data.boardId, field + '.boardId')) === 'board', field + '.boardId');
      if (data.parentId !== '') {
        check(seen.get('task-' + address(data.parentId, field + '.parentId')) === 'task', field + '.parentId');
      }
    }
    seen.set(key, kind);
    positions.add(kind + ':' + order);
  }
}

function planPublication(backup, { historical = false, compact = false } = {}) {
  const maximum = compact ? compactMaximum : maximumRecords;
  if (compact && tooBig(S.stable(backup))) throw Error('Publication archive exceeds the 5 MB local limit');
  verifyBackup(backup);
  if (backup.format !== 'milvayo.cloud.backup.v1' ||
      Object.keys(backup).some(key => !['format', 'schema', 'records', 'checksum'].includes(key)) || backup.records.some(row => row.deleted ||
      !['projects', 'boards', 'tasks', 'governance.wbs'].includes(row.kind) ||
      Object.keys(row).some(key => !['key', 'kind', 'projectId', 'boardId', 'id', 'order', 'data'].includes(key)))) {
    throw Error('This publication profile cannot preserve all source record families');
  }
  const project = S.unpack(backup.records).projects;
  if (project.length !== 1) throw Error('Select one project for shared publication');
  const source = project[0];
  const projectId = address(source.id, 'project.id');
  const rows = [{ key: 'settings', kind: 'settings', order: 0,
    data: { ...pick(source, projectFields), budget: source.budget } }];
  source.boards.forEach((board, order) => rows.push({
    key: 'board-' + address(board.id, 'board.id ' + board.id), kind: 'board', order, data: pick(board, ['id', 'name']),
  }));
  if (rows.length < 2 || rows[1].key !== 'board-board-default') throw Error('Publication requires the default main board');
  const tasks = new Map(source.tasks.map((task, order) => [task.id, { task, order }]));
  const emitted = new Set();
  if (rows.length + tasks.size > maximum) throw Error('This publication profile supports at most ' + maximum + ' records');
  for (const taskId of tasks.keys()) {
    const ancestry = new Set();
    let current = taskId;
    while (current && !emitted.has(current)) {
      check(tasks.has(current) && !ancestry.has(current), 'task ' + taskId + '.parentId');
      ancestry.add(current);
      current = tasks.get(current).task.parentId;
    }
    for (const key of [...ancestry].reverse()) {
      const { task, order } = tasks.get(key);
      rows.push({ key: 'task-' + address(task.id, 'task.id ' + task.id), kind: 'task', order, data: pick(task, taskFields) });
      emitted.add(key);
    }
  }
  if (!historical) validatePublication(projectId, source.name, rows, maximum);
  // Compare the original ordered canonical records as well as their decoded project.
  const decoded = decodeProject(projectId, rows);
  const rebuilt = S.pack({ projects: [decoded] });
  if (!S.equal(backup.records, rebuilt) ||
      !S.equal(source, decoded)) {
    throw Error('This publication profile would lose project fields or historical data');
  }
  return S.clone({ projectId, name: source.name, migrationId: digest(rows), rows });
}

function chunkLength(rows, offsets, index) {
  let count = 1;
  for (const entry of rows.slice(index + 1, index + 3)) {
    if (entry.kind === 'task' && (offsets.get('board-' + entry.data.boardId) >= index ||
        (entry.data.parentId && offsets.get('task-' + entry.data.parentId) >= index))) break;
    count++;
  }
  return count;
}

function commitSegment(cloudId, plan, offset, keys, tail) {
  return sha256(['milvayo:v3', cloudId, plan.projectId, plan.migrationId, plan.rows.length,
    offset, keys.length, keys.join(','), tail].join('|'));
}

function compactId(value) {
  check(typeof value === 'string' && /^p3-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value),
    'cloud project ID');
  return value;
}

function compactManifest(cloudId, plan) {
  compactId(cloudId);
  check(cloudId !== plan.projectId, 'distinct cloud project ID');
  const offsets = new Map(plan.rows.map((entry, index) => [entry.key, index]));
  const segments = new Map();
  for (let offset = 0; offset < plan.rows.length;) {
    const count = chunkLength(plan.rows, offsets, offset);
    segments.set(offset, { keys: plan.rows.slice(offset, offset + count).map(row => row.key) });
    offset += count;
  }
  let commitment = terminalCommitment;
  for (const [offset, segment] of [...segments].reverse()) {
    segment.tail = commitment;
    commitment = commitSegment(cloudId, plan, offset, segment.keys, segment.tail);
    segment.head = commitment;
  }
  return { commitment, segments };
}

module.exports = { profile, maximumRecords, compactProfile, compactMaximum, terminalCommitment,
  digest, planPublication, decodeProject, chunkLength, compactManifest, compactId };

function verifyLifecycleBackup(archive) {
  const { format, backup, lifecycle, checksum } = archive ?? {};
  if (format !== 'milvayo.spark.lifecycle.v1' || Object.keys(archive).length !== 4 ||
      !lifecycle || Object.keys(lifecycle).length !== 3 ||
      checksum !== digest({ backup, lifecycle })) throw Error('Lifecycle archive checksum mismatch');
  const plan = planPublication(backup);
  const { provenance, project, tasks } = lifecycle;
  if (typeof provenance !== 'string' || !/^[0-9a-f]{64}$/.test(provenance) ||
      !tasks || Object.getPrototypeOf(tasks) !== Object.prototype) throw Error('Invalid lifecycle archive');
  const ids = new Set(plan.rows.filter(row => row.kind === 'task').map(row => row.data.id));
  const validate = marker => {
    if (!marker || Object.keys(marker).sort().join() !== 'actorUid,changedAt,epoch,operationId,revision,state' ||
        !Number.isSafeInteger(marker.revision) || marker.revision <= marker.epoch ||
        !marker.changedAt || Object.keys(marker.changedAt).sort().join() !== 'nanoseconds,seconds' ||
        !Number.isSafeInteger(marker.changedAt.seconds) || marker.changedAt.seconds < 0 || marker.changedAt.seconds > 253402300799 ||
        !Number.isSafeInteger(marker.changedAt.nanoseconds) || marker.changedAt.nanoseconds < 0 ||
        marker.changedAt.nanoseconds >= 1e9) throw Error('Invalid archived lifecycle marker');
    require('./model.cjs').incarnation(marker);
    id(marker.operationId);
    id(marker.actorUid);
  };
  if (project !== null) validate(project);
  for (const [taskId, marker] of Object.entries(tasks)) {
    if (!ids.has(taskId)) throw Error('Lifecycle task is missing');
    validate(marker);
  }
  return { backup, lifecycle };
}

module.exports.verifyLifecycleBackup = verifyLifecycleBackup;
